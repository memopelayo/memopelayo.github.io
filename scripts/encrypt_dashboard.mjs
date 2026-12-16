#!/usr/bin/env node
/**
 * Encrypt dashboard JSON for /dashboard/.
 *
 *   DASHBOARD_PASSWORD=... node scripts/encrypt_dashboard.mjs <in.json> <out.enc.json>
 *   node scripts/encrypt_dashboard.mjs --self-test
 *
 * The password is read only from the environment. It is never printed.
 * If the existing ciphertext decrypts to the same stats (ignoring the
 * generated_at timestamp), the file is left untouched.
 */
import { readFileSync, writeFileSync, renameSync, existsSync, unlinkSync } from "node:fs";
import { decryptString, encryptString, DashboardCryptoError } from "../dashboard/crypto.js";

function fail(code, message) {
  console.error(message);
  process.exit(code);
}

function canonical(text) {
  const data = JSON.parse(text);
  if (data && data.meta && typeof data.meta === "object") {
    delete data.meta.generated_at;
    delete data.meta.generated_at_label;
  }
  return JSON.stringify(data);
}

async function selfTest() {
  const password = "self-test-not-a-secret";
  const plain = JSON.stringify({ meta: { generated_at: "x", ok: true }, ranges: { "7d": { totals: { pageviews: 1 } } } });
  const env = await encryptString(password, plain);
  const back = await decryptString(password, env);
  if (back !== plain) fail(4, "ERROR: self-test roundtrip mismatch");
  let rejected = false;
  try {
    await decryptString("wrong-password", env);
  } catch (e) {
    rejected = e instanceof DashboardCryptoError && e.code === "BAD_PASSWORD";
  }
  if (!rejected) fail(4, "ERROR: self-test accepted a wrong password");
  const serialized = JSON.stringify(env);
  if (serialized.includes("pageviews") || serialized.includes('"ranges"')) {
    fail(4, "ERROR: self-test ciphertext leaked plaintext");
  }
  console.log("SELFTEST OK");
}

async function main() {
  const arg = process.argv[2];
  if (arg === "--self-test") {
    await selfTest();
    return;
  }
  const inPath = arg;
  const outPath = process.argv[3];
  if (!inPath || !outPath) fail(2, "ERROR: usage: encrypt_dashboard.mjs <in.json> <out.enc.json>");

  const password = process.env.DASHBOARD_PASSWORD || "";
  if (!password) fail(2, "ERROR: DASHBOARD_PASSWORD is not set");

  const plainBuf = readFileSync(inPath);
  if (plainBuf.includes(Buffer.from(password, "utf8"))) {
    fail(3, "ERROR: refusing to encrypt a file that contains the password");
  }
  const plain = plainBuf.toString("utf8");
  let parsed;
  try {
    parsed = JSON.parse(plain);
  } catch (e) {
    fail(3, "ERROR: input is not JSON");
  }
  if (!parsed || typeof parsed !== "object" || !parsed.ranges) {
    fail(3, "ERROR: input JSON has no ranges");
  }

  if (existsSync(outPath)) {
    try {
      const prev = JSON.parse(readFileSync(outPath, "utf8"));
      const oldText = await decryptString(password, prev);
      if (canonical(oldText) === canonical(plain)) {
        console.log("UNCHANGED");
        return;
      }
    } catch (e) {
      if (!(e instanceof DashboardCryptoError) && !(e instanceof SyntaxError)) throw e;
    }
  }

  const envelope = await encryptString(password, plain);
  const serialized = JSON.stringify(envelope, null, 2) + "\n";
  const check = JSON.parse(serialized);
  const allowed = new Set(["v", "alg", "kdf", "iter", "salt", "iv", "ct"]);
  for (const key of Object.keys(check)) {
    if (!allowed.has(key)) fail(5, "ERROR: refusing to write an unexpected envelope");
  }
  const back = await decryptString(password, check);
  if (back !== plain) fail(4, "ERROR: decrypt self-check failed");

  const tmp = outPath + ".tmp";
  writeFileSync(tmp, serialized);
  renameSync(tmp, outPath);
  console.log(`WROTE ${Buffer.byteLength(serialized)} bytes`);
}

main().catch((e) => {
  try { if (process.argv[3]) unlinkSync(process.argv[3] + ".tmp"); } catch (err) {}
  const code = e instanceof DashboardCryptoError ? e.code : "FAIL";
  fail(4, `ERROR: encryption failed (${code})`);
});

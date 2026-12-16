/* Visible time, max scroll, and site exit for the main portfolio only.
   One GoatCounter event per metric per page view. No cookies. */
(function () {
  if (window.__gpEngage) return;
  window.__gpEngage = true;

  var OK = {
    "/": 1, "/index.html": 1, "/es": 1, "/es/": 1, "/es/index.html": 1,
    "/work.html": 1, "/es/work.html": 1,
    "/tools.html": 1, "/es/tools.html": 1,
    "/404.html": 1, "/es/404.html": 1,
    "/tools-deck-doctor.html": 1, "/es/tools-deck-doctor.html": 1,
    "/tools-scope.html": 1, "/es/tools-scope.html": 1,
    "/tools-palette.html": 1, "/es/tools-palette.html": 1,
    "/tools-type.html": 1, "/es/tools-type.html": 1,
    "/tools-contrast.html": 1, "/es/tools-contrast.html": 1
  };
  if (!OK[location.pathname]) return;

  function pagePath() {
    var p = location.pathname || "/";
    if (p === "/index.html") return "/";
    if (p === "/es" || p === "/es/index.html") return "/es/";
    return p;
  }

  function timeBucket(ms) {
    var s = ms / 1000;
    if (s < 10) return "lt10";
    if (s < 30) return "s10";
    if (s < 60) return "s30";
    if (s < 180) return "m1";
    return "m3";
  }

  function scrollBucket(pct) {
    if (pct >= 99) return "p100";
    if (pct >= 75) return "p75";
    if (pct >= 50) return "p50";
    if (pct >= 25) return "p25";
    return "lt25";
  }

  var page = pagePath();
  var visibleMs = 0;
  var mark = document.visibilityState === "hidden" ? 0 : performance.now();
  var maxPct = 0;
  var sentStay = false;
  var sentExit = false;
  var internalAt = 0;

  function tick() {
    var now = performance.now();
    if (mark) visibleMs += now - mark;
    mark = document.visibilityState === "hidden" ? 0 : now;
  }

  function measure() {
    if (document.visibilityState === "hidden") return;
    var full = (document.documentElement.scrollHeight || 0) - (window.innerHeight || 0);
    var pct = full <= 4 ? 100 : Math.min(100, ((window.scrollY || 0) / full) * 100);
    if (pct > maxPct) maxPct = pct;
  }

  function send(path, title) {
    try {
      if (window.goatcounter && typeof goatcounter.count === "function") {
        goatcounter.count({ path: path, title: title, event: true });
      }
    } catch (e) {}
  }

  function sendStay() {
    if (sentStay) return;
    tick();
    measure();
    if (visibleMs < 400 && maxPct < 25) return;
    sentStay = true;
    var time = timeBucket(visibleMs);
    var depth = scrollBucket(maxPct);
    send("eng-time-" + time + ":" + page, "Tiempo " + time + " · " + page);
    send("eng-scroll-" + depth + ":" + page, "Scroll " + depth + " · " + page);
  }

  function sendExit() {
    if (sentExit || !sentStay) return;
    if (internalAt && performance.now() - internalAt < 2500) return;
    sentExit = true;
    send("eng-exit:" + page, "Salida · " + page);
  }

  measure();
  addEventListener("scroll", measure, { passive: true });
  document.addEventListener("visibilitychange", function () {
    tick();
    if (document.visibilityState === "hidden") sendStay();
  });
  window.addEventListener("pagehide", function () {
    sendStay();
    sendExit();
  });
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a || a.hasAttribute("download")) return;
    if (a.target && a.target !== "_self") return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    internalAt = performance.now();
  }, true);
})();

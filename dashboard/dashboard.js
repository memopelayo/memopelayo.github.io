import { decryptString, DashboardCryptoError } from "./crypto.js";

const SK = "gp-dash-pw";
const RANGES = ["7d", "30d", "90d"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const nf = new Intl.NumberFormat("es-MX");

let DATA = null;
let range = "7d";

const $ = (id) => document.getElementById(id);

function el(tag, attrs, kids) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else node.setAttribute(key, value === true ? "" : String(value));
    }
  }
  for (const kid of kids || []) node.append(kid);
  return node;
}

function svg(tag, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null) continue;
      node.setAttribute(key, String(value));
    }
  }
  return node;
}

function paint() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function plural(n, one, many) {
  return `${nf.format(n)} ${n === 1 ? one : many}`;
}

function pctLabel(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const rounded = Math.round(Number(value) * 10) / 10;
  return (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)) + "%";
}

function dayLabel(iso) {
  const parts = String(iso || "").split("-");
  if (parts.length < 3) return String(iso || "");
  return `${Number(parts[2])} ${MONTHS[Number(parts[1]) - 1] || ""}`;
}

function current() {
  return DATA.ranges[range];
}

function card(num, title, sub, body, extra) {
  const section = el("section", { class: "card" + (extra ? " " + extra : "") });
  const head = el("header", { class: "card-h" });
  const h2 = el("h2");
  h2.append(el("span", { class: "idx" }, [num]), document.createTextNode(title));
  head.append(h2);
  if (sub) head.append(el("p", { class: "sub" }, [sub]));
  section.append(head, body);
  return section;
}

function empty(title, text) {
  return el("div", { class: "empty" }, [
    el("p", { class: "empty-t" }, [title]),
    el("p", { class: "empty-d" }, [text]),
  ]);
}

function bars(items) {
  const max = Math.max(1, ...items.map((item) => item.value || 0));
  const wrap = el("div", { class: "bars" });
  for (const item of items) {
    const top = el("div", { class: "bar-top" });
    top.append(
      el("span", { class: "bar-lab" }, [item.label]),
      el("span", { class: "bar-n" }, [item.hint || nf.format(item.value || 0)])
    );
    const fill = el("div", { class: "fill" });
    fill.style.width = ((item.value || 0) / max) * 100 + "%";
    const row = el("div", { class: "bar" }, [top, el("div", { class: "track" }, [fill])]);
    if (item.sub) row.append(el("p", { class: "bar-sub" }, [item.sub]));
    wrap.append(row);
  }
  return wrap;
}

function seriesCaption(series, visitWindow) {
  if (!series || !series.length || series.every((value) => !value)) return "sin movimiento";
  if (visitWindow) return visitWindow;
  const k = Math.max(1, Math.floor(series.length / 3));
  const prior = series.slice(-2 * k, -k).reduce((sum, value) => sum + value, 0);
  const recent = series.slice(-k).reduce((sum, value) => sum + value, 0);
  if (!prior && recent) return "apareció al final del periodo";
  if (!prior) return "en el periodo";
  const delta = Math.round(((recent - prior) / prior) * 100);
  if (!delta) return "sin cambio contra el tramo anterior";
  return `${delta > 0 ? "+" : ""}${delta}% contra el tramo anterior`;
}

function kpi(label, value, series, caption, hot) {
  const node = el("article", { class: "kpi" });
  node.append(el("p", { class: "kicker" }, [label]));
  const number = el("p", { class: "kpi-n" + (hot ? " hot" : "") });
  number.textContent = typeof value === "number" ? nf.format(value) : String(value);
  node.append(number);
  if (series) {
    const host = el("div", { class: "spark-host" });
    host._series = series;
    node.append(host);
  } else {
    node.append(el("div", { class: "spark-host spark-gap" }));
  }
  node.append(el("p", { class: "kpi-cap" }, [caption]));
  return node;
}

function interestDaily(rangeData) {
  const length = (rangeData.dates || []).length;
  const daily = Array(length).fill(0);
  for (const signal of rangeData.signals || []) {
    (signal.daily || []).forEach((value, index) => {
      daily[index] += value || 0;
    });
  }
  const lead = (rangeData.funnel.find((step) => step.key === "lead") || {}).count || 0;
  const sum = daily.reduce((total, value) => total + value, 0);
  return sum === lead ? daily : null;
}

function kpis(rangeData) {
  const lead = (rangeData.funnel.find((step) => step.key === "lead") || {}).count || 0;
  const lang = rangeData.language_usage || {};
  const windowLabel = rangeData.small_sample
    ? (rangeData.measured_days === 1 ? "1 día de medición" : `${rangeData.measured_days} días de medición`)
    : "";
  const visitsCaption = seriesCaption(rangeData.trend.pageviews, windowLabel);
  const clicksCaption = seriesCaption(rangeData.trend.events, rangeData.small_sample ? "en el periodo" : "");
  const daily = interestDaily(rangeData);
  return el("div", { class: "kpis" }, [
    kpi("Visitas", rangeData.totals.pageviews, rangeData.trend.pageviews, visitsCaption, rangeData.totals.pageviews > 0),
    kpi("Clics", rangeData.totals.events, rangeData.trend.events, clicksCaption, rangeData.totals.events > 0),
    kpi("Interés", lead, daily, "CV, contacto, LinkedIn y Behance", lead > 0),
    kpi(
      "En español",
      lang.es_share == null ? "—" : pctLabel(lang.es_share),
      null,
      `${nf.format(lang.es || 0)} ES · ${nf.format(lang.en || 0)} EN`,
      (lang.es || 0) > 0
    ),
  ]);
}

function funnelCard(rangeData) {
  const body = el("div", { class: "funnel" });
  const max = Math.max(1, ...rangeData.funnel.map((step) => step.count || 0));
  rangeData.funnel.forEach((step, index) => {
    const top = el("div", { class: "f-top" });
    top.append(
      el("span", { class: "idx" }, [String(index + 1).padStart(2, "0")]),
      el("span", { class: "f-lab" }, [step.label]),
      el("span", { class: "f-num" }, [nf.format(step.count || 0)])
    );
    const fill = el("div", { class: "fill" });
    fill.style.width = ((step.count || 0) / max) * 100 + "%";
    let rate = "Base del periodo";
    if (index > 0) {
      rate = step.rate_prev == null
        ? "Sin base para comparar con el paso anterior"
        : `${pctLabel(step.rate_prev)} del paso anterior`;
    }
    body.append(el("div", { class: "f-step" }, [
      top,
      el("div", { class: "track" }, [fill]),
      el("p", { class: "f-rate" }, [rate]),
    ]));
  });
  const detail = rangeData.funnel_detail || {};
  const see = detail.see_work_clicks || 0;
  body.append(el("p", { class: "note" }, [
    `El botón «See work» va aparte: ${plural(see, "clic", "clics")}. La segunda barra cuenta a quien abrió la página de trabajo.`,
  ]));
  return card("01", "Embudo", "De la visita a una señal de interés", body);
}

function trendCard() {
  const read = el("p", { class: "readout" }, [" "]);
  const plot = el("div", { class: "plot" });
  return card("02", "Visitas por día", "Cada punto es un día, hora de la Ciudad de México", el("div", {}, [read, plot]));
}

function signalsCard(rangeData) {
  const wrap = el("div", { class: "signals" });
  for (const signal of rangeData.signals || []) {
    const host = el("div", { class: "spark-host" });
    host._series = signal.daily || [];
    const number = el("p", { class: "kpi-n" + (signal.count > 0 ? " hot" : "") }, [nf.format(signal.count || 0)]);
    wrap.append(el("article", { class: "signal" }, [
      el("p", { class: "kicker" }, [signal.label]),
      number,
      host,
      el("p", { class: "kpi-cap" }, [signal.rate == null ? "—" : `${pctLabel(signal.rate)} de las visitas`]),
    ]));
  }
  return card("03", "Señales de interés", "CV, contacto y LinkedIn, día con día", wrap);
}

function pagesCard(rangeData) {
  const rows = (rangeData.pages || []).filter((page) => page.count > 0).slice(0, 6);
  const body = rows.length
    ? bars(rows.map((page) => ({ label: page.label, value: page.count })))
    : empty("Todavía no hay páginas vistas.", "Cuando entre alguien, la página va a aparecer aquí.");
  return card("04", "Páginas", "Las más vistas en el periodo", body);
}

function sourcesCard(rangeData) {
  const rows = (rangeData.sources || []).filter((source) => source.visits || source.conversions);
  const body = el("div");
  if (!rows.length) {
    body.append(empty("Sin fuentes todavía.", "Directo, Google, LinkedIn o Behance van a quedar registrados aquí."));
  } else {
    body.append(bars(rows.slice(0, 6).map((source) => ({
      label: source.label,
      value: source.visits,
      sub: source.conversions
        ? `${plural(source.conversions, "señal de interés", "señales de interés")}`
        : "sin señal de interés todavía",
    }))));
  }
  return card("05", "De dónde llegan", "Referencias de las visitas", body);
}

function clicksCard(rangeData) {
  const rows = (rangeData.events || []).filter((event) => event.count > 0 && !String(event.name || "").startsWith("eng-"));
  const body = el("div");
  if (!rows.length) {
    body.append(empty(
      "Todavía no hay clics.",
      "Cuando alguien baje el CV, toque contacto o abra una herramienta, el nombre del clic va a aparecer aquí."
    ));
  } else {
    body.append(bars(rows.slice(0, 8).map((event) => ({ label: event.label, value: event.count }))));
    if (rows.length > 8) {
      body.append(el("p", { class: "note" }, [`Y ${rows.length - 8} más, con menos repeticiones.`]));
    }
  }
  const tools = rangeData.tools || [];
  const active = tools.filter((tool) => tool.card_clicks || tool.pageviews);
  const note = el("p", { class: "note" });
  if (!active.length) {
    note.textContent = `Herramientas: 0 clics en tarjetas y ${plural(rangeData.tools_hub_views || 0, "visita", "visitas")} al hub.`;
  } else {
    note.textContent = "Herramientas con actividad: " + active
      .map((tool) => `${tool.label} (${nf.format(tool.card_clicks)} clics, ${nf.format(tool.pageviews)} visitas)`)
      .join(" · ");
  }
  body.append(note);
  return card("06", "Clics", "Acciones con nombre", body);
}

function projectsCard(rangeData) {
  const active = (rangeData.projects || []).filter((project) => project.opens || project.behance);
  const body = el("div");
  const categories = (rangeData.categories || []).filter((category) => category.opens || category.behance || category.category_clicks);
  if (categories.length) {
    body.append(el("div", { class: "chips" }, categories.map((category) => {
      const chip = el("p", { class: "chip" });
      chip.textContent = `${category.label} · ${plural(category.opens, "apertura", "aperturas")}`;
      return chip;
    })));
  }
  if (!active.length) {
    body.append(empty(
      "Nadie ha abierto un proyecto todavía.",
      "Cuando pase, aquí ves qué caso abrieron y si siguieron a Behance."
    ));
  } else {
    body.append(bars(active.slice(0, 8).map((project) => ({
      label: project.label,
      value: project.opens,
      sub: project.behance
        ? `${plural(project.behance, "siguió a Behance", "siguieron a Behance")}`
        : "nadie siguió a Behance",
    }))));
    const hidden = active.length - 8;
    const zeros = (rangeData.projects || []).length - active.length;
    if (hidden > 0) body.append(el("p", { class: "note" }, [`Y ${hidden} proyectos más con actividad.`]));
    if (zeros > 0) body.append(el("p", { class: "note" }, [`${zeros === 1 ? "El otro proyecto sigue" : `Los otros ${zeros} proyectos siguen`} en cero.`]));
  }
  return card("08", "Proyectos", "Aperturas en el sitio y clics a Behance", body);
}

function segment(fraction, kind) {
  const node = el("i", { class: kind });
  node.style.width = fraction * 100 + "%";
  return node;
}

function swatch(label, kind) {
  return el("span", {}, [el("b", { class: kind }), label]);
}

function geoCard(rangeData) {
  const groups = rangeData.geo_groups || { total: 0, mexico: 0, target: 0, other: 0, markets: [] };
  const total = groups.total || 0;
  const stack = el("div", { class: "stackbar", role: "img", "aria-label": "Reparto entre México, mercados objetivo y otros" });
  if (total) {
    if (groups.mexico) stack.append(segment(groups.mexico / total, "mx"));
    if (groups.target) stack.append(segment(groups.target / total, "target"));
    if (groups.other) stack.append(segment(groups.other / total, "other"));
  }
  const names = { US: "EE. UU.", CA: "Canadá", ES: "España" };
  const items = [
    { label: "México", value: groups.mexico || 0 },
    ...(groups.markets || []).map((market) => ({ label: names[market.code] || market.label, value: market.count || 0 })),
    { label: "Otros", value: groups.other || 0 },
  ];
  const body = el("div", {}, [
    stack,
    el("div", { class: "inline-legend" }, [swatch("México", "mx"), swatch("Objetivo", "target"), swatch("Otros", "other")]),
    bars(items.map((item) => ({
      label: item.label,
      value: item.value,
      hint: total ? `${nf.format(item.value)} · ${pctLabel((item.value / total) * 100)}` : nf.format(item.value),
    }))),
  ]);
  const regions = (rangeData.regions || []).filter((region) => region.count && region.label && region.label !== "Sin estado/región");
  if (regions.length) {
    body.append(el("p", { class: "note" }, [
      regions.slice(0, 3).map((region) => `${region.label}, ${region.country_label} · ${nf.format(region.count)}`).join(" · "),
    ]));
  }
  return card("12", "Dónde están", "México frente a EE. UU., Canadá y España", body);
}

function langCard(rangeData) {
  const lang = rangeData.language_usage || { en: 0, es: 0, toggle: 0 };
  const total = (lang.en || 0) + (lang.es || 0);
  const stack = el("div", { class: "stackbar", role: "img", "aria-label": "Visitas en inglés y en español" });
  if (total) {
    if (lang.en) stack.append(segment(lang.en / total, "mx"));
    if (lang.es) stack.append(segment(lang.es / total, "target"));
  }
  const toggles = lang.toggle || 0;
  const body = el("div", {}, [
    stack,
    el("div", { class: "split-nums" }, [
      el("p", { class: "bigstat" + ((lang.en || 0) > 0 ? " hot" : "") }, [el("b", {}, [nf.format(lang.en || 0)]), el("span", {}, ["Inglés"])]),
      el("p", { class: "bigstat" + ((lang.es || 0) > 0 ? " hot" : "") }, [el("b", {}, [nf.format(lang.es || 0)]), el("span", {}, ["Español"])]),
    ]),
    el("p", { class: "note" }, [toggles === 1 ? "1 cambio de idioma." : `${nf.format(toggles)} cambios de idioma.`]),
  ]);
  if ((lang.toggle_daily || []).some((value) => value > 0)) {
    const host = el("div", { class: "spark-host" });
    host._series = lang.toggle_daily;
    body.append(host);
  }
  return card("13", "Idioma del sitio", "Páginas vistas en inglés y en español", body);
}

function devicesCard(rangeData) {
  const sizes = (rangeData.sizes || []).filter((size) => size.label !== "Sin dato" || size.count);
  const body = el("div");
  if (!sizes.length) {
    body.append(empty("Sin dato de dispositivo.", "Celular, tableta o escritorio van a verse aquí."));
  } else {
    body.append(bars(sizes.map((size) => ({ label: size.label, value: size.count || 0 }))));
  }
  const browsers = (rangeData.browsers || []).filter((item) => item.count && item.label && item.label !== "Sin dato");
  const systems = (rangeData.systems || []).filter((item) => item.count && item.label && item.label !== "Sin dato");
  const bits = [];
  if (browsers.length) bits.push(browsers.map((item) => `${item.label} ${nf.format(item.count)}`).join(" · "));
  if (systems.length) bits.push(systems.map((item) => `${item.label} ${nf.format(item.count)}`).join(" · "));
  if (bits.length) body.append(el("p", { class: "note" }, [bits.join("  ·  ")]));
  return card("14", "Dispositivos", "Cómo abrieron el sitio", body);
}

function heatSummary(rangeData) {
  const hours = rangeData.hour_totals || [];
  const days = rangeData.weekday_totals || [];
  const maxHour = Math.max(0, ...hours);
  if (!maxHour) return "Todavía no hay visitas con hora registrada.";
  const hour = hours.indexOf(maxHour);
  const day = days.indexOf(Math.max(...days));
  const end = hour + 1;
  return `La hora con más visitas es ${hour}:00–${end}:00. El día con más visitas es el ${WEEKDAYS[day] || "día"}.`;
}

function heatCard(rangeData) {
  const grid = el("div", { class: "heat", role: "grid", "aria-label": "Visitas por día de la semana y hora" });
  const matrix = rangeData.weekday_hour || [];
  const max = Math.max(0, ...matrix.flat());
  const read = el("p", { class: "readout", "aria-live": "polite" }, [heatSummary(rangeData)]);
  const labels = (DATA.meta && DATA.meta.weekdays) || ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  grid.append(el("span", { class: "heat-h" }));
  for (let hour = 0; hour < 24; hour++) {
    const label = el("span", { class: "heat-h" });
    if (hour % 6 === 0) label.textContent = String(hour);
    grid.append(label);
  }
  matrix.forEach((row, day) => {
    grid.append(el("span", { class: "heat-d" }, [labels[day] || ""]));
    row.forEach((value, hour) => {
      const cell = el("span", {
        class: "heat-c" + (value ? " on" : ""),
        role: "gridcell",
        tabindex: value ? "0" : "-1",
      });
      cell.style.setProperty("--a", max ? String(value / max) : "0");
      const detail = value
        ? `${WEEKDAYS[day]} ${hour}:00 · ${plural(value, "visita", "visitas")}`
        : `${WEEKDAYS[day]} ${hour}:00 · sin visitas`;
      cell.setAttribute("aria-label", detail);
      const show = () => { read.textContent = detail; };
      cell.addEventListener("pointerdown", show);
      cell.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse") show();
      });
      cell.addEventListener("focus", show);
      grid.append(cell);
    });
  });
  const legend = el("div", { class: "legend" }, [
    "Menos",
    el("i"),
    max ? `Más · ${nf.format(max)}` : "Más",
  ]);
  const body = el("div", {}, [read, grid, legend]);
  return card("15", "Cuándo entran", "Día y hora, horario de la Ciudad de México", body);
}

function insightsCard(rangeData) {
  const lines = rangeData.insights || [];
  if (!lines.length) {
    return card("16", "Qué nos dicen los datos", "Lectura del periodo", empty("Todavía no hay una lectura.", "Va a aparecer en cuanto haya visitas."));
  }
  const list = el("ol", { class: "insights" });
  for (const line of lines) list.append(el("li", {}, [line]));
  return card("16", "Qué nos dicen los datos", "Lectura en palabras, no solo en barras", list);
}

function icon(paths) {
  const node = svg("svg", {
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.25",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    class: "ico",
  });
  node.innerHTML = paths;
  return node;
}

function engagementOf(rangeData) {
  const blank = { total: 0, buckets: [], pages: [] };
  const data = rangeData.engagement || {};
  return {
    time: data.time || blank,
    scroll: data.scroll || blank,
    exits: data.exits || [],
  };
}

function bucketBars(part) {
  return bars((part.buckets || []).map((bucket) => ({ label: bucket.label, value: bucket.count || 0 })));
}

function pageBits(pages) {
  const rows = (pages || []).filter((page) => page.total > 0).slice(0, 5);
  if (!rows.length) return null;
  const wrap = el("div");
  wrap.append(el("p", { class: "note" }, ["Por página, lo más común"]));
  for (const page of rows) {
    wrap.append(el("p", { class: "bar-sub" }, [
      `${page.label} · ${plural(page.total, "vez", "veces")}${page.top_label ? ` · ${page.top_label}` : ""}`,
    ]));
  }
  return wrap;
}

function timeCard(rangeData) {
  const part = engagementOf(rangeData).time;
  const body = el("div");
  if (!part.total) {
    body.append(empty(
      "Todavía no hay tiempos.",
      "Se anota una vez por visita, cuando la persona deja la página o cambia de pestaña. Solo cuenta el tiempo con la pestaña visible."
    ));
  } else {
    body.append(bucketBars(part));
    const bits = pageBits(part.pages);
    if (bits) body.append(bits);
  }
  return card("09", "Tiempo en la página", "Menos de 10 s, hasta más de 3 min", body);
}

function scrollCard(rangeData) {
  const part = engagementOf(rangeData).scroll;
  const body = el("div");
  if (!part.total) {
    body.append(empty(
      "Todavía no hay scroll.",
      "Guardamos lo más lejos que bajaron: 25, 50, 75 o 100%. Una sola vez por visita a la página."
    ));
  } else {
    body.append(bucketBars(part));
    const bits = pageBits(part.pages);
    if (bits) body.append(bits);
  }
  return card("10", "Qué tanto bajaron", "Profundidad máxima de la página", body);
}

function exitCard(rangeData) {
  const rows = engagementOf(rangeData).exits.filter((row) => row.count > 0);
  const body = el("div");
  if (!rows.length) {
    body.append(empty(
      "Todavía no hay salidas del sitio.",
      "Cuenta la última página antes de irse. Pasar de Inicio a Trabajo no cuenta: sigue dentro del portafolio."
    ));
  } else {
    body.append(bars(rows.slice(0, 6).map((row) => ({ label: row.label, value: row.count }))));
  }
  return card("11", "Dónde se fueron", "La página en la que terminó la visita", body);
}

function campaignsCard(rangeData) {
  const rows = (rangeData.campaigns || []).filter((campaign) => campaign.count);
  const body = el("div");
  if (!rows.length) {
    body.append(empty(
      "Todavía no hay ligas por empresa.",
      "Comparte una dirección como memopelayo.github.io/?utm_campaign=nombre-de-la-empresa. Cada empresa se junta en su propia barra."
    ));
  } else {
    body.append(bars(rows.slice(0, 8).map((campaign) => ({
      label: campaign.name || "sin nombre",
      value: campaign.count,
    }))));
    body.append(el("p", { class: "note" }, ["El nombre es el utm_campaign de la liga. Por ejemplo:"]));
    body.append(el("p", { class: "bar-sub" }, ["utm_campaign=empresa-x → empresa-x"]));
  }
  return card("07", "Campañas", "Ligas por empresa", body);
}

function gapsCard() {
  const list = el("ul", { class: "gaps" });
  list.append(el("li", {}, [
    icon('<path d="M2.75 13.25V6.2L8 3.25l5.25 2.95v7.05"/><path d="M6.5 13.25V10h3v3.25"/><path d="M6.2 7.2h.01M9.8 7.2h.01"/>'),
    el("div", {}, [
      el("p", { class: "gap-t" }, ["Identidad"]),
      el("p", { class: "gap-d" }, ["No sabemos qué empresa o persona está del otro lado. El tiempo, el scroll y la página de salida ya están arriba."]),
    ]),
  ]));
  return card("17", "Lo que aún no medimos", "Lo que GoatCounter no puede decir", list, "card-dash");
}

function footer() {
  return el("footer", { class: "foot" }, [
    el("p", {}, ["Fuente: GoatCounter · Horario de la Ciudad de México. Tus visitas a este tablero no se cuentan."]),
    el("a", { class: "foot-link", href: "/" }, ["Ir al portafolio"]),
  ]);
}

function banner(rangeData) {
  return el("div", { class: "banner" }, [
    el("p", {}, [
      `Aún hay pocos datos: ${plural(rangeData.totals.pageviews, "visita", "visitas")} en ${plural(rangeData.measured_days, "día", "días")} de medición. Las conclusiones pueden moverse pronto.`,
    ]),
  ]);
}

function renderMain() {
  const rangeData = current();
  const updated = $("updated");
  updated.textContent = DATA.meta && DATA.meta.generated_at_label
    ? `Actualizado el ${DATA.meta.generated_at_label}`
    : "";
  const main = $("main");
  const blocks = [];
  if (rangeData.small_sample) blocks.push(banner(rangeData));
  blocks.push(
    kpis(rangeData),
    el("div", { class: "pair" }, [funnelCard(rangeData), trendCard()]),
    signalsCard(rangeData),
    el("div", { class: "trio" }, [pagesCard(rangeData), sourcesCard(rangeData), clicksCard(rangeData)]),
    campaignsCard(rangeData),
    projectsCard(rangeData),
    el("div", { class: "pair" }, [timeCard(rangeData), scrollCard(rangeData)]),
    exitCard(rangeData),
    el("div", { class: "trio" }, [geoCard(rangeData), langCard(rangeData), devicesCard(rangeData)]),
    heatCard(rangeData),
    el("div", { class: "pair pair-even" }, [insightsCard(rangeData), gapsCard()]),
    footer()
  );
  main.replaceChildren(...blocks);
  drawAll(rangeData);
}

function drawSpark(host) {
  const values = host._series || [];
  const graphic = svg("svg", { viewBox: "0 0 100 32", preserveAspectRatio: "none", "aria-hidden": "true", class: "spark" });
  const max = Math.max(1, ...values, 0);
  const count = Math.max(values.length, 1);
  const coords = (values.length ? values : [0]).map((value, index) => {
    const x = count === 1 ? 50 : (index / (count - 1)) * 100;
    const y = 28 - (value / max) * 22;
    return `${index ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");
  const path = svg("path", { d: coords, class: values.some((value) => value > 0) ? "hot" : "flat" });
  graphic.append(path);
  host.replaceChildren(graphic);
}

function niceTicks(max) {
  if (max <= 1) return [0, 1];
  if (max <= 4) return [0, max];
  const step = Math.ceil(max / 3);
  const ticks = [0];
  for (let value = step; value < max; value += step) ticks.push(value);
  ticks.push(max);
  return ticks;
}

function xIndexes(count, xAt) {
  if (count <= 1) return [0];
  const minGap = 68;
  const chosen = [0];
  for (let i = 1; i < count - 1; i++) {
    const prev = chosen[chosen.length - 1];
    if (xAt(i) - xAt(prev) >= minGap && xAt(count - 1) - xAt(i) >= minGap) chosen.push(i);
  }
  chosen.push(count - 1);
  return chosen;
}

function drawPlot(host, rangeData) {
  const dates = rangeData.dates || [];
  const visits = rangeData.trend.pageviews || [];
  const events = rangeData.trend.events || [];
  const showEvents = events.some((value) => value > 0);
  const width = Math.max(260, host.clientWidth || 320);
  const height = 196;
  const max = Math.max(1, ...visits, ...(showEvents ? events : [0]));
  const padLeft = Math.max(28, nf.format(max).length * 7 + 12);
  const pad = { l: padLeft, r: 8, t: 14, b: 26 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const xAt = (index) => pad.l + (dates.length <= 1 ? innerW / 2 : (index / (dates.length - 1)) * innerW);
  const yAt = (value) => pad.t + innerH - (value / max) * innerH;
  const graphic = svg("svg", {
    viewBox: `0 0 ${width} ${height}`,
    width: String(width),
    height: String(height),
    role: "img",
    "aria-label": "Gráfica de visitas por día",
  });

  for (const tick of niceTicks(max)) {
    const y = yAt(tick);
    graphic.append(svg("line", { x1: pad.l, x2: width - pad.r, y1: y, y2: y, class: "gridline" }));
    const label = svg("text", { x: pad.l - 6, y: y + 3, "text-anchor": "end", class: "tick" });
    label.textContent = nf.format(tick);
    graphic.append(label);
  }

  const line = (values) => {
    if (!values.length) return "";
    return values.map((value, index) => `${index ? "L" : "M"}${xAt(index).toFixed(1)} ${yAt(value).toFixed(1)}`).join(" ");
  };
  if (visits.length) {
    const base = yAt(0);
    const area = `${line(visits)} L ${xAt(visits.length - 1).toFixed(1)} ${base.toFixed(1)} L ${xAt(0).toFixed(1)} ${base.toFixed(1)} Z`;
    graphic.append(svg("path", { d: area, class: "area" }));
    graphic.append(svg("path", { d: line(visits), class: "series" }));
  }
  if (showEvents) graphic.append(svg("path", { d: line(events), class: "series-ev" }));

  const nonzero = visits.reduce((count, value) => count + (value > 0 ? 1 : 0), 0);
  if (nonzero > 0 && nonzero <= 14) {
    visits.forEach((value, index) => {
      if (!value) return;
      graphic.append(svg("circle", { cx: xAt(index).toFixed(1), cy: yAt(value).toFixed(1), r: 3.25, class: "dot" }));
    });
  }

  xIndexes(dates.length, xAt).forEach((index) => {
    const anchor = index === 0 ? "start" : index === dates.length - 1 ? "end" : "middle";
    const label = svg("text", { x: xAt(index).toFixed(1), y: height - 7, "text-anchor": anchor, class: "tick" });
    label.textContent = dayLabel(dates[index]);
    graphic.append(label);
  });

  host.replaceChildren(graphic);
  const read = host.previousElementSibling;
  const describe = (index) => {
    let text = `${dayLabel(dates[index])} · ${plural(visits[index] || 0, "visita", "visitas")}`;
    if (showEvents) text += ` · ${plural(events[index] || 0, "clic", "clics")}`;
    return text;
  };
  if (!visits.some((value) => value > 0)) {
    if (read) read.textContent = "Sin visitas en estos días.";
  } else if (read) {
    let peak = 0;
    visits.forEach((value, index) => { if (value >= visits[peak]) peak = index; });
    read.textContent = describe(peak);
  }
  const pick = (clientX) => {
    const rect = graphic.getBoundingClientRect();
    if (!rect.width || !dates.length || !read) return;
    const ratio = (clientX - rect.left) / rect.width;
    const index = dates.length === 1 ? 0 : Math.max(0, Math.min(dates.length - 1, Math.round(ratio * (dates.length - 1))));
    read.textContent = describe(index);
  };
  graphic.addEventListener("pointerdown", (event) => pick(event.clientX));
  graphic.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || event.buttons) pick(event.clientX);
  });
}

function drawAll(rangeData) {
  document.querySelectorAll(".spark-host").forEach(drawSpark);
  const plot = document.querySelector(".plot");
  if (!plot) return;
  if (!plot.clientWidth) {
    requestAnimationFrame(() => drawPlot(plot, rangeData));
    return;
  }
  drawPlot(plot, rangeData);
}

function setRange(next) {
  if (!DATA || !DATA.ranges[next]) return;
  range = next;
  for (const key of RANGES) {
    const button = document.querySelector(`[data-range="${key}"]`);
    const selected = key === next;
    button.setAttribute("aria-selected", selected ? "true" : "false");
    button.tabIndex = selected ? 0 : -1;
  }
  renderMain();
}

function showApp() {
  $("gate").hidden = true;
  $("shell").hidden = false;
  setRange(range);
  $("main").focus({ preventScroll: true });
}

function persist(password, remember) {
  sessionStorage.setItem(SK, password);
  if (remember) localStorage.setItem(SK, password);
  else localStorage.removeItem(SK);
}

function clearPersist() {
  sessionStorage.removeItem(SK);
  localStorage.removeItem(SK);
}

function errorText(code) {
  if (code === "BAD_PASSWORD") return "Esa contraseña no abre los datos. Revisa mayúsculas e inténtalo otra vez.";
  if (code === "BAD_ENVELOPE" || code === "BAD_DATA") return "El archivo de datos no tiene la forma esperada.";
  return "No pude bajar el archivo cifrado. Revisa la conexión e inténtalo otra vez.";
}

async function unlock(password, remember, fromStore) {
  const button = $("enter");
  const error = $("err");
  error.textContent = "";
  button.disabled = true;
  button.textContent = "Abriendo…";
  $("gate").setAttribute("aria-busy", "true");
  await paint();
  try {
    if (!password) throw Object.assign(new Error("empty"), { code: "EMPTY" });
    const response = await fetch("data.enc.json", { cache: "no-store" });
    if (!response.ok) throw new DashboardCryptoError("NETWORK");
    let envelope;
    try {
      envelope = await response.json();
    } catch (e) {
      throw new DashboardCryptoError("BAD_ENVELOPE");
    }
    const text = await decryptString(password, envelope);
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new DashboardCryptoError("BAD_DATA");
    }
    if (!data || !data.meta || !data.ranges || !data.ranges["7d"] || !data.ranges["30d"] || !data.ranges["90d"]) {
      throw new DashboardCryptoError("BAD_DATA");
    }
    DATA = data;
    persist(password, remember);
    showApp();
  } catch (e) {
    const code = e && e.code === "EMPTY" ? "EMPTY" : (e && e.code) || "NETWORK";
    if (fromStore) {
      clearPersist();
      $("pw").value = "";
      $("remember").checked = false;
    }
    error.textContent = code === "EMPTY" ? "Escribe tu contraseña." : errorText(code);
    $("pw").setAttribute("aria-invalid", "true");
    if (!fromStore) $("pw").focus();
  } finally {
    button.disabled = false;
    button.textContent = "Entrar";
    $("gate").removeAttribute("aria-busy");
  }
}

function logout() {
  DATA = null;
  clearPersist();
  $("pw").value = "";
  $("remember").checked = false;
  $("err").textContent = "";
  $("pw").removeAttribute("aria-invalid");
  $("main").replaceChildren();
  $("shell").hidden = true;
  $("gate").hidden = false;
  $("pw").focus();
}

function bind() {
  $("form").addEventListener("submit", (event) => {
    event.preventDefault();
    unlock($("pw").value, $("remember").checked, false);
  });
  $("toggle-pw").addEventListener("click", () => {
    const input = $("pw");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    const button = $("toggle-pw");
    button.setAttribute("aria-pressed", show ? "true" : "false");
    button.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
    input.focus();
  });
  $("logout").addEventListener("click", logout);
  $("ranges").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-range]");
    if (button) setRange(button.getAttribute("data-range"));
  });
  $("ranges").addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = RANGES.indexOf(range);
    const next = event.key === "ArrowRight" ? (index + 1) % RANGES.length : (index + RANGES.length - 1) % RANGES.length;
    setRange(RANGES[next]);
    document.querySelector(`[data-range="${RANGES[next]}"]`).focus();
  });
  const desktop = matchMedia("(min-width: 880px)");
  desktop.addEventListener("change", () => { if (DATA) renderMain(); });
}

async function boot() {
  bind();
  if (!window.crypto || !crypto.subtle) {
    $("err").textContent = "Este navegador no puede descifrar los datos. Ábrelo con https en uno más reciente.";
    return;
  }
  let saved = "";
  try { saved = localStorage.getItem(SK) || sessionStorage.getItem(SK) || ""; } catch (e) { saved = ""; }
  if (!saved) {
    $("pw").focus();
    return;
  }
  try { $("remember").checked = !!localStorage.getItem(SK); } catch (e) {}
  $("pw").value = saved;
  await unlock(saved, $("remember").checked, true);
}

boot();

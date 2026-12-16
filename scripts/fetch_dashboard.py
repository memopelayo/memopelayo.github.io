#!/usr/bin/env python3
"""
GoatCounter -> dashboard JSON for memopelayo.github.io (portfolio).

Usage:
  python3 fetch.py [--out dashboard.json] [--site memopelayo] [--ranges 7,30,90]

Reads the API token ONLY from the environment variable GOATCOUNTER_API_TOKEN.
The token is never printed and never written to the output.
Standard library only; runs headless (daily routine).

Days/hours are in the site's GoatCounter time zone (America/Mexico_City).
"Last N days" includes today. Pageviews and events (clicks) are kept separate.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Mexico_City")
DATA_SINCE = "2026-12-15"
MIN_INTERVAL = 0.35
SMALL_SAMPLE = 30  # pageviews below this => "aún hay pocos datos"

PROJECTS = {
    "entering-mexico-one-region-at-a-time": ("Norvale Foods × Ashcombe Lane · Entering Mexico", "presentation"),
    "annual-report-2025": ("Fenwyck Trust · Annual Report 2025", "presentation"),
    "brand-proposal": ("Casa Ascua · Brand proposal", "presentation"),
    "the-dune-collection": ("Ardel Ceramics · The Dune Collection", "presentation"),
    "annual-program-2027": ("Museo Cerro Alto · Annual program 2027", "presentation"),
    "los-coleopteros-de-cholula": ("Los coleópteros de Cholula", "editorial"),
    "la-velocidad-de-la-pausa": ("La velocidad de la pausa", "editorial"),
    "dear-painter-paint-me": ("Dear painter, paint me", "editorial"),
    "finanzas-en-la-encrucijada": ("Finanzas en la encrucijada", "editorial"),
    "congreso-autoritarismo-local-y-elecciones": ("Congreso, autoritarismo local y elecciones", "editorial"),
    "grietas-en-la-pared": ("Grietas en la pared", "editorial"),
    "mexican-catorce-migrantes-mexicanos": ("Mexican. Catorce migrantes mexicanos", "editorial"),
    "curaduria-en-videodanza": ("Curaduría en Videodanza", "editorial"),
    "terrorismo-historia-y-tendencias-globales": ("Terrorismo: historia y tendencias globales", "editorial"),
    "el-viaje-del-ajolote-y-otros-cuentos": ("El viaje del ajolote y otros cuentos", "editorial"),
    "mi-encuentro-con-el-kaizen": ("Mi encuentro con el Kaizen", "editorial"),
    "ver-para-creer": ("¡Ver para creer!", "editorial"),
    "puebla-una-ciudad-noble-y-leal": ("Puebla: una ciudad noble y leal", "editorial"),
    "tensiones-antropologicas": ("Tensiones antropológicas", "editorial"),
    "propiedad-y-uso": ("Propiedad y uso", "editorial"),
    "manifiestos-visiones-de-la-arquitectura": ("Manifiestos, visiones de la arquitectura", "editorial"),
    "social-media-work": ("Social media work", "social"),
}
CATEGORY_EVENTS = {
    "project-presentation-design": "presentation",
    "project-editorial-design": "editorial",
    "project-social-media": "social",
}
CATEGORY_LABELS = {"presentation": "Presentaciones", "editorial": "Editorial", "social": "Redes sociales"}

TOOLS = {
    "deck-doctor": "Deck Doctor",
    "scope": "Scope Scout",
    "palette": "Hue Hunter",
    "type": "Glyph Mate",
    "contrast": "Lumen Judge",
}
TOOL_PAGES = {
    "tools-deck-doctor.html": "deck-doctor",
    "tools-scope.html": "scope",
    "tools-palette.html": "palette",
    "tools-type.html": "type",
    "tools-contrast.html": "contrast",
}

EVENT_LABELS = {
    "lang-toggle": "Cambio de idioma",
    "download-cv": "Descarga del CV",
    "cta-contact": "Botón de contacto",
    "cta-see-work": "Ver trabajo (See work)",
    "cta-home": "Ir al inicio",
    "ext-linkedin": "Enlace a LinkedIn",
    "ext-behance": "Enlace a Behance",
    "ext-pexels": "Crédito de foto en Pexels",
    "project-presentation-design": "Categoría · Presentaciones",
    "project-editorial-design": "Categoría · Editorial",
    "project-social-media": "Categoría · Redes sociales",
}
LEAD_EVENTS = ["download-cv", "cta-contact", "ext-linkedin"]
CONVERSION_PREFIXES = ("cta-contact", "download-cv", "ext-linkedin", "ext-behance")

SIZE_LABELS = {"phone": "Celular", "tablet": "Tableta", "desktop": "Escritorio",
               "desktophd": "Escritorio grande", "unknown": "Sin dato"}
COUNTRY_ES = {
    "MX": "México", "US": "Estados Unidos", "CA": "Canadá", "ES": "España",
    "AR": "Argentina", "CO": "Colombia", "CL": "Chile", "PE": "Perú", "BR": "Brasil",
    "GB": "Reino Unido", "DE": "Alemania", "FR": "Francia", "IT": "Italia",
    "NL": "Países Bajos", "PT": "Portugal", "JP": "Japón", "CN": "China", "IN": "India",
    "KR": "Corea del Sur", "AU": "Australia", "GT": "Guatemala", "CR": "Costa Rica",
    "EC": "Ecuador", "UY": "Uruguay", "CH": "Suiza", "SE": "Suecia", "IE": "Irlanda", "BE": "Bélgica",
}
TARGET_MARKETS = [("US", "Estados Unidos"), ("CA", "Canadá"), ("ES", "España")]
WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]


def pretty_slug(s):
    return s.replace("-", " ").replace("_", " ").strip().capitalize()


ENG_RE = re.compile(r"^eng-(time|scroll|exit)(?:-([a-z0-9]+))?:(/.*)$")
TIME_BUCKETS = (
    ("lt10", "Menos de 10 s"),
    ("s10", "10–30 s"),
    ("s30", "30–60 s"),
    ("m1", "1–3 min"),
    ("m3", "Más de 3 min"),
)
SCROLL_BUCKETS = (
    ("lt25", "Menos de 25%"),
    ("p25", "25%"),
    ("p50", "50%"),
    ("p75", "75%"),
    ("p100", "100%"),
)


def parse_engagement(name):
    m = ENG_RE.match(name or "")
    if not m:
        return None
    return {"kind": m.group(1), "bucket": m.group(2), "path": m.group(3)}


def _pack_buckets(pages, buckets):
    totals = {key: 0 for key, _lab in buckets}
    rows = []
    for path, counts in pages.items():
        page_total = sum(counts.values())
        if not page_total:
            continue
        for key, _lab in buckets:
            totals[key] += counts.get(key, 0)
        top = max(buckets, key=lambda b: (counts.get(b[0], 0), buckets.index(b)))
        rows.append({
            "path": path,
            "label": page_label(path),
            "total": page_total,
            "top_bucket": top[0],
            "top_label": top[1],
        })
    rows.sort(key=lambda r: (-r["total"], r["label"]))
    return {
        "total": sum(totals.values()),
        "buckets": [{"key": key, "label": lab, "count": totals[key]} for key, lab in buckets],
        "pages": rows[:8],
    }


def summarize_engagement(raw):
    time_pages, scroll_pages, exits = {}, {}, {}
    for event in raw:
        parsed = parse_engagement(event.get("name"))
        if not parsed:
            continue
        count = event.get("count", 0) or 0
        if parsed["kind"] == "exit":
            exits[parsed["path"]] = exits.get(parsed["path"], 0) + count
            continue
        if not parsed["bucket"]:
            continue
        target = time_pages if parsed["kind"] == "time" else scroll_pages
        bucket_counts = target.setdefault(parsed["path"], {})
        bucket_counts[parsed["bucket"]] = bucket_counts.get(parsed["bucket"], 0) + count
    exit_rows = [{"path": path, "label": page_label(path), "count": count} for path, count in exits.items() if count]
    exit_rows.sort(key=lambda row: (-row["count"], row["label"]))
    return {
        "time": _pack_buckets(time_pages, TIME_BUCKETS),
        "scroll": _pack_buckets(scroll_pages, SCROLL_BUCKETS),
        "exits": exit_rows[:8],
    }


def event_label(name):
    if name in EVENT_LABELS:
        return EVENT_LABELS[name]
    if name.startswith("ext-behance-"):
        slug = name[len("ext-behance-"):]
        return "Behance · " + PROJECTS.get(slug, (pretty_slug(slug), ""))[0]
    if name.startswith("tool-"):
        slug = name[len("tool-"):]
        return "Herramienta · " + TOOLS.get(slug, pretty_slug(slug))
    if name.startswith("project-"):
        slug = name[len("project-"):]
        return "Proyecto · " + PROJECTS.get(slug, (pretty_slug(slug), ""))[0]
    if name.startswith("ext-"):
        return "Enlace externo · " + pretty_slug(name[len("ext-"):])
    return name


def norm_path(p):
    p = (p or "/").strip()
    if not p.startswith("/"):
        p = "/" + p
    return p


def page_label(path):
    p = norm_path(path)
    es = p.startswith("/es/") or p == "/es"
    base = p[3:] if es else p
    lang = "ES" if es else "EN"
    base = base.strip("/")
    names = {"": "Inicio", "index.html": "Inicio", "work.html": "Trabajo (Work)", "tools.html": "Herramientas"}
    if base in names:
        return f"{names[base]} ({lang})"
    if base in TOOL_PAGES:
        return f"{TOOLS[TOOL_PAGES[base]]} ({lang})"
    if base.startswith("404"):
        return f"Página 404 ({lang})"
    return f"{p}"


def is_es_path(path):
    p = norm_path(path)
    return p == "/es" or p.startswith("/es/")


def ref_label(name):
    n = (name or "").strip()
    if not n:
        return "Directo / sin referencia"
    low = n.lower()
    if "whatsapp" in low or low in ("wa.me",):
        return "WhatsApp"
    if "behance" in low:
        return "Behance"
    if "linkedin" in low or low == "lnkd.in":
        return "LinkedIn"
    if low == "google" or low.startswith("google.") or ".google." in low:
        return "Google"
    if "instagram" in low:
        return "Instagram"
    if "facebook" in low or low in ("fb.me",):
        return "Facebook"
    if "bing" in low:
        return "Bing"
    if "github" in low:
        return "GitHub"
    return n


class GC:
    def __init__(self, site, token):
        self.base = f"https://{site}.goatcounter.com/api/v0"
        self.token = token
        self.last = 0.0
        self.calls = 0

    def get(self, path, params=None):
        url = self.base + path
        if params:
            url += "?" + urllib.parse.urlencode(params, doseq=True)
        for attempt in range(5):
            wait = MIN_INTERVAL - (time.monotonic() - self.last)
            if wait > 0:
                time.sleep(wait)
            req = urllib.request.Request(url, headers={
                "Authorization": "Bearer " + self.token,
                "Content-Type": "application/json",
                "User-Agent": "memopelayo-dashboard/1.0",
            })
            self.last = time.monotonic()
            self.calls += 1
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    return json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                body = e.read().decode("utf-8", "replace")
                try:
                    msg = json.loads(body).get("error") or body[:200]
                except Exception:
                    m = re.search(r"<p>(.*?)</p>", body, re.S)
                    msg = m.group(1).strip() if m else body[:200]
                if e.code in (429,) or e.code >= 500:
                    if attempt < 4:
                        time.sleep(2 + attempt * 2)
                        continue
                raise RuntimeError(f"HTTP {e.code} on {path}: {msg}")
            except urllib.error.URLError as e:
                if attempt < 3:
                    time.sleep(2)
                    continue
                raise RuntimeError(f"Network error on {path}: {e.reason}")
        raise RuntimeError(f"Gave up on {path}")

    def paged(self, path, params, key, page_size=100, max_items=2000):
        out, offset = [], 0
        while True:
            d = self.get(path, dict(params, limit=page_size, offset=offset))
            items = d.get(key) or []
            out.extend(items)
            if not d.get("more") or not items or len(out) >= max_items:
                break
            offset += len(items)
        return out

    def hits(self, params, page_size=100):
        out, exclude = [], []
        while True:
            p = dict(params, limit=page_size)
            if exclude:
                p["exclude_paths"] = exclude
            d = self.get("/stats/hits", p)
            items = d.get("hits") or []
            out.extend(items)
            if not d.get("more") or not items or len(out) >= 3000:
                break
            exclude.extend(h["path_id"] for h in items)
        return out


def utc_param(t):
    return t.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:00:00Z")


def pct(a, b):
    return round(100.0 * a / b, 1) if b else None


def fmt_day(iso):
    d = dt.date.fromisoformat(iso)
    return f"{d.day} {MONTHS[d.month - 1]}"


def build_range(gc, days, now_local):
    today = now_local.date()
    start_date = today - dt.timedelta(days=days - 1)
    start_local = dt.datetime.combine(start_date, dt.time(0), TZ)
    end_local = now_local.replace(minute=0, second=0, microsecond=0)
    rng = {"start": utc_param(start_local), "end": utc_param(end_local)}
    dates = []
    d = start_date
    while d <= today:
        dates.append(d.isoformat())
        d += dt.timedelta(days=1)
    since = max(start_date, dt.date.fromisoformat(DATA_SINCE))

    total = gc.get("/stats/total", rng)
    hits = gc.hits(rng)

    pages, events = [], []
    pv_by_day = {x: 0 for x in dates}
    ev_by_day = {x: 0 for x in dates}
    heat = [[0] * 24 for _ in range(7)]  # pageviews, weekday x hour (local)
    lead_daily = {k: {x: 0 for x in dates} for k in LEAD_EVENTS}
    lang_toggle_daily = {x: 0 for x in dates}

    for h in hits:
        is_ev = bool(h.get("event"))
        stats = h.get("stats") or []
        for s in stats:
            day = s["day"]
            if day not in pv_by_day:
                continue
            if is_ev:
                if not str(h.get("path") or "").startswith("eng-"):
                    ev_by_day[day] += s.get("daily", 0)
                if h["path"] in lead_daily:
                    lead_daily[h["path"]][day] += s.get("daily", 0)
                if h["path"] == "lang-toggle":
                    lang_toggle_daily[day] += s.get("daily", 0)
            else:
                pv_by_day[day] += s.get("daily", 0)
                wd = dt.date.fromisoformat(day).weekday()
                for i, v in enumerate(s.get("hourly") or []):
                    heat[wd][i] += v
        if is_ev:
            events.append({"name": h["path"], "label": event_label(h["path"]),
                           "count": h.get("count", 0), "path_id": h["path_id"]})
        else:
            pages.append({"path": norm_path(h["path"]), "label": page_label(h["path"]),
                          "title": h.get("title") or "", "count": h.get("count", 0),
                          "lang": "es" if is_es_path(h["path"]) else "en"})
    pages.sort(key=lambda x: -x["count"])
    events.sort(key=lambda x: -x["count"])
    engagement_raw = [e for e in events if str(e["name"]).startswith("eng-")]
    events = [e for e in events if not str(e["name"]).startswith("eng-")]
    engagement = summarize_engagement(engagement_raw)
    ev = {e["name"]: e["count"] for e in events}
    pg = {p["path"]: p["count"] for p in pages}

    def evc(name):
        return ev.get(name, 0)

    # ---- referrers per path (to split pageviews vs events, and conversions by source)
    def refs_for(path_id):
        rows = gc.paged(f"/stats/hits/{path_id}", rng, "refs")
        return [((r.get("name") or ""), r.get("count", 0), r.get("ref_scheme", "")) for r in rows]

    src_visits, src_conv, src_scheme = {}, {}, {}
    for p in pages:
        pid = next(h["path_id"] for h in hits if not h.get("event") and norm_path(h["path"]) == p["path"])
        for name, c, scheme in refs_for(pid):
            lab = ref_label(name)
            src_visits[lab] = src_visits.get(lab, 0) + c
            src_scheme[lab] = scheme
    conv_events = [e for e in events if e["name"].startswith(CONVERSION_PREFIXES)]
    for e in conv_events:
        for name, c, scheme in refs_for(e["path_id"]):
            lab = ref_label(name)
            src_conv[lab] = src_conv.get(lab, 0) + c
    sources = []
    for lab in set(src_visits) | set(src_conv):
        v, c = src_visits.get(lab, 0), src_conv.get(lab, 0)
        sources.append({"label": lab, "visits": v, "conversions": c, "conv_rate": pct(c, v)})
    sources.sort(key=lambda x: (-x["visits"], -x["conversions"], x["label"]))

    campaigns = []
    for r in gc.paged("/stats/campaigns", rng, "stats"):
        if r.get("count"):
            campaigns.append({"name": r.get("name", ""), "count": r.get("count", 0)})
    campaigns.sort(key=lambda c: (-c["count"], c.get("name") or ""))

    def simple(page, keep_zero=False):
        out = []
        for r in gc.paged(f"/stats/{page}", rng, "stats"):
            if not keep_zero and not r.get("count"):
                continue
            out.append({"id": r.get("id", ""), "name": r.get("name", ""), "count": r.get("count", 0)})
        return out

    countries = simple("locations")
    for c in countries:
        c["label"] = COUNTRY_ES.get(c["id"], c["name"] or c["id"] or "Sin dato")
    regions = []
    for c in countries:
        if not c["id"]:
            continue
        for r in gc.paged(f"/stats/locations/{urllib.parse.quote(c['id'])}", rng, "stats"):
            nm = (r.get("name") or "").strip()
            regions.append({"country": c["id"], "country_label": c["label"],
                            "label": nm if nm else "Sin estado/región", "count": r.get("count", 0)})
    regions.sort(key=lambda x: -x["count"])
    loc_total = sum(c["count"] for c in countries)
    by_code = {c["id"]: c["count"] for c in countries}
    markets = [{"code": code, "label": lab, "count": by_code.get(code, 0), "share": pct(by_code.get(code, 0), loc_total)}
               for code, lab in TARGET_MARKETS]
    target_sum = sum(m["count"] for m in markets)
    geo_groups = {
        "total": loc_total,
        "target": target_sum,
        "mexico": by_code.get("MX", 0),
        "other": loc_total - target_sum - by_code.get("MX", 0),
        "markets": markets,
    }

    browsers = simple("browsers")
    systems = simple("systems")
    sizes = simple("sizes", keep_zero=True)
    for s in sizes:
        s["label"] = SIZE_LABELS.get(s["id"], s["id"])
    languages = simple("languages")
    for l in languages:
        l["label"] = "Sin dato" if l["name"] in ("(unknown)", "") else l["name"]

    all_total = total.get("total", 0)
    ev_total = total.get("total_events", 0)
    pv_total = all_total - ev_total
    click_total = sum(e["count"] for e in events)

    # ---- funnel
    see_work = evc("cta-see-work")
    work_views = pg.get("/work.html", 0) + pg.get("/es/work.html", 0)
    project_opens = sum(c for n, c in ev.items() if n.startswith("project-") and n not in CATEGORY_EVENTS)
    behance_clicks = sum(c for n, c in ev.items() if n.startswith("ext-behance"))
    contact = evc("cta-contact")
    cv = evc("download-cv")
    linkedin = evc("ext-linkedin")
    leads = contact + cv + linkedin + behance_clicks
    funnel = [
        {"key": "visits", "label": "Visitas a páginas", "count": pv_total, "rate_prev": None, "rate_visits": pct(pv_total, pv_total)},
        {"key": "work", "label": "Llegó a Trabajo (página Work)", "count": work_views, "rate_prev": pct(work_views, pv_total), "rate_visits": pct(work_views, pv_total)},
        {"key": "project", "label": "Abrió un proyecto", "count": project_opens, "rate_prev": pct(project_opens, work_views), "rate_visits": pct(project_opens, pv_total)},
        {"key": "lead", "label": "Acción de interés (contacto, CV, LinkedIn o Behance)", "count": leads, "rate_prev": pct(leads, project_opens), "rate_visits": pct(leads, pv_total)},
    ]
    funnel_detail = {
        "see_work_clicks": see_work,
        "contact": contact, "cv": cv, "linkedin": linkedin, "behance": behance_clicks,
    }

    signals = []
    for key, lab in [("download-cv", "Descargas del CV"), ("cta-contact", "Clics en contacto"), ("ext-linkedin", "Clics a LinkedIn")]:
        signals.append({"key": key, "label": lab, "count": evc(key),
                        "rate": pct(evc(key), pv_total),
                        "daily": [lead_daily[key][x] for x in dates]})

    # ---- projects
    projects = []
    for slug, (lab, cat) in PROJECTS.items():
        o = evc("project-" + slug)
        b = evc("ext-behance-" + slug)
        projects.append({"slug": slug, "label": lab, "category": cat, "opens": o, "behance": b,
                         "behance_rate": pct(b, o)})
    projects.sort(key=lambda x: (-x["opens"], -x["behance"], x["label"]))

    categories = []
    for cat, lab in CATEGORY_LABELS.items():
        cat_click = sum(evc(n) for n, c in CATEGORY_EVENTS.items() if c == cat)
        opens = sum(p["opens"] for p in projects if p["category"] == cat)
        beh = sum(p["behance"] for p in projects if p["category"] == cat)
        categories.append({"key": cat, "label": lab, "category_clicks": cat_click, "opens": opens, "behance": beh})

    tools = []
    for slug, lab in TOOLS.items():
        views = sum(c for pth, c in pg.items() if pth.strip("/").replace("es/", "", 1) == f"tools-{slug}.html")
        tools.append({"slug": slug, "label": lab, "card_clicks": evc("tool-" + slug), "pageviews": views})
    tools.sort(key=lambda x: (-(x["card_clicks"] + x["pageviews"]), x["label"]))
    tools_hub_views = pg.get("/tools.html", 0) + pg.get("/es/tools.html", 0)

    es_views = sum(p["count"] for p in pages if p["lang"] == "es")
    en_views = sum(p["count"] for p in pages if p["lang"] == "en")
    language_usage = {"en": en_views, "es": es_views, "toggle": evc("lang-toggle"),
                      "toggle_daily": [lang_toggle_daily[x] for x in dates],
                      "es_share": pct(es_views, en_views + es_views)}

    # ---- weekday / hour
    wd_totals = [sum(row) for row in heat]
    hr_totals = [sum(heat[w][h] for w in range(7)) for h in range(24)]

    # ---- insights (plain Spanish, computed)
    insights = []
    measured_days = (today - since).days + 1
    if pv_total == 0:
        insights.append("Todavía no hay visitas registradas en este periodo.")
    else:
        if pv_total < SMALL_SAMPLE:
            insights.append(f"Aún hay pocos datos: {pv_total} visita{'s' if pv_total != 1 else ''} a páginas en {measured_days} día{'s' if measured_days != 1 else ''} de medición. Las conclusiones pueden cambiar pronto.")
        best = max(dates, key=lambda x: pv_by_day[x])
        if pv_by_day[best]:
            insights.append(f"El día con más visitas fue el {fmt_day(best)}, con {pv_by_day[best]}.")
        if pages:
            insights.append(f"La página más vista es {pages[0]['label']}, con {pages[0]['count']} visita{'s' if pages[0]['count'] != 1 else ''}.")
        if leads:
            parts = [f"{n} {lab}" for n, lab in [(cv, 'descarga del CV' if cv == 1 else 'descargas del CV'), (contact, 'clic en contacto' if contact == 1 else 'clics en contacto'), (linkedin, 'clic a LinkedIn' if linkedin == 1 else 'clics a LinkedIn'), (behance_clicks, 'clic a Behance' if behance_clicks == 1 else 'clics a Behance')] if n]
            insights.append("Señales de interés: " + ", ".join(parts) + ".")
        else:
            insights.append("Todavía no hay descargas del CV ni clics en contacto, LinkedIn o Behance.")
        top_proj = [p for p in projects if p["opens"] > 0]
        if top_proj:
            insights.append(f"El proyecto más abierto es {top_proj[0]['label']}, con {top_proj[0]['opens']}.")
        if sources:
            insights.append(f"La principal fuente de visitas es {sources[0]['label']}, con {sources[0]['visits']}.")
        if loc_total:
            top_c = max(countries, key=lambda c: c["count"])
            insights.append(f"El país con más visitas es {top_c['label']}, con {top_c['count']} de {loc_total}.")
        if en_views + es_views:
            insights.append(f"Por idioma: {en_views} {'visita' if en_views == 1 else 'visitas'} en inglés y {es_views} en español.")
        if sum(hr_totals):
            hmax = max(range(24), key=lambda h: hr_totals[h])
            wmax = max(range(7), key=lambda w: wd_totals[w])
            insights.append(f"La hora con más visitas es de {hmax}:00 a {hmax + 1}:00 (hora CDMX) y el día de la semana con más visitas es {['lunes','martes','miércoles','jueves','viernes','sábado','domingo'][wmax]}.")
        if engagement["time"]["total"]:
            top_time = max(engagement["time"]["buckets"], key=lambda b: b["count"])
            if top_time["count"]:
                insights.append(f"El tiempo visible más común es {top_time['label'].lower()}, con {top_time['count']} {'visita' if top_time['count'] == 1 else 'visitas'}.")
        if engagement["scroll"]["total"]:
            deep = sum(b["count"] for b in engagement["scroll"]["buckets"] if b["key"] in ("p75", "p100"))
            if deep:
                insights.append(f"{deep} {'visita llegó' if deep == 1 else 'visitas llegaron'} al 75% o más de la página.")
            else:
                insights.append("Nadie llegó al 75% de la página.")
        if engagement["exits"]:
            top_exit = engagement["exits"][0]
            insights.append(f"La página donde más se van del sitio es {top_exit['label']}, con {top_exit['count']}.")
        if campaigns:
            insights.append(f"La liga de empresa con más visitas es {campaigns[0]['name'] or 'sin nombre'}, con {campaigns[0]['count']}.")

    return {
        "days": days,
        "start_date": start_date.isoformat(),
        "end_date": today.isoformat(),
        "measured_days": measured_days,
        "small_sample": pv_total < SMALL_SAMPLE,
        "dates": dates,
        "totals": {"pageviews": pv_total, "events": click_total, "all": all_total,
                   "pages_count": len(pages)},
        "trend": {"pageviews": [pv_by_day[x] for x in dates], "events": [ev_by_day[x] for x in dates]},
        "pages": [{k: v for k, v in p.items()} for p in pages],
        "events": [{"name": e["name"], "label": e["label"], "count": e["count"]} for e in events],
        "engagement": engagement,
        "funnel": funnel,
        "funnel_detail": funnel_detail,
        "signals": signals,
        "projects": projects,
        "categories": categories,
        "tools": tools,
        "tools_hub_views": tools_hub_views,
        "sources": sources,
        "campaigns": campaigns,
        "countries": [{"id": c["id"], "label": c["label"], "count": c["count"]} for c in countries],
        "regions": regions,
        "geo_groups": geo_groups,
        "language_usage": language_usage,
        "browsers": [{"label": b["name"] or b["id"], "count": b["count"]} for b in browsers],
        "systems": [{"label": s["name"] or s["id"], "count": s["count"]} for s in systems],
        "sizes": [{"label": s["label"], "count": s["count"]} for s in sizes],
        "languages": [{"label": l["label"], "count": l["count"]} for l in languages],
        "weekday_hour": heat,
        "weekday_totals": wd_totals,
        "hour_totals": hr_totals,
        "insights": insights,
    }


def main():
    ap = argparse.ArgumentParser()
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--out", default=os.path.join(here, "dashboard.json"))
    ap.add_argument("--site", default="memopelayo")
    ap.add_argument("--ranges", default="7,30,90")
    a = ap.parse_args()

    token = os.environ.get("GOATCOUNTER_API_TOKEN", "").strip()
    if not token:
        print("ERROR: GOATCOUNTER_API_TOKEN is not set", file=sys.stderr)
        return 2
    gc = GC(a.site, token)
    try:
        gc.get("/me")
    except RuntimeError as e:
        print(f"ERROR: auth check failed: {e}", file=sys.stderr)
        return 3

    now_local = dt.datetime.now(TZ)
    data = {
        "meta": {
            "site": "memopelayo.github.io",
            "source": "GoatCounter",
            "timezone": "America/Mexico_City",
            "data_since": DATA_SINCE,
            "generated_at": now_local.isoformat(timespec="seconds"),
            "generated_at_label": f"{now_local.day} {MONTHS[now_local.month - 1]} {now_local.year}, {now_local.strftime('%H:%M')} h (CDMX)",
            "weekdays": WEEKDAYS,
        },
        "ranges": {},
    }
    try:
        for n in [int(x) for x in a.ranges.split(",") if x.strip()]:
            data["ranges"][f"{n}d"] = build_range(gc, n, now_local)
    except RuntimeError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 4

    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    if token in blob:
        print("ERROR: refusing to write output containing the token", file=sys.stderr)
        return 5
    tmp = a.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(blob)
    os.replace(tmp, a.out)
    size = os.path.getsize(a.out)
    summ = {k: v["totals"] for k, v in data["ranges"].items()}
    print(f"OK wrote {a.out} ({size} bytes, {gc.calls} API calls) totals={json.dumps(summ)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

(() => {
  "use strict";

  const CAB = "Cabecera municipal";
  const ROUTES_URL = "https://casilla2027.apps.grok.bot/api/routes";
  const state = {
    routes: [],
    sections: [],
    bySec: new Map(),
    juntas: [],
    scope: "cabecera",
    junta: "",
    section: "",
    date: "",
    selectedId: null,
    selectedSec: null,
    map: null,
    polygons: null,
    chipLayer: null,
    routeLayer: null,
    casillaLayer: null,
    ready: false,
  };

  const $ = (id) => document.getElementById(id);

  function sectionsOf(route) {
    if (Array.isArray(route.sections) && route.sections.length) return route.sections.map(String);
    return [String(route.section)];
  }

  function juntasOf(route) {
    if (Array.isArray(route.juntas) && route.juntas.length) return route.juntas.map(String);
    return route.zona ? [route.zona] : [];
  }

  function joinEs(items) {
    if (items.length <= 1) return items[0] || "";
    return items.slice(0, -1).join(", ") + " y " + items[items.length - 1];
  }

  function routeTitle(route) {
    return route.name || ("Sección " + sectionsOf(route)[0]);
  }

  function formatDate(value) {
    const [y, m, d] = value.split("-");
    return d + "/" + m + "/" + y;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[ch]));
  }

  function visibleSections() {
    return state.sections.filter((section) => {
      if (state.section && String(section.sec) !== state.section) return false;
      if (state.scope === "cabecera") return section.zona === CAB;
      if (state.junta) return section.zona === state.junta;
      return section.zona !== CAB;
    });
  }

  function routeMatches(route) {
    if (state.date && route.date !== state.date) return false;
    const secs = sectionsOf(route);
    if (state.section && !secs.includes(state.section)) return false;
    const zones = new Set(juntasOf(route));
    secs.forEach((sec) => {
      const found = state.bySec.get(sec);
      if (found) zones.add(found.zona);
    });
    if (state.scope === "cabecera") return zones.has(CAB) || secs.some((sec) => state.bySec.get(sec)?.zona === CAB);
    if (state.junta) return zones.has(state.junta) || secs.some((sec) => state.bySec.get(sec)?.zona === state.junta);
    return [...zones].some((zone) => zone !== CAB) || secs.some((sec) => state.bySec.get(sec)?.zona !== CAB);
  }

  function filteredRoutes() {
    return state.routes.filter(routeMatches);
  }

  function headingFor(route) {
    if (!route) {
      const zone = state.scope === "cabecera" ? CAB : (state.junta || "Juntas auxiliares");
      const sec = state.section ? " · Sección " + state.section : "";
      return { title: "San Martín Texmelucan, " + zone + sec, note: "Un recorrido puede cruzar varias secciones. En ese caso aparece en cada sección que toca." };
    }
    const secs = sectionsOf(route);
    if (secs.length > 1) {
      return {
        title: "Secciones " + joinEs(secs),
        note: "Este recorrido cruza varias secciones.",
      };
    }
    const zone = state.bySec.get(secs[0])?.zona || juntasOf(route)[0] || route.zona;
    return {
      title: "San Martín Texmelucan, " + zone + " · Sección " + secs[0],
      note: "Un recorrido puede cruzar varias secciones. En ese caso aparece en cada sección que toca.",
    };
  }

  function renderHeading() {
    const route = state.routes.find((item) => item.id === state.selectedId);
    const heading = headingFor(route || null);
    $("route-title").textContent = heading.title;
    $("route-note").textContent = heading.note;
  }

  function ringCenter(feature) {
    const geom = feature.geometry;
    const ring = geom.type === "Polygon" ? geom.coordinates[0] : geom.coordinates[0][0];
    let lat = 0;
    let lng = 0;
    ring.forEach(([x, y]) => { lng += x; lat += y; });
    return [lat / ring.length, lng / ring.length];
  }

  function sectionStyle(sec) {
    const on = String(sec) === String(state.selectedSec);
    return {
      color: on ? "#161618" : "#8A4E1D",
      weight: on ? 2.6 : 1.7,
      fillColor: "#EE7B22",
      fillOpacity: on ? 0.28 : 0.16,
    };
  }

  function samePoint(a, b) {
    return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  }

  function addDirectionMarks(route, group) {
    const pts = route.nodes;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const pa = state.map.latLngToContainerPoint(a);
      const pb = state.map.latLngToContainerPoint(b);
      const angle = Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI;
      group.addLayer(L.marker(mid, {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "route-dir",
          html: '<span style="transform:rotate(' + angle + 'deg)"></span>',
          iconSize: [10, 10],
          iconAnchor: [5, 5],
        }),
      }));
    }
  }

  function endAngle(route) {
    const end = route.nodes[route.nodes.length - 1];
    const prev = route.nodes[route.nodes.length - 2];
    const pPrev = state.map.latLngToContainerPoint(prev);
    const pEnd = state.map.latLngToContainerPoint(end);
    return Math.atan2(pEnd.y - pPrev.y, pEnd.x - pPrev.x) * 180 / Math.PI;
  }

  function drawCasillas(routes) {
    state.casillaLayer.clearLayers();
    const seen = new Set();
    const near = (cas, nodes) => {
      for (let i = 0; i < nodes.length - 1; i += 1) {
        const a = nodes[i];
        const b = nodes[i + 1];
        const dx = b[1] - a[1];
        const dy = b[0] - a[0];
        const len = dx * dx + dy * dy || 1;
        let t = ((cas.lon - a[1]) * dx + (cas.lat - a[0]) * dy) / len;
        t = Math.max(0, Math.min(1, t));
        const plat = a[0] + dy * t;
        const plng = a[1] + dx * t;
        const dlat = cas.lat - plat;
        const dlng = (cas.lon - plng) * Math.cos(cas.lat * Math.PI / 180);
        if (Math.hypot(dlat, dlng) < 0.0035) return true;
      }
      return false;
    };
    for (const route of routes) {
      const touched = new Set(sectionsOf(route));
      for (const section of state.sections) {
        for (const cas of section.casillas) {
          const key = cas.lat + "," + cas.lon;
          if (seen.has(key)) continue;
          if (!touched.has(String(section.sec)) && !near(cas, route.nodes)) continue;
          seen.add(key);
          state.casillaLayer.addLayer(L.marker([cas.lat, cas.lon], {
            interactive: false,
            icon: L.divIcon({ className: "cas-pin", iconSize: [14, 14], iconAnchor: [7, 7] }),
          }));
        }
      }
    }
  }

  function drawRoutes() {
    if (!state.routeLayer) return;
    state.routeLayer.clearLayers();
    const routes = filteredRoutes();
    for (const route of routes) {
      const selected = route.id === state.selectedId;
      const line = L.polyline(route.nodes, {
        color: selected ? "#161618" : "#3d3a36",
        weight: selected ? 4 : 3,
        opacity: selected ? 0.95 : 0.82,
        dashArray: "7 7",
        lineCap: "round",
      });
      line.on("click", () => openRoute(route.id));
      state.routeLayer.addLayer(line);
      addDirectionMarks(route, state.routeLayer);

      const start = route.nodes[0];
      const end = route.nodes[route.nodes.length - 1];
      if (samePoint(start, end)) {
        state.routeLayer.addLayer(L.marker(start, {
          interactive: false,
          icon: L.divIcon({
            className: "route-mark",
            html: '<span class="both"><i></i></span><b>Inicio y fin</b>',
            iconSize: [78, 32],
            iconAnchor: [8, 8],
          }),
        }));
      } else {
        state.routeLayer.addLayer(L.marker(start, {
          interactive: false,
          icon: L.divIcon({ className: "route-mark", html: '<span class="sq"></span>', iconSize: [12, 12], iconAnchor: [6, 6] }),
        }));
        const angle = endAngle(route);
        state.routeLayer.addLayer(L.marker(end, {
          interactive: false,
          icon: L.divIcon({
            className: "route-mark",
            html: '<span class="route-end-wrap"><span class="circ"></span><em style="transform:rotate(' + angle + 'deg)"></em></span>',
            iconSize: [28, 14],
            iconAnchor: [7, 7],
          }),
        }));
      }
    }
    drawCasillas(routes);
  }

  function chipFits(layer) {
    if (!state.map || !state.map._loaded) return false;
    const bounds = layer.getBounds();
    const northWest = state.map.latLngToContainerPoint(bounds.getNorthWest());
    const southEast = state.map.latLngToContainerPoint(bounds.getSouthEast());
    return Math.abs(southEast.x - northWest.x) >= 78 && Math.abs(southEast.y - northWest.y) >= 28;
  }

  function drawSections() {
    if (!state.polygons) return;
    const visible = new Set(visibleSections().map((section) => String(section.sec)));
    state.chipLayer.clearLayers();
    state.polygons.eachLayer((layer) => {
      const sec = String(layer.feature.properties.seccion);
      const show = visible.has(sec);
      layer.setStyle(show ? sectionStyle(sec) : { opacity: 0, fillOpacity: 0 });
      if (layer.getElement()) layer.getElement().style.display = show ? "" : "none";
      if (!show || !chipFits(layer)) return;
      const section = state.bySec.get(sec);
      state.chipLayer.addLayer(L.marker(section.center, {
        interactive: false,
        icon: L.divIcon({
          className: "sec-chip",
          html: "<span>Sección " + sec + "</span>",
          iconSize: [86, 18],
          iconAnchor: [43, 9],
        }),
      }));
    });
  }

  function renderSectionOptions() {
    const select = $("route-section");
    const current = state.section;
    select.innerHTML = '<option value="">Todas las secciones</option>'
      + visibleSectionsForOptions().map((section) => '<option value="' + section.sec + '">Sección ' + section.sec + "</option>").join("");
    select.value = current;
  }

  function visibleSectionsForOptions() {
    return state.sections.filter((section) => {
      if (state.scope === "cabecera") return section.zona === CAB;
      if (state.junta) return section.zona === state.junta;
      return section.zona !== CAB;
    });
  }

  function renderList() {
    const list = $("route-list");
    const empty = $("route-empty");
    const routes = filteredRoutes();
    $("route-count").textContent = routes.length + (routes.length === 1 ? " recorrido" : " recorridos");
    const sections = visibleSections();
    if (!state.routes.length) {
      empty.hidden = false;
      empty.textContent = "Aún no hay recorridos publicados.";
    } else if (!routes.length) {
      empty.hidden = false;
      empty.textContent = "No hay recorridos con estos filtros.";
    } else {
      empty.hidden = true;
    }
    list.innerHTML = sections.map((section) => {
      const own = routes.filter((route) => sectionsOf(route).includes(String(section.sec)));
      const on = String(section.sec) === String(state.selectedSec) ? " on" : "";
      const cards = own.map((route) => {
        const active = route.id === state.selectedId ? " on" : "";
        const secs = sectionsOf(route);
        return '<button class="route-card' + active + '" type="button" data-route="' + escapeHtml(route.id) + '">'
          + "<b>" + escapeHtml(routeTitle(route)) + "</b>"
          + "<span>" + escapeHtml(secs.length > 1 ? "Secciones " + joinEs(secs) : section.zona) + "</span>"
          + "<small>" + formatDate(route.date) + "</small></button>";
      }).join("");
      return '<article class="route-sec' + on + '" id="route-sec-' + section.sec + '">'
        + "<h3>Sección " + section.sec + "</h3>"
        + "<p>" + escapeHtml(section.zona) + "</p>"
        + (cards || "<p>Sin recorridos publicados.</p>")
        + "</article>";
    }).join("");
    renderHeading();
  }

  function boundsForSections(secs) {
    const layers = [];
    state.polygons.eachLayer((layer) => {
      if (secs.includes(String(layer.feature.properties.seccion))) layers.push(layer);
    });
    if (!layers.length) return null;
    return L.featureGroup(layers).getBounds();
  }

  function fitSections(secs, nodes) {
    const bounds = boundsForSections(secs);
    if (nodes && nodes.length) {
      const routeBounds = L.latLngBounds(nodes);
      if (bounds) bounds.extend(routeBounds);
      else {
        state.map.fitBounds(routeBounds, { padding: [48, 48], maxZoom: 17 });
        return;
      }
    }
    if (bounds) state.map.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 });
  }

  function fitVisible() {
    if (!state.map || !state.map._loaded) return;
    fitSections(visibleSections().map((section) => String(section.sec)));
  }

  function openRoute(id) {
    const route = state.routes.find((item) => item.id === id);
    if (!route) return;
    state.selectedId = id;
    state.selectedSec = sectionsOf(route)[0];
    drawSections();
    drawRoutes();
    renderList();
    if (route.default_view && route.default_view.center) {
      state.map.setView(route.default_view.center, route.default_view.zoom || 16);
    } else {
      fitSections(sectionsOf(route), route.nodes);
    }
    $("btn-route-default").hidden = false;
  }

  function restoreDefault() {
    const route = state.routes.find((item) => item.id === state.selectedId);
    if (route) {
      if (route.default_view && route.default_view.center) state.map.setView(route.default_view.center, route.default_view.zoom || 16);
      else fitSections(sectionsOf(route), route.nodes);
      return;
    }
    fitVisible();
  }

  function fillJuntaOptions() {
    $("route-junta").innerHTML = '<option value="">Todas las juntas</option>'
      + state.juntas.map((junta) => '<option value="' + escapeHtml(junta.nombre) + '">' + escapeHtml(junta.nombre) + "</option>").join("");
  }

  async function loadSections() {
    const [cab, juntas] = await Promise.all([
      fetch("data/cabecera.json").then((r) => r.json()),
      fetch("data/juntas.json").then((r) => r.json()),
    ]);
    const features = [...(cab.features || []), ...(juntas.features || [])];
    state.sections = features.map((feature) => ({
      sec: feature.properties.seccion,
      zona: feature.properties.zona,
      casillas: feature.properties.casillas || [],
      center: feature.properties.etiqueta || ringCenter(feature),
      feature,
    }));
    state.sections.forEach((section) => state.bySec.set(String(section.sec), section));
    state.juntas = juntas.juntas || [];
    state.polygons = L.geoJSON({ type: "FeatureCollection", features }, {
      style: (feature) => sectionStyle(feature.properties.seccion),
      onEachFeature: (feature, layer) => {
        layer.on("click", () => {
          state.selectedSec = String(feature.properties.seccion);
          drawSections();
          renderList();
          const row = $("route-sec-" + state.selectedSec);
          if (row) row.scrollIntoView({ block: "nearest" });
        });
      },
    }).addTo(state.map);
    fillJuntaOptions();
    renderSectionOptions();
    drawSections();
    fitVisible();
  }

  async function loadRoutes() {
    const res = await fetch(ROUTES_URL, { cache: "no-store" });
    if (!res.ok) throw new Error("routes");
    const data = await res.json();
    state.routes = Array.isArray(data.routes) ? data.routes : [];
    if (state.selectedId && !state.routes.some((route) => route.id === state.selectedId)) state.selectedId = null;
    drawRoutes();
    renderList();
  }

  function waitForTiles() {
    return new Promise((resolve) => {
      const tiles = [...document.querySelectorAll("#route-map img.leaflet-tile")];
      if (!tiles.length || tiles.every((img) => img.complete)) {
        resolve();
        return;
      }
      let left = tiles.length;
      const done = () => { left -= 1; if (left <= 0) resolve(); };
      tiles.forEach((img) => {
        if (img.complete) done();
        else {
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        }
      });
      setTimeout(resolve, 2500);
    });
  }

  function drawArrow(ctx, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fillStyle = "#161618";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.restore();
  }

  function strokeDashed(ctx, points, dash, gap) {
    let draw = true;
    let left = dash;
    for (let i = 0; i < points.length - 1; i += 1) {
      let [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      let dx = x2 - x1;
      let dy = y2 - y1;
      let dist = Math.hypot(dx, dy);
      if (!dist) continue;
      const ux = dx / dist;
      const uy = dy / dist;
      while (dist > 0) {
        const step = Math.min(left, dist);
        const nx = x1 + ux * step;
        const ny = y1 + uy * step;
        if (draw) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
        x1 = nx;
        y1 = ny;
        dist -= step;
        left -= step;
        if (left <= 0) {
          draw = !draw;
          left = draw ? dash : gap;
        }
      }
    }
  }

  async function captureMap() {
    await waitForTiles();
    const mapEl = $("route-map");
    const rect = mapEl.getBoundingClientRect();
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(rect.width * scale);
    canvas.height = Math.round(rect.height * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = "#E9E7E2";
    ctx.fillRect(0, 0, rect.width, rect.height);

    const tiles = [...mapEl.querySelectorAll("img.leaflet-tile")];
    for (const img of tiles) {
      if (!img.complete || !img.naturalWidth) continue;
      const box = img.getBoundingClientRect();
      ctx.save();
      ctx.filter = "grayscale(85%) brightness(1.06) contrast(0.92)";
      ctx.drawImage(img, box.left - rect.left, box.top - rect.top, box.width, box.height);
      ctx.restore();
    }

    const project = (latlng) => {
      const pt = state.map.latLngToContainerPoint(latlng);
      return [pt.x, pt.y];
    };

    const visible = new Set(visibleSections().map((section) => String(section.sec)));
    state.polygons.eachLayer((layer) => {
      const sec = String(layer.feature.properties.seccion);
      if (!visible.has(sec)) return;
      const rings = [];
      const walk = (node) => {
        if (!node) return;
        if (node.lat != null) return;
        if (node[0] && node[0].lat != null) rings.push(node);
        else node.forEach(walk);
      };
      walk(layer.getLatLngs());
      ctx.beginPath();
      for (const ring of rings) {
        ring.forEach((ll, i) => {
          const [x, y] = project(ll);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      }
      const on = sec === String(state.selectedSec);
      ctx.fillStyle = on ? "rgba(238,123,34,0.28)" : "rgba(238,123,34,0.16)";
      ctx.fill();
      ctx.strokeStyle = on ? "#161618" : "#8A4E1D";
      ctx.lineWidth = on ? 2.6 : 1.7;
      ctx.stroke();
      if (!chipFits(layer)) return;
      const section = state.bySec.get(sec);
      const [cx, cy] = project(section.center);
      ctx.font = "700 10px 'Plus Jakarta Sans', sans-serif";
      const label = "Sección " + sec;
      const width = ctx.measureText(label).width + 10;
      ctx.fillStyle = "rgba(255,255,255,.94)";
      ctx.fillRect(cx - width / 2, cy - 8, width, 16);
      ctx.fillStyle = "#161618";
      ctx.fillText(label, cx - width / 2 + 5, cy + 4);
    });

    const routes = filteredRoutes();
    const seen = new Set();
    for (const route of routes) {
      for (const section of state.sections) {
        for (const cas of section.casillas) {
          const key = cas.lat + "," + cas.lon;
          if (seen.has(key)) continue;
          const touched = sectionsOf(route).includes(String(section.sec));
          if (!touched) continue;
          seen.add(key);
          const [x, y] = project([cas.lat, cas.lon]);
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fillStyle = "#161618";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#fff";
          ctx.stroke();
        }
      }
    }

    for (const route of routes) {
      const points = route.nodes.map((node) => project(node));
      ctx.strokeStyle = route.id === state.selectedId ? "#161618" : "#3d3a36";
      ctx.lineWidth = route.id === state.selectedId ? 3.2 : 2.2;
      ctx.lineCap = "round";
      strokeDashed(ctx, points, 8, 7);
      for (let i = 0; i < points.length - 1; i += 1) {
        const a = points[i];
        const b = points[i + 1];
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
        drawArrow(ctx, (a[0] + b[0]) / 2 + Math.cos(angle + Math.PI / 2) * 10, (a[1] + b[1]) / 2 + Math.sin(angle + Math.PI / 2) * 10, angle);
      }
      const start = points[0];
      const end = points[points.length - 1];
      if (samePoint(route.nodes[0], route.nodes[route.nodes.length - 1])) {
        ctx.fillStyle = "#161618";
        ctx.fillRect(start[0] - 8, start[1] - 8, 16, 16);
        ctx.beginPath();
        ctx.arc(start[0], start[1], 4, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.fillStyle = "#161618";
        ctx.font = "700 10px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText("Inicio y fin", start[0] + 12, start[1] + 4);
      } else {
        ctx.fillStyle = "#fff";
        ctx.fillRect(start[0] - 8, start[1] - 8, 16, 16);
        ctx.fillStyle = "#161618";
        ctx.fillRect(start[0] - 6, start[1] - 6, 12, 12);
        ctx.beginPath();
        ctx.arc(end[0], end[1], 7, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(end[0], end[1], 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#161618";
        ctx.fill();
        const prev = points[points.length - 2];
        drawArrow(ctx, end[0] + Math.cos(Math.atan2(end[1] - prev[1], end[0] - prev[0])) * 14, end[1] + Math.sin(Math.atan2(end[1] - prev[1], end[0] - prev[0])) * 14, Math.atan2(end[1] - prev[1], end[0] - prev[0]));
      }
    }
    return canvas;
  }

  function legendCanvas(width) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = 72;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, 72);
    ctx.font = "700 12px 'Plus Jakarta Sans', sans-serif";
    ctx.fillStyle = "#161618";
    const items = [
      ["start", "Inicio"],
      ["end", "Fin"],
      ["route", "Recorrido"],
      ["dir", "Sentido"],
      ["bound", "Límite de sección"],
      ["cas", "Casilla"],
    ];
    let x = 12;
    items.forEach(([kind, label]) => {
      if (kind === "start") ctx.fillRect(x, 28, 12, 12);
      if (kind === "end") {
        ctx.beginPath();
        ctx.arc(x + 6, 34, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (kind === "route") {
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x, 34);
        ctx.lineTo(x + 22, 34);
        ctx.strokeStyle = "#161618";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (kind === "dir") drawArrow(ctx, x + 8, 34, 0);
      if (kind === "bound") {
        ctx.fillStyle = "rgba(238,123,34,.28)";
        ctx.fillRect(x, 28, 16, 12);
        ctx.strokeStyle = "#8A4E1D";
        ctx.strokeRect(x, 28, 16, 12);
        ctx.fillStyle = "#161618";
      }
      if (kind === "cas") {
        ctx.beginPath();
        ctx.arc(x + 6, 34, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      const mark = kind === "route" || kind === "bound" ? 26 : 16;
      ctx.fillText(label, x + mark, 38);
      x += mark + ctx.measureText(label).width + 16;
    });
    return canvas;
  }

  async function composeExport() {
    const route = state.routes.find((item) => item.id === state.selectedId);
    const previous = { center: state.map.getCenter(), zoom: state.map.getZoom() };
    if (route) fitSections(sectionsOf(route), route.nodes);
    await new Promise((resolve) => setTimeout(resolve, 350));
    state.map.invalidateSize();
    drawSections();
    drawRoutes();
    const mapCanvas = await captureMap();
    state.map.setView(previous.center, previous.zoom);
    const heading = headingFor(route || null);
    const width = Math.max(mapCanvas.width, 900);
    const mapH = Math.round(mapCanvas.height * (width / mapCanvas.width));
    const titleH = heading.note ? 92 : 64;
    const legend = legendCanvas(width);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = titleH + mapH + legend.height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#F3F1ED";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#161618";
    ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(heading.title, 18, 36);
    if (heading.note) {
      ctx.font = "500 14px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = "#736F69";
      ctx.fillText(heading.note, 18, 62);
    }
    ctx.drawImage(mapCanvas, 0, titleH, width, mapH);
    ctx.drawImage(legend, 0, titleH + mapH);
    return canvas;
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportPng() {
    const canvas = await composeExport();
    canvas.toBlob((blob) => { if (blob) download(blob, "recorrido.png"); }, "image/png");
  }

  async function exportPdf() {
    const canvas = await composeExport();
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter" });
    const W = 792;
    const H = 612;
    pdf.setFillColor(243, 241, 237);
    pdf.rect(0, 0, W, H, "F");
    const margin = 18;
    const scale = Math.min((W - margin * 2) / canvas.width, (H - margin * 2) / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", (W - drawW) / 2, (H - drawH) / 2, drawW, drawH);
    pdf.save("recorrido.pdf");
  }

  function refresh() {
    renderSectionOptions();
    drawSections();
    drawRoutes();
    renderList();
  }

  function setView(name) {
    const datos = name !== "recorridos";
    $("view-datos").hidden = !datos;
    $("view-recorridos").hidden = datos;
    $("view-datos-btn").classList.toggle("on", datos);
    $("view-routes-btn").classList.toggle("on", !datos);
    $("view-datos-btn").setAttribute("aria-selected", datos ? "true" : "false");
    $("view-routes-btn").setAttribute("aria-selected", datos ? "false" : "true");
    if (!datos && state.map) {
      setTimeout(() => {
        state.map.invalidateSize();
        drawSections();
        drawRoutes();
        if (!state.selectedId) fitVisible();
      }, 60);
    }
  }

  function wire() {
    $("view-datos-btn").addEventListener("click", () => setView("datos"));
    $("view-routes-btn").addEventListener("click", () => setView("recorridos"));
    $("nav-recorridos").addEventListener("click", (event) => {
      event.preventDefault();
      setView("recorridos");
    });
    $("route-scope").addEventListener("click", (event) => {
      const btn = event.target.closest("[data-route-scope]");
      if (!btn) return;
      state.scope = btn.dataset.routeScope;
      state.section = "";
      $("route-scope").querySelectorAll("button").forEach((el) => el.classList.toggle("on", el === btn));
      $("route-junta").hidden = state.scope !== "junta";
      refresh();
      fitVisible();
    });
    $("route-junta").addEventListener("change", (event) => {
      state.junta = event.target.value;
      state.section = "";
      refresh();
      fitVisible();
    });
    $("route-section").addEventListener("change", (event) => {
      state.section = event.target.value;
      state.selectedSec = state.section || null;
      refresh();
      if (state.section) fitSections([state.section]);
      else fitVisible();
    });
    $("route-date").addEventListener("change", (event) => {
      state.date = event.target.value;
      refresh();
    });
    $("route-date-clear").addEventListener("click", () => {
      state.date = "";
      $("route-date").value = "";
      refresh();
    });
    $("route-list").addEventListener("click", (event) => {
      const btn = event.target.closest("[data-route]");
      if (btn) openRoute(btn.dataset.route);
    });
    $("btn-route-png").addEventListener("click", () => {
      exportPng().catch((err) => { console.error(err); });
    });
    $("btn-route-pdf").addEventListener("click", () => {
      exportPdf().catch((err) => { console.error(err); });
    });
    $("btn-route-default").addEventListener("click", restoreDefault);
  }

  async function boot() {
    wire();
    state.map = L.map("route-map", { zoomControl: true, scrollWheelZoom: true, zoomSnap: 0.1 });
    state.map.setView([19.284, -98.438], 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      maxZoom: 19,
      crossOrigin: "anonymous",
    }).addTo(state.map);
    state.chipLayer = L.layerGroup().addTo(state.map);
    state.routeLayer = L.layerGroup().addTo(state.map);
    state.casillaLayer = L.layerGroup().addTo(state.map);
    state.map.on("zoomend moveend", () => { drawSections(); drawRoutes(); });
    await loadSections();
    await loadRoutes();
    state.ready = true;
  }

  boot().catch((err) => {
    console.error(err);
    const empty = $("route-empty");
    if (empty) {
      empty.hidden = false;
      empty.textContent = "No se pudieron cargar los recorridos.";
    }
  });
})();

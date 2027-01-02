(() => {
  'use strict';

  const CANDS = [
    { key: 'Salazar', name: 'Abraham Irving Salazar Pérez', party: 'Movimiento Ciudadano', color: '#EE7B22', light: '#FDE6D2' },
    { key: 'Alonso', name: 'Juan Manuel Alonso Ramírez', party: 'Morena · PT · PVEM · FXM', color: '#9B2242', light: '#F3DDE3' },
    { key: 'Filemon', name: 'Filemón Ramírez Sánchez', party: 'Independiente', color: '#287C78', light: '#DCEDEB' },
    { key: 'Contreras', name: 'Rogerio Pablo Contreras Castillo', party: 'PAN · PRI · PSI', color: '#55789F', light: '#E1E8F0' },
    { key: 'Pena', name: 'Irineo Peña Urbano', party: 'Nueva Alianza Puebla', color: '#A39A8C', light: '#EEECE8' },
    { key: 'Ortega', name: 'Gabriel Ortega Silvestre', party: 'PRD', color: '#776D65', light: '#EAE7E3' },
  ];
  const CAND_MAP = Object.fromEntries(CANDS.map(c => [c.key, c]));

  const fmt = n => Number(n || 0).toLocaleString('en-US');
  const pct1 = n => (Number(n || 0)).toFixed(1) + '%';

  const state = {
    sections: [],
    bySec: new Map(),
    mode: 'winner',
    scope: 'all', // 'salazarPct' | 'margin' | 'winner'
    showCasillas: true,
    showLabels: false,
    showJuntas: true,
    selectedSec: null,
    filter: 'all',
    rankQuery: '',
    mapHidden: false,
  };

  let juntasMeta={juntas:[]}, juntasGroup, juntasBoundary;
  const CAB='Cabecera municipal';
  const isCab=s=>s.zona===CAB;
  function inScope(s){
    const z=state.scope;
    return z==='all'||(z==='cabecera'?isCab(s):z==='juntas'?!isCab(s):s.zona===z);
  }
  function scoped(){return state.sections.filter(inScope);}
  function scopeName(){return ({all:'Todo el municipio',cabecera:'Cabecera municipal',juntas:'Todas las juntas'})[state.scope]||state.scope;}
  const shortName=k=>({Salazar:'Salazar',Alonso:'Alonso',Filemon:'Filemón',Contreras:'Contreras',Pena:'Peña',Ortega:'Ortega'})[k];
  const signed=n=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n));
  function summarize(list){
    const v=Object.fromEntries(CANDS.map(c=>[c.key,0])),wins={...v};
    let total=0,listed=0,nulos=0,noreg=0;
    const data=list.filter(s=>!s.nodata);
    for(const x of data){
      CANDS.forEach(c=>v[c.key]+=x.votes[c.key]||0);
      wins[x.winner]++;total+=x.total;listed+=x.listed;nulos+=x.nulos||0;noreg+=x.noreg||0;
    }
    return {votes:v,total,listed,nulos,noreg,wins,data:data.length,count:list.length,close:data.filter(x=>x.close).length};
  }
  let map, geoLayer, casillasGroup, labelsGroup, userMarker;
  let polyBySec = new Map();
  let mainBounds;

  function mixHex(c1, c2, t) {
    const p = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const a = p(c1), b = p(c2);
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return '#' + [r, g, bl].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function centroidOf(geom) {
    let ring = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0];
    if (geom.type === 'MultiPolygon') {
      let best = ring, bestLen = 0;
      for (const poly of geom.coordinates) {
        if (poly[0].length > bestLen) { bestLen = poly[0].length; best = poly[0]; }
      }
      ring = best;
    }
    let sx = 0, sy = 0;
    for (const pt of ring) { sx += pt[0]; sy += pt[1]; }
    return [sy / ring.length, sx / ring.length]; // [lat, lon]
  }

  function processFeatures(features) {
    const list = features.map(f => {
      const p = f.properties;
      const nodata = Boolean(p.sin_datos || !p.votos || !p.total);
      const item = {
        sec: Number(p.seccion),
        zona: p.zona || 'Cabecera municipal',
        nodata,
        votes: p.votos || null,
        total: p.total || 0,
        casillas: p.casillas || [],
        casillaFuente: p.casilla_fuente || 'aproximada',
        calles: p.calles || [],
        callesFuente: p.calles_fuente || null,
        feature: f,
        center: p.etiqueta || centroidOf(f.geometry),
        nulos:p.nulos||0,
        noreg:p.noreg||0,
        anuladas:p.casillas_anuladas||[],
      };
      if (!nodata) {
        const sorted = CANDS.map(c => ({ key: c.key, v: item.votes[c.key] || 0 }))
          .sort((a, b) => b.v - a.v);
        item.listed=CANDS.reduce((n,c)=>n+(item.votes[c.key]||0),0);
        item.winner = sorted[0].key;
        item.second = sorted[1].key;
        item.secondVotes = sorted[1].v;
        item.salazarVotes = item.votes.Salazar || 0;
        item.salazarPct = item.salazarVotes / item.total * 100;
        item.margin = sorted[0].v - sorted[1].v;
        item.mpct = item.margin / item.total * 100;
        item.close = item.margin < 15 || item.mpct < 5;
        item.wide = item.mpct >= 15;
        // Order for display: Salazar first, then 2nd competitor (non-Salazar top), then rest
        const others = CANDS.filter(c => c.key !== 'Salazar')
          .map(c => ({ ...c, v: item.votes[c.key] || 0, pct: (item.votes[c.key] || 0) / item.total * 100 }))
          .sort((a, b) => b.v - a.v);
        item.orderedCands = [
          { ...CAND_MAP.Salazar, v: item.salazarVotes, pct: item.salazarPct },
          ...others
        ];
        item.topRival = others[0];
      }
      return item;
    });

    const withData = list.filter(s => !s.nodata);
    withData.slice().sort((a, b) => b.salazarVotes - a.salazarVotes)
      .forEach((s, i) => { s.rankVotes = i + 1; });
    withData.slice().sort((a, b) => b.mpct - a.mpct)
      .forEach((s, i) => { s.rankMargin = i + 1; });
    withData.slice().sort((a, b) => b.salazarPct - a.salazarPct)
      .forEach((s, i) => { s.rankPct = i + 1; });

    // Default ranking order: most to least Salazar votes, then sin datos at bottom
    list.sort((a, b) => {
      if (a.nodata !== b.nodata) return a.nodata ? 1 : -1;
      if (a.nodata) return a.sec - b.sec;
      return b.salazarVotes-a.salazarVotes || b.topRival.v-a.topRival.v || b.orderedCands[2].v-a.orderedCands[2].v || a.sec-b.sec;
    });

    state.sections = list;
    state.bySec = new Map(list.map(s => [s.sec, s]));
    state.withDataCount = withData.length;
    state.minPct = Math.min(...withData.map(s => s.salazarPct));
    state.maxPct = Math.max(...withData.map(s => s.salazarPct));
    state.maxMarginPct = Math.max(...withData.map(s => s.mpct));
  }

  // 1. Stylized SVG map in Hero (excluding detached 1766 for clean silhouette)
  function renderHeroSvg() {
    const svg = document.getElementById('hero-svg');
    if (!svg) return;
    const main = state.sections;
    const cosLat = Math.cos(19.28 * Math.PI / 180);
    const proj = ([lon, lat]) => [lon * cosLat, -lat];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const collect = c => {
      if (typeof c[0] === 'number') {
        const [x, y] = proj(c);
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      } else c.forEach(collect);
    };
    main.forEach(s => collect(s.feature.geometry.coordinates));
    const pad = 8, W = 180, H = 180;
    const sc = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxY - minY));
    const ox = (W - (maxX - minX) * sc) / 2, oy = (H - (maxY - minY) * sc) / 2;
    const ptStr = c => {
      const [x, y] = proj(c);
      return ((x - minX) * sc + ox).toFixed(1) + ',' + ((y - minY) * sc + oy).toFixed(1);
    };
    const geomD = g => {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      return polys.map(poly => poly.map(r => 'M' + r.map(ptStr).join('L') + 'Z').join('')).join('');
    };

    let out = '<defs><pattern id="hero-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="rgba(255,255,255,.12)"/><line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,.35)" stroke-width="2"/></pattern></defs>';
    for (const s of main) {
      let fill='url(#hero-h)';
      if(!s.nodata) fill=s.winner==='Alonso'?'#B94D6B':CAND_MAP[s.winner].color;
      out += '<path d="' + geomD(s.feature.geometry) + '" fill="' + fill + '" stroke="rgba(20,26,36,.85)" stroke-width="1"/>';
    }
    svg.innerHTML = out;
  }

  // 2. Leaflet Map
  function fillColorFor(s) {
    if (s.nodata) return 'url(#nd-hatch)';
    if (state.mode === 'winner') return CAND_MAP[s.winner].color;
    if (state.mode === 'salazarPct') {
      const t = Math.min(1, Math.max(0, (s.salazarPct - state.minPct) / (state.maxPct - state.minPct || 1)));
      return mixHex('#FDE3CC', '#B84D05', 0.12 + t * 0.88);
    }
    const t=Math.min(1,Math.max(0,s.mpct/(state.maxMarginPct||1)));
    return mixHex(CAND_MAP[s.winner].light,s.winner==='Salazar'?'#C2590B':CAND_MAP[s.winner].color,.12+Math.pow(t,.82)*.88);
  }

  function styleFor(s) {
    const isSel = state.selectedSec === s.sec;
    return {
      fillColor: fillColorFor(s),
      fillOpacity:!inScope(s)?.04:(s.nodata?.22:(isSel?.16:.12)),
      opacity:inScope(s)?1:.28,
      color: isSel ? '#161618' : (s.close ? '#161618' : 'rgba(255,255,255,.92)'),
      weight: isSel ? 3.2 : (s.close ? 2 : 1.3),
      dashArray: (!isSel && s.close) ? '4 3' : null,
    };
  }

  function ensureHatchPattern() {
    const pane = map.getPane('overlayPane');
    const svg = pane && pane.querySelector('svg');
    if (!svg) return;
    if (svg.querySelector('#nd-hatch')) return;
    const ns = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(ns, 'defs');
    const pat = document.createElementNS(ns, 'pattern');
    pat.setAttribute('id', 'nd-hatch');
    pat.setAttribute('width', '8');
    pat.setAttribute('height', '8');
    pat.setAttribute('patternUnits', 'userSpaceOnUse');
    pat.setAttribute('patternTransform', 'rotate(45)');
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('width', '8');
    rect.setAttribute('height', '8');
    rect.setAttribute('fill', '#E3E0DA');
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '0'); line.setAttribute('y1', '0');
    line.setAttribute('x2', '0'); line.setAttribute('y2', '8');
    line.setAttribute('stroke', '#B9B5AE');
    line.setAttribute('stroke-width', '2.5');
    pat.appendChild(rect);
    pat.appendChild(line);
    defs.appendChild(pat);
    svg.insertBefore(defs, svg.firstChild);
  }

  function initMap() {
    map = L.map('leaflet-map', {
      zoomControl: true,
      scrollWheelZoom: true, zoomSnap: 0.1, zoomDelta: 0.5,
      tap: true,
    });

    // Clean light street basemap via OpenStreetMap (styled soft gray-light via CSS, no API key needed)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    geoLayer = L.geoJSON({
      type: 'FeatureCollection',
      features: state.sections.map(s => s.feature),
    }, {
      style: f => styleFor(state.bySec.get(Number(f.properties.seccion))),
      onEachFeature: (f, layer) => {
        const s = state.bySec.get(Number(f.properties.seccion));
        polyBySec.set(s.sec, layer);
        layer.on('click', () => selectSection(s.sec, false));
        layer.on('mouseover', () => {
          if (state.selectedSec !== s.sec) layer.setStyle({ weight: 2.4, fillOpacity: 0.22 });
        });
        layer.on('mouseout', () => {
          if (state.selectedSec !== s.sec) layer.setStyle(styleFor(s));
        });
      }
    }).addTo(map);

    // Fit bounds to main cabecera cluster (excluding detached 1766 so street detail is readable)
    mainBounds=L.featureGroup(state.sections.map(s=>polyBySec.get(s.sec))).getBounds();
    map.fitBounds(mainBounds, { padding: [24, 24] });

    ensureHatchPattern();
    map.on('zoomend moveend', ensureHatchPattern);
    map.on('zoomend moveend resize',arrangeJuntaLabels);

    casillasGroup=L.layerGroup().addTo(map);
    labelsGroup=L.layerGroup().addTo(map);
    juntasGroup=L.layerGroup().addTo(map);
    juntasBoundary=L.layerGroup().addTo(map);
    for(const j of (juntasMeta.juntas||[])){
      if(j.limite){const boundary=L.geoJSON({type:'Feature',properties:{junta:j.nombre},geometry:j.limite},{
        interactive:false,style:{color:'#302A2B',weight:2,opacity:.65,fill:false}
      }).addTo(juntasBoundary);boundary.juntaName=j.nombre;}
    }
    refreshOverlays();
    if(window.innerWidth<768){
      document.getElementById('map-legend').classList.add('collapsed');
      document.getElementById('legend-caret').textContent='+';
      document.getElementById('legend-toggle').setAttribute('aria-expanded','false');
    }
    updateLegend();
  }

  function arrangeJuntaLabels(){
    if(!map||state.mapHidden)return;
    const box=document.getElementById('leaflet-map').getBoundingClientRect();
    if(!box.width||!box.height)return;
    const placed=[];
    document.querySelectorAll('.map-legend,.float-chips .fchip,.leaflet-control-zoom').forEach(el=>{
      const r=el.getBoundingClientRect();
      if(r.width&&r.height)placed.push({l:r.left-box.left,t:r.top-box.top,r:r.right-box.left,b:r.bottom-box.top});
    });
    const labels=[...document.querySelectorAll('.junta-lbl')];
    labels.forEach(el=>el.style.transform='translate(-50%,-50%)');
    const overlap=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
    const offsets=[[0,0]];
    for(let ring=1;ring<=8;ring++){
      const count=ring*8;
      for(let k=0;k<count;k++){
        const angle=k/count*Math.PI*2;
        offsets.push([Math.cos(angle)*ring*13,Math.sin(angle)*ring*10]);
      }
    }
    for(const el of labels){
      const r=el.getBoundingClientRect();
      const x=r.left+r.width/2-box.left,y=r.top+r.height/2-box.top;
      if(x<0||y<0||x>box.width||y>box.height)continue;
      let best=null,bestScore=Infinity;
      for(const [dx,dy] of offsets){
        const q={l:x+dx-r.width/2-2,t:y+dy-r.height/2-2,r:x+dx+r.width/2+2,b:y+dy+r.height/2+2};
        const area=(q.r-q.l)*(q.b-q.t);
        const outside=area-overlap(q,{l:3,t:3,r:box.width-3,b:box.height-3});
        const hit=placed.reduce((n,p)=>n+overlap(q,p),0);
        const score=(hit+outside)*100+dx*dx+dy*dy;
        if(score<bestScore){bestScore=score;best={q,dx,dy};}
        if(hit===0&&outside===0)break;
      }
      placed.push(best.q);
      el.style.transform='translate(calc(-50% + '+best.dx.toFixed(1)+'px),calc(-50% + '+best.dy.toFixed(1)+'px))';
    }
  }

  function refreshOverlays(){
    if(!map||!casillasGroup)return;
    casillasGroup.clearLayers();labelsGroup.clearLayers();juntasGroup.clearLayers();
    for(const s of scoped()){
      if(state.showCasillas)for(const cas of s.casillas){
        const icon=L.divIcon({className:'cas-pin',iconSize:[11,11],iconAnchor:[5,5]});
        const m=L.marker([cas.lat,cas.lon],{icon}).bindTooltip('<b>Sección '+s.sec+'</b> · Casillas '+cas.tipos.join(', ')+'<br>'+cas.ubicacion,{direction:'top',offset:[0,-8]});
        m.on('click',()=>selectSection(s.sec,false));
        casillasGroup.addLayer(m);
      }
      if(state.showLabels){
        const icon=L.divIcon({className:'sec-lbl'+(s.nodata?' nd':''),html:String(s.sec),iconSize:[34,14],iconAnchor:[17,7]});
        labelsGroup.addLayer(L.marker(s.center,{icon,interactive:false}));
      }
    }
    if(state.showJuntas){
      const names=new Set(scoped().filter(s=>!isCab(s)).map(s=>s.zona));
      for(const j of (juntasMeta.juntas||[])){
        if(!names.has(j.nombre)||!j.etiqueta)continue;
        const parts=j.nombre.split(' ');
        const label=parts.slice(0,2).join(' ')+'<br>'+parts.slice(2).join(' ');
        const icon=L.divIcon({className:'junta-lbl-wrap',html:'<span class="junta-lbl">'+(parts.length>2?label:j.nombre)+'</span>',iconSize:[0,0]});
        const m=L.marker(j.etiqueta,{icon,zIndexOffset:500});
        m.on('click',()=>setScope(j.nombre,true));
        juntasGroup.addLayer(m);
      }
      if(scoped().some(isCab)&&state.scope!=='cabecera'){
        const icon=L.divIcon({className:'junta-lbl-wrap',html:'<span class="junta-lbl cab">Cabecera</span>',iconSize:[0,0]});
        const m=L.marker([19.287,-98.434],{icon,zIndexOffset:500});
        m.on('click',()=>setScope('cabecera',true));
        juntasGroup.addLayer(m);
      }
    }
    juntasBoundary.eachLayer(group=>{
      const z=group.juntaName;
      group.setStyle({opacity:state.showJuntas&&(state.scope==='all'||state.scope==='juntas'||state.scope===z)?.65:0});
    });
    arrangeJuntaLabels();
  }

  function refreshStyles() {
    ensureHatchPattern();
    for (const s of state.sections) {
      const l = polyBySec.get(s.sec);
      if (l) l.setStyle(styleFor(s));
    }
    updateLegend();
  }

  function updateLegend(){
    const title=document.getElementById('legend-title'),body=document.getElementById('legend-body');
    const a=summarize(scoped());let rows='';
    if(state.mode==='salazarPct'){
      title.textContent='Leyenda · % de Salazar';
      rows+='<div class="leg-row"><span>'+pct1(state.minPct)+'</span><span class="leg-ramp"></span><span>'+pct1(state.maxPct)+'</span></div><div>Porcentaje del total de votos.</div>';
    }else if(state.mode==='margin'){
      title.textContent='Leyenda · Margen';
      rows+=['Salazar','Alonso','Filemon'].map(k=>'<div class="leg-row"><span class="leg-sw" style="background:'+CAND_MAP[k].color+'"></span><span>Ganó '+shortName(k)+'</span></div>').join('')+'<div>Más oscuro = mayor margen.</div>';
    }else{
      title.textContent='Leyenda · Ganador';
      for(const c of CANDS)if(c.key==='Salazar'||c.key==='Alonso'||c.key==='Filemon'||a.wins[c.key])
        rows+='<div class="leg-row"><span class="leg-sw" style="background:'+c.color+'"></span><span>'+shortName(c.key)+' · '+c.party+' ('+a.wins[c.key]+')</span></div>';
    }
    rows+='<div class="leg-row"><span class="leg-sw close-dash"></span><span>Reñida (&lt;15 votos o &lt;5 %)</span></div>';
    rows+='<div class="leg-row"><span class="leg-sw hatch"></span><span>Sin casilla / sin datos</span></div>';
    if(state.showCasillas)rows+='<div class="leg-row"><span class="leg-pin"></span><span>Casilla 2024 (INE)</span></div>';
    body.innerHTML=rows;
  }

  // 3. Detail Card (Mobile bottom sheet / Tablet+Desktop side panel)
  function selectSection(sec, shouldZoom = true) {
    const s = state.bySec.get(Number(sec));
    if (!s) return;
    if(!inScope(s))setScope('all',false);
    state.selectedSec = s.sec;
    refreshStyles();

    // Update ranking highlight
    document.querySelectorAll('.rank-row').forEach(el => {
      el.classList.toggle('active', Number(el.dataset.sec) === s.sec);
    });

    const layer = polyBySec.get(s.sec);
    if (layer) {
      layer.bringToFront();
      if (shouldZoom && window.innerWidth >= 768 && !state.mapHidden) {
        map.fitBounds(layer.getBounds(), { padding: [46, 46], maxZoom: 16 });
      }
    }

    const panel = document.getElementById('detail-panel');
    const backdrop = document.getElementById('detail-backdrop');
    const empty = document.getElementById('dp-empty');
    const content = document.getElementById('dp-content');

    empty.classList.remove('show');
    content.style.display = 'block';
    content.innerHTML = buildDetailHtml(s);

    panel.classList.add('on');
    backdrop.classList.add('on');

    bindDetail(s);
  }

  function goToCasilla(sec, index) {
    const s = state.bySec.get(Number(sec));
    const cas = s && s.casillas[index];
    if (!cas) return;
    if (state.mapHidden) setMapHidden(false);
    document.getElementById('mapa').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (window.innerWidth < 768) closeDetail();
    setTimeout(() => {
      map.invalidateSize();
      map.setView([cas.lat, cas.lon], 17);
    }, 80);
  }

  function closeDetail() {
    document.getElementById('detail-panel').classList.remove('on');
    document.getElementById('detail-backdrop').classList.remove('on');
  }

  function buildDetailHtml(s){
    let html='<div class="dp-top"><div><div class="dp-zone">'+s.zona+'</div><h3 class="dp-sec">Sección '+s.sec+'</h3><div class="dp-badges">';
    if(s.nodata)html+='<span class="badge nd">Sin casilla / sin datos</span>';
    else{
      html+='<span class="badge '+(s.winner==='Salazar'?'mc':s.winner==='Filemon'?'independiente':'morena')+'">Ganó '+shortName(s.winner)+'</span>';
      if(s.close)html+='<span class="badge close">Reñida</span>';
    }
    html+='</div></div><button class="dp-close" data-close-detail aria-label="Cerrar ficha" type="button">×</button></div>';
    if(s.nodata){
      html+='<p class="dp-simple">Sin casilla ni votos en 2024.</p>';
    }else{
      const winClass=s.winner==='Salazar'?'win-salazar':s.winner==='Filemon'?'win-filemon':'win-alonso';
      html+='<div class="dp-hero-num '+winClass+'"><div class="lbl">Abraham Salazar · Movimiento Ciudadano</div><div class="big">'+fmt(s.salazarVotes)+' <small>votos</small></div>';
      html+='<div class="subline">'+pct1(s.salazarPct)+' · '+(s.winner==='Salazar'?'Ganó por '+fmt(s.margin):shortName(s.winner)+' ganó por '+fmt(s.votes[s.winner]-s.salazarVotes))+'</div></div>';
      const ranked=CANDS.map(c=>({...c,v:s.votes[c.key]||0,pct:(s.votes[c.key]||0)/s.total*100})).sort((a,b)=>b.v-a.v);
      const top=ranked.slice(0,3), extra=ranked.slice(3);
      const rest=[
        {name:'Candidaturas no registradas',party:'IEE Puebla',color:'#D5D0C7',v:s.noreg,pct:s.noreg/s.total*100},
        {name:'Votos nulos',party:'IEE Puebla',color:'#C8C3BA',v:s.nulos,pct:s.nulos/s.total*100}
      ];
      html+='<div class="seg-bar" aria-label="Reparto del total de votos">';
      for(const c of ranked.concat(rest))if(c.v>0)html+='<i style="width:'+(c.v/s.total*100).toFixed(2)+'%;background:'+c.color+'"></i>';
      html+='</div><div class="dp-cands">';
      const candRow=c=>'<div class="dp-cand"><span class="dot" style="background:'+c.color+'"></span><div class="nm"><b>'+c.name+'</b><small>'+c.party+'</small></div><div class="vt">'+fmt(c.v)+'<small>'+pct1(c.pct)+'</small></div></div>';
      for(const c of top)html+=candRow(c);
      html+='</div>';
      if(extra.length||rest.some(c=>c.v>0)){
        html+='<details class="more dp-more"><summary>Ver más</summary><div class="dp-cands" style="margin-top:8px">'+extra.concat(rest).map(candRow).join('')+'</div><div class="small-muted">Total: '+fmt(s.total)+' votos</div></details>';
      }
      if(s.anuladas.length)html+='<p class="small-muted">Casilla anulada: '+s.anuladas.join(', ')+'.</p>';
    }

    html += '<details class="dp-fold"><summary>Ubicación de casilla<span class="fold-arrow" aria-hidden="true"></span></summary>';
    if (s.casillas.length) {
      s.casillas.forEach((cas,i) => {
        html += '<button class="cas-go" type="button" data-casilla="'+i+'"><b>' + (cas.ubicacion || 'Casilla electoral') + '</b>'
          + (cas.domicilio ? '<span>' + cas.domicilio + '</span>' : '')
          + '</button>';
      });
    } else {
      html += '<div class="cas-item">Sin casilla registrada.</div>';
    }
    html += '</details>';

    html += '<details class="dp-fold"><summary>Calles que comprende<span class="fold-arrow" aria-hidden="true"></span></summary>';
    if (s.calles && s.calles.length) {
      html+='<div class="street-chips">'+s.calles.map(st=>'<span>'+st+'</span>').join('')+'</div>';
    } else {
      html += '<div class="cas-item">Sin calles etiquetadas.</div>';
    }
    html += '</details>';

    html += '<button class="btn btn-dark" data-zoom-sec style="width:100%" type="button">Ver sección en el mapa</button>';
    if(!s.nodata)html+='<p class="dp-source">Fuente: IEE Puebla. Porcentajes sobre el total de votos.</p>';
    return html;
  }

  // 4. Ranking list
  function renderRanking(){
    const box=document.getElementById('rank-list'),q=state.rankQuery.trim(),area=scoped();
    const match=(s,f)=>f==='all'||(f==='close'?!s.nodata&&s.close:f==='wide'?!s.nodata&&s.wide:f==='nodata'?s.nodata:['alonso','Filemon','Salazar'].includes(f)?!s.nodata&&s.winner.toLowerCase()===f.toLowerCase():true);
    const labels={all:'Todas',close:'Reñidas',wide:'Amplias · ≥15%',alonso:'Ganó Alonso',Salazar:'Ganó Salazar',Filemon:'Ganó Filemón',nodata:'Sin casilla / sin datos'};
    document.querySelectorAll('[data-filter]').forEach(b=>{b.textContent=labels[b.dataset.filter]+' ('+area.filter(s=>match(s,b.dataset.filter)).length+')';});
    const filtered=area.filter(s=>(!q||String(s.sec).includes(q))&&match(s,state.filter));
    const ranks=new Map(area.filter(s=>!s.nodata).map((s,i)=>[s.sec,i+1]));
    document.getElementById('rank-count').textContent=filtered.length+(filtered.length===1?' sección · ':' secciones · ')+scopeName();
    if(!filtered.length){box.innerHTML='<div style="padding:20px;text-align:center;color:var(--muted);font-size:13.5px">No hay secciones con ese filtro.</div>';return;}
    state.rankExpanded=Boolean(state.rankExpanded);
    const visible=state.rankExpanded||q||filtered.length<=12?filtered:filtered.slice(0,10);
    box.innerHTML=visible.map(s=>{
      const active=state.selectedSec===s.sec?' active':'';
      if(s.nodata)return '<button class="rank-row nd-row'+active+'" data-sec="'+s.sec+'" type="button"><span class="rk-pos">—</span><div class="rk-sec">'+s.sec+'</div><div class="rk-mid"><div class="rk-line"><span class="vs">Sin datos</span></div></div><div class="rk-right"><b>—</b></div></button>';
      const rk=ranks.get(s.sec);
      const parts=s.orderedCands.map(c=>({v:c.v,color:c.color}));
      const bar=parts.concat([{v:s.nulos+s.noreg,color:'#C8C3BA'}]).map(c=>c.v>0?'<i style="width:'+(c.v/s.total*100).toFixed(1)+'%;background:'+c.color+'"></i>':'').join('');
      const lost=s.winner!=='Salazar';
      const margin=lost?(s.votes[s.winner]-s.salazarVotes):s.margin;
      const outcome=lost?('Ganó '+shortName(s.winner)+' por '+fmt(margin)):('Ganó Salazar por '+fmt(margin));
      return '<button class="rank-row'+(lost?' lost':'')+active+'" data-sec="'+s.sec+'" type="button">'
        +'<span class="rk-pos'+(!lost&&rk<=3?' top':'')+'">#'+rk+'</span>'
        +'<div class="rk-sec">'+s.sec+'</div>'
        +'<div class="rk-mid"><div class="rk-line"><span class="mc-v">Salazar '+fmt(s.salazarVotes)+'</span></div>'
        +'<div class="rk-outcome">'+outcome+'</div>'
        +'<div class="rk-bar">'+bar+'</div></div></button>';
    }).join('');

    const more=document.getElementById('rank-more');
    more.hidden=visible.length===filtered.length&&(!state.rankExpanded||filtered.length<=12||Boolean(q));
    more.textContent=state.rankExpanded?'Mostrar solo las primeras 10':'Ver las '+filtered.length+' secciones';
    box.querySelectorAll('.rank-row').forEach(btn => {
      btn.addEventListener('click', () => {
        const sec = Number(btn.dataset.sec);
        if (state.mapHidden) setMapHidden(false);
        document.getElementById('mapa').scrollIntoView({ behavior: 'smooth', block: 'start' });
        selectSection(sec, true);
      });
    });
  }

  // 5. Hide / Show Map (state remembered)
  function setMapHidden(hidden) {
    state.mapHidden = hidden;
    const sec = document.getElementById('mapa');
    const btn = document.getElementById('btn-toggle-map');
    sec.classList.toggle('is-hidden', hidden);
    btn.textContent = hidden ? 'Mostrar mapa' : 'Ocultar mapa';
    btn.setAttribute('aria-expanded', String(!hidden));
    try { localStorage.setItem('casilla_map_hidden', hidden ? '1' : '0'); } catch (_) {}
    if (!hidden && map) {
      setTimeout(() => { map.invalidateSize(); ensureHatchPattern(); }, 80);
    }
  }

  // 6. Geolocation
  function locateUser() {
    const msg = document.getElementById('geo-msg');
    const showMsg = txt => {
      msg.textContent = txt;
      msg.classList.add('on');
      clearTimeout(msg._t);
      msg._t = setTimeout(() => msg.classList.remove('on'), 5000);
    };
    if (!navigator.geolocation) {
      showMsg('Tu navegador no permite geolocalización.');
      return;
    }
    showMsg('Buscando tu ubicación…');
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      if (userMarker) map.removeLayer(userMarker);
      userMarker = L.circleMarker([lat, lon], {
        radius: 8, color: '#fff', weight: 3, fillColor: '#2563EB', fillOpacity: 1
      }).addTo(map).bindTooltip('Tu ubicación', { direction: 'top' });
      map.setView([lat, lon], 15);
      showMsg('Ubicación encontrada en el mapa.');
    }, () => {
      showMsg('No se pudo obtener tu ubicación (permiso denegado o sin GPS).');
    }, { enableHighAccuracy: true, timeout: 8000 });
  }

  function renderJuntas(juntas){
    document.getElementById('juntas-status').textContent=(juntas.juntas||[]).length+' juntas';
    document.getElementById('juntas-note').textContent='Toca una junta para ver sus secciones en el mapa y en el ranking. Ordenadas por votos de Salazar.';
    const list=(juntas.juntas||[]).map(j=>({j,a:summarize(state.sections.filter(s=>s.zona===j.nombre))})).sort((x,y)=>y.a.votes.Salazar-x.a.votes.Salazar);
    const grid=document.getElementById('juntas-grid');
    grid.innerHTML=list.map(({j,a})=>{
      const order=CANDS.filter(c=>c.key!=='Salazar').slice().sort((x,y)=>a.votes[y.key]-a.votes[x.key]);
      const rival=order[0],diff=a.votes.Salazar-a.votes[rival.key];
      return '<button type="button" class="junta-pill junta-active" data-zone="'+j.nombre+'"><b>'+j.nombre+'</b>'
      +'<div class="junta-result '+(diff>=0?'mc-v':rival.key==='Filemon'?'ind-v':'negative')+'">'+(diff>=0?'Salazar':shortName(rival.key))+' ganó por '+fmt(Math.abs(diff))+'</div>'
      +'<div class="small-line"><strong class="mc-v">Salazar '+fmt(a.votes.Salazar)+'</strong> · '+shortName(rival.key)+' '+fmt(a.votes[rival.key])+'</div>'
      +'<div class="rk-bar">'+CANDS.map(c=>'<i style="width:'+(a.total?a.votes[c.key]/a.total*100:0)+'%;background:'+c.color+'"></i>').join('')+'<i style="width:'+(a.total?(a.nulos+a.noreg)/a.total*100:0)+'%;background:#C8C3BA"></i></div>'
      +'<div class="rk-rest">'+order.slice(1).map(c=>shortName(c.key)+' '+fmt(a.votes[c.key])).join(' · ')+'</div>'
      +'<small>'+j.secciones.length+(j.secciones.length===1?' sección':' secciones')+' · Salazar '+a.wins.Salazar+' / Alonso '+a.wins.Alonso+' / Filemón '+a.wins.Filemon+' · '+j.casillas+' casillas INE</small></button>';
    }).join('');
    grid.querySelectorAll('[data-zone]').forEach(b=>b.addEventListener('click',()=>{
      if(state.mapHidden)setMapHidden(false);
      setScope(b.dataset.zone,true);
      document.getElementById('mapa').scrollIntoView({behavior:'smooth',block:'start'});
    }));
  }
  function renderSummary(){
    const data=scoped().filter(s=>!s.nodata),a=summarize(scoped());
    if(!data.length)return;
    const rivalKey=CANDS.filter(c=>c.key!=='Salazar').sort((x,y)=>a.votes[y.key]-a.votes[x.key])[0].key;
    const diff=a.votes.Salazar-a.votes[rivalKey],most=data[0],least=data[data.length-1];
    document.querySelectorAll('.scope-controls').forEach(el=>{
      el.innerHTML='<div class="scope-buttons" role="group" aria-label="Ver zona">'
      +[['all','Municipio'],['cabecera','Cabecera'],['juntas','Juntas']].map(([k,n])=>'<button type="button" data-scope="'+k+'" class="'+(state.scope===k?'on':'')+'" aria-pressed="'+(state.scope===k)+'">'+n+'</button>').join('')
      +'</div><select class="scope-select" aria-label="Elegir una junta auxiliar"><option value="">Elegir una junta…</option>'
      +(juntasMeta.juntas||[]).map(j=>'<option value="'+j.nombre+'" '+(state.scope===j.nombre?'selected':'')+'>'+j.nombre+'</option>').join('')+'</select>';
    });
    document.getElementById('facts-title').textContent='Lo más importante · '+scopeName();
    document.getElementById('facts').innerHTML=
      '<article class="fact-card peach"><span class="fl">Secciones de Salazar</span><div class="fn">'+a.wins.Salazar+' <small>/ '+a.data+'</small></div><p class="fd">Alonso ganó '+a.wins.Alonso+' y Filemón Ramírez '+a.wins.Filemon+'. Salazar obtuvo '+fmt(a.votes.Salazar)+' votos ('+pct1(a.votes.Salazar/a.total*100)+').</p></article>'
      +'<article class="fact-card"><span class="fl">Salazar frente a '+shortName(rivalKey)+'</span><div class="fn '+(diff<0?'negative':'')+'">'+signed(diff)+' <small>votos</small></div><p class="fd">'+(diff>=0?'Salazar ganó esta zona.':shortName(rivalKey)+' ganó esta zona.')+' Salazar '+fmt(a.votes.Salazar)+' · '+shortName(rivalKey)+' '+fmt(a.votes[rivalKey])+'. Total: '+fmt(a.total)+' votos.</p></article>'
      +'<article class="fact-card"><span class="fl">Más votos de Salazar</span><div class="fn">'+fmt(most.salazarVotes)+' <small>sec. '+most.sec+'</small></div><p class="fd">'+most.zona+'. Salazar '+fmt(most.salazarVotes)+' · '+shortName(most.topRival.key)+' '+fmt(most.topRival.v)+'.</p><button class="link-sec" data-jump="'+most.sec+'">Ver '+most.sec+' en mapa →</button></article>'
      +'<article class="fact-card dark"><span class="fl">Menos votos de Salazar</span><div class="fn">'+fmt(least.salazarVotes)+' <small>sec. '+least.sec+'</small></div><p class="fd">'+least.zona+'. '+shortName(least.winner)+' ganó por '+fmt(least.margin)+' votos. Hay '+a.close+' '+(a.close===1?'sección reñida':'secciones reñidas')+' en esta zona.</p><button class="link-sec" data-jump="'+least.sec+'">Ver '+least.sec+' en mapa →</button></article>';
    document.getElementById('float-chips').innerHTML='<span class="fchip"><i class="chip-color" style="background:#EE7B22"></i><b>'+a.wins.Salazar+'</b> Salazar</span><span class="fchip"><i class="chip-color" style="background:#B94D6B"></i><b>'+a.wins.Alonso+'</b> Alonso</span><span class="fchip"><i class="chip-color" style="background:#55A6A1"></i><b>'+a.wins.Filemon+'</b> Filemón</span>';
  }
  function bindDetail(s){
    const content=document.getElementById('dp-content');
    content.querySelector('[data-close-detail]')?.addEventListener('click',closeDetail);
    content.querySelector('[data-zoom-sec]')?.addEventListener('click',()=>{
      if(state.mapHidden)setMapHidden(false);
      const layer=polyBySec.get(s.sec);
      if(layer)map.fitBounds(layer.getBounds(),{padding:[40,40],maxZoom:16});
      if(window.innerWidth<768)closeDetail();
    });
    content.querySelectorAll('[data-casilla]').forEach(btn=>{
      btn.addEventListener('click',()=>goToCasilla(s.sec, Number(btn.dataset.casilla)));
    });
  }
  function fitScope(){
    const area=scoped();
    if(area.length&&!state.mapHidden)map.fitBounds(L.featureGroup(area.map(s=>polyBySec.get(s.sec))).getBounds(),{padding:[18,18],maxZoom:16});
  }
  function setScope(z,zoom=true){
    state.scope=z;state.filter='all';
    document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('on',b.dataset.filter==='all'));
    renderSummary();refreshStyles();refreshOverlays();renderRanking();
    if(zoom)fitScope();
    const selected=state.bySec.get(state.selectedSec);
    if(!selected||!inScope(selected)){
      state.selectedSec=null;closeDetail();
      const area=scoped();
      if(window.innerWidth>=768&&area.length)selectSection((area.find(s=>!s.nodata)||area[0]).sec,false);
      else{
        document.getElementById('dp-content').style.display='none';
        document.getElementById('dp-empty').classList.add('show');
      }
    }else{
      document.getElementById('dp-content').innerHTML=buildDetailHtml(selected);
      bindDetail(selected);
    }
    refreshStyles();
  }

  function wireControls() {
    // Populate section search datalist
    const dl = document.getElementById('sec-datalist');
    dl.innerHTML = state.sections.slice().sort((a, b) => a.sec - b.sec)
      .map(s => '<option value="' + s.sec + '">Sección ' + s.sec + (s.nodata ? ' (Sin datos)' : ' · Salazar ' + fmt(s.salazarVotes)) + '</option>').join('');

    // Search submit
    document.getElementById('map-search-form').addEventListener('submit', e => {
      e.preventDefault();
      const val = Number(document.getElementById('sec-search').value.trim());
      if (state.bySec.has(val)) {
        if (state.mapHidden) setMapHidden(false);
        selectSection(val, true);
      }
    });

    // Mode buttons
    document.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b === btn));
        refreshStyles();
      });
    });

    // Overlay toggles
    for(const [id,key] of [['toggle-casillas','showCasillas'],['toggle-labels','showLabels'],['toggle-juntas','showJuntas']]){
      document.getElementById(id).addEventListener('click',e=>{
        state[key]=!state[key];
        e.currentTarget.classList.toggle('on',state[key]);
        e.currentTarget.setAttribute('aria-pressed',String(state[key]));
        refreshOverlays();updateLegend();
      });
    }

    // Hide/show map
    document.getElementById('btn-toggle-map').addEventListener('click', () => setMapHidden(!state.mapHidden));
    document.getElementById('btn-show-map-inline').addEventListener('click', () => setMapHidden(false));

    // Reset & Geo
    document.getElementById('btn-reset').addEventListener('click', () => {
      fitScope();
    });
    document.getElementById('btn-geo').addEventListener('click', locateUser);

    // Legend collapse
    document.getElementById('legend-toggle').addEventListener('click', () => {
      const el = document.getElementById('map-legend');
      const collapsed = el.classList.toggle('collapsed');
      document.getElementById('legend-caret').textContent = collapsed ? '+' : '−';
      document.getElementById('legend-toggle').setAttribute('aria-expanded', String(!collapsed));
    });

    // Backdrop close on mobile
    document.getElementById('detail-backdrop').addEventListener('click', closeDetail);

    document.addEventListener('click',e=>{
      const jump=e.target.closest('[data-jump]');
      if(jump){
        if(state.mapHidden)setMapHidden(false);
        document.getElementById('mapa').scrollIntoView({behavior:'smooth',block:'start'});
        selectSection(Number(jump.dataset.jump),true);
      }
      const sc=e.target.closest('[data-scope]');
      if(sc)setScope(sc.dataset.scope,true);
    });
    document.addEventListener('change',e=>{
      if(e.target.matches('.scope-select')&&e.target.value)setScope(e.target.value,true);
    });

    // Ranking filters
    document.querySelectorAll('[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.filter = btn.dataset.filter;
        document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('on', b === btn));
        renderRanking();
      });
    });
    document.getElementById('rank-more').addEventListener('click',()=>{
      state.rankExpanded=!state.rankExpanded;renderRanking();
      if(!state.rankExpanded)document.getElementById('ranking').scrollIntoView({behavior:'smooth',block:'start'});
    });
    document.getElementById('rank-search').addEventListener('input', e => {
      state.rankQuery = e.target.value;
      renderRanking();
    });

    document.querySelectorAll('.fold-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        const body = document.getElementById(btn.getAttribute('aria-controls'));
        if (body) body.hidden = open;
        btn.closest('.fold-card')?.classList.toggle('is-collapsed', open);
      });
    });

    initIntro();

    // Restore map hidden preference
    try {
      if (localStorage.getItem('casilla_map_hidden') === '1') setMapHidden(true);
    } catch (_) {}
  }

  function goToMap() {
    if (state.mapHidden) setMapHidden(false);
    document.getElementById('mapa').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function initIntro() {
    const track = document.getElementById('intro-track');
    const viewport = document.getElementById('intro-viewport');
    const dots = document.getElementById('intro-dots');
    const slides = [...track.children];
    let index = 0;
    const render = () => {
      track.style.transform = 'translateX(' + (-index * 100) + '%)';
      dots.innerHTML = slides.map((_, n) => '<i class="' + (n === index ? 'on' : '') + '"></i>').join('');
      document.getElementById('intro-prev').disabled = index === 0;
      document.getElementById('intro-next').disabled = index === slides.length - 1;
    };
    const go = n => { index = Math.max(0, Math.min(slides.length - 1, n)); render(); };
    document.getElementById('intro-prev').addEventListener('click', () => go(index - 1));
    document.getElementById('intro-next').addEventListener('click', () => go(index + 1));
    document.getElementById('intro-skip').addEventListener('click', goToMap);
    document.getElementById('intro-map').addEventListener('click', goToMap);
    document.addEventListener('keydown', e => {
      if (e.target.closest('input,select,textarea')) return;
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    });
    let startX = null;
    viewport.addEventListener('touchstart', e => { startX = e.changedTouches[0].clientX; }, { passive: true });
    viewport.addEventListener('touchend', e => {
      if (startX == null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (dx < -40) go(index + 1);
      if (dx > 40) go(index - 1);
      startX = null;
    });
    render();
  }

  async function boot() {
    const [cab, juntas] = await Promise.all([
      fetch('data/cabecera.json').then(r => r.json()),
      fetch('data/juntas.json').then(r => r.json()).catch(() => ({ estado: 'pendiente', juntas: [], features: [] })),
    ]);

    const allFeatures = [...(cab.features || []), ...(juntas.features || [])];
    processFeatures(allFeatures);
    juntasMeta=juntas;
    initMap();
    renderSummary();
    renderRanking();
    renderJuntas(juntas);
    wireControls();
    window.CasillaApp = {
      openSection(sec) { selectSection(sec, false); },
    };

    // On tablet/desktop, pre-select #1 section (1720) in side panel so it looks alive immediately
    if (window.innerWidth >= 768 && state.sections.length) {
      selectSection(1720, false);
    }
  }

  boot().catch(err => {
    console.error(err);
    const el = document.getElementById('leaflet-map');
    if (el) el.innerHTML = '<div style="padding:24px;font-size:14px">No se pudieron cargar los datos. Abre el sitio desde un servidor estático (Netlify, GitHub Pages o <code>python3 -m http.server</code>).</div>';
  });
})();

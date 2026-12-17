/* Demo interactivo · Barbería Don Chucho (datos de ejemplo) */
(function () {
'use strict';

// ---------- Datos de ejemplo ----------
// Fechas relativas: hoy = fecha real del dispositivo al abrir el demo.
function isoOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
var TODAY = isoOf(new Date());
var SUN_TODAY = new Date().getDay() === 0;
// "Ahora" del demo: 2:40 p.m. entre semana; en domingo (cierra 3:00 p.m.) 11:40 a.m. para que el día se vea lleno.
var NOW = SUN_TODAY ? 11 * 60 + 40 : 14 * 60 + 40;
function nowTxt() { return SUN_TODAY ? '11:40 a.m.' : '2:40 p.m.'; }
var DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
var DOWL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
var MONS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

var SERVICES = [
  { id: 'clasico', name: 'Corte clásico', dur: 45, price: 180, icon: 'scissors', note: '' },
  { id: 'cortebarba', name: 'Corte y barba', dur: 70, price: 280, icon: 'sparkle', note: '' },
  { id: 'barba', name: 'Arreglo de barba', dur: 30, price: 130, icon: 'drop', note: 'toalla caliente' },
  { id: 'nino', name: 'Corte de niño', dur: 35, price: 150, icon: 'smiley', note: 'hasta 12 años' },
  { id: 'navaja', name: 'Afeitado con navaja', dur: 40, price: 160, icon: 'hand-soap', note: '' },
  { id: 'rapado', name: 'Rapado a máquina', dur: 25, price: 120, icon: 'wind', note: '' }
];
var BARBERS = [
  { id: 'any', name: 'Sin preferencia', short: 'Sin preferencia', role: 'El primero libre' },
  { id: 'ch', name: 'Don Chucho', short: 'Chucho', role: 'Dueño', ini: 'Ch', bg: '#1B2A4A', fg: '#FFFFFF', col: '#1B2A4A' },
  { id: 'lm', name: 'Luis', short: 'Luis', role: 'Barbero', ini: 'LM', bg: '#3A4A6B', fg: '#FFFFFF', col: '#3A4A6B' },
  { id: 'mt', name: 'Marco', short: 'Marco', role: 'Barbero', ini: 'MT', bg: '#6B7690', fg: '#FFFFFF', col: '#6B7690' }
];
var REAL_BARBERS = ['ch', 'lm', 'mt'];

function seedAppts() {
  var a = [], n = 0;
  function add(date, time, barber, client, service, extra) {
    var s = svc(service);
    var o = { id: 's' + (++n), date: date, time: time, barber: barber, client: client, service: service, price: s.price, dur: s.dur, seed: true };
    if (extra) for (var k in extra) o[k] = extra[k];
    a.push(o);
  }
  var isSun = function (d) { return dt(d).getDay() === 0; };
  // Plantillas: D0 = agenda de hoy, D1 = mañana (con recordatorios), DX = días siguientes, SUN = domingo (10 a.m. a 3 p.m.)
  var D0 = [
    ['10:00', 'ch', 'Andrés Luna', 'clasico'], ['10:00', 'lm', 'Raúl Castillo', 'rapado'], ['10:45', 'mt', 'Jorge Méndez', 'clasico'],
    ['11:30', 'ch', 'Marco Antonio Ruiz', 'cortebarba'], ['12:15', 'lm', 'Iván Ortega', 'clasico'], ['13:00', 'mt', 'Saúl Jiménez', 'nino'],
    ['13:45', 'ch', 'Tomás Aguilar', 'barba'], ['14:30', 'mt', 'Rodrigo Peña', 'navaja'], ['16:00', 'ch', 'Emiliano Cruz', 'cortebarba'],
    ['16:45', 'lm', 'Saúl Jiménez', 'nino'], ['17:30', 'mt', 'Pablo Herrera', 'barba'], ['18:15', 'ch', 'Tomás Aguilar', 'clasico'],
    ['18:15', 'lm', 'Iván Ortega', 'clasico']
  ];
  var D1 = [
    ['10:00', 'lm', 'Andrés Luna', 'clasico', { rem: true }], ['10:45', 'mt', 'Saúl Jiménez', 'nino', { rem: true, confirmed: true }],
    ['11:30', 'ch', 'Marco Antonio Ruiz', 'cortebarba'], ['13:00', 'mt', 'Jorge Méndez', 'clasico'],
    ['14:30', 'lm', 'Iván Ortega', 'clasico', { rem: true }], ['16:00', 'lm', 'Emiliano Cruz', 'barba'],
    ['17:30', 'mt', 'Pablo Herrera', 'barba', { rem: true, confirmed: true }], ['18:15', 'mt', 'Raúl Castillo', 'rapado'],
    ['19:00', 'ch', 'Rodrigo Peña', 'clasico']
  ];
  var DX = [
    [['10:00', 'ch', 'Andrés Luna', 'clasico'], ['11:30', 'lm', 'Pablo Herrera', 'cortebarba'], ['17:30', 'mt', 'Iván Ortega', 'clasico'], ['18:15', 'ch', 'Emiliano Cruz', 'cortebarba']],
    [['10:00', 'lm', 'Saúl Jiménez', 'nino'], ['10:45', 'ch', 'Jorge Méndez', 'cortebarba'], ['12:15', 'mt', 'Raúl Castillo', 'clasico'], ['13:00', 'lm', 'Tomás Aguilar', 'clasico'], ['16:00', 'ch', 'Andrés Luna', 'cortebarba'], ['17:30', 'mt', 'Marco Antonio Ruiz', 'barba']]
  ];
  var SUN = [['10:00', 'lm', 'Andrés Luna', 'clasico'], ['10:45', 'ch', 'Iván Ortega', 'clasico'], ['11:30', 'mt', 'Saúl Jiménez', 'nino'], ['12:15', 'lm', 'Pablo Herrera', 'barba'], ['13:00', 'ch', 'Jorge Méndez', 'cortebarba'], ['13:00', 'mt', 'Raúl Castillo', 'clasico']];
  var SUN1 = [['10:00', 'lm', 'Andrés Luna', 'clasico', { rem: true }], ['10:45', 'ch', 'Marco Antonio Ruiz', 'cortebarba'], ['10:45', 'mt', 'Saúl Jiménez', 'nino', { rem: true, confirmed: true }],
    ['11:30', 'ch', 'Jorge Méndez', 'clasico'], ['12:15', 'lm', 'Iván Ortega', 'clasico', { rem: true }], ['12:15', 'mt', 'Pablo Herrera', 'barba', { rem: true, confirmed: true }],
    ['13:00', 'ch', 'Emiliano Cruz', 'barba'], ['13:00', 'lm', 'Raúl Castillo', 'rapado']];
  for (var i = 0; i < 7; i++) {
    var d = addDays(TODAY, i), tpl;
    if (isSun(d)) tpl = i === 0 ? SUN : i === 1 ? SUN1 : SUN;
    else if (i === 0) tpl = D0;
    else if (i === 1) tpl = D1;
    else tpl = DX[i % 2];
    tpl.forEach(function (r) { add(d, r[0], r[1], r[2], r[3], r[4]); });
  }
  return a;
}

var CLIENTS = [
  { id: 'jorge', name: 'Jorge Méndez', ini: 'JM', phone: '222 307 5518', since: '2023', freq: 3, due: true, visits: 18,
    notes: ['Degradado bajo, número 2 en los lados', 'Arriba con tijera, sin máquina', 'Barba delineada, nada de navaja en el cuello', 'Prefiere a Don Chucho'],
    hist: [
      [21, 'clasico', 'ch'], [42, 'cortebarba', 'ch'], [63, 'clasico', 'lm'],
      [84, 'clasico', 'ch'], [105, 'cortebarba', 'ch'], [126, 'clasico', 'mt'],
      [147, 'clasico', 'ch'], [168, 'barba', 'ch']
    ] },
  { id: 'andres', name: 'Andrés Luna', ini: 'AL', phone: '222 514 2093', since: '2024', freq: 4, visits: 11,
    notes: ['Clásico con raya de lado', 'Patillas rectas'],
    hist: [[27, 'clasico', 'lm'], [55, 'clasico', 'ch'], [83, 'cortebarba', 'lm'], [111, 'clasico', 'lm']] },
  { id: 'saul', name: 'Saúl Jiménez', ini: 'SJ', phone: '222 690 4417', since: '2022', freq: 3, visits: 26,
    notes: ['Es el papá de Saúlito (8 años)', 'Al niño le gusta ver caricaturas mientras lo cortan'],
    hist: [[20, 'nino', 'mt'], [41, 'nino', 'mt'], [62, 'nino', 'lm'], [83, 'nino', 'mt']] },
  { id: 'ivan', name: 'Iván Ortega', ini: 'IO', phone: '222 145 8830', since: '2025', freq: 3, visits: 9,
    notes: ['Degradado medio', 'Diseño de línea del lado izquierdo'],
    hist: [[19, 'clasico', 'lm'], [40, 'clasico', 'lm'], [61, 'clasico', 'mt']] },
  { id: 'emiliano', name: 'Emiliano Cruz', ini: 'EC', phone: '222 803 1265', since: '2024', freq: 4, visits: 14,
    notes: ['Barba cuadrada', 'Usa aceite de barba'],
    hist: [[28, 'cortebarba', 'ch'], [56, 'barba', 'lm'], [82, 'cortebarba', 'ch']] },
  { id: 'pablo', name: 'Pablo Herrera', ini: 'PH', phone: '222 377 9054', since: '2025', freq: 5, visits: 6,
    notes: ['Barba larga, solo recorte'],
    hist: [[35, 'barba', 'mt'], [70, 'barba', 'mt']] },
  { id: 'tomas', name: 'Tomás Aguilar', ini: 'TA', phone: '222 228 6701', since: '2021', freq: 3, visits: 31,
    notes: ['Corte clásico, tijera arriba', 'Cliente desde que abrió la barbería'],
    hist: [[21, 'clasico', 'ch'], [42, 'barba', 'ch'], [63, 'clasico', 'ch'], [84, 'clasico', 'lm']] },
  { id: 'raul', name: 'Raúl Castillo', ini: 'RC', phone: '222 461 3382', since: '2025', freq: 2, visits: 8,
    notes: ['Rapado número 1'],
    hist: [[14, 'rapado', 'lm'], [28, 'rapado', 'mt']] },
  { id: 'marcoa', name: 'Marco Antonio Ruiz', ini: 'MR', phone: '222 735 0146', since: '2023', freq: 4, visits: 15,
    notes: ['Corte y barba', 'Barba con toalla caliente'],
    hist: [[27, 'cortebarba', 'ch'], [55, 'cortebarba', 'ch'], [83, 'cortebarba', 'mt']] },
  { id: 'rodrigo', name: 'Rodrigo Peña', ini: 'RP', phone: '222 590 7728', since: '2024', freq: 4, visits: 10,
    notes: ['Afeitado con navaja, piel sensible'],
    hist: [[28, 'navaja', 'mt'], [56, 'navaja', 'mt']] }
];

// ---------- Utilidades ----------
function histLabel(ago) { var d = dt(addDays(TODAY, -ago)); return [d.getDate() + ' ' + MONS[d.getMonth()], String(d.getFullYear())]; }
function svc(id) { for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].id === id) return SERVICES[i]; return SERVICES[0]; }
function barber(id) { for (var i = 0; i < BARBERS.length; i++) if (BARBERS[i].id === id) return BARBERS[i]; return BARBERS[1]; }
function dt(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addDays(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return iso(d); }
function dayList() { var r = []; for (var i = 0; i < 7; i++) r.push(addDays(TODAY, i)); return r; }
function longDate(s) { var d = dt(s); return DOWL[d.getDay()] + ' ' + d.getDate() + ' de ' + MON[d.getMonth()]; }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function mins(t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function t12(t) { var m = mins(t), h = Math.floor(m / 60), mm = m % 60; var h12 = h % 12; if (h12 === 0) h12 = 12; return h12 + ':' + String(mm).padStart(2, '0'); }
function per(t) { return mins(t) >= 720 ? 'p.m.' : 'a.m.'; }
function t12p(t) { return t12(t) + ' ' + per(t); }
function durTxt(d) { if (d < 60) return d + ' min'; var h = Math.floor(d / 60), m = d % 60; return h + ' h' + (m ? ' ' + m + ' min' : ''); }
function money(n) { return '$' + n.toLocaleString('es-MX'); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
function slotsFor(date) {
  var sun = dt(date).getDay() === 0;
  var end = sun ? 15 * 60 : 20 * 60;
  var r = [];
  for (var m = 10 * 60; m < end; m += 45) { if (m >= 14 * 60 && m < 16 * 60) continue; r.push(hhmm(m)); }
  return r;
}
function dayClose(date) { return dt(date).getDay() === 0 ? 15 * 60 : 20 * 60; }

// ---------- Estado ----------
var KEY = 'donchucho-demo-v2';
var store = load();
function fresh() {
  return { day: TODAY, appts: seedAppts(), bookings: [], draft: { service: 'cortebarba', barber: 'ch', date: addDays(TODAY, 1), time: '17:30', name: 'Diego Ramírez', phone: '222 418 7735', notes: '' }, lastBooking: null, seenNew: false };
}
function load() {
  try { var s = localStorage.getItem(KEY); if (s) { var o = JSON.parse(s); if (o && o.appts && o.day === TODAY) return o; } // datos de otro día: se descartan
  } catch (e) {}
  try { localStorage.removeItem('donchucho-demo-v1'); } catch (e) {}
  return fresh();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }

function allAppts() { return store.appts.concat(store.bookings); }
function apptsOn(date, b) { return allAppts().filter(function (a) { return a.date === date && (!b || b === 'all' || a.barber === b); }); }

// ¿Está libre el barbero b para empezar a las t y durar dur?
function isFree(date, b, t, dur) {
  var start = mins(t), end = start + dur;
  if (end > dayClose(date) && end > start + 0) { if (end > dayClose(date) + 15) return false; }
  if (date === TODAY && start <= NOW) return false; // horas que ya pasaron según la hora del demo
  var list = apptsOn(date, b);
  for (var i = 0; i < list.length; i++) {
    var s = mins(list[i].time), e = s + (list[i].dur || 45);
    if (start < e && s < end) return false;
  }
  return true;
}
function slotState(date, bsel, t, dur) {
  if (bsel === 'any') {
    for (var i = 0; i < REAL_BARBERS.length; i++) if (isFree(date, REAL_BARBERS[i], t, dur)) return { free: true, barber: REAL_BARBERS[i] };
    return { free: false };
  }
  return { free: isFree(date, bsel, t, dur), barber: bsel };
}

// ---------- Navegación ----------
var ui = { stack: ['home'], mode: 'cliente', ownerTab: 'agenda', agendaDate: TODAY, agendaFilter: 'all', msg: null, clientId: null, clientQuery: '' };
var CLIENT_SCREENS = { home: 1, servicio: 1, horario: 1, datos: 1, confirmacion: 1 };
var screensEl = document.getElementById('screens');
var navEl = document.getElementById('ownernav');
var barEl = document.getElementById('demobar');
var current = null; // elemento visible

function currentScreen() { return ui.stack[ui.stack.length - 1]; }

function go(name, opts) {
  opts = opts || {};
  if (opts.replace) ui.stack[ui.stack.length - 1] = name; else ui.stack.push(name);
  try { history.pushState({ i: ui.stack.length }, ''); } catch (e) {}
  render(opts.back ? 'back' : 'fwd');
}
function back() {
  if (ui.stack.length > 1) { ui.stack.pop(); render('back'); return true; }
  return false;
}
window.addEventListener('popstate', function () {
  if (ui.stack.length > 1) { ui.stack.pop(); render('back'); }
  else { try { history.pushState({ i: 1 }, ''); } catch (e) {} }
});
try { history.replaceState({ i: 1 }, ''); history.pushState({ i: 1 }, ''); } catch (e) {}

function setMode(mode) {
  if (mode === ui.mode && CLIENT_SCREENS[currentScreen()] === (mode === 'cliente')) return;
  ui.mode = mode;
  if (mode === 'dueno') {
    ui.stack = ['agenda']; ui.ownerTab = 'agenda';
    if (store.bookings.length && !store.seenNew) { ui.agendaDate = store.bookings[store.bookings.length - 1].date; }
    store.seenNew = true; save();
    render('fade');
  } else {
    ui.stack = ['home']; render('fade');
  }
}

function ownerGo(tab) {
  ui.ownerTab = tab;
  ui.stack = [tab];
  render('fade');
}

// ---------- Render ----------
function render(anim) {
  var name = currentScreen();
  var isOwner = !CLIENT_SCREENS[name];
  ui.mode = isOwner ? 'dueno' : 'cliente';
  var html = SCREENS[name]();
  var el = document.createElement('section');
  el.className = 'scr' + (name === 'home' ? ' home dark-bg' : '') + (name === 'mensaje' ? ' msg-scr' : '');
  el.dataset.screen = name;
  el.innerHTML = html;
  var prev = current;
  screensEl.appendChild(el);
  if (anim === 'fwd') el.classList.add('enter-r');
  else if (anim === 'back') el.classList.add('enter-l');
  else if (anim === 'fade') el.classList.add('fade');
  // forzar reflow
  void el.offsetWidth;
  requestAnimationFrame(function () {
    el.classList.remove('enter-r', 'enter-l', 'fade');
    if (prev) {
      if (anim === 'fwd') prev.classList.add('exit-l');
      else if (anim === 'back') prev.classList.add('exit-r');
      else prev.classList.add('fade');
      setTimeout(function () { if (prev.parentNode) prev.parentNode.removeChild(prev); }, 340);
    }
  });
  if (!anim && prev) prev.parentNode.removeChild(prev);
  current = el;
  store.ui = { stack: ui.stack, agendaDate: ui.agendaDate, agendaFilter: ui.agendaFilter, msg: ui.msg, clientId: ui.clientId, newClientBooking: ui.newClientBooking };
  save();
  // limpiar pantallas viejas
  Array.prototype.forEach.call(screensEl.querySelectorAll('.scr'), function (s) { if (s !== el && s !== prev && s.parentNode) s.parentNode.removeChild(s); });

  // barra superior
  var light = name === 'home';
  barEl.classList.toggle('light', light);
  barEl.classList.toggle('dark', !light);
  Array.prototype.forEach.call(barEl.querySelectorAll('.seg-b'), function (b) { b.classList.toggle('on', b.dataset.mode === ui.mode); });
  var badge = document.getElementById('badge');
  var unseen = store.bookings.length && !store.seenNew;
  badge.hidden = !unseen;
  badge.textContent = store.bookings.length;

  // navegación del dueño
  if (isOwner) {
    navEl.hidden = false;
    var tabs = [['agenda', 'calendar-dots', 'Agenda'], ['recordatorios', 'bell', 'Recordatorios'], ['clientes', 'users', 'Clientes'], ['mipagina', 'storefront', 'Mi página']];
    var active = name === 'mensaje' ? (ui.msg && ui.msg.from) || 'recordatorios' : name === 'ficha' ? 'clientes' : name;
    navEl.innerHTML = tabs.map(function (t) { return '<button data-tab="' + t[0] + '" class="' + (t[0] === active ? 'on' : '') + '">' + ic(t[1], 23) + t[2] + '</button>'; }).join('');
  } else navEl.hidden = true;

  bind(el, name);
  if (name === 'agenda' && store.bookings.length) {
    var nc = el.querySelector('.card.new');
    if (nc) setTimeout(function () { nc.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 380);
  }
}

function topFlow(step) {
  var st = '';
  for (var i = 1; i <= 3; i++) st += '<span class="' + (i <= step ? 'on' : '') + '"></span>';
  return '<div class="top"><button class="back" data-back aria-label="Atrás">' + ic('arrow-left', 19) + '</button><div class="brand-mini">Barbería <b>Don Chucho</b></div><div class="steps">' + st + '</div></div>';
}

// ---------- Pantallas ----------
var SCREENS = {};

SCREENS.home = function () {
  function fsvc(id) { var s = svc(id); return '<button class="svc" data-svc="' + id + '">' + ic(s.icon, 22) + '<div class="n">' + s.name + '</div><div class="p">' + money(s.price) + '</div><div class="d">' + durTxt(s.dur) + '</div></button>'; }
  return '<div class="scroll">'
    + '<div class="hero"><button class="ig" aria-label="Instagram">' + ic('instagram-logo', 18) + '</button>'
    + '<div class="open"><span class="dot"></span>' + (SUN_TODAY ? 'Abierto · cierra 3:00 p.m.' : 'Abierto · cierra 8:00 p.m.') + '</div>'
    + '<div class="brand">' + mono(60, '#F5EFE5') + '<div class="kicker">Barbería</div><h1>Don <em>Chucho</em></h1><div class="tag">Cortes con oficio desde 2012</div></div></div>'
    + '<div class="home-body"><div class="facts">'
    + '<div>' + ic('map-pin', 17) + '<span>Av. 25 Poniente 512, Col. Santa María, Puebla</span></div>'
    + '<div>' + ic('clock', 17) + '<span>Lun a sáb 10:00 a.m. – 8:00 p.m.<br>Domingo 10:00 a.m. – 3:00 p.m.</span></div>'
    + '</div><div class="cta"><button class="btn primary" data-go="servicio">' + ic('calendar-plus', 20) + 'Agendar cita</button></div>'
    + '<div class="svcs"><div class="hd"><h2>Servicios destacados</h2><button data-go="servicio">Ver todos ' + ic('arrow-right', 14) + '</button></div><div class="grid">'
    + fsvc('clasico') + fsvc('cortebarba') + fsvc('barba')
    + '</div></div>'
    + '<div class="home-foot"><button class="btn" data-mode-go="dueno">' + ic('calendar-dots', 19) + 'Ver cómo lo ve el dueño</button><div class="home-tag">Demo · datos de ejemplo</div></div>'
    + '</div></div>';
};

SCREENS.servicio = function () {
  var d = store.draft;
  var rows = SERVICES.map(function (s) {
    var sel = d.service === s.id;
    var dd = durTxt(s.dur) + (s.note ? ' · ' + s.note : '');
    return '<button class="row' + (sel ? ' sel' : '') + '" data-svc="' + s.id + '" aria-pressed="' + sel + '"><div class="ibox">' + ic(s.icon, 22) + '</div><div class="t"><div class="n">' + s.name + '</div><div class="d">' + ic('clock', 13) + dd + '</div></div><div class="p">' + money(s.price) + '</div><div class="radio">' + (sel ? ic('check', 13) : '') + '</div></button>';
  }).join('');
  var s = svc(d.service);
  return topFlow(1) + '<div class="scroll pb-cta"><div class="wrap"><div class="eyebrow lbl">Paso 1 de 3</div><div class="h1">¿Qué te<br>vamos a hacer?</div><div class="list">' + rows + '</div></div></div>'
    + '<div class="bottom"><div class="sum"><span>' + s.name + ' · ' + durTxt(s.dur) + '</span><b>' + money(s.price) + '</b></div><button class="btn primary" data-go="horario">Continuar ' + ic('arrow-right', 18) + '</button></div>';
};

SCREENS.horario = function () {
  var d = store.draft, s = svc(d.service);
  var bbs = BARBERS.map(function (b) {
    var sel = d.barber === b.id;
    var av = b.id === 'any' ? '<div class="av" style="width:46px;height:46px;background:#EEF0F4">' + ic('users-three', 22, '#1B2A4A') + '</div>'
      : '<div class="av" style="width:46px;height:46px;background:' + b.bg + ';color:' + b.fg + ';font-size:16px">' + b.ini + '</div>';
    return '<button class="bb' + (sel ? ' sel' : '') + '" data-barber="' + b.id + '">' + av + '<div class="n">' + (b.id === 'any' ? 'Sin<br>preferencia' : b.name.replace(' ', '<br>')) + '</div><div class="r">' + b.role + '</div></button>';
  }).join('');
  var days = dayList().map(function (ds) {
    var x = dt(ds);
    return '<button class="day' + (d.date === ds ? ' sel' : '') + '" data-date="' + ds + '"><span class="w">' + DOW[x.getDay()] + '</span><span class="d">' + x.getDate() + '</span></button>';
  }).join('');
  var slots = slotsFor(d.date);
  var anyFree = false;
  var sl = slots.map(function (t) {
    var st = slotState(d.date, d.barber, t, s.dur);
    if (st.free) anyFree = true;
    var sel = st.free && d.time === t;
    return '<button class="slot' + (!st.free ? ' busy' : '') + (sel ? ' sel' : '') + '" data-time="' + t + '"' + (!st.free ? ' disabled aria-label="' + t12(t) + ' ocupado"' : '') + '>' + t12(t) + '</button>';
  }).join('');
  var timeOk = d.time && slotState(d.date, d.barber, d.time, s.dur).free;
  var dx = dt(d.date);
  var sumTxt = timeOk ? cap(DOWL[dx.getDay()]) + ' ' + dx.getDate() + ' · ' + t12p(d.time) + ' · ' + (d.barber === 'any' ? 'Sin preferencia' : barber(d.barber).name) : 'Elige una hora disponible';
  return topFlow(2) + '<div class="scroll pb-cta"><div class="wrap"><div class="eyebrow lbl">Paso 2 de 3</div><div class="h1">¿Con quién<br>y a qué hora?</div>'
    + '<div class="sec"><h3>Barbero</h3></div><div class="barbers">' + bbs + '</div>'
    + '<div class="sec"><h3>Día</h3><span class="m">' + cap(MON[dx.getMonth()]) + ' ' + dx.getFullYear() + '</span></div><div class="days">' + days + '</div>'
    + '<div class="sec"><h3>Hora · ' + DOWL[dx.getDay()] + ' ' + dx.getDate() + '</h3><span class="m2">' + s.name + '</span></div>'
    + (anyFree ? '<div class="slots">' + sl + '</div>' : '<div class="empty">Ya no hay horarios libres este día. Prueba con otro día u otro barbero.</div>')
    + '<div class="legend"><span><i class="sw"></i>Libre</span><span><i class="sw" style="border-style:dashed;background:transparent"></i>Ocupado</span><span><i class="sw" style="background:var(--terra);border-color:var(--terra)"></i>Tu hora</span></div>'
    + '</div></div>'
    + '<div class="bottom"><div class="sum"><span>' + sumTxt + '</span><b>' + money(s.price) + '</b></div><button class="btn primary" data-go="datos"' + (timeOk ? '' : ' disabled') + '>Continuar ' + ic('arrow-right', 18) + '</button></div>';
};

function assignedBarber() {
  var d = store.draft, s = svc(d.service);
  if (d.barber !== 'any') return d.barber;
  var st = slotState(d.date, 'any', d.time, s.dur);
  return st.barber || 'ch';
}

SCREENS.datos = function () {
  var d = store.draft, s = svc(d.service), b = barber(assignedBarber());
  return topFlow(3) + '<div class="scroll pb-cta"><div class="wrap"><div class="eyebrow lbl">Paso 3 de 3</div><div class="h1">¿A nombre<br>de quién?</div>'
    + '<div class="sub" style="margin-top:10px">Solo tu nombre y tu <i>WhatsApp</i>. No necesitas crear cuenta ni bajar ninguna <i>app</i>.</div>'
    + '<div class="res"><div class="k">Tu cita</div><div class="pr">' + money(s.price) + '</div><div class="s">' + s.name + '</div><div class="m">'
    + '<div>' + ic('calendar-blank', 16, '#C9D3E6') + cap(longDate(d.date)) + ' · ' + t12p(d.time) + '</div>'
    + '<div>' + ic('user', 16, '#C9D3E6') + 'Con ' + b.name + (d.barber === 'any' ? ' (asignado)' : '') + ' · ' + durTxt(s.dur) + '</div></div>'
    + '<div class="wm">' + ic('scissors', 110) + '</div></div>'
    + '<div class="form">'
    + '<div class="f"><label for="f-name">Tu nombre</label><div class="inp">' + ic('user', 19) + '<input id="f-name" autocomplete="name" value="' + esc(d.name) + '" placeholder="Nombre y apellido"></div></div>'
    + '<div class="f"><label for="f-phone">Tu <i>WhatsApp</i></label><div class="inp"><span class="pre">+52</span><input id="f-phone" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(d.phone) + '" placeholder="222 000 0000"></div></div>'
    + '<div class="f"><label for="f-notes">¿Algo que debamos saber? <span style="font-weight:400;color:var(--muted)">(opcional)</span></label><div class="inp"><input id="f-notes" value="' + esc(d.notes) + '" placeholder="Ej. degradado bajo, número 2"></div></div>'
    + '</div><div class="err" id="err" hidden></div>'
    + '<div class="note">' + ic('lock-simple', 17, null, 'margin-top:1px') + '<span>Usamos tu número solo para confirmar tu cita y mandarte el recordatorio.</span></div>'
    + '</div></div>'
    + '<div class="bottom"><button class="btn primary" data-confirm>' + ic('check', 19) + 'Confirmar cita</button></div>';
};

SCREENS.confirmacion = function () {
  var bk = store.lastBooking ? store.bookings.filter(function (b) { return b.id === store.lastBooking; })[0] : null;
  if (!bk) return SCREENS.home();
  var s = svc(bk.service), b = barber(bk.barber);
  return '<div class="scroll"><div class="topc">' + mono(30, '#1B1814') + '<div class="t">Barbería <i>Don Chucho</i></div></div>'
    + '<div class="ok"><div class="ring">' + ic('check', 36) + '</div><div class="h1">¡Listo, te esperamos!</div>'
    + '<div class="sub">Tu cita quedó apartada, ' + esc(firstName(bk.client)) + '. Te mandamos la confirmación por <i>WhatsApp</i>.</div></div>'
    + '<div class="ticket"><div class="hd"><div class="n">' + s.name + '</div><div class="p">' + money(bk.price) + '</div></div><div class="perf"></div><div class="dl">'
    + '<div class="r">' + ic('calendar-blank', 19, '#1B2A4A') + '<span class="k">Día</span><span class="v">' + cap(longDate(bk.date)) + '</span></div>'
    + '<div class="r">' + ic('clock', 19, '#1B2A4A') + '<span class="k">Hora</span><span class="v">' + t12p(bk.time) + ' · ' + durTxt(bk.dur) + '</span></div>'
    + '<div class="r">' + ic('user', 19, '#1B2A4A') + '<span class="k">Barbero</span><span class="v">' + b.name + '</span></div>'
    + '<div class="r">' + ic('phone', 19, '#1B2A4A') + '<span class="k"><i>WhatsApp</i></span><span class="v">+52 ' + esc(bk.phone) + '</span></div>'
    + '<div class="r">' + ic('map-pin', 19, '#1B2A4A') + '<span class="k">Dónde</span><span class="v">Av. 25 Poniente 512</span></div>'
    + '</div></div>'
    + '<div class="acts"><button class="btn dark" data-ics>' + ic('calendar-plus', 20) + 'Agregar a mi calendario</button>'
    + '<button class="btn outline" data-map>' + ic('navigation-arrow', 19) + 'Cómo llegar</button></div>'
    + '<button class="owner-cta" data-mode-go="dueno"><div class="t"><div class="a">Ver cómo lo ve el dueño</div><div class="b">Tu cita ya aparece en la agenda de la barbería.</div></div><div class="go">' + ic('arrow-right', 19, '#fff') + '</div></button>'
    + '<div class="folio">FOLIO DC-' + bk.date.slice(5).replace('-', '') + '-' + bk.time.replace(':', '') + '</div>'
    + '<button class="linkbtn" data-again>Agendar otra cita</button>'
    + '<div style="height:24px"></div></div>';
};

function ownerHead() {
  return '<div class="obar"><div class="l">' + mono(34, '#1B1814') + '<div class="n">Barbería <i>Don Chucho</i><small>Panel del negocio</small></div></div><div class="chip-owner">Don Chucho</div></div>';
}

SCREENS.agenda = function () {
  var date = ui.agendaDate, f = ui.agendaFilter;
  var list = apptsOn(date, f).sort(function (a, b) { return mins(a.time) - mins(b.time) || a.barber.localeCompare(b.barber); });
  var all = apptsOn(date);
  var income = all.reduce(function (t, a) { return t + a.price; }, 0);
  var attended = all.filter(function (a) { return date === TODAY && mins(a.time) + a.dur <= NOW; }).length;
  var newOnes = store.bookings.filter(function (b) { return b.date === date; });
  var dx = dt(date);
  var rows = list.map(function (a) {
    var b = barber(a.barber), s = svc(a.service);
    return '<div class="ap"><div class="t">' + t12(a.time) + '<small>' + per(a.time) + '</small></div><div class="ln"></div>'
      + '<button class="card' + (a.isNew ? ' new' : '') + '" data-client-name="' + esc(a.client) + '" style="border-left-color:' + b.col + '"><div style="min-width:0"><div class="c">' + esc(a.client) + (a.isNew ? '<span class="pill-new">Nueva</span>' : '') + '</div><div class="s">' + s.name + ' · ' + money(a.price) + '</div></div>'
      + '<div class="b"><span class="av" style="background:' + b.bg + ';color:' + b.fg + '">' + b.ini + '</span>' + b.short + '</div></button></div>';
  }).join('');
  var filters = [['all', 'Todos', ''], ['ch', 'Chucho',  '#1B2A4A'], ['lm', 'Luis', '#3A4A6B'], ['mt', 'Marco', '#6B7690']].map(function (x) {
    return '<button data-filter="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + (x[2] ? '<i class="d" style="background:' + x[2] + '"></i>' : '') + x[1] + '</button>';
  }).join('');
  var days = dayList();
  var idx = days.indexOf(date);
  var rel = idx === 0 ? 'Agenda del día' : idx === 1 ? 'Agenda de mañana' : 'Agenda';
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + '<div class="hd"><div><div class="eyebrow">' + rel + '</div><div class="h1" style="font-size:27px">' + cap(DOWL[dx.getDay()]) + ' ' + dx.getDate() + '<br>de ' + MON[dx.getMonth()] + '</div></div>'
    + '<div class="datenav"><button data-day="-1" aria-label="Día anterior"' + (idx <= 0 ? ' style="opacity:.35"' : '') + '>' + ic('caret-left', 16) + '</button><button data-day="1" aria-label="Día siguiente"' + (idx >= days.length - 1 ? ' style="opacity:.35"' : '') + '>' + ic('caret-right', 16) + '</button></div></div>'
    + (newOnes.length ? '<div class="newbanner">' + ic('sparkle', 18) + '<span><b>' + (newOnes.length === 1 ? 'Nueva cita en línea' : newOnes.length + ' citas nuevas en línea') + ':</b> ' + newOnes.map(function (n) { return esc(n.client) + ' · ' + t12p(n.time); }).join(', ') + '</span></div>' : '')
    + '<div class="stats">'
    + '<div class="st dark"><div class="k">' + ic('coins', 14, '#C9D3E6') + 'Ingreso estimado</div><div class="v">' + money(income) + '</div><div class="s">Con todas las citas</div></div>'
    + '<div class="st"><div class="k">' + ic('calendar-check', 14) + 'Citas</div><div class="v">' + all.length + '</div><div class="s">' + (date === TODAY ? attended + ' atendidas' : 'agendadas') + '</div></div>'
    + '<div class="st"><div class="k">' + ic('users-three', 14) + 'Barberos</div><div class="v">3</div><div class="s">en turno</div></div>'
    + '</div>'
    + '<div class="filters">' + filters + '</div>'
    + '<div class="sec"><h3>' + (date === TODAY ? 'Todo el día · ahora ' + nowTxt() : 'Todo el día') + '</h3></div>'
    + (rows ? '<div class="tl">' + rows + '</div>' : '<div class="empty">Sin citas este día.</div>')
    + '</div></div>';
};

function reminderMsg(a) {
  var s = svc(a.service), b = barber(a.barber);
  var when = a.date === addDays(TODAY, 1) ? 'mañana ' + longDate(a.date) : longDate(a.date);
  return 'Hola ' + firstName(a.client) + ', te recordamos tu cita ' + when + ' a las ' + t12p(a.time) + ' en Barbería Don Chucho (' + s.name.toLowerCase() + ' con ' + b.name + ').\n\n¿Nos confirmas? Responde 1 para confirmar o 2 si necesitas cambiarla.\nAv. 25 Poniente 512, Santa María';
}
function returnMsg(c) {
  return 'Hola ' + firstName(c.name) + ', ¿cómo estás? Ya pasaron ' + c.freq + ' semanas desde tu último corte en Barbería Don Chucho. ¿Te apartamos un lugar esta semana?\n\nRespóndenos por aquí y te damos hora.';
}

SCREENS.recordatorios = function () {
  var T = addDays(TODAY, 1);
  var list = apptsOn(T).sort(function (a, b) { return mins(a.time) - mins(b.time); });
  var sent = list.filter(function (a) { return a.rem; }).length;
  var pend = list.filter(function (a) { return !a.rem; });
  var done = list.filter(function (a) { return a.rem; });
  var C = 2 * Math.PI * 25;
  var ring = '<div class="pring"><svg width="58" height="58" viewBox="0 0 58 58"><circle cx="29" cy="29" r="25" fill="none" stroke="rgba(245,239,229,.18)" stroke-width="3"/><circle cx="29" cy="29" r="25" fill="none" stroke="#C9D3E6" stroke-width="3" stroke-linecap="round" stroke-dasharray="' + (C * sent / Math.max(1, list.length)).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 29 29)"/></svg><div class="tx">' + sent + '/' + list.length + '</div></div>';
  function row(a) {
    var s = svc(a.service), b = barber(a.barber);
    return '<div class="rem' + (a.isNew ? ' new' : '') + '"><div class="tm"><b>' + t12(a.time) + '</b><small>' + per(a.time) + '</small></div>'
      + '<div class="i"><div class="c">' + esc(a.client) + (a.isNew ? '<span class="pill-new">Nueva</span>' : '') + (a.confirmed ? '<span style="display:inline-flex;align-items:center;gap:3px;font-size:10.5px;color:#1B2A4A;font-weight:500">' + ic('check-circle', 12) + 'Confirmó</span>' : '') + '</div><div class="s">' + s.name + ' · ' + b.short + '</div></div>'
      + (a.rem ? '<button class="sent" data-rem="' + a.id + '">' + ic('checks', 16, '#1B2A4A') + 'Enviado</button>' : '<button class="snd" data-rem="' + a.id + '">' + ic('whatsapp-logo', 17) + '<span>Enviar<br>recordatorio</span></button>')
      + '</div>';
  }
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + '<div class="eyebrow" style="margin-top:8px;margin-bottom:6px">Recordatorios</div><div class="h1" style="font-size:27px">Citas de mañana,<br>' + longDate(T) + '</div>'
    + '<div class="prog">' + ring + '<div><div class="a">' + sent + ' de ' + list.length + ' enviados</div><div class="b">Cada botón abre tu <i>WhatsApp</i> con el mensaje ya escrito. Solo tocas enviar.</div></div></div>'
    + '<div class="sec"><h3>Por enviar</h3><span class="m2">' + pend.length + ' pendiente' + (pend.length === 1 ? '' : 's') + '</span></div>'
    + (pend.map(row).join('') || '<div class="empty">Ya enviaste todos los recordatorios.</div>')
    + (done.length ? '<div class="sec" style="margin-top:14px"><h3>Ya enviados</h3></div>' + done.map(row).join('') : '')
    + '</div></div>';
};

SCREENS.mensaje = function () {
  var m = ui.msg || {};
  var name = m.name || '', phone = m.phone || '';
  var ini = m.ini || name.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
  var text = m.text || '';
  var html = esc(text).replace(/\n/g, '<br>');
  var wa = 'https://wa.me/?text=' + encodeURIComponent(text);
  var hist = m.kind === 'return'
    ? '<div class="bub in">Gracias por el corte de la otra vez, quedé muy contento.<span class="hr">Hace 3 sem</span></div><div class="bub out">¡Con gusto, ' + esc(firstName(name)) + '! Aquí te esperamos.<span class="hr">Hace 3 sem ' + ic('checks', 14, '#3E7CA8') + '</span></div>'
    : '<div class="bub in">Buenas, ¿tendrán lugar el jueves en la tarde?<span class="hr">10:12 a.m.</span></div>'
      + '<div class="bub out">¡Claro, ' + esc(firstName(name)) + '! Te aparté tu lugar para ' + esc(m.svcName || 'tu servicio') + ' con ' + esc(m.barberName || 'tu barbero') + '.<span class="hr">10:15 a.m. ' + ic('checks', 14, '#3E7CA8') + '</span></div>'
      + '<div class="bub in">Perfecto, ahí nos vemos<span class="hr">10:16 a.m.</span></div>';
  return '<div class="mh"><button class="back" data-back aria-label="Atrás" style="width:36px;height:36px">' + ic('arrow-left', 18) + '</button>'
    + '<div class="av" style="width:40px;height:40px;background:#1B2A4A;color:#FFFFFF;font-size:14px">' + esc(ini) + '</div>'
    + '<div class="who"><div class="n">' + esc(name) + '</div><div class="s">Cliente · +52 ' + esc(phone) + '</div></div>' + ic('whatsapp-logo', 24, '#1B2A4A') + '</div>'
    + '<div class="scroll pb-nav"><div class="sim"><span>Así se ve el mensaje en tu <i>WhatsApp</i></span></div>'
    + '<div class="chat">' + hist + '</div>'
    + '<div class="draft-lbl">' + (m.kind === 'return' ? 'Recordatorio de regreso' : 'Recordatorio listo para enviar') + '</div>'
    + '<div class="chat" style="padding-top:2px"><div class="bub out draft">' + html + '<span class="hr">Borrador</span></div></div>'
    + '<div class="msg-acts"><a class="btn green" id="waopen" href="' + wa + '" target="_blank" rel="noopener">' + ic('whatsapp-logo', 20) + 'Abrir en mi <i>WhatsApp</i></a>'
    + '<div class="msg-note">' + ic('device-mobile', 15) + '<span>Se abre tu propio <i>WhatsApp</i> con el mensaje escrito. Tú eliges a quién enviarlo.</span></div>'
    + '<button class="btn outline sm" data-back>Volver</button></div></div>';
};

function clientByName(n) { for (var i = 0; i < CLIENTS.length; i++) if (CLIENTS[i].name === n) return CLIENTS[i]; return null; }
function clientById(id) { for (var i = 0; i < CLIENTS.length; i++) if (CLIENTS[i].id === id) return CLIENTS[i]; return null; }

SCREENS.clientes = function () {
  var q = ui.clientQuery.toLowerCase();
  var list = CLIENTS.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) >= 0; });
  var newClients = store.bookings.filter(function (b) { return !clientByName(b.client); });
  var rows = list.map(function (c) {
    var last = histLabel(c.hist[0][0]);
    return '<button class="cl" data-client="' + c.id + '"><div class="av" style="width:44px;height:44px;background:#1B2A4A;color:#FFFFFF;font-size:15px">' + c.ini + '</div><div class="i"><div class="n">' + c.name + (c.due ? '<span class="due">Ya le toca</span>' : '') + '</div><div class="s">Última visita ' + last[0] + ' · ' + c.visits + ' visitas</div></div>' + ic('caret-right', 16, '#A39A8E') + '</button>';
  }).join('');
  var nrows = (!q ? newClients : []).map(function (b) {
    return '<button class="cl" data-newclient="' + b.id + '"><div class="av" style="width:44px;height:44px;background:#1B2A4A;color:#fff;font-size:15px">' + esc(b.client.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase()) + '</div><div class="i"><div class="n">' + esc(b.client) + '<span class="pill-new">Nuevo</span></div><div class="s">Agendó en línea · ' + longDate(b.date) + ', ' + t12p(b.time) + '</div></div>' + ic('caret-right', 16, '#A39A8E') + '</button>';
  }).join('');
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + '<div class="eyebrow" style="margin-top:8px;margin-bottom:6px">Clientes</div><div class="h1" style="font-size:27px">' + (CLIENTS.length + newClients.length) + ' clientes</div>'
    + '<label class="search">' + ic('list', 18) + '<input id="cq" placeholder="Buscar cliente" value="' + esc(ui.clientQuery) + '"></label>'
    + '<div style="margin-top:6px">' + nrows + rows + '</div></div></div>';
};

SCREENS.ficha = function () {
  var c = ui.clientId === 'nuevo' ? null : clientById(ui.clientId);
  var nb = null;
  if (!c) { nb = store.bookings.filter(function (b) { return b.id === ui.newClientBooking; })[0]; }
  var head = '<div class="obar"><button class="back" data-back aria-label="Atrás" style="width:36px;height:36px">' + ic('arrow-left', 17) + '</button><div class="l" style="gap:8px">' + mono(30, '#1B1814') + '<div class="n">Barbería <i>Don Chucho</i><small>Ficha de cliente</small></div></div><div class="chip-owner">' + ic('pencil-simple', 15) + '</div></div>';
  if (!c && nb) {
    var s0 = svc(nb.service);
    return '<div class="scroll pb-nav">' + head + '<div class="pad">'
      + '<div class="prof" style="margin-top:16px"><div class="av" style="width:62px;height:62px;background:#1B2A4A;color:#fff;font-size:21px">' + esc(nb.client.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase()) + '</div><div><div class="n">' + esc(nb.client) + '</div><div class="s">' + ic('whatsapp-logo', 15, '#1B2A4A') + '+52 ' + esc(nb.phone) + '</div><div class="tags"><span class="g">Cliente nuevo</span><span>Agendó en línea</span></div></div></div>'
      + '<div class="sec"><h3>Notas del barbero</h3></div><div class="notes"><div class="h"><span>Cómo le gusta</span>' + ic('note-pencil', 16) + '</div>' + (nb.notes ? '<ul><li>' + esc(nb.notes) + '</li></ul>' : '<div style="font-size:13.5px;color:var(--muted);margin-top:8px">Todavía no hay notas. Se agregan después de su primera visita.</div>') + '</div>'
      + '<div class="sec"><h3>Historial de visitas</h3></div><div class="hist"><div class="h next"><div class="d"><b>' + dt(nb.date).getDate() + ' ' + MONS[dt(nb.date).getMonth()] + '</b>' + dt(nb.date).getFullYear() + '</div><div class="s">' + s0.name + ' <span class="pill-new">Próxima</span><small>' + barber(nb.barber).name + ' · ' + t12p(nb.time) + '</small></div><div class="p">' + money(nb.price) + '</div></div></div>'
      + '</div></div>';
  }
  if (!c) c = CLIENTS[0];
  var upcoming = store.bookings.filter(function (b) { return b.client === c.name; });
  var hist = upcoming.map(function (b) {
    return '<div class="h next"><div class="d"><b>' + dt(b.date).getDate() + ' ' + MONS[dt(b.date).getMonth()] + '</b>' + dt(b.date).getFullYear() + '</div><div class="s">' + svc(b.service).name + ' <span class="pill-new">Próxima</span><small>' + barber(b.barber).name + ' · ' + t12p(b.time) + '</small></div><div class="p">' + money(b.price) + '</div></div>';
  }).join('') + c.hist.map(function (h) {
    var hd = dt(addDays(TODAY, -h[0]));
    return '<div class="h"><div class="d"><b>' + hd.getDate() + ' ' + MONS[hd.getMonth()] + '</b>' + hd.getFullYear() + '</div><div class="s">' + svc(h[2]).name + '<small>' + barber(h[3]).name + '</small></div><div class="p">' + money(svc(h[2]).price) + '</div></div>';
  }).join('');
  var last = histLabel(c.hist[0][0]);
  return '<div class="scroll pb-nav">' + head + '<div class="pad">'
    + '<div class="prof" style="margin-top:16px"><div class="av" style="width:62px;height:62px;background:#1B2A4A;color:#FFFFFF;font-size:21px">' + c.ini + '</div><div><div class="n">' + c.name + '</div><div class="s">' + ic('whatsapp-logo', 15, '#1B2A4A') + '+52 ' + c.phone + '</div><div class="tags"><span class="g">Cliente frecuente</span><span>Desde ' + c.since + '</span></div></div></div>'
    + '<div class="kpis"><div class="k"><div class="a">Última visita</div><div class="v">' + last[0] + '</div></div><div class="k"><div class="a">Visitas</div><div class="v">' + (c.visits + upcoming.length) + '</div></div><div class="k"><div class="a">Cada</div><div class="v">' + c.freq + ' <small>semanas</small></div></div></div>'
    + '<div class="sec"><h3>Notas del barbero</h3></div>'
    + '<div class="notes"><div class="h"><span>Cómo le gusta</span>' + ic('note-pencil', 16) + '</div><ul>' + c.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div>'
    + (c.due ? '<div class="duebox"><div class="t">' + ic('clock-counter-clockwise', 20, '#C9D3E6') + 'Ya le toca corte</div><div class="d">Pasaron ' + c.freq + ' semanas desde su última visita. Mándale un recordatorio de regreso desde tu <i>WhatsApp</i>.</div><div class="bs"><button class="b1" data-return="' + c.id + '">' + ic('whatsapp-logo', 17) + 'Ya le toca</button><button class="b2" data-bookfor="' + c.id + '">' + ic('calendar-plus', 17) + 'Agendar cita</button></div></div>' : '')
    + '<div class="sec" style="margin-bottom:2px"><h3>Historial de visitas</h3><span class="m2">' + c.visits + ' en total</span></div>'
    + '<div class="hist">' + hist + '</div></div></div>';
};

SCREENS.mipagina = function () {
  var n = store.bookings.length;
  return '<div class="scroll pb-nav">' + ownerHead() + '<div class="pad">'
    + '<div class="eyebrow" style="margin-top:8px;margin-bottom:6px">Mi página</div><div class="h1" style="font-size:27px">Tu página<br>con tu marca</div>'
    + '<div class="mp"><div class="img"></div><div class="b"><div class="n">Barbería <i>Don Chucho</i></div><div class="u">Liga para agendar · se comparte por <i>WhatsApp</i>, Instagram o Google</div></div></div>'
    + '<div class="stats" style="grid-template-columns:1fr 1fr"><div class="st dark"><div class="k">Citas en línea</div><div class="v">' + n + '</div><div class="s">en este demo</div></div><div class="st"><div class="k">Servicios</div><div class="v">' + SERVICES.length + '</div><div class="s">publicados</div></div></div>'
    + '<div style="margin-top:16px;display:flex;flex-direction:column;gap:10px"><button class="btn dark" data-mode-go="cliente">' + ic('eye', 19) + 'Ver la página como cliente</button><button class="btn outline" data-reset>' + ic('arrow-counter-clockwise', 19) + 'Reiniciar demo</button></div>'
    + '<div class="home-tag" style="color:var(--muted);margin-top:16px">Demo · datos de ejemplo</div>'
    + '</div></div>';
};

// ---------- Acciones ----------
function toast(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 2400);
}
function rerender() { render(null); }

function confirmBooking() {
  var d = store.draft;
  var nameEl = document.getElementById('f-name'), phoneEl = document.getElementById('f-phone'), notesEl = document.getElementById('f-notes');
  if (nameEl) { d.name = nameEl.value; d.phone = phoneEl.value; d.notes = notesEl.value; }
  var err = document.getElementById('err');
  var digits = String(d.phone).replace(/\D/g, '');
  if (!d.name.trim()) { err.hidden = false; err.textContent = 'Escribe tu nombre para apartar la cita.'; return; }
  if (digits.length < 10) { err.hidden = false; err.textContent = 'Revisa tu número de WhatsApp: deben ser 10 dígitos.'; return; }
  var s = svc(d.service);
  var b = assignedBarber();
  if (!d.time || !isFree(d.date, b, d.time, s.dur)) { toast('Ese horario ya se ocupó, elige otro.'); ui.stack = ['home', 'servicio', 'horario']; render('back'); return; }
  var bk = { id: 'b' + Date.now(), date: d.date, time: d.time, barber: b, client: d.name.trim(), phone: d.phone.trim(), notes: d.notes.trim(), service: s.id, price: s.price, dur: s.dur, isNew: true };
  store.bookings.push(bk);
  store.lastBooking = bk.id;
  store.seenNew = false;
  save();
  go('confirmacion');
}

function downloadIcs() {
  var bk = store.bookings.filter(function (b) { return b.id === store.lastBooking; })[0];
  if (!bk) return;
  var s = svc(bk.service);
  var start = bk.date.replace(/-/g, '') + 'T' + bk.time.replace(':', '') + '00';
  var end = bk.date.replace(/-/g, '') + 'T' + hhmm(mins(bk.time) + bk.dur).replace(':', '') + '00';
  var txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Barberia Don Chucho//Demo//ES', 'BEGIN:VEVENT', 'UID:' + bk.id + '@donchucho', 'DTSTART:' + start, 'DTEND:' + end, 'SUMMARY:' + s.name + ' en Barbería Don Chucho', 'LOCATION:Av. 25 Poniente 512\\, Col. Santa María\\, Puebla', 'DESCRIPTION:Cita con ' + barber(bk.barber).name, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
  a.download = 'cita-don-chucho.ics';
  document.body.appendChild(a); a.click(); a.remove();
  toast('Descargamos tu cita para el calendario');
}

function askReset() {
  var bg = document.getElementById('sheetbg');
  bg.hidden = false;
  bg.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><h3>¿Reiniciar el demo?</h3><p>Se borran las citas que se agendaron y los recordatorios marcados como enviados. Todo vuelve a los datos de ejemplo.</p><div class="bs"><button class="btn primary" data-reset-yes>Sí, reiniciar</button><button class="btn outline" data-reset-no>Cancelar</button></div></div>';
}
function doReset() {
  store = fresh(); save();
  document.getElementById('sheetbg').hidden = true;
  ui = { stack: ['home'], mode: 'cliente', ownerTab: 'agenda', agendaDate: TODAY, agendaFilter: 'all', msg: null, clientId: null, clientQuery: '' };
  render('fade');
  toast('Demo reiniciado');
}

function openReminder(id) {
  var a = allAppts().filter(function (x) { return x.id === id; })[0];
  if (!a) return;
  var c = clientByName(a.client);
  ui.msg = { from: 'recordatorios', kind: 'reminder', apptId: a.id, name: a.client, phone: a.phone || (c ? c.phone : '222 000 0000'), text: reminderMsg(a), svcName: svc(a.service).name.toLowerCase(), barberName: barber(a.barber).name, wasSent: !!a.rem };
  go('mensaje');
}

function bind(el, name) {
  el.addEventListener('click', function (e) {
    var t = e.target.closest('button, a, [data-go]');
    if (!t || !el.contains(t)) return;
    if (t.hasAttribute('data-back')) { if (!back()) { ui.stack = ['home']; render('back'); } return; }
    if (t.dataset.go) {
      if (t.dataset.svc) store.draft.service = t.dataset.svc;
      go(t.dataset.go); return;
    }
    if (t.dataset.svc) {
      if (name === 'home') { store.draft.service = t.dataset.svc; save(); go('servicio'); return; }
      store.draft.service = t.dataset.svc; save(); rerender(); return;
    }
    if (t.dataset.barber) {
      store.draft.barber = t.dataset.barber;
      var s = svc(store.draft.service);
      if (store.draft.time && !slotState(store.draft.date, store.draft.barber, store.draft.time, s.dur).free) store.draft.time = null;
      save(); rerender(); return;
    }
    if (t.dataset.date) {
      store.draft.date = t.dataset.date;
      var s2 = svc(store.draft.service);
      if (store.draft.time && !slotState(store.draft.date, store.draft.barber, store.draft.time, s2.dur).free) store.draft.time = null;
      save(); rerender(); return;
    }
    if (t.dataset.time) { store.draft.time = t.dataset.time; save(); rerender(); return; }
    if (t.hasAttribute('data-confirm')) { confirmBooking(); return; }
    if (t.hasAttribute('data-ics')) { downloadIcs(); return; }
    if (t.hasAttribute('data-map')) { window.open('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Av. 25 Poniente 512, Santa María, Puebla'), '_blank', 'noopener'); return; }
    if (t.dataset.modeGo) { setMode(t.dataset.modeGo); return; }
    if (t.hasAttribute('data-again')) { store.draft.time = null; save(); ui.stack = ['home', 'servicio']; render('fade'); return; }
    if (t.dataset.day) {
      var days = dayList(), i = days.indexOf(ui.agendaDate) + (+t.dataset.day);
      if (i >= 0 && i < days.length) { ui.agendaDate = days[i]; rerender(); }
      return;
    }
    if (t.dataset.filter) { ui.agendaFilter = t.dataset.filter; rerender(); return; }
    if (t.dataset.clientName) {
      var c = clientByName(t.dataset.clientName);
      if (c) { ui.clientId = c.id; go('ficha'); }
      else { var bk = store.bookings.filter(function (b) { return b.client === t.dataset.clientName; })[0]; if (bk) { ui.clientId = 'nuevo'; ui.newClientBooking = bk.id; go('ficha'); } }
      return;
    }
    if (t.dataset.rem) { openReminder(t.dataset.rem); return; }
    if (t.id === 'waopen') {
      // marcar como enviado al abrir WhatsApp
      if (ui.msg && ui.msg.apptId) {
        var a = allAppts().filter(function (x) { return x.id === ui.msg.apptId; })[0];
        if (a) { a.rem = true; save(); }
      }
      return;
    }
    if (t.dataset.client) { ui.clientId = t.dataset.client; go('ficha'); return; }
    if (t.dataset.newclient) { ui.clientId = 'nuevo'; ui.newClientBooking = t.dataset.newclient; go('ficha'); return; }
    if (t.dataset.return) {
      var cc = clientById(t.dataset.return);
      ui.msg = { from: 'clientes', kind: 'return', name: cc.name, phone: cc.phone, ini: cc.ini, text: returnMsg(cc) };
      go('mensaje'); return;
    }
    if (t.dataset.bookfor) { toast('En el demo, las citas se agendan desde la vista del cliente.'); return; }
    if (t.hasAttribute('data-reset')) { askReset(); return; }
    if (t.dataset.tab) { ownerGo(t.dataset.tab); return; }
  });
  el.addEventListener('input', function (e) {
    var d = store.draft;
    if (e.target.id === 'f-name') { d.name = e.target.value; save(); }
    if (e.target.id === 'f-phone') { d.phone = e.target.value; save(); }
    if (e.target.id === 'f-notes') { d.notes = e.target.value; save(); }
    if (e.target.id === 'cq') {
      ui.clientQuery = e.target.value;
      var pos = e.target.selectionStart;
      rerender();
      var q = current.querySelector('#cq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }
    }
  });
}

// barra demo
barEl.addEventListener('click', function (e) {
  var b = e.target.closest('.seg-b');
  if (b) {
    var m = b.dataset.mode;
    if (m === ui.mode) return;
    if (m === 'cliente' && store.lastBooking && ui.mode === 'dueno') { ui.mode = 'cliente'; ui.stack = ['confirmacion']; render('fade'); return; }
    setMode(m);
    return;
  }
  if (e.target.closest('#reset')) askReset();
});
navEl.addEventListener('click', function (e) {
  var b = e.target.closest('button[data-tab]');
  if (b) ownerGo(b.dataset.tab);
});
document.getElementById('sheetbg').addEventListener('click', function (e) {
  if (e.target.closest('[data-reset-yes]')) { doReset(); return; }
  if (e.target.closest('[data-reset-no]') || e.target === this) this.hidden = true;
});

// Revisa que el borrador y la agenda apunten a días válidos (desde hoy) y que la hora sugerida esté libre.
(function normalizeDates() {
  var days = dayList(), d = store.draft, s = svc(d.service);
  if (days.indexOf(d.date) < 0) { d.date = addDays(TODAY, 1); d.time = null; }
  if (!d.time || !slotState(d.date, d.barber, d.time, s.dur).free) {
    var pref = ['17:30', '16:45', '12:15', '11:30', '13:00', '10:45', '10:00'], pick = null;
    var free = slotsFor(d.date).filter(function (t) { return slotState(d.date, d.barber, t, s.dur).free; });
    for (var i = 0; i < pref.length && !pick; i++) if (free.indexOf(pref[i]) >= 0) pick = pref[i];
    d.time = pick || free[0] || null;
  }
  if (store.ui && days.indexOf(store.ui.agendaDate) < 0) store.ui.agendaDate = TODAY;
})();
// Si el demo se queda abierto y cambia el día, se recarga para tomar la fecha nueva.
document.addEventListener('visibilitychange', function () { if (!document.hidden && isoOf(new Date()) !== TODAY) location.reload(); });
document.getElementById('reset-ic').style.setProperty('--i', 'url("' + ICONS['arrow-counter-clockwise'] + '")');
if (store.ui && store.ui.stack && store.ui.stack.length) {
  ui.stack = store.ui.stack;
  ui.agendaDate = store.ui.agendaDate || TODAY;
  ui.agendaFilter = store.ui.agendaFilter || 'all';
  ui.msg = store.ui.msg;
  ui.clientId = store.ui.clientId;
  ui.newClientBooking = store.ui.newClientBooking;
  if (ui.stack.indexOf('confirmacion') >= 0 && !store.lastBooking) ui.stack = ['home'];
  if (ui.stack.indexOf('mensaje') >= 0 && !ui.msg) ui.stack = ['home'];
}
render(null);

// para pruebas
window.__demo = { get store() { return store; }, ui: ui, reset: doReset };
})();

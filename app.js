'use strict';
/* =====================================================================
   INTERFAZ. La lógica del plan está en logic.js (window.Planificador).
   ===================================================================== */
const VERSION = '1.9';   // debe coincidir con version.txt; sube con cada cambio
const L = window.Planificador;
const CLAVE = 'planificador-examenes-v1';
const CLAVE_ANTERIOR = 'planificador-examenes-anterior';
const $ = id => document.getElementById(id);

/* ----------------------------- Datos ----------------------------- */
function cargar() {
  try {
    const t = localStorage.getItem(CLAVE);
    if (t) return L.normalizar(JSON.parse(t));
  } catch (e) { console.warn('Datos dañados, se empieza de cero', e); }
  return L.datosIniciales();
}
let datos = cargar();
let hoy = L.hoyMadrid();
let ahora = L.minutoMadrid();
let vista = 'dia';
let cursor = (hoy >= L.RANGO_INI && hoy <= L.RANGO_FIN) ? hoy : L.RANGO_INI;

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); }
  catch (e) { alert('No se pudo guardar: ' + e.message); }
}

// Pendientes automáticos + replanificación. Se llama al abrir, al volver a la app y tras cada cambio.
// Con `forzar`, lo de hoy cuya hora ya ha empezado también se vuelve a planificar.
function recalcular(forzar) {
  hoy = L.hoyMadrid();
  ahora = L.minutoMadrid();
  L.arrastrarPendientes(datos, hoy, ahora, forzar === true);
  const r = L.planificar(datos, hoy, ahora, forzar === true);
  datos.tareas = r.tareas;
  datos.avisosPlan = r.avisos;
  guardar();
  pintar();
}

const nuevoId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const color = a => (L.ASIG[a] ? L.ASIG[a].color : '#8e8e93');
const corto = a => (L.ASIG[a] ? L.ASIG[a].corto : 'Otra');
const fechaLarga = f => { const [y, m, d] = f.split('-').map(Number); return L.DIAS_LARGOS[L.diaSemana(f)] + ' ' + d + ' de ' + L.MESES[m - 1]; };
const diaCorto = f => L.DIAS_CORTOS[L.diaSemana(f)] + ' ' + L.fmtCorta(f);
const horas = min => (min / 60).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' h';

/* ----------------------------- Pintar ----------------------------- */
function pintar() {
  pintarCuentas();
  pintarAvisos();
  pintarVista();
  pintarAcademia();
  pintarExamenes();
  pintarAjustes();
}

function pintarCuentas() {
  $('cuentas').innerHTML = L.FINALES.map(f => {
    const n = L.difDias(hoy, f.fecha);
    const txt = n > 0 ? (n === 1 ? 'mañana' : n + ' d') : n === 0 ? 'HOY' : 'hecho';
    return '<button class="cuenta' + (n < 0 ? ' pasado' : '') + '" style="--c:' + color(f.asig) + '" data-fecha="' + f.fecha + '">' +
      '<div class="n">' + esc(corto(f.asig)) + ' <span class="d">' + txt + '</span></div><div class="t">' + L.DIAS_CORTOS[L.diaSemana(f.fecha)] + ' ' + L.fmtCorta(f.fecha) + '</div></button>';
  }).join('');
}
$('cuentas').addEventListener('click', e => {
  const b = e.target.closest('.cuenta'); if (!b) return;
  cursor = b.dataset.fecha; vista = 'dia'; pintarVista();
});

// Hay exámenes con el mismo nombre en varias asignaturas (Gener '25 en ME y en Optisim)
const tituloConAsig = t => (t.sesionId || t.examenId ? corto(t.asig) + ' · ' : '') + L.tituloTarea(t, datos);
function listaAvisos() {
  const r = [];
  for (const t of datos.tareas) {
    if (t.hecha) continue;
    if (t.aviso) r.push({ fecha: t.fecha, texto: tituloConAsig(t) + ' — ' + t.aviso });
    else if (t.caducada) r.push({ fecha: t.fecha, texto: tituloConAsig(t) + ' — no se hizo a tiempo y ya no se puede mover (' + L.fmtCorta(t.fecha) + ')' });
  }
  for (const a of datos.avisosPlan || []) r.push({ fecha: null, texto: a });
  return r;
}
let avisosAbiertos = false;
function pintarAvisos() {
  const av = listaAvisos();
  if (!av.length) { $('avisos').innerHTML = ''; return; }
  $('avisos').innerHTML = '<details class="avisos"' + (avisosAbiertos ? ' open' : '') + '><summary>⚠ ' + av.length +
    (av.length === 1 ? ' aviso' : ' avisos') + '</summary><ul>' +
    av.map(a => '<li>' + (a.fecha ? '<button data-fecha="' + a.fecha + '">' + L.fmtCorta(a.fecha) + '</button>: ' : '') + esc(a.texto) + '</li>').join('') +
    '</ul></details>';
}
$('avisos').addEventListener('toggle', e => { avisosAbiertos = e.target.open; }, true);
$('avisos').addEventListener('click', e => {
  const b = e.target.closest('button[data-fecha]'); if (!b) return;
  cursor = b.dataset.fecha; vista = 'dia'; pintarVista();
});

/* ---- Elementos de un día ---- */
function elementosDia(f) {
  const I = L.infoDia(datos, f);
  const tareas = datos.tareas.filter(t => t.fecha === f);
  const pend = tareas.filter(t => t.desde && !t.ini);
  const sinHora = [];
  const conHora = [];
  if (I.finalHoy) conHora.push({ k: 'final', ini: I.finalHoy.ini, fin: I.finalHoy.fin, o: I.finalHoy });
  for (const s of I.sesiones) (s.ini ? conHora : sinHora).push({ k: 'sesion', ini: s.ini, fin: s.fin, o: s });
  for (const e of I.eventos) (e.todoDia ? sinHora : conHora).push({ k: 'evento', ini: e.ini, fin: e.fin, o: e });
  for (const t of tareas) {
    if (t.desde && !t.ini) continue;
    (t.ini ? conHora : sinHora).push({ k: 'tarea', ini: t.ini, fin: t.fin, o: t });
  }
  conHora.sort((a, b) => (a.ini < b.ini ? -1 : a.ini > b.ini ? 1 : 0));
  return { I, pend, sinHora, conHora, tareas };
}
const cuentaTareas = ts => {
  const reales = ts.filter(t => t.tipo !== 'sugerencia');
  return { hechas: reales.filter(t => t.hecha).length, total: reales.length, sug: ts.filter(t => t.tipo === 'sugerencia' && t.hecha).length };
};
function estadosDia(I) {
  const r = [];
  if (I.libre) r.push('<span class="estado libre">Libre</span>');
  else if (I.aConfirmar) r.push('<span class="estado">A confirmar</span>');
  if (I.finalHoy) r.push('<span class="estado final">Final de ' + esc(corto(I.finalHoy.asig)) + '</span>');
  if (I.parcial) r.push('<span class="estado vispera">Solo una sesión, por la mañana</span>');
  if (I.vispera) r.push('<span class="estado vispera">Víspera de ' + esc(corto(I.vispera.asig)) + ': solo repaso</span>');
  if (I.saturado) r.push('<span class="estado cargado">Día muy cargado</span>');
  if (I.bloqueado) r.push('<span class="estado">Día ocupado</span>');
  if (!I.enRango && !I.libre) r.push('<span class="estado">Fuera del plan</span>');
  return r.join('');
}

function htmlItem(it) {
  const o = it.o;
  const horaTxt = it.ini ? it.ini + '<br>' + (it.fin || '') : '';
  if (it.k === 'final') {
    return '<div class="item final" style="--c:' + color(o.asig) + '" data-final="' + o.asig + '"><div class="hora">' + horaTxt + '</div>' +
      '<div class="cuerpo"><div class="tit">🎯 FINAL · ' + esc(L.ASIG[o.asig].nombre) + '</div><div class="sub">' + esc(o.detalle) + '</div></div></div>';
  }
  if (it.k === 'sesion') {
    const ex = o.examenId && datos.examenes.find(e => e.id === o.examenId);
    const corr = o.tipo === 'lab' ? (ex ? 'Práctica: ' + ex.nombre : 'Prácticas (laboratorio)') : 'Corrige: ' + (ex ? ex.nombre : 'examen por asignar');
    return '<div class="item sesion' + (o.informativa ? ' informativa' : '') + '" style="--c:' + color(o.asig) + '" data-sesion="' + o.id + '">' +
      '<div class="hora">' + (horaTxt || 'día') + '</div><div class="cuerpo"><div class="tit">🎓 ' + esc(corto(o.asig)) + ' · ' + esc(o.nombre || 'Academia') +
      (o.ini ? '' : ' (clase ese día)') + '</div><div class="sub">' + esc(corr) + (o.nota ? ' · ' + esc(o.nota) : '') +
      (o.informativa ? ' · informativa' : '') + '</div></div></div>';
  }
  if (it.k === 'evento') {
    return '<div class="item evento" style="--c:' + esc(o.color || '#ff9f0a') + '" data-evento="' + o.id + '">' +
      '<div class="hora">' + (o.todoDia ? 'todo el día' : horaTxt) + '</div><div class="cuerpo"><div class="tit">' + esc(o.titulo) + '</div>' +
      (o.nota ? '<div class="sub">' + esc(o.nota) + '</div>' : '') + '</div></div>';
  }
  return htmlTarea(o, horaTxt);
}
function htmlTarea(t, horaTxt) {
  const rojo = !t.hecha && (t.aviso || t.caducada);
  const clases = ['item', 'tarea'];
  if (t.hecha) clases.push('hecha');
  if (t.tipo === 'sugerencia') clases.push('sugerencia');
  if (t.desde && !t.hecha) clases.push('pendiente');
  if (rojo) clases.push('rojo');
  const subs = [];
  if (t.desde) subs.push('<span class="pend">Pendiente (de ' + L.fmtCorta(t.desde) + ')</span>');
  if (t.aviso && !t.hecha) subs.push('<span class="alerta">⚠ ' + esc(t.aviso) + '</span>');
  if (t.nota && !t.hecha) subs.push('<span class="pend">⏱ ' + esc(t.nota) + '</span>');
  if (t.caducada && !t.hecha) subs.push('<span class="alerta">⚠ No se hizo a tiempo</span>');
  if (t.sesionId) {
    const s = datos.sesiones.find(x => x.id === t.sesionId);
    if (s) subs.push('Para ' + esc(s.nombre || 'la clase') + ' de ' + esc(corto(s.asig)) + ' del ' + diaCorto(s.fecha) + (s.nota ? ' · ' + esc(s.nota) : ''));
  } else if (t.limite && t.tipo !== 'sugerencia' && t.origen === 'auto' && t.tipo !== 'repaso') subs.push('Antes del ' + L.fmtCorta(t.limite));
  if (t.asig === 'OPT' && t.tipo === 'examen' && !t.hecha) subs.push('✍️ Apunta en el formulario lo que eches en falta');
  if (String(t.id).startsWith('form:') && !t.hecha) subs.push('Como tarde el ' + L.fmtCorta(t.limite));
  if (t.tipo === 'sugerencia') subs.push('Sugerencia: márcala si la haces');
  if (t.origen === 'semilla') subs.push('Plan de OiG');
  if (t.fijada) subs.push('Editada a mano');
  return '<div class="' + clases.join(' ') + '" style="--c:' + color(t.asig) + '" data-tarea="' + esc(t.id) + '">' +
    '<input type="checkbox" class="marca" data-check="' + esc(t.id) + '"' + (t.hecha ? ' checked' : '') + ' aria-label="Completada">' +
    '<div class="hora">' + horaTxt + '</div><div class="cuerpo"><div class="tit"><span class="etq">' + esc(corto(t.asig)) + '</span>' +
    esc(L.tituloTarea(t, datos)) + '</div>' + (subs.length ? '<div class="sub">' + subs.join(' · ') + '</div>' : '') + '</div></div>';
}

function pintarDia() {
  const f = cursor;
  const { I, pend, sinHora, conHora, tareas } = elementosDia(f);
  const c = cuentaTareas(tareas);
  let html = '<div class="cabDia"><div class="estados">' + estadosDia(I) + '</div>' +
    (c.total ? '<div class="progresoDia">' + c.hechas + '/' + c.total + ' hechas' + (c.sug ? ' · +' + c.sug + ' sugerencias' : '') + '</div>' : '') + '</div>';
  if (c.total) html += '<div class="barraProg"><div style="width:' + Math.round(100 * c.hechas / c.total) + '%"></div></div>';
  // Hoy se ha pasado la hora de algo: ofrecer recolocarlo ya, sin esperar a mañana
  const tarde = f !== hoy ? [] : tareas.filter(t => !t.hecha && !t.caducada && t.tipo !== 'sugerencia' && t.ini && L.aMin(t.ini) + 30 <= ahora);
  if (tarde.length) html += '<div class="reajuste"><span>' + (tarde.length === 1 ? 'Hay 1 tarea de hoy' : 'Hay ' + tarde.length + ' tareas de hoy') +
    ' cuya hora ya ha empezado. ¿No te ha dado tiempo?</span><button type="button" class="chip" data-reajustar>Reajustar</button></div>';
  if (pend.length) html += '<div class="grupoTitulo">Pendientes</div>' + pend.map(t => htmlTarea(t, '')).join('');
  if (sinHora.length) html += '<div class="grupoTitulo">Todo el día / sin hora</div>' + sinHora.map(htmlItem).join('');
  if (conHora.length) html += (pend.length || sinHora.length ? '<div class="grupoTitulo">Horario</div>' : '') + conHora.map(htmlItem).join('');
  if (I.libre && !tareas.length && !conHora.length) html += '<div class="libreGrande">🎉 Día libre</div>';
  else if (!pend.length && !sinHora.length && !conHora.length) html += '<div class="libreGrande">Nada planificado</div>';
  return html;
}

function htmlMini(it) {
  const o = it.o;
  if (it.k === 'tarea') {
    const rojo = !o.hecha && (o.aviso || o.caducada);
    return '<div class="mini' + (o.hecha ? ' hecha' : '') + (o.tipo === 'sugerencia' ? ' sug' : '') + (rojo ? ' rojo' : '') + '" style="--c:' + color(o.asig) + '" data-tarea="' + esc(o.id) + '">' +
      '<input type="checkbox" class="marca" data-check="' + esc(o.id) + '"' + (o.hecha ? ' checked' : '') + ' aria-label="Completada">' +
      '<span class="h">' + (o.desde && !o.ini ? 'pend.' : (o.ini || '')) + '</span><span class="p"></span><span class="x">' + esc(tituloConAsig(o)) + '</span></div>';
  }
  let txt, c;
  if (it.k === 'final') { txt = '🎯 FINAL ' + corto(o.asig); c = color(o.asig); return '<div class="mini fin" style="--c:' + c + '"><span class="h">' + o.ini + '</span><span class="p"></span><span class="x">' + esc(txt) + '</span></div>'; }
  if (it.k === 'sesion') { txt = '🎓 ' + corto(o.asig) + ' · ' + (o.nombre || 'Academia'); c = color(o.asig); }
  else { txt = o.titulo; c = o.color || '#ff9f0a'; }
  return '<div class="mini" style="--c:' + esc(c) + '"><span class="h">' + (it.ini || '') + '</span><span class="p"></span><span class="x">' + esc(txt) + '</span></div>';
}
function pintarSemana() {
  const lunes = L.lunesDe(cursor);
  let html = '';
  for (let i = 0; i < 7; i++) {
    const f = L.sumarDias(lunes, i);
    const { I, pend, sinHora, conHora, tareas } = elementosDia(f);
    const c = cuentaTareas(tareas);
    html += '<div class="diaSemana' + (f === hoy ? ' hoy' : '') + (I.libre ? ' libre' : '') + '">' +
      '<div class="cab" data-ir="' + f + '"><strong>' + diaCorto(f) + '</strong><span class="estados">' + estadosDia(I) +
      (c.total ? '<span class="progresoDia">' + c.hechas + '/' + c.total + '</span>' : '') + '</span></div>' +
      pend.map(t => htmlMini({ k: 'tarea', o: t })).join('') + sinHora.concat(conHora).map(htmlMini).join('') + '</div>';
  }
  return html;
}
function pintarMes() {
  const [y, m] = cursor.split('-').map(Number);
  const primero = y + '-' + L.pad(m) + '-01';
  const ini = L.lunesDe(primero);
  let html = '<div class="mes">' + ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => '<div class="cabSem">' + d + '</div>').join('');
  for (let i = 0; i < 42; i++) {
    const f = L.sumarDias(ini, i);
    if (i >= 35 && f.slice(5, 7) !== L.pad(m)) break;
    const { I, tareas } = elementosDia(f);
    const cls = ['celda'];
    if (f.slice(5, 7) !== L.pad(m)) cls.push('fuera');
    if (I.libre) cls.push('libre');
    if (f === hoy) cls.push('hoy');
    if (I.finalHoy) cls.push('final');
    const rayas = tareas.slice(0, 10).map(t => '<span class="raya' + (t.tipo === 'sugerencia' ? ' hueca' : '') + (t.hecha ? ' ok' : '') + '" style="--c:' + color(t.asig) + '"></span>').join('');
    const ses = I.sesiones.filter(s => !s.informativa).map(s => '<span class="et" style="--c:' + color(s.asig) + '">🎓' + esc(corto(s.asig)) + '</span>').join('');
    const roja = tareas.some(t => !t.hecha && (t.aviso || t.caducada));
    html += '<button class="' + cls.join(' ') + '" style="--c:' + (I.finalHoy ? color(I.finalHoy.asig) : 'transparent') + '" data-ir="' + f + '">' +
      '<span class="num">' + Number(f.slice(8)) + '</span>' +
      (I.finalHoy ? '<span class="et" style="--c:' + color(I.finalHoy.asig) + '">FINAL ' + esc(corto(I.finalHoy.asig)) + '</span>' : '') +
      (I.libre ? '<span class="et">Libre</span>' : '') + ses + '<span class="rayas">' + rayas + '</span>' + (roja ? '<span class="rojoP"></span>' : '') + '</button>';
  }
  html += '</div><div class="leyenda">' + L.ORDEN_ASIG.map(a => '<span style="--c:' + color(a) + '">' + esc(corto(a)) + '</span>').join('') +
    '<span style="--c:transparent">▭ hueca = sugerencia</span></div>';
  return html;
}

function pintarVista() {
  document.querySelectorAll('#segVista button').forEach(b => b.classList.toggle('activa', b.dataset.vista === vista));
  let titulo;
  if (vista === 'dia') { titulo = L.DIAS_LARGOS[L.diaSemana(cursor)] + ' ' + L.fmtCorta(cursor) + (cursor === hoy ? ' (hoy)' : ''); titulo = titulo[0].toUpperCase() + titulo.slice(1); }
  else if (vista === 'semana') { const l = L.lunesDe(cursor); titulo = 'Semana del ' + L.fmtCorta(l) + ' al ' + L.fmtCorta(L.sumarDias(l, 6)); }
  else { const [y, m] = cursor.split('-').map(Number); titulo = L.MESES[m - 1] + ' ' + y; titulo = titulo[0].toUpperCase() + titulo.slice(1); }
  $('tituloFecha').textContent = titulo;
  $('vista').innerHTML = vista === 'dia' ? pintarDia() : vista === 'semana' ? pintarSemana() : pintarMes();
}

document.querySelectorAll('#segVista button').forEach(b => b.addEventListener('click', () => { vista = b.dataset.vista; pintarVista(); }));
function mover(n) {
  if (vista === 'dia') cursor = L.sumarDias(cursor, n);
  else if (vista === 'semana') cursor = L.sumarDias(cursor, 7 * n);
  else { const [y, m] = cursor.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); cursor = d.getUTCFullYear() + '-' + L.pad(d.getUTCMonth() + 1) + '-01'; }
  pintarVista();
}
$('btnAnt').addEventListener('click', () => mover(-1));
$('btnSig').addEventListener('click', () => mover(1));
$('btnHoy').addEventListener('click', () => { cursor = (hoy >= L.RANGO_INI && hoy <= L.RANGO_FIN) ? hoy : L.RANGO_INI; pintarVista(); });
$('tituloFecha').addEventListener('click', () => { if (vista !== 'dia') { vista = 'dia'; pintarVista(); } });

// Gestos en el calendario
$('vista').addEventListener('click', e => {
  if (e.target.closest('[data-reajustar]')) { recalcular(true); return; }
  const chk = e.target.closest('[data-check]');
  if (chk) { marcarTarea(chk.dataset.check, chk.checked); return; }
  const ir = e.target.closest('[data-ir]');
  if (ir) { cursor = ir.dataset.ir; vista = 'dia'; pintarVista(); return; }
  const t = e.target.closest('[data-tarea]');
  if (t) return abrirTarea(t.dataset.tarea);
  const s = e.target.closest('[data-sesion]');
  if (s) return abrirSesion(s.dataset.sesion);
  const ev = e.target.closest('[data-evento]');
  if (ev) return abrirEvento(ev.dataset.evento);
  const fi = e.target.closest('[data-final]');
  if (fi) {
    const f = L.finalDe(fi.dataset.final);
    $('deTitulo').textContent = 'Final · ' + L.ASIG[f.asig].nombre;
    $('deFecha').textContent = fechaLarga(f.fecha) + ' · ' + f.ini + '–' + f.fin;
    $('deTexto').textContent = f.detalle;
    $('btnDeEditar').hidden = true;
    $('dlgDetalle').showModal();
  }
});
// Deslizar a izquierda/derecha para cambiar de día/semana/mes
(function () {
  let x0 = null, y0 = null;
  $('vista').addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  $('vista').addEventListener('touchend', e => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) mover(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });
})();

/* ---------------------- Completar tareas ---------------------- */
function marcarTarea(id, hecha) {
  const t = datos.tareas.find(x => x.id === id);
  if (!t) return;
  t.hecha = hecha;
  if (hecha) { t.hechaEn = hoy; delete t.caducada; } else delete t.hechaEn;
  // Sincroniza el estado del examen
  if (t.examenId && t.tipo !== 'repeticion') {
    const e = datos.examenes.find(x => x.id === t.examenId);
    if (e) {
      // Un examen en 2 partes solo queda hecho cuando están las dos
      const falta = t.parte && !datos.tareas.some(x => x !== t && x.sesionId === t.sesionId && x.parte && x.parte !== t.parte && x.hecha);
      if (hecha && !falta && e.estado === 'pendiente') e.estado = 'hecho';
      if (!hecha && e.estado === 'hecho') e.estado = 'pendiente';
    }
  }
  if (t.tipo === 'sugerencia' && hecha) t.fijada = true;   // una sugerencia hecha se queda
  recalcular();
}

/* ------------------------- Ventanas ------------------------- */
document.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
function opcionesAsig(sel, conOtra) {
  sel.innerHTML = L.ORDEN_ASIG.map(a => '<option value="' + a + '">' + esc(corto(a)) + ' — ' + esc(L.ASIG[a].nombre) + '</option>').join('') +
    (conOtra ? '<option value="">Otra</option>' : '');
}
opcionesAsig($('taAsig'), true); opcionesAsig($('seAsig')); opcionesAsig($('exAsig'));

$('btnNuevo').addEventListener('click', () => $('dlgNuevo').showModal());
$('btnNuevaTarea').addEventListener('click', () => { $('dlgNuevo').close(); abrirTarea(null); });
$('btnNuevoEvento').addEventListener('click', () => { $('dlgNuevo').close(); abrirEvento(null); });
$('btnNuevaSesion2').addEventListener('click', () => { $('dlgNuevo').close(); abrirSesion(null); });

/* ---- Tarea ---- */
let tareaEditada = null;
function abrirTarea(id) {
  const t = id ? datos.tareas.find(x => x.id === id) : null;
  tareaEditada = t;
  $('taTituloDlg').textContent = t ? (t.tipo === 'sugerencia' ? 'Sugerencia' : 'Tarea') : 'Nueva tarea';
  $('taTitulo').value = t ? L.tituloTarea(t, datos) : '';
  $('taAsig').value = t ? (t.asig || '') : 'RM';
  $('taTipo').value = t ? (t.tipo === 'sugerencia' ? 'repaso' : t.tipo) : 'repaso';
  $('taFecha').value = t ? t.fecha : cursor;
  $('taIni').value = t && t.ini ? t.ini : '';
  $('taFin').value = t && t.fin ? t.fin : '';
  $('taHecha').checked = !!(t && t.hecha);
  const info = [];
  if (t && t.origen === 'auto') info.push('Tarea creada por el planificador. Si la cambias, queda fijada y «Replanificar» ya no la moverá.');
  if (t && t.aviso) info.push('⚠ ' + t.aviso);
  if (t && t.desde) info.push('Pendiente desde el ' + L.fmtFecha(t.desde) + '.');
  $('taInfo').textContent = info.join(' ');
  $('taInfo').hidden = !info.length;
  $('btnBorrarTarea').hidden = !t;
  $('dlgTarea').showModal();
}
$('formTarea').addEventListener('submit', e => {
  e.preventDefault();
  const ini = $('taIni').value, fin = $('taFin').value;
  if ((ini && !fin) || (!ini && fin)) return alert('Pon inicio y fin, o deja los dos vacíos.');
  if (ini && fin <= ini) return alert('La hora de fin debe ser posterior a la de inicio.');
  if (fin && fin > '20:00') return alert('Las tareas de estudio no pueden pasar de las 20:00.');
  const v = { fecha: $('taFecha').value, ini: ini || null, fin: fin || null, asig: $('taAsig').value || null,
              tipo: $('taTipo').value, hecha: $('taHecha').checked };
  const titulo = $('taTitulo').value.trim();
  let t = tareaEditada;
  if (!t) {
    t = Object.assign({ id: nuevoId('t'), origen: 'manual', titulo }, v);
    datos.tareas.push(t);
  } else {
    const cambiaHecha = t.hecha !== v.hecha;
    if (titulo !== L.tituloTarea(t, datos)) t.tituloManual = titulo;
    const cambios = t.fecha !== v.fecha || (t.ini || null) !== v.ini || (t.fin || null) !== v.fin || (t.asig || null) !== v.asig ||
                    (t.tipo !== v.tipo && t.tipo !== 'sugerencia') || t.tituloManual;
    if (cambios) {
      if (t.tipo === 'sugerencia') t.tipo = v.tipo;
      Object.assign(t, { fecha: v.fecha, ini: v.ini, fin: v.fin, asig: v.asig }, t.tipo === v.tipo ? {} : { tipo: v.tipo });
      t.fijada = true;
      delete t.recolocada; delete t.nota;
      if (t.fecha >= hoy) { delete t.caducada; delete t.aviso; }
      if (t.desde && t.ini) delete t.desde;
    }
    if (cambiaHecha) { $('dlgTarea').close(); marcarTarea(t.id, v.hecha); return; }
  }
  $('dlgTarea').close();
  recalcular();
});
$('btnBorrarTarea').addEventListener('click', () => {
  const t = tareaEditada; if (!t) return;
  if (!confirm('¿Borrar «' + L.tituloTarea(t, datos) + '»?' + (t.origen === 'auto' ? '\n\nEl planificador no la volverá a crear.' : ''))) return;
  datos.tareas = datos.tareas.filter(x => x !== t);
  if (t.origen === 'auto' && !datos.descartadas.includes(t.id)) datos.descartadas.push(t.id);
  $('dlgTarea').close();
  recalcular();
});

/* ---- Evento ---- */
let eventoEditado = null;
function abrirEvento(id) {
  const e = id ? datos.eventos.find(x => x.id === id) : null;
  eventoEditado = e;
  $('evTituloDlg').textContent = e ? 'Evento' : 'Nuevo evento';
  $('evTitulo').value = e ? e.titulo : '';
  $('evFecha').value = e ? e.fecha : cursor;
  $('evTodoDia').checked = !!(e && e.todoDia);
  $('evIni').value = e && e.ini ? e.ini : '';
  $('evFin').value = e && e.fin ? e.fin : '';
  $('evColor').value = e && e.color ? e.color : '#ff9f0a';
  $('evNota').value = e ? e.nota || '' : '';
  $('evSemanal').checked = !!(e && e.semanal);
  $('evHasta').value = e && e.hasta ? e.hasta : '';
  $('btnBorrarEvento').hidden = !e;
  sincronizarEvento();
  $('dlgEvento').showModal();
}
function sincronizarEvento() {
  $('evHoras').hidden = $('evTodoDia').checked;
  $('evHastaCaja').hidden = !$('evSemanal').checked;
}
$('evTodoDia').addEventListener('change', sincronizarEvento);
$('evSemanal').addEventListener('change', sincronizarEvento);
$('formEvento').addEventListener('submit', ev => {
  ev.preventDefault();
  const todoDia = $('evTodoDia').checked;
  const ini = $('evIni').value, fin = $('evFin').value;
  if (!todoDia && (!ini || !fin)) return alert('Pon hora de inicio y fin, o marca «Todo el día».');
  if (!todoDia && fin <= ini) return alert('La hora de fin debe ser posterior a la de inicio.');
  const semanal = $('evSemanal').checked;
  if (semanal && !$('evHasta').value) return alert('Pon la fecha fin de la repetición.');
  const v = { titulo: $('evTitulo').value.trim(), fecha: $('evFecha').value, todoDia, ini: todoDia ? null : ini, fin: todoDia ? null : fin,
              color: $('evColor').value, nota: $('evNota').value.trim(), semanal, hasta: semanal ? $('evHasta').value : '' };
  if (eventoEditado) Object.assign(eventoEditado, v);
  else datos.eventos.push(Object.assign({ id: nuevoId('e') }, v));
  $('dlgEvento').close();
  recalcular();
});
$('btnBorrarEvento').addEventListener('click', () => {
  if (!eventoEditado || !confirm('¿Borrar el evento «' + eventoEditado.titulo + '»' + (eventoEditado.semanal ? ' y todas sus repeticiones' : '') + '?')) return;
  datos.eventos = datos.eventos.filter(x => x !== eventoEditado);
  $('dlgEvento').close();
  recalcular();
});
$('btnNuevoEvento2').addEventListener('click', () => abrirEvento(null));

/* ---- Sesión de academia ---- */
let sesionEditada = null;
function rellenarDatalist(asig) {
  $('dlExamenes').innerHTML = datos.examenes.filter(e => e.asig === asig).map(e => '<option value="' + esc(e.nombre) + '"></option>').join('');
}
function abrirSesion(id) {
  const s = id ? datos.sesiones.find(x => x.id === id) : null;
  sesionEditada = s;
  const ex = s && s.examenId && datos.examenes.find(e => e.id === s.examenId);
  $('seTituloDlg').textContent = s ? 'Sesión de academia' : 'Nueva sesión';
  $('seAsig').value = s ? s.asig : 'RM';
  $('seTipo').value = s ? s.tipo : 'teoria';
  $('seNombre').value = s ? s.nombre || '' : '';
  $('seFecha').value = s ? s.fecha : cursor;
  $('seSinHora').checked = !!(s && !s.ini);
  $('seIni').value = s && s.ini ? s.ini : '';
  $('seFin').value = s && s.fin ? s.fin : '';
  $('seExamen').value = ex ? ex.nombre : '';
  $('seParcial').checked = !!(ex && ex.parcial);
  $('seNota').value = s ? s.nota || '' : '';
  $('seInfo').checked = !!(s && s.informativa);
  $('btnBorrarSesion').hidden = !s;
  rellenarDatalist($('seAsig').value);
  $('seHoras').hidden = $('seSinHora').checked;
  $('dlgSesion').showModal();
}
$('seAsig').addEventListener('change', () => rellenarDatalist($('seAsig').value));
$('seSinHora').addEventListener('change', () => { $('seHoras').hidden = $('seSinHora').checked; });
$('seIni').addEventListener('change', () => {   // propone 2 h 30 de duración
  if ($('seIni').value && !$('seFin').value) $('seFin').value = L.aHora(Math.min(L.aMin($('seIni').value) + 150, 23 * 60 + 59));
});
$('seExamen').addEventListener('change', () => {
  const e = buscarExamen($('seAsig').value, $('seExamen').value);
  if (e) $('seParcial').checked = !!e.parcial;
});
function buscarExamen(asig, nombre) {
  const n = nombre.trim().toLowerCase();
  return n ? datos.examenes.find(e => e.asig === asig && e.nombre.trim().toLowerCase() === n) : null;
}
// Devuelve el id del examen (lo crea si no existe)
function examenPara(asig, nombre, parcial, tipo) {
  if (!nombre.trim()) return null;
  let e = buscarExamen(asig, nombre);
  const A = datos.ajustes;
  if (!e) {
    e = { id: nuevoId('x'), asig, nombre: nombre.trim(), tipo: tipo || 'teoria', parcial: !!parcial,
          durMin: parcial ? A.durParcial : A.durCompleto, estado: 'pendiente', dudas: false, notaErrores: '' };
    datos.examenes.push(e);
  } else if (!!e.parcial !== !!parcial) {
    e.parcial = !!parcial;
    e.durMin = parcial ? A.durParcial : A.durCompleto;
  }
  return e.id;
}
$('formSesion').addEventListener('submit', ev => {
  ev.preventDefault();
  const sinHora = $('seSinHora').checked;
  const ini = $('seIni').value, fin = $('seFin').value;
  if (!sinHora && (!ini || !fin)) return alert('Pon hora de inicio y fin, o marca «Sin hora».');
  if (!sinHora && fin <= ini) return alert('La hora de fin debe ser posterior a la de inicio.');
  const asig = $('seAsig').value, tipo = $('seTipo').value, fecha = $('seFecha').value;
  const v = { asig, tipo, fecha, nombre: $('seNombre').value.trim(), ini: sinHora ? null : ini, fin: sinHora ? null : fin,
              nota: $('seNota').value.trim(), informativa: $('seInfo').checked,
              examenId: examenPara(asig, $('seExamen').value, $('seParcial').checked, tipo) };
  // Aviso de solape con otra sesión de la academia
  if (v.ini) {
    const choca = datos.sesiones.find(s => s !== sesionEditada && s.fecha === fecha && s.ini && s.ini < v.fin && v.ini < s.fin);
    if (choca && !confirm('Se solapa con ' + corto(choca.asig) + ' (' + choca.ini + '–' + choca.fin + '). ¿Guardar igualmente?')) return;
  }
  if (sesionEditada) Object.assign(sesionEditada, v);
  else datos.sesiones.push(Object.assign({ id: nuevoId('s') }, v));
  $('dlgSesion').close();
  recalcular();
});
$('btnBorrarSesion').addEventListener('click', () => {
  if (!sesionEditada || !confirm('¿Borrar esta sesión de academia? Su tarea «Hacer» desaparece si no está hecha.')) return;
  datos.sesiones = datos.sesiones.filter(x => x !== sesionEditada);
  $('dlgSesion').close();
  recalcular();
});
$('btnNuevaSesion').addEventListener('click', () => abrirSesion(null));

/* ---- Pegar tabla / CSV ---- */
function leerAsig(t) {
  const s = t.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/^rm|resist/.test(s)) return 'RM';
  if (/^me$|maquin|electr/.test(s)) return 'ME';
  if (/^opt|optim|simul/.test(s)) return 'OPT';
  if (/^oi?g|organitz|gestio/.test(s)) return 'OIG';
  return null;
}
function analizarPegado(texto) {
  const filas = [], errores = [];
  texto.split(/\r?\n/).forEach((linea, n) => {
    if (!linea.trim()) return;
    const sep = linea.includes('\t') ? '\t' : linea.includes(';') ? ';' : ',';
    const c = linea.split(sep).map(x => x.trim().replace(/^"|"$/g, ''));
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(c[0] || '');
    if (!m) { if (n > 0 || !/fecha/i.test(c[0])) errores.push('Línea ' + (n + 1) + ': fecha no válida'); return; }
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    const fecha = y + '-' + L.pad(m[2]) + '-' + L.pad(m[1]);
    const hora = h => (/^\d{1,2}:\d{2}$/.test(h || '') ? L.pad(h.split(':')[0]) + ':' + h.split(':')[1] : null);
    const ini = hora(c[1]), fin = hora(c[2]) || (ini ? L.aHora(L.aMin(ini) + 150) : null);
    const asig = leerAsig(c[3] || '');
    if (!asig) { errores.push('Línea ' + (n + 1) + ': asignatura desconocida'); return; }
    const tipo = /lab|pract/i.test(c[4] || '') ? 'lab' : 'teoria';
    filas.push({ fecha, ini, fin, asig, tipo, examen: c[5] || '', nota: c[6] || '' });
  });
  return { filas, errores };
}
function resumenPegado() {
  const r = analizarPegado($('pgTexto').value);
  $('pgResumen').textContent = r.filas.length + ' sesiones válidas' + (r.errores.length ? ' · ' + r.errores.join(' · ') : '');
}
$('btnPegarSesiones').addEventListener('click', () => { $('pgTexto').value = ''; $('pgResumen').textContent = ''; $('dlgPegar').showModal(); });
$('pgTexto').addEventListener('input', resumenPegado);
$('btnPgArchivo').addEventListener('click', () => { $('pgArchivo').value = ''; $('pgArchivo').click(); });
$('pgArchivo').addEventListener('change', async () => {
  const f = $('pgArchivo').files[0]; if (!f) return;
  $('pgTexto').value = await f.text(); resumenPegado();
});
$('btnPgImportar').addEventListener('click', () => {
  const r = analizarPegado($('pgTexto').value);
  if (!r.filas.length) return alert('No hay ninguna sesión válida.' + (r.errores.length ? '\n' + r.errores.join('\n') : ''));
  const parcialDe = f => /p\d\s*(y|i|,)\s*p\d|solo\s+p/i.test(f.nota + ' ' + f.examen);
  for (const f of r.filas) {
    datos.sesiones.push({ id: nuevoId('s'), asig: f.asig, tipo: f.tipo, fecha: f.fecha, nombre: '', ini: f.ini, fin: f.ini ? f.fin : null,
                          nota: f.nota, informativa: false, examenId: examenPara(f.asig, f.examen, parcialDe(f), f.tipo) });
  }
  $('dlgPegar').close();
  recalcular();
  alert(r.filas.length + ' sesiones añadidas.' + (r.errores.length ? '\nIgnoradas: ' + r.errores.join(', ') : ''));
});

/* ---- Examen ---- */
let examenEditado = null;
function abrirExamen(id) {
  const e = id ? datos.examenes.find(x => x.id === id) : null;
  examenEditado = e;
  const A = datos.ajustes;
  $('exTituloDlg').textContent = e ? 'Examen' : 'Nuevo examen';
  $('exAsig').value = e ? e.asig : 'RM';
  $('exTipo').value = e ? e.tipo || 'teoria' : 'teoria';
  $('exNombre').value = e ? e.nombre : '';
  $('exDur').value = ((e ? e.durMin : A.durCompleto) / 60);
  $('exEstado').value = e ? e.estado : 'pendiente';
  $('exParcial').checked = !!(e && e.parcial);
  $('exDudas').checked = !!(e && e.dudas);
  $('exNota').value = e ? e.notaErrores || '' : '';
  const ses = e ? datos.sesiones.filter(s => s.examenId === e.id) : [];
  $('exVinculo').textContent = ses.length ? 'Se corrige en: ' + ses.map(s => corto(s.asig) + ' ' + (s.nombre || '') + ' ' + diaCorto(s.fecha)).join(', ')
                                          : 'No está asignado a ninguna sesión (catálogo).';
  $('btnBorrarExamen').hidden = !e;
  $('dlgExamen').showModal();
}
$('exParcial').addEventListener('change', () => {
  $('exDur').value = ($('exParcial').checked ? datos.ajustes.durParcial : datos.ajustes.durCompleto) / 60;
});
$('formExamen').addEventListener('submit', ev => {
  ev.preventDefault();
  const dur = Math.round(parseFloat(String($('exDur').value).replace(',', '.')) * 60);
  if (!(dur >= 30 && dur <= 360)) return alert('La duración debe estar entre 0,5 y 6 h.');
  const v = { asig: $('exAsig').value, tipo: $('exTipo').value, nombre: $('exNombre').value.trim(), durMin: dur,
              estado: $('exEstado').value, parcial: $('exParcial').checked, dudas: $('exDudas').checked, notaErrores: $('exNota').value.trim() };
  if (examenEditado) {
    const antes = examenEditado.estado;
    Object.assign(examenEditado, v);
    if (antes === 'pendiente' && v.estado !== 'pendiente') {
      for (const t of datos.tareas) if (t.examenId === examenEditado.id && t.tipo !== 'repeticion' && !t.hecha) { t.hecha = true; t.hechaEn = hoy; }
    }
  } else datos.examenes.push(Object.assign({ id: nuevoId('x') }, v));
  $('dlgExamen').close();
  recalcular();
});
$('btnBorrarExamen').addEventListener('click', () => {
  const e = examenEditado;
  if (!e || !confirm('¿Borrar el examen «' + e.nombre + '»? Las sesiones que lo corrigen quedarán «por asignar».')) return;
  datos.examenes = datos.examenes.filter(x => x !== e);
  for (const s of datos.sesiones) if (s.examenId === e.id) s.examenId = null;
  $('dlgExamen').close();
  recalcular();
});
$('btnNuevoExamen').addEventListener('click', () => abrirExamen(null));

/* ---------------------- Pantalla Academia ---------------------- */
function pintarAcademia() {
  const margen = Number(datos.ajustes.margen) || 0;
  $('listaSesiones').innerHTML = L.ORDEN_ASIG.map(a => {
    const ses = datos.sesiones.filter(s => s.asig === a).sort((x, y) => (x.fecha + (x.ini || '')).localeCompare(y.fecha + (y.ini || '')));
    if (!ses.length) return '';
    return '<div class="grupoAsig" style="--c:' + color(a) + '"><h2>' + esc(L.ASIG[a].nombre) + '</h2><div class="card lista">' + ses.map(s => {
      const ex = s.examenId && datos.examenes.find(e => e.id === s.examenId);
      const lim = L.sumarDias(s.fecha, -margen);
      const tags = [];
      if (s.informativa) tags.push('<span class="tag">informativa</span>');
      else if (s.fecha < hoy) tags.push('<span class="tag">pasada</span>');
      else if (lim < L.RANGO_INI && (ex || s.tipo === 'teoria')) tags.push('<span class="tag rojo">hazlo antes del 23/12</span>');
      if (ex && ex.estado !== 'pendiente') tags.push('<span class="tag verde">' + ex.estado + '</span>');
      const corr = s.tipo === 'lab' ? (ex ? 'Práctica: ' + ex.nombre : 'Prácticas (laboratorio)') : (ex ? ex.nombre + (ex.parcial ? ' (parcial, ' + horas(ex.durMin) + ')' : '') : 'Examen por asignar');
      return '<div class="fila filaSesion" data-sesion="' + s.id + '"><div class="izq"><b>' + L.DIAS_CORTOS[L.diaSemana(s.fecha)] + ' ' + L.fmtCorta(s.fecha) + '</b><br>' +
        (s.ini ? s.ini + '–' + s.fin : 'sin hora') + '</div><div class="filaTexto"><div>' + esc(s.nombre ? s.nombre + ' · ' : '') + esc(corr) + tags.join('') + '</div>' +
        (s.nota ? '<div class="sub">' + esc(s.nota) + '</div>' : '') + '</div><span class="sub">›</span></div>';
    }).join('') + '</div></div>';
  }).join('');
}
$('listaSesiones').addEventListener('click', e => { const f = e.target.closest('[data-sesion]'); if (f) abrirSesion(f.dataset.sesion); });

/* ---------------------- Pantalla Exámenes ---------------------- */
function pintarExamenes() {
  const vinculados = new Set(datos.sesiones.filter(s => s.examenId).map(s => s.examenId));
  let totH = 0, totT = 0;
  const tarjetas = L.ORDEN_ASIG.map(a => {
    const ts = datos.tareas.filter(t => t.asig === a && t.tipo !== 'sugerencia');
    const h = ts.filter(t => t.hecha).length; totH += h; totT += ts.length;
    const exs = datos.examenes.filter(e => e.asig === a);
    const hechos = exs.filter(e => e.estado !== 'pendiente').length;
    const catPend = exs.filter(e => e.estado === 'pendiente' && !vinculados.has(e.id)).length;
    const pend = exs.length - hechos;
    const dias = L.difDias(hoy, L.finalDe(a).fecha);
    return '<div class="card" style="--c:' + color(a) + '"><div class="etiqueta">' + esc(corto(a)) + (dias >= 0 ? ' · final en ' + dias + ' d' : ' · final hecho') + '</div>' +
      '<div class="grande">' + h + '/' + ts.length + ' tareas</div>' +
      '<div class="barraProg"><div style="width:' + (ts.length ? Math.round(100 * h / ts.length) : 0) + '%"></div></div>' +
      '<div class="sub">Exámenes: ' + hechos + ' hechos, ' + pend + ' por hacer' + (catPend ? ' (' + catPend + ' en catálogo)' : '') + '</div></div>';
  }).join('');
  $('progreso').innerHTML = '<div class="card"><div class="etiqueta">Progreso total</div><div class="grande" style="font-size:24px;font-weight:700">' +
    totH + '/' + totT + ' tareas</div><div class="barraProg"><div style="width:' + (totT ? Math.round(100 * totH / totT) : 0) + '%"></div></div></div>' +
    '<div class="progAsig">' + tarjetas + '</div>';

  $('listaExamenes').innerHTML = L.ORDEN_ASIG.map(a => {
    const exs = datos.examenes.filter(e => e.asig === a);
    if (!exs.length) return '';
    return '<div class="grupoAsig" style="--c:' + color(a) + '"><h2>' + esc(L.ASIG[a].nombre) + '</h2><div class="card lista">' + exs.map(e => {
      const ses = datos.sesiones.find(s => s.examenId === e.id);
      const tags = [];
      tags.push('<span class="tag' + (e.estado === 'pendiente' ? '' : ' verde') + '">' + e.estado + '</span>');
      if (e.dudas) tags.push('<span class="tag naranja">con dudas</span>');
      if (e.tipo === 'lab') tags.push('<span class="tag">lab</span>');
      return '<div class="fila filaSesion" data-examen="' + e.id + '">' +
        '<input type="checkbox" class="marca" data-hecho="' + e.id + '"' + (e.estado !== 'pendiente' ? ' checked' : '') + ' aria-label="Hecho">' +
        '<div class="filaTexto"><div>' + esc(e.nombre) + tags.join('') + '</div><div class="sub">' + horas(e.durMin) + (e.parcial ? ' · parcial' : '') +
        ' · ' + (ses ? 'clase ' + diaCorto(ses.fecha) : 'catálogo') + (e.notaErrores ? ' · ' + esc(e.notaErrores) : '') + '</div></div><span class="sub">›</span></div>';
    }).join('') + '</div></div>';
  }).join('') || '<p class="vacio">Aún no hay exámenes.</p>';
}
$('listaExamenes').addEventListener('click', ev => {
  const chk = ev.target.closest('[data-hecho]');
  if (chk) {
    const e = datos.examenes.find(x => x.id === chk.dataset.hecho);
    e.estado = chk.checked ? 'hecho' : 'pendiente';
    for (const t of datos.tareas) if (t.examenId === e.id && t.tipo !== 'repeticion') {
      if (chk.checked && !t.hecha) { t.hecha = true; t.hechaEn = hoy; }
      if (!chk.checked && t.hecha) { t.hecha = false; delete t.hechaEn; }
    }
    recalcular();
    return;
  }
  const f = ev.target.closest('[data-examen]'); if (f) abrirExamen(f.dataset.examen);
});

/* ---------------------- Pantalla Ajustes ---------------------- */
function pintarAjustes() {
  const A = datos.ajustes;
  const nombres = ['Mañana 1', 'Mañana 2', 'Tarde 1', 'Tarde 2'];
  $('bloquesAjustes').innerHTML = A.bloques.map((b, i) =>
    '<div class="bloqueAj"><span>' + (nombres[i] || 'Bloque ' + (i + 1)) + '</span><input class="campo" type="time" data-bl="' + i + '" data-k="ini" value="' + b.ini + '">' +
    '<input class="campo" type="time" data-bl="' + i + '" data-k="fin" value="' + b.fin + '"></div>').join('') +
    '<p class="ayuda">Comida entre la mañana y la tarde. Un examen de 4 h ocupa dos bloques seguidos. Nada después de las 20:00.</p>';
  $('ajDia24').value = A.dia24;
  $('ajDia26').checked = !!A.dia26Libre;
  $('ajDia06').checked = !!A.dia06Libre;
  $('ajMargen').value = A.margen;
  $('ajLab').value = A.labCadaDias;
  $('ajDurC').value = A.durCompleto / 60;
  $('ajDurP').value = A.durParcial / 60;
  $('proporciones').innerHTML = L.ORDEN_ASIG.map(a => '<div class="propAj" style="--c:' + color(a) + '"><span>' + esc(L.ASIG[a].nombre) + '</span>' +
    '<input class="campo" type="number" min="0" max="5" step="0.5" inputmode="decimal" data-prop="' + a + '" value="' + (A.proporcion[a] ?? 1) + '"></div>').join('');
  const ev = datos.eventos.slice().sort((x, y) => x.fecha.localeCompare(y.fecha));
  $('listaEventos').innerHTML = ev.length ? ev.map(e => '<div class="fila filaSesion" data-evento="' + e.id + '"><div class="filaTexto"><div>' + esc(e.titulo) + '</div>' +
    '<div class="sub">' + L.fmtFecha(e.fecha) + (e.todoDia ? ' · todo el día' : ' · ' + e.ini + '–' + e.fin) + (e.semanal ? ' · cada semana hasta ' + L.fmtFecha(e.hasta) : '') +
    '</div></div><span class="sub">›</span></div>').join('') : '<div class="vacio">Sin eventos.</div>';
}
$('listaEventos').addEventListener('click', e => { const f = e.target.closest('[data-evento]'); if (f) abrirEvento(f.dataset.evento); });
$('formAjustes').addEventListener('submit', e => {
  e.preventDefault();
  const A = datos.ajustes;
  const bloques = A.bloques.map(b => Object.assign({}, b));
  document.querySelectorAll('[data-bl]').forEach(inp => { bloques[+inp.dataset.bl][inp.dataset.k] = inp.value; });
  for (const b of bloques) {
    if (!b.ini || !b.fin || b.fin <= b.ini) return alert('Revisa los bloques: cada uno necesita inicio y fin, y el fin después del inicio.');
    if (b.fin > '20:00') return alert('Ningún bloque puede acabar después de las 20:00.');
  }
  bloques.sort((x, y) => x.ini.localeCompare(y.ini));
  for (let i = 1; i < bloques.length; i++) if (bloques[i].ini < bloques[i - 1].fin) return alert('Hay bloques que se solapan.');
  const num = (v, min, max) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
  const margen = num($('ajMargen').value, 0, 7), lab = num($('ajLab').value, 1, 7);
  const durC = num($('ajDurC').value, 1, 6), durP = num($('ajDurP').value, 0.5, 6);
  if ([margen, lab, durC, durP].includes(null)) return alert('Revisa los números.');
  A.bloques = bloques;
  A.dia24 = $('ajDia24').value;
  A.dia26Libre = $('ajDia26').checked;
  A.dia06Libre = $('ajDia06').checked;
  A.margen = Math.round(margen);
  A.labCadaDias = Math.round(lab);
  A.durCompleto = Math.round(durC * 60);
  A.durParcial = Math.round(durP * 60);
  document.querySelectorAll('[data-prop]').forEach(inp => { A.proporcion[inp.dataset.prop] = num(inp.value, 0, 5) ?? 1; });
  recalcular();
  alert('Ajustes guardados y plan recalculado.');
});
$('btnReplanificar').addEventListener('click', () => { recalcular(); alert('Plan recalculado.'); });

/* ---------------------- Copia de seguridad ---------------------- */
const nombreCopia = () => 'examenes-copia-' + hoy + '.json';
const textoCopia = () => JSON.stringify(Object.assign({ app: 'planificador-examenes', exportadaEn: new Date().toISOString() }, datos), null, 2);
$('btnExportar').addEventListener('click', async () => {
  const archivo = new File([textoCopia()], nombreCopia(), { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); }
    catch (err) { if (err.name !== 'AbortError') alert('No se pudo exportar: ' + err.message + '\nPrueba con «Descargar copia».'); }
  } else $('btnDescargar').click();
});
$('btnDescargar').addEventListener('click', () => {
  const a = $('btnDescargar');
  a.href = URL.createObjectURL(new Blob([textoCopia()], { type: 'application/json' }));
  a.download = nombreCopia();
});
$('btnImportar').addEventListener('click', () => { $('archivoImportar').value = ''; $('archivoImportar').click(); });
$('archivoImportar').addEventListener('change', async () => {
  const archivo = $('archivoImportar').files[0];
  if (!archivo) return;
  let obj;
  try { obj = JSON.parse(await archivo.text()); } catch (e) { return alert('No se puede leer el archivo.'); }
  if (!obj || obj.app !== 'planificador-examenes' || !Array.isArray(obj.sesiones) || !Array.isArray(obj.tareas) || !obj.ajustes)
    return alert('El archivo no es una copia de esta app.');
  if (!confirm('¿Restaurar esta copia? Los datos actuales se sustituirán.')) return;
  try { localStorage.setItem(CLAVE_ANTERIOR, JSON.stringify(datos)); } catch (e) {}
  delete obj.app; delete obj.exportadaEn;
  datos = L.normalizar(obj);
  recalcular();
  alert('Copia restaurada.');
});
$('btnRestablecer').addEventListener('click', () => {
  if (!confirm('¿Restablecer todo? Se borran tus marcas, exámenes, eventos y ajustes y se vuelve a los datos iniciales.\n\nExporta antes una copia si la quieres guardar.')) return;
  try { localStorage.setItem(CLAVE_ANTERIOR, JSON.stringify(datos)); } catch (e) {}
  datos = L.datosIniciales();
  recalcular();
});

/* ---------------------- Navegación y PWA ---------------------- */
$('version').textContent = VERSION;
const desdeIcono = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
$('avisoSafari').hidden = desdeIcono || !esIOS || localStorage.getItem('aviso-safari-ok') === '1';
$('btnCerrarSafari').addEventListener('click', () => { localStorage.setItem('aviso-safari-ok', '1'); $('avisoSafari').hidden = true; });

document.querySelectorAll('.pestanas button').forEach(boton => {
  boton.addEventListener('click', () => {
    const destino = boton.dataset.pantalla;
    document.querySelectorAll('.pantalla').forEach(p => { p.hidden = p.id !== destino; });
    document.querySelectorAll('.pestanas button').forEach(b => b.classList.toggle('activa', b === boton));
    document.querySelector('main').scrollTop = 0;
  });
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('Sin modo offline:', err));
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

async function comprobarVersion() {
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const publicada = (await r.text()).trim();
    if (publicada && publicada !== VERSION) { $('nuevaVersionNum').textContent = publicada; $('avisoVersion').hidden = false; }
  } catch (e) { /* sin conexión */ }
}
$('btnActualizar').addEventListener('click', async () => {
  $('btnActualizar').textContent = 'Actualizando…';
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); } catch (e) {}
  // GitHub Pages deja los archivos 10 min en la caché del navegador: se renuevan antes de recargar
  try { await Promise.all(['./', 'index.html', 'app.css', 'logic.js', 'app.js'].map(f => fetch(f, { cache: 'reload' }))); } catch (e) {}
  location.reload();
});

// Al volver a la app (p. ej. al día siguiente): pendientes automáticos + replanificar
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  const antes = hoy;
  recalcular();
  if (antes !== hoy && cursor === antes) { cursor = hoy; pintarVista(); }
  comprobarVersion();
});
comprobarVersion();
recalcular();

// Con la app abierta, el plan sigue el reloj (si no estás escribiendo en ninguna ventana ni en Ajustes)
setInterval(() => {
  if (document.hidden || $('plan').hidden || document.querySelector('dialog[open]')) return;
  const antes = hoy;
  recalcular();
  if (antes !== hoy && cursor === antes) { cursor = hoy; pintarVista(); }
}, 5 * 60000);

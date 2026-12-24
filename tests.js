/* Tests de la lógica (pendientes automáticos y planificador).
   Se ejecutan abriendo tests.html en el navegador. */
(function () {
'use strict';
const L = window.Planificador;
const resultados = [];
function test(nombre, fn) {
  try { fn(); resultados.push({ nombre, ok: true }); }
  catch (e) { resultados.push({ nombre, ok: false, error: e.message }); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'falla la condición'); }
function igual(a, b, msg) { if (a !== b) throw new Error((msg ? msg + ': ' : '') + 'esperaba ' + JSON.stringify(b) + ', obtuve ' + JSON.stringify(a)); }

const nuevo = () => L.datosIniciales();
function plan(d, hoy) { L.arrastrarPendientes(d, hoy); const r = L.planificar(d, hoy); d.tareas = r.tareas; d.avisosPlan = r.avisos; return d; }
const auto = d => d.tareas.filter(t => t.origen === 'auto');
const deDia = (d, f) => d.tareas.filter(t => t.fecha === f);
const porId = (d, id) => d.tareas.find(t => t.id === id);
const solapa = (a1, a2, b1, b2) => L.aMin(a1) < L.aMin(b2) && L.aMin(b1) < L.aMin(a2);

/* ---------------------------- Planificador ---------------------------- */
test('Cada sesión crea "Hacer" con fecha límite el día anterior y se coloca antes', () => {
  const d = plan(nuevo(), '2026-12-04');
  const t = porId(d, 'ses:s-me-4');                 // ME 03/01
  ok(t, 'existe la tarea');
  igual(t.limite, '2027-01-02');
  ok(t.fecha <= '2027-01-02' && t.fecha >= L.RANGO_INI, 'fecha ' + t.fecha);
  ok(!t.aviso, 'sin aviso');
});

test('Sesiones con fecha límite antes del 23/12 salen con aviso rojo', () => {
  const d = plan(nuevo(), '2026-12-04');
  for (const id of ['ses:s-me-1', 'ses:s-opt-i1', 'ses:s-rm-5']) {
    const t = porId(d, id);
    ok(t && /antes del 23\/12/.test(t.aviso), id + ' con aviso');
  }
  ok(!porId(d, 'ses:s-rm-1'), 'los intensivos 1–4 de RM son solo informativos');
});

test('Examen parcial (solo P3 y P4) dura 2 h y ocupa un solo bloque', () => {
  const d = plan(nuevo(), '2026-12-04');
  const t = porId(d, 'ses:s-me-3');
  igual(t.durMin, 120);
  igual(L.aMin(t.fin) - L.aMin(t.ini), 120);
});

test('Examen completo de 4 h ocupa dos bloques seguidos', () => {
  const d = plan(nuevo(), '2026-12-04');
  const t = porId(d, 'ses:s-me-4');
  ok(L.aMin(t.fin) - L.aMin(t.ini) >= 240, t.ini + '–' + t.fin);
});

test('Optisim sin examen asignado crea "examen por asignar"', () => {
  const d = nuevo();
  d.sesiones.find(s => s.id === 's-opt-i3').examenId = null;
  plan(d, '2026-12-04');
  const t = porId(d, 'ses:s-opt-i3');
  ok(t, 'existe');
  igual(L.tituloTarea(t, d), 'Hacer: examen por asignar');
  ok(!porId(d, 'ses:s-opt-p1'), 'las prácticas sin examen no crean "Hacer"');
});

test('Con el horario oficial caben todos los exámenes de la academia antes de su clase', () => {
  const d = plan(nuevo(), '2026-12-16');
  igual(auto(d).filter(t => /No cabe/.test(t.aviso || '')).map(t => t.id).join(','), '');
});

test('No hay tareas en días libres', () => {
  const d = plan(nuevo(), '2026-12-04');
  for (const f of L.LIBRES_FIJOS) igual(deDia(d, f).length, 0, f);
});

test('Interruptor del 26/12: si es libre, no recibe tareas automáticas', () => {
  const d = nuevo(); d.ajustes.dia26Libre = true;
  plan(d, '2026-12-04');
  igual(auto(d).filter(t => t.fecha === '2026-12-26' && !t.aviso).length, 0);   // los avisos «No cabe» sí se muestran
});

test('Nada de una asignatura después (ni el día) de su final', () => {
  const d = plan(nuevo(), '2026-12-04');
  for (const t of auto(d)) ok(t.fecha < L.finalDe(t.asig).fecha || (t.aviso && t.fecha < L.RANGO_INI), t.id + ' ' + t.fecha);
});

test('La víspera de un final solo hay repaso de ese final', () => {
  const d = plan(nuevo(), '2026-12-04');
  for (const f of L.FINALES) {
    const v = L.sumarDias(f.fecha, -1);
    for (const t of auto(d).filter(t => t.fecha === v)) {
      igual(t.asig, f.asig, 'asignatura el ' + v);
      igual(t.tipo, 'repaso', 'tipo el ' + v);
    }
  }
});

test('El día de un final solo hay tareas ligeras de la siguiente asignatura', () => {
  const d = plan(nuevo(), '2026-12-04');
  const ts = auto(d).filter(t => t.fecha === '2027-01-07');
  ok(ts.length > 0, 'hay repaso ligero');
  for (const t of ts) { igual(t.asig, 'ME'); igual(t.tipo, 'repaso'); ok(t.ini >= '13:00', 'tras el examen'); }
});

test('El 12/01 (final de ME + Optisim por la tarde) no recibe tareas', () => {
  const d = plan(nuevo(), '2026-12-04');
  igual(auto(d).filter(t => t.fecha === '2027-01-12').length, 0);
});

test('Las tareas automáticas no pisan sesiones, finales ni tareas de OiG, y acaban antes de las 20:00', () => {
  const d = plan(nuevo(), '2026-12-04');
  for (const t of auto(d)) {
    if (!t.ini) continue;
    ok(t.fin <= '20:00' && t.ini >= '09:30', t.id + ' ' + t.ini + '–' + t.fin);
    for (const s of d.sesiones) if (s.fecha === t.fecha && s.ini) ok(!solapa(t.ini, t.fin, s.ini, s.fin), t.id + ' pisa ' + s.id);
    for (const o of d.tareas) if (o !== t && o.fecha === t.fecha && o.ini) ok(!solapa(t.ini, t.fin, o.ini, o.fin), t.id + ' pisa ' + o.id);
    const f = L.FINALES.find(x => x.fecha === t.fecha);
    if (f) ok(!solapa(t.ini, t.fin, f.ini, f.fin), t.id + ' pisa el final');
  }
});

test('Un evento propio bloquea su franja y las tareas se reorganizan', () => {
  const d = nuevo();
  d.eventos.push({ id: 'ev1', titulo: 'Comida familiar', fecha: '2026-12-30', todoDia: false, ini: '09:00', fin: '16:00', color: '#999', nota: '', semanal: false, hasta: '' });
  plan(d, '2026-12-04');
  for (const t of deDia(d, '2026-12-30')) if (t.ini) ok(!solapa(t.ini, t.fin, '09:00', '16:00'), t.id);
  ok(!porId(d, 'ses:s-me-3') || porId(d, 'ses:s-me-3').fecha <= '2026-12-30', 'sigue antes de su límite');
});

test('Evento semanal repetido bloquea todas sus semanas hasta la fecha fin', () => {
  const d = nuevo();
  d.eventos.push({ id: 'ev2', titulo: 'Gimnasio', fecha: '2026-12-28', todoDia: false, ini: '17:45', fin: '19:45', color: '#999', nota: '', semanal: true, hasta: '2027-01-11' });
  plan(d, '2026-12-04');
  for (const f of ['2026-12-28', '2027-01-04', '2027-01-11'])
    for (const t of deDia(d, f)) if (t.ini) ok(!solapa(t.ini, t.fin, '17:45', '19:45'), f + ' ' + t.id);
  ok(deDia(d, '2027-01-18').some(t => t.ini === '17:45'), 'tras la fecha fin vuelve a estar libre');
});

test('Si un examen no cabe antes de su fecha límite, sale en rojo', () => {
  const d = nuevo();
  for (const f of ['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27', '2026-12-28'])
    d.eventos.push({ id: 'b' + f, titulo: 'Ocupado', fecha: f, todoDia: true, color: '#999', nota: '', semanal: false, hasta: '' });
  d.sesiones.push({ id: 's-x', asig: 'ME', nombre: 'Extra', fecha: '2026-12-28', ini: '18:00', fin: '20:30', tipo: 'teoria', examenId: null, nota: '', informativa: false });
  plan(d, '2026-12-04');
  const t = porId(d, 'ses:s-x');
  ok(t && /No cabe/.test(t.aviso), JSON.stringify(t));
});

test('Al cambiar una sesión de fecha, replanificar mueve su tarea', () => {
  const d = plan(nuevo(), '2026-12-04');
  d.sesiones.find(s => s.id === 's-me-2').fecha = '2026-12-30';
  plan(d, '2026-12-04');
  const t = porId(d, 'ses:s-me-2');
  igual(t.limite, '2026-12-29');
  ok(t.fecha <= '2026-12-29');
  igual(d.tareas.filter(x => x.id === 'ses:s-me-2').length, 1, 'sin duplicados');
});

test('Al asignar examen a una sesión de Optisim se actualiza el título', () => {
  const d = plan(nuevo(), '2026-12-04');
  d.examenes.push({ id: 'x-o1', asig: 'OPT', nombre: "Gener '24", tipo: 'teoria', parcial: false, durMin: 240, estado: 'pendiente', dudas: false, notaErrores: '' });
  d.sesiones.find(s => s.id === 's-opt-i2').examenId = 'x-o1';
  plan(d, '2026-12-04');
  igual(L.tituloTarea(porId(d, 'ses:s-opt-i2'), d), "Hacer: Gener '24");
  ok(!porId(d, 'cat:x-o1'), 'no se duplica como examen del catálogo');
});

test('Replanificar conserva lo completado y lo fijado a mano', () => {
  const d = plan(nuevo(), '2026-12-04');
  const a = d.tareas.find(t => t.tipo === 'sugerencia');
  a.hecha = true;
  const b = d.tareas.filter(t => t.tipo === 'sugerencia')[3];
  b.fijada = true; b.ini = '10:00'; b.fin = '11:00';
  plan(d, '2026-12-04');
  ok(porId(d, a.id).hecha, 'sigue hecha');
  igual(porId(d, b.id).ini, '10:00', 'sigue fijada');
});

test('Replanificar dos veces da el mismo plan', () => {
  const d = plan(nuevo(), '2026-12-04');
  const uno = JSON.stringify(d.tareas);
  plan(d, '2026-12-04');
  igual(JSON.stringify(d.tareas), uno);
});

test('Exámenes del catálogo se reparten antes del final', () => {
  const d = nuevo();
  for (let i = 1; i <= 1; i++) d.examenes.push({ id: 'c' + i, asig: 'OIG', nombre: 'Final OiG ' + i, tipo: 'teoria', parcial: false, durMin: 180, estado: 'pendiente', dudas: false, notaErrores: '' });
  plan(d, '2026-12-04');
  for (let i = 1; i <= 1; i++) { const t = porId(d, 'cat:c' + i); ok(t && t.fecha < '2027-01-18', 'OiG ' + i + ' ' + (t && t.fecha)); }
  igual(d.avisosPlan.length, 0);
});

test('Si el catálogo no cabe antes del final, avisa', () => {
  const d = nuevo();
  for (let i = 0; i < 4; i++) d.examenes.push({ id: 'k' + i, asig: 'RM', nombre: 'RM ' + i, tipo: 'teoria', parcial: false, durMin: 240, estado: 'pendiente', dudas: false, notaErrores: '' });
  plan(d, '2026-12-04');
  ok(d.avisosPlan.length > 0);
});

test('Proporción 0 excluye una asignatura de catálogo y sugerencias', () => {
  const d = nuevo(); d.ajustes.proporcion.OPT = 0;
  d.examenes.push({ id: 'co', asig: 'OPT', nombre: 'X', tipo: 'teoria', parcial: false, durMin: 240, estado: 'pendiente', dudas: false, notaErrores: '' });
  plan(d, '2026-12-04');
  ok(!porId(d, 'cat:co'));
  igual(d.tareas.filter(t => t.tipo === 'sugerencia' && t.asig === 'OPT').length, 0);
});

test('Repetición de exámenes con dudas solo después de la última sesión de su asignatura', () => {
  const d = nuevo();
  const e = d.examenes.find(x => x.id === 'x-rm-t2425'); e.estado = 'corregido'; e.dudas = true;
  plan(d, '2026-12-04');
  const t = porId(d, 'rep:x-rm-t2425');
  ok(t && t.fecha > '2027-01-04' && t.fecha < '2027-01-07', t && t.fecha);
  igual(t.durMin, 120, 'bloque de 2 h');
  const d2 = nuevo();
  const e2 = d2.examenes.find(x => x.id === 'x-me-j25'); e2.estado = 'hecho'; e2.dudas = true;
  plan(d2, '2026-12-04');
  const t2 = porId(d2, 'rep:x-me-j25');
  ok(t2 && t2.fecha > '2027-01-09' && t2.fecha < '2027-01-12', t2 && t2.fecha);
});

test('Python y CPLEX solo se practican después de la primera clase de laboratorio', () => {
  const practicas = d => auto(d).filter(t => /Python|CPLEX/.test(t.titulo || ''));
  const d = plan(nuevo(), '2026-12-16');
  const labs = d.tareas.filter(t => String(t.id).startsWith('lab:'));
  igual(labs.map(t => t.fecha + ' ' + t.ini).join(', '), '2027-01-09 17:45, 2027-01-10 09:30');
  ok(labs.some(t => /Python/.test(t.titulo)) && labs.some(t => /CPLEX/.test(t.titulo)));
  ok(practicas(d).every(t => t.fecha + t.ini >= '2027-01-0917:45'), 'tampoco en sugerencias');
  // Si la primera clase cambia de día, las prácticas la siguen; muchas sugerencias de Optisim tampoco las adelantan
  const d2 = nuevo();
  d2.sesiones.find(s => s.id === 's-opt-p1').fecha = '2027-01-02';
  Object.assign(d2.ajustes.proporcion, { RM: 0, ME: 0, OIG: 0 });
  d2.examenes.forEach(e => { e.estado = 'hecho'; });
  plan(d2, '2026-12-16');
  ok(practicas(d2).every(t => t.fecha + t.ini >= '2027-01-0217:45'), 'respeta la nueva fecha');
  ok(practicas(d2).some(t => t.fecha < '2027-01-09'), 'y empiezan antes');
});

test('Las sesiones, los finales y las tareas de OiG iniciales no se solapan', () => {
  const d = nuevo();
  const xs = d.sesiones.filter(s => s.ini).concat(d.tareas, L.FINALES);
  xs.forEach((a, i) => xs.slice(i + 1).forEach(b => {
    if (a.fecha === b.fecha) ok(!solapa(a.ini, a.fin, b.ini, b.fin), a.id + ' pisa ' + (b.id || b.asig));
  }));
});

test('Datos guardados de la versión 1: cambia el horario y conserva lo del usuario', () => {
  const v = nuevo(); v.version = 1;
  const s = id => v.sesiones.find(x => x.id === id);
  Object.assign(s('s-rm-7'), { ini: '15:15', fin: '17:45' });
  Object.assign(s('s-me-2'), { nombre: 'Clase' });
  s('s-opt-i2').examenId = 'x-me-g25';
  v.sesiones.push({ id: 's-rm-x', asig: 'RM', nombre: 'Casilla sin texto', fecha: '2027-01-05', informativa: true, nota: '' });
  v.sesiones.push({ id: 's-mia', asig: 'RM', nombre: 'Mía', fecha: '2027-01-05', ini: '10:00', fin: '11:00', nota: '' });
  Object.assign(v.tareas.find(x => x.id === 'oig-8'), { ini: '18:00', fin: '19:45' });
  v.tareas.find(x => x.id === 'oig-1').hecha = true;
  v.examenes[0].estado = 'hecho';
  const d = L.normalizar(v), q = id => d.sesiones.find(x => x.id === id);
  igual(q('s-rm-7').ini, '18:00'); igual(q('s-me-2').nombre, 'Intensivo 1');
  igual(q('s-opt-i2').examenId, 'x-me-g25'); ok(!q('s-rm-x')); igual(q('s-mia').ini, '10:00');
  igual(porId(d, 'oig-8').ini, '15:30'); ok(porId(d, 'oig-1').hecha); igual(d.examenes[0].estado, 'hecho');
  q('s-rm-7').ini = '19:00';
  igual(L.normalizar(d).sesiones.find(x => x.id === 's-rm-7').ini, '19:00', 'solo migra una vez');
});

test('Datos guardados de la versión 2: asigna los exámenes de Optisim sin pisar lo del usuario', () => {
  const v = nuevo(); v.version = 2;
  v.examenes = v.examenes.filter(e => e.asig !== 'OPT');
  v.sesiones.forEach(s => { if (s.asig === 'OPT') s.examenId = null; });
  const s = id => v.sesiones.find(x => x.id === id);
  v.examenes.push(Object.assign({}, v.examenes[0], { id: 'mio', asig: 'OPT', nombre: 'Final Gener 2025' }));
  v.examenes.push(Object.assign({}, v.examenes[0], { id: 'otro', asig: 'OPT', nombre: 'Otro' }));
  s('s-opt-i4').examenId = 'otro';
  v.tareas.push({ id: 'ses:s-opt-i1', sesionId: 's-opt-i1', examenId: null, asig: 'OPT', tipo: 'examen', fecha: '2026-12-16', origen: 'auto', hecha: true });
  const d = L.normalizar(v), q = id => d.sesiones.find(x => x.id === id).examenId;
  igual(q('s-opt-i1'), 'x-opt-j24'); igual(q('s-opt-i2'), 'mio', 'reutiliza'); igual(q('s-opt-i3'), 'x-opt-j25');
  igual(q('s-opt-i4'), 'otro', 'respeta'); igual(q('s-opt-i5'), 'x-opt-j26');
  igual(d.examenes.find(e => e.id === 'x-opt-j24').estado, 'hecho');
  igual(d.examenes.filter(e => e.asig === 'OPT').length, 5, 'sin duplicados');
  igual(L.tituloTarea(porId(plan(d, '2026-12-16'), 'ses:s-opt-i5'), d), "Hacer: Juny '26");
});

/* ------------------------- Pendientes automáticos ------------------------- */
function conTarea(fecha, extra) {
  const d = nuevo();
  d.tareas.push(Object.assign({ id: 'm1', fecha, ini: '09:30', fin: '11:30', asig: 'RM', tipo: 'repaso', titulo: 'Repaso', origen: 'manual', fijada: false, hecha: false }, extra || {}));
  return d;
}

test('Lo no completado pasa al siguiente día de estudio, marcado con su día de origen', () => {
  const d = conTarea('2026-12-28');
  L.arrastrarPendientes(d, '2026-12-29');
  const t = porId(d, 'm1');
  igual(t.fecha, '2026-12-29'); igual(t.desde, '2026-12-28'); igual(t.ini, null);
});

test('Con la app cerrada varios días, salta los días libres y no duplica', () => {
  const d = conTarea('2026-12-30');
  L.arrastrarPendientes(d, '2027-01-02');          // 31/12 y 01/01 son libres
  L.arrastrarPendientes(d, '2027-01-02');
  const ts = d.tareas.filter(t => t.id === 'm1');
  igual(ts.length, 1);
  igual(ts[0].fecha, '2027-01-02'); igual(ts[0].desde, '2026-12-30');
});

test('Mantiene el día de origen al arrastrarse varias veces', () => {
  const d = conTarea('2026-12-28');
  L.arrastrarPendientes(d, '2026-12-29');
  L.arrastrarPendientes(d, '2026-12-30');
  igual(porId(d, 'm1').desde, '2026-12-28');
  igual(porId(d, 'm1').fecha, '2026-12-30');
});

test('No se arrastra a un día libre ni a la víspera de otro final', () => {
  const d = conTarea('2026-12-23', { asig: 'ME', tipo: 'examen' }); d.ajustes.dia24 = 'libre';
  L.arrastrarPendientes(d, '2026-12-24');
  igual(porId(d, 'm1').fecha, '2026-12-26');
  const d2 = conTarea('2027-01-05', { asig: 'ME', tipo: 'examen' });
  L.arrastrarPendientes(d2, '2027-01-06');          // 06/01 víspera de RM, 07/01 final de RM
  igual(porId(d2, 'm1').fecha, '2027-01-08');
});

test('Respeta el interruptor del 26/12', () => {
  const d = conTarea('2026-12-23'); d.ajustes.dia26Libre = true; d.ajustes.dia24 = 'libre';
  L.arrastrarPendientes(d, '2026-12-24');
  igual(porId(d, 'm1').fecha, '2026-12-27');
});

test('No se arrastra después del final de su asignatura', () => {
  const d = conTarea('2027-01-05', { asig: 'RM', tipo: 'examen' });
  L.arrastrarPendientes(d, '2027-01-07');
  ok(porId(d, 'm1').caducada, 'queda marcada en rojo');
  igual(porId(d, 'm1').fecha, '2027-01-05');
});

test('No se arrastra más allá de su fecha límite', () => {
  const d = conTarea('2026-12-23', { tipo: 'examen', limite: '2026-12-23' });
  L.arrastrarPendientes(d, '2026-12-26');
  ok(porId(d, 'm1').caducada);
});

test('Lo completado no se mueve; las sugerencias pasadas desaparecen', () => {
  const d = conTarea('2026-12-23', { hecha: true });
  d.tareas.push({ id: 'sg', fecha: '2026-12-23', ini: '11:45', fin: '13:45', asig: 'ME', tipo: 'sugerencia', titulo: 's', origen: 'auto', hecha: false, noArrastra: true });
  L.arrastrarPendientes(d, '2026-12-27');
  igual(porId(d, 'm1').fecha, '2026-12-23');
  ok(!porId(d, 'sg'));
});

test('Un "Hacer" de sesión no hecho a tiempo no se arrastra tras su fecha límite', () => {
  const d = plan(nuevo(), '2026-12-04');
  const t = porId(d, 'ses:s-me-2');
  plan(d, L.sumarDias(t.fecha, 1) > t.limite ? L.sumarDias(t.limite, 1) : L.sumarDias(t.fecha, 1));
  const t2 = porId(d, 'ses:s-me-2');
  ok(t2.fecha <= t2.limite || t2.caducada, JSON.stringify(t2));
});

test('Un pendiente arrastrado no se duplica al replanificar', () => {
  const d = plan(nuevo(), '2026-12-04');
  const t = porId(d, 'ses:s-me-3');                 // límite 30/12
  plan(d, L.sumarDias(t.fecha, 1));
  igual(d.tareas.filter(x => x.id === 'ses:s-me-3').length, 1);
});

/* ------------------------- Reajuste con la hora actual ------------------------- */
const HOY = '2026-12-23', M = L.aMin;
function abrir(d, hoy, hora, forzar) {
  L.arrastrarPendientes(d, hoy, M(hora), forzar);
  const r = L.planificar(d, hoy, M(hora), forzar); d.tareas = r.tareas; return d;
}
// Datos de ayer: los exámenes de las clases del 22/12 hechos y el de RM de hoy sin hacer
function deAyer() {
  const d = nuevo();
  for (const id of ['x-me-g25', 'x-opt-j24']) d.examenes.find(e => e.id === id).estado = 'hecho';
  return plan(d, '2026-12-22');
}
const sinSolapes = d => d.tareas.filter(t => t.ini && !t.hecha).forEach((a, i, xs) => {
  xs.slice(i + 1).forEach(b => { if (a.fecha === b.fecha) ok(!solapa(a.ini, a.fin, b.ini, b.fin), a.id + ' pisa ' + b.id + ' el ' + a.fecha); });
  d.sesiones.forEach(s => { if (s.fecha === a.fecha && s.ini) ok(!solapa(a.ini, a.fin, s.ini, s.fin), a.id + ' pisa ' + s.id); });
});

test('El examen que no hice ayer pasa a esta mañana si la clase es por la tarde, y el resto se recoloca', () => {
  const d = deAyer();
  porId(d, 'ses:s-rm-5').caducada = true;            // así lo dejaba la versión 1.5
  abrir(d, HOY, '09:40');
  const t = porId(d, 'ses:s-rm-5');
  igual([t.fecha, t.ini, t.fin, t.desde].join(' '), '2026-12-23 09:45 13:45 2026-12-22');
  ok(!t.caducada && !t.aviso);
  sinSolapes(d);
  igual(d.tareas.filter(x => /No cabe/.test(x.aviso || '')).length, 0, 'lo demás sigue cabiendo');
});

test('Si queda menos tiempo que el examen entero, usa el hueco que hay y lo avisa', () => {
  const t = porId(abrir(deAyer(), HOY, '12:05'), 'ses:s-rm-5');
  igual(t.ini + '-' + t.fin, '12:15-15:00'); ok(/2 h 45 min/.test(t.nota), t.nota);
});

test('Sin hueco antes de la clase avisa, y con la clase empezada deja de moverse', () => {
  ok(/ya no queda hueco/.test(porId(abrir(deAyer(), HOY, '14:30'), 'ses:s-rm-5').aviso));
  const t = porId(abrir(deAyer(), HOY, '15:20'), 'ses:s-rm-5');
  ok(t.caducada && !t.aviso);
});

test('Una vez empezado, el examen no se mueve aunque se vuelva a abrir la app', () => {
  const d = abrir(deAyer(), HOY, '09:40');
  for (const h of ['09:50', '11:00', '13:40']) { abrir(d, HOY, h); igual(porId(d, 'ses:s-rm-5').ini, '09:45', h); }
});

test('Al completarlo, el plan sigue sin solapes ni tareas que no quepan', () => {
  const d = abrir(deAyer(), HOY, '09:40');
  porId(d, 'ses:s-rm-5').hecha = true; d.examenes.find(e => e.id === 'x-rm-p2324').estado = 'hecho';
  abrir(d, HOY, '13:50'); sinSolapes(d);
  igual(d.tareas.filter(x => /No cabe/.test(x.aviso || '')).length, 0);
});

test('Lo pendiente de OiG vuelve a tener hora, en orden y sin pisar nada', () => {
  const d = abrir(plan(nuevo(), '2026-12-26'), '2026-12-28', '08:00');
  const p = ['oig-1', 'oig-2', 'oig-3', 'oig-4'].map(id => porId(d, id));
  ok(p.every(t => t.desde && t.fecha >= '2026-12-28'));
  const con = p.filter(t => t.ini).map(t => t.fecha + t.ini);
  ok(con.length > 0, 'alguna con hora'); igual(con.join(), con.slice().sort().join(), 'en orden');
  sinSolapes(d);
  const antes = JSON.stringify(d.tareas); abrir(d, '2026-12-28', '08:00'); igual(JSON.stringify(d.tareas), antes, 'estable');
});

test('«Reajustar» mueve lo de hoy que ya ha empezado; sin pulsarlo se queda donde está', () => {
  const d = plan(nuevo(), '2026-12-26');
  const t = d.tareas.find(x => x.fecha === '2026-12-28' && x.ini === '09:30' && x.sesionId);
  abrir(d, '2026-12-28', '12:00'); igual(porId(d, t.id).ini, '09:30');
  abrir(d, '2026-12-28', '12:00', true);
  const n = porId(d, t.id); ok(n.fecha + n.ini >= '2026-12-2812:00', n.fecha + n.ini); sinSolapes(d);
});

test('El 24/12 admite una sola sesión, por la mañana', () => {
  const del24 = v => { const d = nuevo(); d.ajustes.dia24 = v; return deDia(plan(d, HOY), '2026-12-24'); };
  const ex = del24('examen'); igual(ex.length, 1); ok(ex[0].fin <= '14:00');
  const b = del24('bloque'); igual(b.length, 1); igual(b[0].fin, '11:30');
  igual(del24('libre').length, 0);
});

test('Un examen en 2 partes: con una hecha solo queda la otra, y sin hacer ninguna no se duplica', () => {
  const d = abrir(deAyer(), HOY, '09:40');
  const una = d.tareas.find(t => t.parte === 1); ok(una, 'hay uno partido');
  const partes = () => d.tareas.filter(t => t.sesionId === una.sesionId);
  igual(partes().length, 2); igual(partes().reduce((n, t) => n + t.durMin, 0), 240);
  una.hecha = true; abrir(d, HOY, '19:50');
  igual(partes().length, 2); igual(partes().filter(t => !t.hecha).map(t => t.parte).join(), '2');
});

/* ------------------------------ Formularios ------------------------------ */
const formu = d => d.tareas.filter(t => t.id.startsWith('form:'));

test('Los formularios son tareas con hueco antes de su final: 5 h el de ME, por partes y en orden', () => {
  for (const [dia, hora] of [['2026-12-16', '08:00'], ['2026-12-24', '12:00'], ['2026-12-28', '08:00']]) {
    const d = abrir(nuevo(), dia, hora), fs = formu(d);
    igual(fs.length, 5, dia);
    for (const t of fs) ok(t.ini && !t.aviso && t.fecha < L.FINALES.find(f => f.asig === t.asig).fecha, dia + ' ' + t.id);
    const me = fs.filter(t => t.asig === 'ME').sort((a, b) => a.id.localeCompare(b.id));
    igual(me.reduce((n, t) => n + M(t.fin) - M(t.ini), 0), 300);
    const cuando = me.map(t => t.fecha + t.ini).join(); igual(cuando, me.map(t => t.fecha + t.ini).sort().join(), 'orden');
    sinSolapes(d);
  }
});

test('El formulario de teoría de Optisim se adelanta si los exámenes caben moviéndose', () => {
  const d = nuevo();
  for (const id of ['s-me-2', 's-me-3']) d.examenes.find(e => e.id === d.sesiones.find(s => s.id === id).examenId).estado = 'hecho';
  abrir(d, '2026-12-24', '15:00');
  const t = porId(d, 'form:opt:1');
  ok(t.fecha <= '2027-01-05', t.fecha);
  igual(d.tareas.filter(x => /No cabe/.test(x.aviso || '')).length, 0); sinSolapes(d);
});

test('24/12: si no da tiempo al examen, «Reajustar» lo cambia por el formulario de Optisim', () => {
  const d = nuevo(), D = '2026-12-24';
  for (const s of d.sesiones) if ((s.fecha <= '2026-12-23' || s.id === 's-me-3') && s.examenId) d.examenes.find(e => e.id === s.examenId).estado = 'hecho';
  abrir(d, HOY, '20:00');
  igual(porId(d, 'ses:s-me-2').fecha, D);
  abrir(d, D, '12:10'); igual(porId(d, 'ses:s-me-2').fecha, D, 'sin pulsar no se mueve');
  abrir(d, D, '12:10', true);
  const f = porId(d, 'form:opt:1'); igual([f.fecha, f.ini, f.fin].join(' '), D + ' 12:15 14:00');
  igual(deDia(d, D).length, 1, 'una sola tarea');
  igual(porId(d, 'ses:s-me-2').fecha, '2026-12-26');
  igual(d.tareas.filter(x => /No cabe/.test(x.aviso || '')).length, 0); sinSolapes(d);
  abrir(d, D, '12:40'); igual(porId(d, 'form:opt:1').ini, '12:15', 'no se mueve una vez empezado');
  f.hecha = true; porId(d, 'form:opt:1').hecha = true; abrir(d, D, '15:00');
  igual(d.tareas.filter(t => t.id === 'form:opt:1').length, 1);
});

test('El formulario de laboratorio espera a la primera clase de prácticas', () => {
  const t = porId(abrir(nuevo(), '2026-12-16', '08:00'), 'form:optlab:1');
  ok(t.fecha + t.ini >= '2027-01-0917:45', t.fecha + t.ini);
});

test('Los formularios no quitan sitio a los exámenes de la academia ni a las prácticas', () => {
  const d = abrir(nuevo(), '2026-12-24', '08:00');
  igual(d.tareas.filter(t => /No cabe/.test(t.aviso || '')).length, 0);
  igual(d.tareas.filter(t => t.id.startsWith('lab:')).length, 2);
});

test('Una parte del formulario sin hacer vuelve a tener hueco; la hecha no se repite', () => {
  const d = abrir(nuevo(), '2027-01-07', '14:00');
  porId(d, 'form:me:1').hecha = true;
  const antes = porId(d, 'form:me:2'); igual(antes.fecha, '2027-01-07');
  abrir(d, '2027-01-08', '08:00');
  const t = porId(d, 'form:me:2'); ok(t.fecha >= '2027-01-08' && t.ini, 'con hueco'); igual(t.desde, '2027-01-07');
  igual(formu(d).filter(x => x.asig === 'ME').length, 3); sinSolapes(d);
});

/* ------------------------------ Resultado ------------------------------ */
const bien = resultados.filter(r => r.ok).length;
const out = document.getElementById('resultado');
out.innerHTML = '<h1>' + bien + ' / ' + resultados.length + ' tests correctos</h1>' +
  resultados.map(r => '<div class="' + (r.ok ? 'ok' : 'ko') + '">' + (r.ok ? '✔ ' : '✘ ') + r.nombre +
    (r.ok ? '' : '<br><small>' + r.error.replace(/</g, '&lt;') + '</small>') + '</div>').join('');
window.resultadoTests = { bien, total: resultados.length, fallos: resultados.filter(r => !r.ok) };
})();

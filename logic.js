/* =====================================================================
   LÓGICA DEL PLANIFICADOR (sin DOM). La usan la app (app.js) y los tests.
   Fechas siempre como texto 'aaaa-mm-dd' y horas como 'hh:mm' (Europe/Madrid).
   ===================================================================== */
(function (global) {
'use strict';

const RANGO_INI = '2026-12-23';
const RANGO_FIN = '2027-01-19';
const FIN_JORNADA = 20 * 60;            // nada planificado después de las 20:00
const LIBRES_FIJOS = ['2026-12-25', '2026-12-31', '2027-01-01'];
const DIA24 = '2026-12-24';             // solo una sesión por la mañana (o libre, en Ajustes)
const FIN_MANANA = 14 * 60;
const DIA26 = '2026-12-26', DIA06 = '2027-01-06';

const ASIG = {
  RM:  { id: 'RM',  corto: 'RM',      nombre: 'Resistència de Materials', color: '#e5484d' },
  ME:  { id: 'ME',  corto: 'ME',      nombre: 'Màquines Elèctriques',     color: '#0a7cff' },
  OPT: { id: 'OPT', corto: 'Optisim', nombre: 'Optimització i Simulació', color: '#8e4ec6' },
  OIG: { id: 'OIG', corto: 'OiG',     nombre: 'Organització i Gestió',    color: '#1f9d55' }
};
const ORDEN_ASIG = ['RM', 'ME', 'OPT', 'OIG'];

// Ordenados por fecha
const FINALES = [
  { asig: 'RM', fecha: '2027-01-07', ini: '09:00', fin: '13:00',
    detalle: 'Final de todo el curso. Franja reservada 09:00–13:00; según la academia, el examen es de 09:00 a 12:00.' },
  { asig: 'ME', fecha: '2027-01-12', ini: '09:00', fin: '13:00',
    detalle: '«Examen 2»: solo 1 formulario A4 manuscrito original, calculadora y bolígrafo.' },
  { asig: 'OPT', fecha: '2027-01-14', ini: '09:00', fin: '13:00',
    detalle: 'Teoría 09:00–11:30 (ONL, Programació Lineal, Programació Matemàtica y PLEM; formulario A4 de 2 caras). ' +
             'Laboratorio 12:00–13:00 (Simulación con Python y Programació Matemàtica con CPLEX, sin internet, formulario de 2 caras). No entra Arena.' },
  { asig: 'OIG', fecha: '2027-01-19', ini: '15:00', fin: '19:00',
    detalle: 'Temas 1 a 8, 3 problemas (un tercio cada uno), unas 3 h. Diapositivas (también anotadas) y 3 plantillas propias (Bowman, MRP y job-shop). Calculadora no programable.' }
];

const TITULOS_LAB = ['Práctica Optisim: Simulación con Python', 'Práctica Optisim: Programació Matemàtica con CPLEX'];

const REPASO_VISPERA = {
  RM:  ['Repaso RM: errores frecuentes de los intensivos', 'Repaso RM: formulario y fórmulas clave',
        'Repaso RM: exámenes marcados con dudas', 'Repaso RM: tipos de problema que más caen'],
  ME:  ['Repaso ME: errores frecuentes', 'Repaso ME: revisar el formulario A4 manuscrito (original)',
        'Repaso ME: exámenes marcados con dudas', 'Repaso ME: tipos de problema que más caen'],
  OPT: ['Repaso Optisim: errores frecuentes de teoría', 'Repaso Optisim: formulario A4 de 2 caras',
        'Repaso Optisim: Python y CPLEX (solo repasar código)', 'Repaso Optisim: exámenes marcados con dudas'],
  OIG: ['Repaso OiG: plantillas Bowman, MRP y job-shop', 'Repaso OiG: diapositivas anotadas',
        'Repaso OiG: errores frecuentes', 'Repaso OiG: exámenes marcados con dudas']
};
const REPASO_LIGERO = {
  RM:  ['Repaso ligero RM: formulario', 'Repaso ligero RM: errores frecuentes'],
  ME:  ['Repaso ligero ME: formulario A4', 'Repaso ligero ME: errores frecuentes'],
  OPT: ['Repaso ligero Optisim: formulario', 'Repaso ligero Optisim: código de Python y CPLEX'],
  OIG: ['Repaso ligero OiG: plantillas', 'Repaso ligero OiG: diapositivas']
};
// Material que hay que llevar hecho a cada final. En orden de prioridad; cada parte es una tarea (minutos).
const FORMULARIOS = [
  { id: 'me', asig: 'ME', titulo: 'Hacer el formulario de ME (A4 manuscrito)', partes: [120, 120, 60] },
  { id: 'opt', asig: 'OPT', titulo: 'Hacer el formulario de teoría de Optisim (A4, 2 caras)', partes: [120], pronto: true },
  { id: 'optlab', asig: 'OPT', titulo: 'Hacer el formulario de laboratorio de Optisim (Python y CPLEX, 2 caras)', partes: [60], trasLab: true }
];
const SUGERENCIAS = {
  RM:  ['Sugerencia RM: rehacer los problemas que fallaste en los intensivos',
        'Sugerencia RM: repasar fórmulas y formulario',
        'Sugerencia RM: un problema suelto de un examen que no se corrija en la academia',
        'Sugerencia RM: repasar la teoría de los temas que más caen'],
  ME:  ['Sugerencia ME: rehacer los problemas que fallaste en las clases corregidas',
        'Sugerencia ME: un problema suelto de un examen antiguo',
        'Sugerencia ME: repasar la teoría de cada tipo de máquina'],
  OPT: ['Sugerencia Optisim: un problema de ONL de un examen antiguo',
        'Sugerencia Optisim: un problema de Programació Lineal',
        'Sugerencia Optisim: un problema de Programació Matemàtica o PLEM',
        'Sugerencia Optisim: practicar Simulación con Python',
        'Sugerencia Optisim: practicar Programació Matemàtica con CPLEX'],
  OIG: ['Sugerencia OiG: problemas de stocks (tema 4) de un final',
        'Sugerencia OiG: problemas de costes e inversiones (tema 2)',
        'Sugerencia OiG: gestión de proyectos (tema 3)',
        'Sugerencia OiG: practicar con las plantillas Bowman, MRP y job-shop',
        'Sugerencia OiG: repasar el tema 8 (lean, push y pull)']
};
const SUGERENCIA_EXAMEN = {
  RM:  'Sugerencia RM: hacer un examen de años anteriores que no se corrija en la academia',
  ME:  'Sugerencia ME: hacer un examen de años anteriores que no se corrija en la academia',
  OPT: 'Sugerencia Optisim: hacer un examen de teoría de años anteriores',
  OIG: 'Sugerencia OiG: hacer un final de años anteriores en 3 h para repasar'
};

/* ---------------------------- Fechas ---------------------------- */
const pad = n => String(n).padStart(2, '0');
function aUTC(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
function deUTC(dt) { return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate()); }
function sumarDias(s, n) { const d = aUTC(s); d.setUTCDate(d.getUTCDate() + n); return deUTC(d); }
function difDias(a, b) { return Math.round((aUTC(b) - aUTC(a)) / 86400000); }   // b − a
function diaSemana(s) { return (aUTC(s).getUTCDay() + 6) % 7; }                 // 0 = lunes
function lunesDe(s) { return sumarDias(s, -diaSemana(s)); }
function aMin(h) { const [a, b] = h.split(':').map(Number); return a * 60 + b; }
function aHora(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
function fmtFecha(s) { const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; }
function fmtCorta(s) { const [, m, d] = s.split('-'); return d + '/' + m; }
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function hoyMadrid(ahora) {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(ahora || new Date());
  const v = t => partes.find(p => p.type === t).value;
  return v('year') + '-' + v('month') + '-' + v('day');
}

// Minuto del día (0–1439) en Madrid
function minutoMadrid(ahora) {
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(ahora || new Date());
  const v = t => Number(partes.find(p => p.type === t).value);
  return v('hour') * 60 + v('minute');
}

/* ------------------------- Datos iniciales ------------------------- */
function ajustesPorDefecto() {
  return {
    bloques: [
      { ini: '09:30', fin: '11:30' }, { ini: '11:45', fin: '13:45' },
      { ini: '15:30', fin: '17:30' }, { ini: '17:45', fin: '19:45' }
    ],
    dia24: 'examen',                      // 'libre' | 'bloque' (2 h) | 'examen' (hasta 4 h)
    dia26Libre: false, dia06Libre: false,
    margen: 1,
    proporcion: { RM: 1, ME: 1, OPT: 1, OIG: 0.5 },
    labCadaDias: 3,
    durCompleto: 240, durParcial: 120
  };
}

function datosIniciales() {
  const d = { version: 3, ajustes: ajustesPorDefecto(), sesiones: [], examenes: [], tareas: [], eventos: [], descartadas: [], avisosPlan: [] };
  const ex = (id, asig, nombre, parcial, nota) => {
    d.examenes.push({ id, asig, nombre, tipo: 'teoria', parcial: !!parcial, durMin: parcial ? 120 : 240,
                      estado: 'pendiente', dudas: false, notaErrores: nota || '' });
    return id;
  };
  const ses = o => d.sesiones.push(Object.assign({ ini: null, fin: null, tipo: 'teoria', examenId: null, nota: '', informativa: false, nombre: '' }, o));

  // Màquines Elèctriques (duración por defecto 2 h 30, editable)
  ses({ id: 's-me-1', asig: 'ME', nombre: 'Clase', fecha: '2026-12-22', ini: '10:00', fin: '12:30', examenId: ex('x-me-g25', 'ME', "Gener '25"), nota: 'Una sola sesión.' });
  ses({ id: 's-me-2', asig: 'ME', nombre: 'Intensivo 1', fecha: '2026-12-27', ini: '11:45', fin: '14:15', examenId: ex('x-me-j25', 'ME', "Juny '25") });
  ses({ id: 's-me-3', asig: 'ME', nombre: 'Intensivo 2', fecha: '2027-01-02', ini: '11:45', fin: '14:15', examenId: ex('x-me-r25', 'ME', "Reava. '25", true), nota: 'Solo se corrigen P3 y P4.' });
  ses({ id: 's-me-4', asig: 'ME', nombre: 'Intensivo 3', fecha: '2027-01-03', ini: '11:45', fin: '14:15', examenId: ex('x-me-g26', 'ME', "Gener '26") });
  ses({ id: 's-me-5', asig: 'ME', nombre: 'Intensivo 4', fecha: '2027-01-08', ini: '11:45', fin: '14:15', examenId: ex('x-me-j26', 'ME', "Juny '26") });
  ses({ id: 's-me-6', asig: 'ME', nombre: 'Intensivo 5', fecha: '2027-01-09', ini: '11:45', fin: '14:15', examenId: ex('x-me-r26', 'ME', "Reava. '26", true), nota: 'Solo se corrigen P3 y P4.' });

  // Optisim (profesor Ricard N.)
  ses({ id: 's-opt-i1', asig: 'OPT', nombre: 'Intensivo 1', fecha: '2026-12-22', ini: '15:15', fin: '17:15', examenId: ex('x-opt-j24', 'OPT', "Juny '24") });
  ses({ id: 's-opt-i2', asig: 'OPT', nombre: 'Intensivo 2', fecha: '2027-01-03', ini: '09:00', fin: '11:30', examenId: ex('x-opt-g25', 'OPT', "Gener '25") });
  ses({ id: 's-opt-i3', asig: 'OPT', nombre: 'Intensivo 3', fecha: '2027-01-04', ini: '15:15', fin: '17:45', examenId: ex('x-opt-j25', 'OPT', "Juny '25") });
  ses({ id: 's-opt-i4', asig: 'OPT', nombre: 'Intensivo 4', fecha: '2027-01-09', ini: '09:00', fin: '11:30', examenId: ex('x-opt-g26', 'OPT', "Gener '26") });
  ses({ id: 's-opt-p1', asig: 'OPT', nombre: 'Prácticas 1', fecha: '2027-01-09', ini: '15:15', fin: '17:45', tipo: 'lab', nota: 'En el ordenador.' });
  ses({ id: 's-opt-p2', asig: 'OPT', nombre: 'Prácticas 2', fecha: '2027-01-10', ini: '11:45', fin: '14:15', tipo: 'lab', nota: 'En el ordenador.' });
  ses({ id: 's-opt-p3', asig: 'OPT', nombre: 'Prácticas 3', fecha: '2027-01-12', ini: '15:15', fin: '17:45', tipo: 'lab', nota: 'En el ordenador.' });
  ses({ id: 's-opt-i5', asig: 'OPT', nombre: 'Intensivo 5', fecha: '2027-01-12', ini: '18:00', fin: '20:30', examenId: ex('x-opt-j26', 'OPT', "Juny '26") });

  // Resistència de Materials
  ses({ id: 's-rm-1', asig: 'RM', nombre: 'Intensivo 1', fecha: '2026-12-11', ini: '12:15', fin: '14:15', informativa: true, examenId: ex('x-rm-t2122', 'RM', 'Tardor 21/22') });
  ses({ id: 's-rm-2', asig: 'RM', nombre: 'Intensivo 2', fecha: '2026-12-14', informativa: true, nota: 'En la clase regular.', examenId: ex('x-rm-t2223', 'RM', 'Tardor 22/23') });
  ses({ id: 's-rm-3', asig: 'RM', nombre: 'Intensivo 3', fecha: '2026-12-18', ini: '12:15', fin: '14:15', informativa: true, examenId: ex('x-rm-p2223', 'RM', 'Primavera 22/23') });
  ses({ id: 's-rm-4', asig: 'RM', nombre: 'Intensivo 4', fecha: '2026-12-21', informativa: true, nota: 'En la clase regular.', examenId: ex('x-rm-t2324', 'RM', 'Tardor 23/24') });
  ses({ id: 's-rm-5', asig: 'RM', nombre: 'Intensivo 5', fecha: '2026-12-23', ini: '15:15', fin: '17:45', examenId: ex('x-rm-p2324', 'RM', 'Primavera 23/24') });
  ses({ id: 's-rm-6', asig: 'RM', nombre: 'Intensivo 6', fecha: '2026-12-29', ini: '09:00', fin: '11:30', examenId: ex('x-rm-t2425', 'RM', 'Tardor 24/25') });
  ses({ id: 's-rm-7', asig: 'RM', nombre: 'Intensivo 7', fecha: '2027-01-03', ini: '18:00', fin: '20:30', examenId: ex('x-rm-p2425', 'RM', 'Primavera 24/25') });
  ses({ id: 's-rm-8', asig: 'RM', nombre: 'Intensivo 8', fecha: '2027-01-04', ini: '09:00', fin: '11:30', examenId: ex('x-rm-t2526', 'RM', 'Tardor 25/26') });

  // OiG: examen de prácticas (solo informativo)
  d.eventos.push({ id: 'e-oig-prac', titulo: 'OiG: examen de prácticas', fecha: '2026-12-21', todoDia: false,
                   ini: '18:00', fin: '19:00', color: ASIG.OIG.color, nota: '', semanal: false, hasta: '' });

  // OiG: tareas semilla (plan propio según la guía de estudio)
  const oig = [
    ['2026-12-26', '15:30', '17:30', 'OiG: repaso del tema 4 (stocks), con problemas de finales'],
    ['2026-12-26', '17:45', '19:45', 'OiG: repaso del tema 2 (costes e inversiones)'],
    ['2026-12-27', '15:30', '17:30', 'OiG: problemas de stocks (tema 4) de finales'],
    ['2026-12-27', '17:45', '19:45', 'OiG: problemas de costes e inversiones (tema 2)'],
    ['2026-12-28', '15:30', '17:30', 'OiG: repaso del tema 3 (gestión de proyectos)'],
    ['2027-01-02', '15:30', '18:30', 'OiG: primer final completo en 3 h (2023 o 2024)', 'examen'],
    ['2027-01-02', '18:45', '19:45', 'OiG: corrección del final'],
    ['2027-01-03', '15:30', '17:15', 'OiG: tema 8 (Toyota y lean, push y pull, mejora continua frente a reingeniería)'],
    ['2027-01-08', '15:30', '18:30', 'OiG: final de 2024 en 3 h', 'examen'],
    ['2027-01-08', '18:45', '19:45', 'OiG: corrección y repaso de fallos'],
    ['2027-01-10', '15:30', '18:30', 'OiG: final de 2025 en 3 h', 'examen'],
    ['2027-01-10', '18:45', '19:45', 'OiG: corrección y repaso de fallos'],
    ['2027-01-14', '15:30', '17:30', 'OiG: repaso de los temas 5 a 7 con las plantillas Bowman, MRP y job-shop'],
    ['2027-01-15', '09:30', '11:30', 'OiG: anotar las diapositivas (temas 5 a 8)'],
    ['2027-01-15', '15:30', '17:30', 'OiG: repaso de plantillas (Bowman, MRP, job-shop)'],
    ['2027-01-16', '09:30', '12:30', 'OiG: último simulacro, final de enero 2026 en 3 h', 'examen'],
    ['2027-01-16', '15:30', '17:30', 'OiG: corrección del simulacro'],
    ['2027-01-17', '09:30', '11:30', 'OiG: repaso de fallos y diapositivas anotadas'],
    ['2027-01-18', '09:30', '11:30', 'OiG: repaso de plantillas (solo repaso, día previo)'],
    ['2027-01-18', '15:30', '17:30', 'OiG: repaso de diapositivas (solo repaso, día previo)'],
    ['2027-01-19', '09:30', '11:30', 'OiG: repaso ligero antes del examen de las 15:00']
  ];
  oig.forEach(([fecha, ini, fin, titulo, tipo], i) => d.tareas.push({
    id: 'oig-' + (i + 1), fecha, ini, fin, asig: 'OIG', tipo: tipo || 'repaso', titulo,
    origen: 'semilla', fijada: false, hecha: false
  }));
  return d;
}

// Datos guardados con la versión 1: aplica el horario oficial de intensivos de la academia
// sin tocar marcas, exámenes asignados ni lo demás que haya editado el usuario.
function migrarHorarioOficial(r, base) {
  const oficial = new Map(base.sesiones.map(s => [s.id, s]));
  r.sesiones = r.sesiones.filter(s => !(s.id === 's-rm-x' && s.nombre === 'Casilla sin texto')).map(s => {
    const o = oficial.get(s.id);
    if (!o) return s;
    return Object.assign({}, s, { fecha: o.fecha, ini: o.ini, fin: o.fin, nota: s.nota || o.nota,
                                  nombre: !s.nombre || s.nombre === 'Clase' ? o.nombre : s.nombre });
  });
  // RM pasa a ocupar el 03/01 de 18:00 a 20:30: el tema 8 de OiG se adelanta al hueco de la tarde
  r.tareas = r.tareas.map(t => t.id === 'oig-8' && !t.hecha && t.fecha === '2027-01-03' && t.ini === '18:00'
    ? Object.assign({}, t, { ini: '15:30', fin: '17:15' }) : t);
}

// Datos anteriores a la versión 3: asigna a los intensivos de Optisim el examen que corrigen.
// Respeta el que ya haya puesto el usuario y reutiliza el examen si ya existía con ese nombre.
function migrarExamenesOptisim(r, base) {
  const clave = n => n.toLowerCase().replace(/^final\s+/, '').replace(/20(?=\d\d$)/, '').replace(/[^a-z0-9]/g, '');
  for (const o of base.sesiones.filter(x => x.asig === 'OPT' && x.examenId)) {
    const s = r.sesiones.find(x => x.id === o.id);
    if (!s || s.examenId) continue;
    const nuevo = base.examenes.find(e => e.id === o.examenId);
    let e = r.examenes.find(x => x.asig === 'OPT' && clave(x.nombre) === clave(nuevo.nombre));
    if (!e) { e = nuevo; r.examenes.push(e); }
    s.examenId = e.id;
    const t = r.tareas.find(x => x.id === 'ses:' + s.id);
    if (t) t.examenId = e.id;
    if (t && t.hecha && e.estado === 'pendiente') e.estado = 'hecho';
  }
}

// Completa datos antiguos o importados con los campos que falten
function normalizar(d) {
  const base = datosIniciales();
  const r = Object.assign({}, base, d);
  r.ajustes = Object.assign(ajustesPorDefecto(), d.ajustes || {});
  r.ajustes.proporcion = Object.assign(ajustesPorDefecto().proporcion, (d.ajustes || {}).proporcion || {});
  for (const k of ['sesiones', 'examenes', 'tareas', 'eventos', 'descartadas', 'avisosPlan']) if (!Array.isArray(r[k])) r[k] = [];
  if ((d.version || 1) < 2) migrarHorarioOficial(r, base);
  if ((d.version || 1) < 3) migrarExamenesOptisim(r, base);
  r.version = base.version;
  return r;
}

/* ------------------------- Días y reglas ------------------------- */
const finalDe = asig => FINALES.find(f => f.asig === asig) || null;
const siguienteFinal = f => FINALES[FINALES.indexOf(f) + 1] || null;
// La repetición (rehacer los problemas con fallos, 2 h) cuenta como repaso: vale la víspera de su final
const esPesada = tipo => tipo === 'examen' || tipo === 'lab';

function eventosDelDia(datos, f) {
  return (datos.eventos || []).filter(e => {
    if (e.fecha === f) return true;
    if (!e.semanal || f < e.fecha) return false;
    if (e.hasta && f > e.hasta) return false;
    return difDias(e.fecha, f) % 7 === 0;
  });
}

function infoDia(datos, f) {
  const A = datos.ajustes;
  const libre = LIBRES_FIJOS.includes(f) || (f === DIA24 && A.dia24 === 'libre') || (f === DIA26 && !!A.dia26Libre) || (f === DIA06 && !!A.dia06Libre);
  const finalHoy = FINALES.find(x => x.fecha === f) || null;
  const vispera = FINALES.find(x => sumarDias(x.fecha, -1) === f) || null;
  const sesiones = datos.sesiones.filter(s => s.fecha === f);
  const saturado = !!finalHoy && sesiones.some(s => !s.informativa && s.asig !== finalHoy.asig);
  const eventos = eventosDelDia(datos, f);
  return {
    fecha: f, enRango: f >= RANGO_INI && f <= RANGO_FIN, libre, fijoLibre: LIBRES_FIJOS.includes(f),
    parcial: f === DIA24 && !libre ? (A.dia24 === 'bloque' ? 1 : 2) : 0,   // bloques de la única sesión del día
    aConfirmar: f === DIA26 || f === DIA06, finalHoy, vispera, saturado,
    bloqueado: eventos.some(e => e.todoDia), sesiones, eventos
  };
}

// ¿Se puede poner en este día una tarea de la asignatura `asig`?
function apto(info, asig, pesada) {
  if (!info.enRango || info.libre || info.saturado || info.bloqueado) return false;
  const fin = asig && finalDe(asig);
  if (!fin) return !info.vispera && !info.finalHoy;
  if (info.fecha >= fin.fecha) return false;                          // nada tras su final
  if (info.vispera) return info.vispera.asig === asig && !pesada;     // víspera: solo repaso de ese final
  if (info.finalHoy) {                                                // día de final: ligero de la siguiente
    const sig = siguienteFinal(info.finalHoy);
    return !!sig && sig.asig === asig && !pesada;
  }
  return true;
}

function intervalosOcupados(info, tareasFijas) {
  const r = [];
  for (const s of info.sesiones) if (s.ini && s.fin) r.push([aMin(s.ini), aMin(s.fin)]);
  if (info.finalHoy) r.push([aMin(info.finalHoy.ini), aMin(info.finalHoy.fin)]);
  for (const e of info.eventos) if (!e.todoDia && e.ini && e.fin) r.push([aMin(e.ini), aMin(e.fin)]);
  for (const t of tareasFijas) if (t.fecha === info.fecha && t.ini && t.fin) r.push([aMin(t.ini), aMin(t.fin)]);
  return r;
}

// Para cada bloque, el mayor trozo libre (mínimo 1 h). Si algo lo pisa, el bloque se acorta.
function huecos(bloques, ocupados) {
  return bloques.map((b, i) => {
    const a = aMin(b.ini), z = Math.min(aMin(b.fin), FIN_JORNADA);
    let segs = [[a, z]];
    for (const [oa, oz] of ocupados) {
      segs = segs.flatMap(([s, e]) => (oz <= s || oa >= e) ? [[s, e]]
        : [[s, Math.min(e, oa)], [Math.max(s, oz), e]].filter(([x, y]) => y - x > 0));
    }
    let mejor = null;
    for (const sg of segs) if (!mejor || sg[1] - sg[0] > mejor[1] - mejor[0]) mejor = sg;
    if (!mejor || mejor[1] - mejor[0] < 60) return null;
    return { i, ini: mejor[0], fin: mejor[1], completo: mejor[0] === a && mejor[1] === z, usado: false };
  }).filter(Boolean);
}

// Posibles colocaciones: un bloque, o dos bloques seguidos si la tarea no cabe en uno (examen de 4 h)
function opciones(hs, dur) {
  const libres = hs.filter(h => !h.usado);
  const r = [];
  for (const h of libres) if (h.fin - h.ini >= dur) r.push([h]);
  for (let k = 0; k < libres.length - 1; k++) {
    const a = libres[k], b = libres[k + 1];
    if (b.i === a.i + 1 && a.completo && b.completo && b.ini - a.fin <= 30 &&
        a.fin - a.ini < dur && (a.fin - a.ini) + (b.fin - b.ini) >= dur) r.push([a, b]);
  }
  return r.sort((x, y) => x[0].ini - y[0].ini);
}
function colocar(op) {
  op.forEach(h => { h.usado = true; });
  return { ini: aHora(op[0].ini), fin: aHora(op[op.length - 1].fin) };
}

function ultimaSesion(datos, asig) {
  let u = null;
  for (const s of datos.sesiones) if (s.asig === asig && !s.informativa && (!u || s.fecha > u)) u = s.fecha;
  return u;
}

// Python y CPLEX no se pueden practicar hasta que acabe la primera clase de laboratorio de Optisim.
// `desdeMin` es el minuto del día en que empezaría la práctica.
function labDisponible(datos, dia, desdeMin) {
  const p = datos.sesiones.filter(s => s.asig === 'OPT' && s.tipo === 'lab' && !s.informativa)
    .sort((a, b) => (a.fecha + (a.fin || '99')).localeCompare(b.fecha + (b.fin || '99')))[0];
  if (!p || dia > p.fecha) return true;
  return dia === p.fecha && !!p.fin && desdeMin >= aMin(p.fin);
}

/* ===================================================================
   PENDIENTES AUTOMÁTICOS. Lo no hecho de días pasados se vuelve a planificar:
   - los exámenes de academia, mientras no haya empezado la clase (los recoloca el planificador);
   - lo demás, en el siguiente día de estudio válido.
   `ahora` = minuto del día. Con `forzar`, también lo de hoy cuya hora ya ha empezado.
   Idempotente; recalcula aunque la app lleve días cerrada.
   =================================================================== */
const claseEmpezada = (s, hoy, ahora) => s.fecha < hoy || (s.fecha === hoy && !!s.ini && ahora >= aMin(s.ini));
const seRegenera = t => t.origen === 'auto' && /^(ses|cat|rep|form):/.test(t.id);

function primerDiaApto(datos, t, hoy) {
  const fin = t.asig && finalDe(t.asig);
  for (let d = hoy; d <= RANGO_FIN; d = sumarDias(d, 1)) {
    if ((t.limite && d > t.limite) || (fin && d >= fin.fecha)) return null;
    if (d < RANGO_INI || apto(infoDia(datos, d), t.asig, esPesada(t.tipo))) return d;
  }
  return null;
}

function arrastrarPendientes(datos, hoy, ahora, forzar) {
  ahora = ahora || 0;
  let cambios = 0;
  const n0 = datos.tareas.length;
  // Las sugerencias no hechas de días pasados desaparecen (eran opcionales)
  datos.tareas = datos.tareas.filter(t => !(t.tipo === 'sugerencia' && !t.hecha && t.fecha < hoy));
  cambios += n0 - datos.tareas.length;
  for (const t of datos.tareas) {
    if (t.hecha || t.noArrastra) continue;
    const pasada = t.fecha < hoy || (forzar && t.fecha === hoy && t.ini && aMin(t.ini) <= ahora);
    if (!pasada) continue;
    delete t.caducada;
    cambios++;
    if (seRegenera(t)) {
      const s = t.sesionId && datos.sesiones.find(x => x.id === t.sesionId);
      const fin = finalDe(t.asig);
      if ((s && claseEmpezada(s, hoy, ahora)) || (fin && hoy >= fin.fecha)) { t.caducada = true; delete t.aviso; }
      else { if (!t.desde) t.desde = t.fecha; t.fijada = false; }
      continue;
    }
    const destino = primerDiaApto(datos, t, hoy);
    if (!destino) { t.caducada = true; continue; }
    if (!t.desde) t.desde = t.fecha;
    if (!t.orden) t.orden = t.fecha + ' ' + (t.ini || '');
    if (!t.durMin && t.ini && t.fin) t.durMin = aMin(t.fin) - aMin(t.ini);
    t.fecha = destino; t.ini = null; t.fin = null;
  }
  return cambios;
}

/* ===================================================================
   PLANIFICADOR. Devuelve { tareas, avisos } sin modificar `datos`.
   Conserva lo hecho, lo fijado a mano, lo de semilla/manual y lo que ya ha
   empezado hoy; regenera el resto desde `ahora` (minuto del día de hoy).
   =================================================================== */
function planificar(datos, hoy, ahora, forzar) {
  ahora = ahora || 0;
  const A = datos.ajustes;
  const margen = Math.max(0, Number(A.margen) || 0);
  const inicio = hoy > RANGO_INI ? hoy : RANGO_INI;
  const sesPorId = new Map(datos.sesiones.map(s => [s.id, s]));
  const exPorId = new Map(datos.examenes.map(e => [e.id, e]));
  const descartadas = new Set(datos.descartadas || []);
  const prop = a => { const v = Number(A.proporcion && A.proporcion[a]); return Number.isFinite(v) ? v : 1; };
  const avisos = [];

  // ¿Hay clase hoy, aún sin empezar, con su examen sin hacer? Manda sobre el resto del plan de hoy.
  const porHacer = s => {
    if (s.informativa || !ASIG[s.asig] || descartadas.has('ses:' + s.id)) return false;
    const ex = s.examenId ? exPorId.get(s.examenId) : null;
    if (ex ? ex.estado !== 'pendiente' : s.tipo !== 'teoria') return false;
    const ts = datos.tareas.filter(t => t.sesionId === s.id && t.tipo !== 'repeticion');
    return !ts.some(t => t.hecha && !t.parte);
  };
  const enCurso = t => t.fecha === hoy && !!t.ini && aMin(t.ini) <= ahora && ahora < aMin(t.fin);
  const urgentes = new Set(datos.sesiones.filter(s => s.fecha === hoy && !claseEmpezada(s, hoy, ahora) && porHacer(s) &&
    !datos.tareas.some(t => t.sesionId === s.id && !t.hecha && (t.fijada || (enCurso(t) && !forzar)))).map(s => s.id));

  // 1. Tareas que se conservan
  const conservar = [], previas = new Map();
  for (const t0 of datos.tareas) {
    const t = Object.assign({}, t0);
    if (t.sesionId && !sesPorId.has(t.sesionId) && !t.hecha) continue;   // su sesión se borró
    if (t.examenId && !exPorId.has(t.examenId) && !t.hecha) continue;    // su examen se borró
    let seConserva = t.origen !== 'auto' || t.hecha || t.fijada || t.caducada || (t.desde && !seRegenera(t)) || (t.fecha < hoy && !t.desde);
    if (!seConserva && t.fecha === hoy && t.ini && aMin(t.ini) <= ahora && !forzar) {
      // Ya ha empezado: no se mueve, salvo que haya un examen urgente o que se haya pasado su hora y la clase sea mañana
      const apurada = t.sesionId && t.limite <= hoy && aMin(t.fin) <= ahora;
      seConserva = !apurada && (!urgentes.size || (enCurso(t) && !!t.sesionId && sesPorId.get(t.sesionId).fecha === hoy));
      if (apurada && !t.desde) t.desde = t.fecha;
    }
    if (!seConserva) {
      const pv = {};
      if (t.desde) pv.desde = t.desde;
      if (t.tituloManual) pv.tituloManual = t.tituloManual;
      previas.set(t.id, pv);
      continue;
    }
    if (t.sesionId && !t.hecha) {
      const s = sesPorId.get(t.sesionId);
      t.limite = sumarDias(s.fecha, -margen);
      t.examenId = s.examenId || null;
    }
    if (t.recolocada && !t.hecha && !t.caducada && !(t.fecha === hoy && t.ini && aMin(t.ini) <= ahora)) {
      t.ini = null; t.fin = null;                                        // hueco provisional: se vuelve a buscar
      t.fecha = primerDiaApto(datos, t, hoy) || t.fecha;
    }
    conservar.push(t);
  }

  // 2. Días planificables, tiempo ocupado y huecos libres
  const dias = [];
  for (let d = inicio; d <= RANGO_FIN; d = sumarDias(d, 1)) dias.push(d);
  const info = {}, occ = {};
  let hs = {};
  for (const d of dias) info[d] = infoDia(datos, d);
  const yaPasado = d => (d === hoy && ahora > 0 ? [[0, Math.ceil(ahora / 15) * 15]] : []);

  // 2a. Exámenes de una clase de hoy: el primer hueco seguido antes de la clase, aunque pise la comida o tareas movibles
  const urgentesPuestas = [];
  if (urgentes.size) {
    const fijas = conservar.filter(t => t.hecha || t.fijada || enCurso(t));
    const o = intervalosOcupados(info[hoy] || infoDia(datos, hoy), fijas).concat(yaPasado(hoy));
    for (const s of datos.sesiones.filter(x => urgentes.has(x.id)).sort((x, y) => (x.ini || '').localeCompare(y.ini || ''))) {
      for (const p of prepDe(s, conservar)) {
        const h = huecoSeguido(o, topeAntes(s, hoy), p.durMin);
        if (!h) { urgentesPuestas.push(Object.assign(p, { fecha: hoy, aviso: 'La clase es hoy y ya no queda hueco antes' })); continue; }
        o.push([h.ini, h.fin]);
        urgentesPuestas.push(Object.assign(p, { fecha: hoy, ini: aHora(h.ini), fin: aHora(h.fin) }, notaCorta(h, p)));
      }
    }
    for (const t of conservar) {
      if (t.hecha || t.fijada || t.caducada || !t.ini || t.fecha !== hoy || enCurso(t)) continue;
      if (!urgentesPuestas.some(u => u.ini && aMin(u.ini) < aMin(t.fin) && aMin(t.ini) < aMin(u.fin))) continue;
      const destino = primerDiaApto(datos, t, hoy);
      if (!destino) continue;
      if (!t.desde) t.desde = t.fecha;
      if (!t.orden) t.orden = t.fecha + ' ' + t.ini;
      if (!t.durMin) t.durMin = aMin(t.fin) - aMin(t.ini);
      t.fecha = destino; t.ini = null; t.fin = null;
    }
  }
  for (const d of dias) {
    occ[d] = intervalosOcupados(info[d], conservar.concat(urgentesPuestas)).concat(yaPasado(d));
    hs[d] = huecos(A.bloques, occ[d]);
    if (info[d].parcial) {
      hs[d] = conservar.some(t => t.fecha === d && !t.caducada) ? [] : hs[d].filter(h => h.ini < FIN_MANANA).slice(0, info[d].parcial);
    }
  }
  // Reserva los bloques; en un día de una sola sesión, el resto deja de estar libre
  const usar = (d, op) => { if (info[d].parcial) hs[d].forEach(h => { h.usado = true; }); return colocar(op); };
  const ids = new Set(conservar.map(t => t.id));
  const vacia = () => ({ RM: [], ME: [], OPT: [], OIG: [] });
  const nuevas = [];
  const crear = t => {
    nuevas.push(Object.assign({ origen: 'auto', fijada: false, hecha: false, ini: null, fin: null }, t, previas.get(t.id)));
    ids.add(t.id);
  };
  urgentesPuestas.forEach(crear);

  // 3. "Hacer: <examen>" antes de cada sesión de academia.
  const prep = [];
  for (const s of datos.sesiones) {
    if (claseEmpezada(s, hoy, ahora) || urgentes.has(s.id) || !porHacer(s) || s.fecha > finalDe(s.asig).fecha) continue;
    for (const p of prepDe(s, conservar)) {
      if (p.limite < RANGO_INI && hoy < RANGO_INI) {
        crear(Object.assign(p, { fecha: p.limite >= hoy ? p.limite : hoy, aviso: 'Hazlo antes del 23/12 (fecha límite ' + fmtCorta(p.limite) + ')' }));
      } else prep.push(p);
    }
  }
  // Se prueba a colocarlos lo más cerca posible de la clase y, si así algo no cabe, cuanto antes. Gana el mejor reparto.
  const mejorReparto = () => {
    const tarde = repartir(true), pronto = tarde.coste ? repartir(false) : tarde;
    return pronto.coste < tarde.coste ? pronto : tarde;
  };
  // Mañana de una sola sesión (24/12) ya avanzada y sin nada empezado: no da para un examen, pero sí para un formulario
  if (hs[hoy] && info[hoy].parcial && ahora >= FIN_MANANA - 150 && !conservar.some(t => t.fecha === hoy && !t.caducada)) {
    const f = FORMULARIOS.find(x => x.pronto && !ids.has('form:' + x.id + ':1') && !descartadas.has('form:' + x.id + ':1'));
    const h = f && huecoSeguido(occ[hoy], FIN_MANANA, f.partes[0]);
    if (h) {
      hs[hoy].forEach(x => { x.usado = true; });
      crear({ id: 'form:' + f.id + ':1', asig: f.asig, tipo: 'repaso', titulo: f.titulo, durMin: f.partes[0], limite: sumarDias(finalDe(f.asig).fecha, -1),
              fecha: hoy, ini: aHora(h.ini), fin: aHora(h.fin), nota: 'Empieza por lo básico: lo completas con cada examen' });
    }
  }
  let mejor = mejorReparto();
  // Formularios que se quieren pronto (se completan haciendo exámenes): el primer bloque que se pueda
  // reservar moviendo exámenes de sitio, sin que ninguno deje de caber. Si no hay, van al paso 4b.
  for (const f of FORMULARIOS.filter(x => x.pronto)) {
    const id = 'form:' + f.id + ':1', dur = f.partes[0];
    if (ids.has(id) || descartadas.has(id)) continue;
    const vispera = sumarDias(finalDe(f.asig).fecha, -1), fallos = Math.floor(mejor.coste / 100);
    const sitios = dias.filter(d => d < vispera && !info[d].parcial && apto(info[d], f.asig, false))
      .flatMap(d => hs[d].filter(h => !h.usado && h.fin - h.ini >= dur).map(h => ({ d, h })));
    for (const { d, h } of sitios) {
      h.usado = true; occ[d].push([h.ini, h.fin]);
      const prueba = mejorReparto();
      if (Math.floor(prueba.coste / 100) <= fallos) {
        mejor = prueba;
        crear({ id, asig: f.asig, tipo: 'repaso', titulo: f.titulo, durMin: dur, limite: vispera, fecha: d, ini: aHora(h.ini), fin: aHora(h.ini + dur) });
        break;
      }
      h.usado = false; occ[d].pop();
    }
  }
  hs = mejor.hs;
  mejor.puestas.forEach(crear);

  // Tareas "Hacer" que faltan para una sesión (la otra mitad, si ya se hizo una de las 2 partes)
  function prepDe(s, conservadas) {
    const ex = s.examenId ? exPorId.get(s.examenId) : null;
    const id = 'ses:' + s.id;
    const p = { id, asig: s.asig, tipo: s.tipo === 'lab' ? 'lab' : 'examen', sesionId: s.id, examenId: ex ? ex.id : null,
                limite: sumarDias(s.fecha, -margen), durMin: ex ? ex.durMin : A.durCompleto };
    const una = conservadas.find(t => t.id === id), dos = conservadas.find(t => t.id === id + ':2');
    if ((una && dos) || (una && !una.parte)) return [];
    if (una || dos) {
      if (una && descartadas.has(id + ':2')) return [];
      Object.assign(p, { id: una ? id + ':2' : id, parte: una ? 2 : 1, durMin: Math.ceil(p.durMin / 2) });
    }
    return [p];
  }
  // Minuto en que hay que haber acabado: 15 min antes de la clase, si es ese mismo día
  function topeAntes(s, d) { return d !== s.fecha ? FIN_JORNADA : s.ini ? Math.min(aMin(s.ini) - 15, FIN_JORNADA) : FIN_MANANA; }
  function huecoSeguido(ocupados, tope, dur) {
    let segs = [[aMin(A.bloques[0].ini), tope]].filter(([x, y]) => y > x);
    for (const [oa, oz] of ocupados) segs = segs.flatMap(([x, y]) => (oz <= x || oa >= y) ? [[x, y]] : [[x, oa], [oz, y]].filter(([u, v]) => v > u));
    segs.sort((x, y) => x[0] - y[0]);
    const cabe = segs.find(([x, y]) => y - x >= dur);
    if (cabe) return { ini: cabe[0], fin: cabe[0] + dur };
    const largo = segs.slice().sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
    return largo && largo[1] - largo[0] >= 60 ? { ini: largo[0], fin: largo[1] } : null;
  }
  function notaCorta(h, p) {
    const m = h.fin - h.ini;
    return m >= p.durMin ? { nota: 'Último hueco antes de la clase' }
      : { nota: 'Solo quedan ' + Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') + ' antes de la clase: empieza por los problemas que más te cuestan' };
  }

  function repartir(alFinal) {
    const e = { hs: {}, occ: {}, puestas: [], coste: 0 };
    for (const d of dias) { e.hs[d] = hs[d].map(h => Object.assign({}, h)); e.occ[d] = occ[d].slice(); }
    const ocupar = (d, op) => {
      const r = colocar(op);
      if (info[d].parcial) e.hs[d].forEach(h => { h.usado = true; });
      op.forEach(h => e.occ[d].push([h.ini, h.fin]));
      return r;
    };
    const suelto = (d, h) => !e.hs[d].some(o => !o.usado && Math.abs(o.i - h.i) === 1 && o.completo && h.completo &&
                                                Math.abs(o.i > h.i ? o.ini - h.fin : h.ini - o.fin) <= 30);
    const lista = prep.slice().sort((a, b) => (a.limite === b.limite ? b.durMin - a.durMin : (a.limite < b.limite) === alFinal ? 1 : -1));
    for (const p of lista) {
      const s = sesPorId.get(p.sesionId);
      const hastaLimite = dias.filter(d => d <= p.limite && apto(info[d], p.asig, true));
      if (alFinal) hastaLimite.reverse();
      const mismoDia = dias.filter(d => d > p.limite && (d < s.fecha || (d === s.fecha && s.ini)) && apto(info[d], p.asig, true));
      const cabe = d => opciones(e.hs[d], p.durMin).filter(op => op[op.length - 1].fin <= topeAntes(s, d));
      const poner = (d, op, extra) => { e.puestas.push(Object.assign({}, p, { fecha: d }, ocupar(d, op), extra)); return true; };

      // a) Entero, en un bloque o dos seguidos, antes de la fecha límite; b) o el mismo día, antes de la clase
      const entero = ds => {
        if (!alFinal && p.durMin <= 120) for (const d of ds) {     // no romper parejas donde cabe un examen de 4 h
          const op = cabe(d).find(o => o.length === 1 && suelto(d, o[0]));
          if (op) return poner(d, op);
        }
        for (const d of ds) { const ops = cabe(d); if (ops.length) return poner(d, alFinal ? ops[ops.length - 1] : ops[0]); }
        return false;
      };
      if (entero(hastaLimite)) continue;
      if (entero(mismoDia)) { e.coste += 1; continue; }

      // c) En dos partes, en bloques separados
      if (p.durMin > 120 && !p.parte && !descartadas.has(p.id + ':2')) {
        const mitad = Math.ceil(p.durMin / 2);
        const sitios = [];
        for (const d of hastaLimite.concat(mismoDia)) {
          const xs = e.hs[d].filter(h => !h.usado && h.fin - h.ini >= mitad && h.fin <= topeAntes(s, d));
          if (alFinal) xs.reverse();
          (info[d].parcial ? xs.slice(0, 1) : xs).forEach(h => sitios.push({ d, h, solo: suelto(d, h) }));
        }
        const dos = sitios.filter(x => x.solo).concat(sitios.filter(x => !x.solo)).slice(0, 2)
          .sort((x, y) => (x.d + aHora(x.h.ini)).localeCompare(y.d + aHora(y.h.ini)));
        if (dos.length === 2) {
          dos.forEach((x, k) => {
            const r = ocupar(x.d, [x.h]);
            e.puestas.push(Object.assign({}, p, { id: p.id + (k ? ':2' : ''), parte: k + 1, durMin: mitad, fecha: x.d, ini: r.ini, fin: aHora(x.h.ini + mitad) }));
          });
          e.coste += 10; continue;
        }
      }

      // d) La clase es mañana: cualquier hueco seguido que quede, aunque sea a la hora de comer o más corto
      if (s.fecha <= sumarDias(hoy, 1)) {
        let mejorH = null;
        for (const d of dias.filter(x => x <= s.fecha && !info[x].parcial && (x === s.fecha || apto(info[x], p.asig, true)))) {
          const h = huecoSeguido(e.occ[d], topeAntes(s, d), p.durMin);
          if (h && (!mejorH || h.fin - h.ini > mejorH.h.fin - mejorH.h.ini)) mejorH = { d, h };
        }
        if (mejorH) {
          const { d, h } = mejorH;
          e.occ[d].push([h.ini, h.fin]);
          e.hs[d].forEach(x => { if (x.ini < h.fin && h.ini < x.fin) x.usado = true; });
          e.puestas.push(Object.assign({}, p, { fecha: d, ini: aHora(h.ini), fin: aHora(h.fin) }, notaCorta(h, p)));
          e.coste += 100; continue;
        }
      }
      e.puestas.push(Object.assign({}, p, { fecha: p.limite > inicio ? p.limite : inicio, aviso: 'No cabe antes de su fecha límite (' + fmtCorta(p.limite) + ')' }));
      e.coste += 1000;
    }
    return e;
  }

  // 3b. Lo demás que quedó sin hacer (OiG, prácticas, tareas tuyas): primer hueco libre, respetando su orden
  const ultimo = {};
  for (const t of conservar.filter(x => !x.hecha && !x.caducada && !x.ini && x.desde).sort((x, y) => (x.orden || x.desde).localeCompare(y.orden || y.desde))) {
    const dur = Math.min(t.durMin || 120, 240), fin = t.asig && finalDe(t.asig);
    for (const d of dias) {
      if (d < t.fecha) continue;
      if ((t.limite && d > t.limite) || (fin && d >= fin.fecha)) break;
      if (!apto(info[d], t.asig, esPesada(t.tipo))) continue;
      const op = opciones(hs[d], dur).find(o => d + ' ' + aHora(o[0].ini) >= (ultimo[t.asig] || ''));
      if (!op) continue;
      const r = usar(d, op);
      Object.assign(t, { fecha: d, ini: r.ini, fin: op.length === 1 ? aHora(op[0].ini + dur) : r.fin, recolocada: true });
      ultimo[t.asig] = d + ' ' + t.ini;
      break;
    }
  }

  // 4. Prácticas de laboratorio de Optisim: 1 bloque cada N días; a diario los 5 días previos al final
  const fOpt = finalDe('OPT');
  if (inicio < fOpt.fecha) {
    const N = Math.max(1, Number(A.labCadaDias) || 3);
    const intenso = sumarDias(fOpt.fecha, -5);
    let n = conservar.filter(t => String(t.id).startsWith('lab:')).length;
    let proximo = inicio, espera = false;
    for (const d of dias) {
      if (d >= fOpt.fecha) break;
      if (d < proximo && d < intenso) continue;
      const id = 'lab:' + d;
      if (ids.has(id) || descartadas.has(id)) { proximo = sumarDias(d, N); continue; }
      if (!apto(info[d], 'OPT', true)) continue;
      const ops = opciones(hs[d], 90).filter(o => o.length === 1 && labDisponible(datos, d, o[0].ini));
      if (!ops.length) continue;
      // Preferir un bloque "suelto" para no romper una pareja libre (donde cabría un examen de 4 h)
      const libres = hs[d].filter(h => !h.usado);
      const enPareja = h => libres.some(o => Math.abs(o.i - h.i) === 1 && o.completo && h.completo &&
                                         Math.abs((o.i > h.i ? o.ini - h.fin : h.ini - o.fin)) <= 30);
      const sueltos = ops.filter(o => !enPareja(o[0]));
      if (!sueltos.length && !espera && d < intenso) { espera = true; continue; }   // probar al día siguiente
      const op = sueltos.length ? sueltos[sueltos.length - 1] : ops[ops.length - 1];
      crear(Object.assign({ id, asig: 'OPT', tipo: 'lab', titulo: TITULOS_LAB[n % 2], durMin: 120, fecha: d }, usar(d, op)));
      n++; espera = false;
      proximo = sumarDias(d, N);
    }
  }

  // 4b. Formularios y plantillas: cuanto antes, en lo que dejan libre los exámenes (como tarde, la víspera del final)
  for (const f of FORMULARIOS) {
    const vispera = sumarDias(finalDe(f.asig).fecha, -1);
    let desdeDia = inicio;
    f.partes.forEach((dur, k) => {
      const id = 'form:' + f.id + ':' + (k + 1);
      if (ids.has(id) || descartadas.has(id) || inicio > vispera) return;
      const base = { id, asig: f.asig, tipo: 'repaso', durMin: dur, limite: vispera,
                     titulo: f.titulo + (f.partes.length > 1 ? ' · parte ' + (k + 1) + ' de ' + f.partes.length : '') };
      for (const d of dias) {
        if (d < desdeDia || d > vispera || !apto(info[d], f.asig, false)) continue;
        const h = hs[d].find(x => !x.usado && x.fin - x.ini >= dur && (!f.trasLab || labDisponible(datos, d, x.ini)));
        if (!h) continue;
        crear(Object.assign(base, { fecha: d, ini: aHora(h.ini), fin: aHora(h.ini + dur) }));
        if (info[d].parcial || h.fin - h.ini - dur < 60) usar(d, [h]);
        else { h.ini += dur; h.completo = false; }            // el resto del bloque sigue libre
        desdeDia = d;
        return;
      }
      crear(Object.assign(base, { fecha: vispera, aviso: 'No queda hueco antes del final' }));
    });
  }

  // 5. Fase de repetición: tras la última sesión de academia de la asignatura, repetir los problemas
  //    de los exámenes marcados "con dudas/fallos" (bloque de 2 h; vale también la víspera de su final)
  const colaRep = vacia(), desde = {};
  for (const a of ORDEN_ASIG) { const u = ultimaSesion(datos, a); desde[a] = u ? sumarDias(u, 1) : inicio; }
  for (const e of datos.examenes) {
    const id = 'rep:' + e.id;
    if (e.dudas && e.estado !== 'pendiente' && ASIG[e.asig] && !ids.has(id) && !descartadas.has(id)) colaRep[e.asig].push(e);
  }
  rellenar(colaRep, e => ({ id: 'rep:' + e.id, asig: e.asig, tipo: 'repeticion', examenId: e.id, durMin: Math.min(e.durMin, 120),
                            limite: sumarDias(finalDe(e.asig).fecha, -1) }), desde, 'repetición', false);

  // Reparto hacia delante por prioridad (cercanía del final × pendientes × proporción)
  function rellenar(cola, hacer, desde, etiqueta, pesada) {
    const prioridad = (a, d) => prop(a) * cola[a].length / Math.max(1, difDias(d, finalDe(a).fecha));
    for (const d of dias) {
      for (;;) {
        const cands = ORDEN_ASIG.filter(a => cola[a].length && (prop(a) > 0 || !pesada) && (!desde || d >= desde[a]) &&
                                             apto(info[d], a, pesada) && !(info[d].finalHoy && !pesada));
        if (!cands.length) break;
        cands.sort((x, y) => prioridad(y, d) - prioridad(x, d));
        let puesto = false;
        for (const a of cands) {
          const e = cola[a][0];
          const ops = opciones(hs[d], e.durMin);
          if (!ops.length) continue;
          crear(Object.assign(hacer(e), { fecha: d }, usar(d, ops[0])));
          cola[a].shift(); puesto = true; break;
        }
        if (!puesto) break;
      }
    }
    for (const a of ORDEN_ASIG) for (const e of cola[a]) {
      if (prop(a) > 0 || !pesada) avisos.push(ASIG[a].corto + ': «' + e.nombre + '» (' + etiqueta + ') no cabe antes del final');
    }
  }

  // 6. Exámenes pendientes del catálogo (los que no están asignados a ninguna sesión)
  const vinculados = new Set(datos.sesiones.filter(s => s.examenId).map(s => s.examenId));
  const colaCat = vacia();
  for (const e of datos.examenes) {
    const id = 'cat:' + e.id;
    if (e.estado === 'pendiente' && ASIG[e.asig] && !vinculados.has(e.id) && !ids.has(id) && !descartadas.has(id)) colaCat[e.asig].push(e);
  }
  rellenar(colaCat, e => ({ id: 'cat:' + e.id, asig: e.asig, tipo: 'examen', examenId: e.id, durMin: e.durMin,
                            titulo: 'Hacer: ' + e.nombre, limite: sumarDias(finalDe(e.asig).fecha, -1) }), null, 'catálogo', true);

  // 7. Víspera de cada final: solo repaso de ese final. Día de final: ligero de la siguiente asignatura.
  for (const d of dias) {
    const I = info[d];
    if (I.libre || I.saturado || I.bloqueado) continue;
    let asig, lista, pref;
    if (I.vispera) { asig = I.vispera.asig; lista = REPASO_VISPERA[asig]; pref = 'vis'; }
    else if (I.finalHoy) { const s = siguienteFinal(I.finalHoy); if (!s) continue; asig = s.asig; lista = REPASO_LIGERO[asig]; pref = 'lig'; }
    else continue;
    let k = 0;
    for (const h of hs[d]) {
      if (h.usado) continue;
      h.usado = true;
      const id = pref + ':' + d + ':' + h.i;
      if (ids.has(id) || descartadas.has(id)) continue;
      crear({ id, asig, tipo: 'repaso', titulo: lista[k++ % lista.length], fecha: d, ini: aHora(h.ini), fin: aHora(h.fin), noArrastra: true });
    }
  }

  // 8. Los pendientes arrastrados (sin hora) ocupan bloques para no apilar sugerencias encima
  for (const t of conservar) {
    if (t.hecha || t.ini || !hs[t.fecha]) continue;
    const ops = opciones(hs[t.fecha], Math.min(t.durMin || 120, 240));
    if (ops.length) usar(t.fecha, ops[0]);
  }

  // 9. Sugerencias en los bloques que quedan libres (opcionales: se marcan si se hacen)
  const cuenta = { RM: 0, ME: 0, OPT: 0, OIG: 0 }, texto = { RM: 0, ME: 0, OPT: 0, OIG: 0 };
  for (const d of dias) {
    const I = info[d];
    if (I.vispera || I.finalHoy) continue;
    const hoyUsadas = {};
    const lista = hs[d];
    for (let k = 0; k < lista.length; k++) {
      const h = lista[k];
      if (h.usado) continue;
      if (I.parcial) lista.forEach(x => { if (x !== h) x.usado = true; });
      const cands = ORDEN_ASIG.filter(a => prop(a) > 0 && apto(I, a, false));
      if (!cands.length) break;
      const peso = a => prop(a) * (1 + 10 / (1 + difDias(d, finalDe(a).fecha))) / (1 + cuenta[a]) * (hoyUsadas[a] ? 0.4 : 1);
      cands.sort((x, y) => peso(y) - peso(x));
      const a = cands[0];
      const sig = lista[k + 1];
      const par = sig && !sig.usado && sig.i === h.i + 1 && h.completo && sig.completo && sig.ini - h.fin <= 30;
      h.usado = true;
      let fin = h.fin, titulo;
      if (par && cuenta[a] % 4 === 2) { sig.usado = true; fin = sig.fin; titulo = SUGERENCIA_EXAMEN[a]; }
      else {
        do titulo = SUGERENCIAS[a][texto[a]++ % SUGERENCIAS[a].length];
        while (/Python|CPLEX/.test(titulo) && !labDisponible(datos, d, h.ini));
      }
      cuenta[a]++; hoyUsadas[a] = true;
      const id = 'sug:' + d + ':' + h.i;
      if (ids.has(id) || descartadas.has(id)) continue;
      crear({ id, asig: a, tipo: 'sugerencia', titulo, fecha: d, ini: aHora(h.ini), fin: aHora(fin), noArrastra: true });
    }
  }

  const tareas = conservar.concat(nuevas).sort((x, y) =>
    x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : (x.ini || '') < (y.ini || '') ? -1 : (x.ini || '') > (y.ini || '') ? 1 : 0);
  return { tareas, avisos };
}

/* ----------------------------- Textos ----------------------------- */
function tituloTarea(t, datos) {
  if (t.tituloManual) return t.tituloManual;
  if (t.sesionId) {
    const s = datos.sesiones.find(x => x.id === t.sesionId);
    const e = s && s.examenId && datos.examenes.find(x => x.id === s.examenId);
    const parte = t.parte ? ' · parte ' + t.parte + ' de 2' : '';
    if (e) return 'Hacer: ' + e.nombre + (e.parcial ? ' (parcial)' : '') + parte;
    return (s && s.tipo === 'lab' ? 'Hacer: práctica por asignar' : 'Hacer: examen por asignar') + parte;
  }
  if (t.examenId && (t.tipo === 'examen' || t.tipo === 'repeticion')) {
    const e = datos.examenes.find(x => x.id === t.examenId);
    if (e) return t.tipo === 'repeticion' ? 'Repetir problemas con fallos: ' + e.nombre : 'Hacer: ' + e.nombre + (e.parcial ? ' (parcial)' : '');
  }
  return t.titulo || 'Tarea';
}

const API = {
  RANGO_INI, RANGO_FIN, FIN_JORNADA, LIBRES_FIJOS, DIA24, DIA26, DIA06, ASIG, ORDEN_ASIG, FINALES, FORMULARIOS,
  DIAS_CORTOS, DIAS_LARGOS, MESES,
  pad, sumarDias, difDias, diaSemana, lunesDe, aMin, aHora, fmtFecha, fmtCorta, hoyMadrid, minutoMadrid,
  ajustesPorDefecto, datosIniciales, normalizar, finalDe, siguienteFinal, esPesada,
  eventosDelDia, infoDia, apto, huecos, opciones, arrastrarPendientes, planificar, tituloTarea
};
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else global.Planificador = API;
})(typeof window !== 'undefined' ? window : this);

# Exámenes · planificador de los finales de enero de 2027

Aplicación web estática que te dice qué examen de años anteriores hacer cada día, del 23/12/2026 al 19/01/2027, a partir de las sesiones de la academia. No tiene servidor: los datos se guardan en el navegador (localStorage) y funciona sin conexión (PWA).

## Arrancarla

- **En el móvil:** abre la URL de GitHub Pages (`https://mikmik19-05.github.io/examenes/`) y, en Safari, pulsa *Compartir → Añadir a pantalla de inicio*. Ábrela siempre desde el icono.
- **En el ordenador:** en esta carpeta, ejecuta `python -m http.server 8124` y abre `http://localhost:8124`.
- **Tests:** con el servidor anterior, abre `http://localhost:8124/tests.html`. Comprueban los pendientes automáticos y el planificador.

## Pantallas

- **Plan:** vistas de día, semana y mes. Arriba tienes la cuenta atrás de cada final y los avisos en rojo. Marca cada tarea con su casilla; tócala para editarla (al editarla queda fijada). Con ＋ añades una tarea, un evento propio o una sesión. Desliza a izquierda o derecha para cambiar de día.
- **Academia:** sesiones de RM, ME y Optisim. Puedes añadirlas una a una o pegando una tabla o un CSV con este formato:
  `fecha;inicio;fin;asignatura;tipo;examen;nota` (p. ej. `05/01/2027;09:00;11:30;RM;teoría;Tardor 24/25;`).
  Si escribes un examen que no existe, se crea solo. Si lo dejas vacío, la tarea sale como «examen por asignar».
- **Exámenes:** la lista de exámenes, con su estado, la marca «con dudas/fallos», la duración y las notas de errores. Los que no están asignados a ninguna sesión forman el **catálogo**, y la app los reparte en los bloques libres. También muestra el progreso por asignatura y el total.
- **Ajustes:** bloques de estudio, si el 26/12 y el 06/01 son libres, días de margen, frecuencia de las prácticas de Optisim, duraciones por defecto y la proporción por asignatura. También están tus eventos, exportar e importar en JSON y restablecer.

## Cómo planifica

1. Antes de cada sesión de academia pone «Hacer: <examen>». La fecha límite es el día anterior a la sesión (o los días de margen que pongas), y lo coloca lo más cerca posible de la sesión. Si la fecha límite cae antes del 23/12, sale en rojo con «hazlo antes del 23/12».
2. Tras la última sesión de una asignatura, repite los problemas de los exámenes marcados con dudas (bloques de 2 h; también vale la víspera).
3. Reserva prácticas de Optisim con Python y CPLEX, siempre después de la primera clase de laboratorio: un bloque cada N días, y a diario los 5 días previos al final si hay hueco.
4. Reparte los exámenes del catálogo según lo cerca que esté cada final y la proporción que hayas puesto.
5. Víspera de un final: solo repaso de ese final. Día de un final: tareas ligeras de la siguiente asignatura. El 12/01 no recibe nada.
6. Los bloques que quedan libres se llenan con **sugerencias** (borde discontinuo). Son opcionales: márcalas si las haces.

**Reajuste automático.** El plan se recalcula con la hora actual al abrir la app (y cada 5 minutos si la dejas abierta en Plan):

- Lo que no hiciste un día pasado vuelve a tener hueco, marcado «Pendiente (de dd/mm)».
- Si la clase es hoy y su examen está sin hacer, se pone en el primer hueco seguido antes de la clase y el resto del día se recoloca. Si no da tiempo al examen entero, usa el hueco que quede y lo avisa.
- Lo de hoy cuya hora ya ha empezado no se mueve solo: pulsa **Reajustar** en la vista del día.
- Si un examen de 4 h no cabe entero antes de su clase, se divide en dos partes de 2 h.

**Formularios.** Los de ME (5 h en 3 partes) y Optisim (teoría y laboratorio) son tareas con check. El de teoría de Optisim se adelanta todo lo posible, moviendo exámenes si hace falta, para completarlo mientras los haces. Van al primer bloque que dejan libre los exámenes y, como tarde, a la víspera del final. Las partes y duraciones están en `FORMULARIOS` (`logic.js`).

El 24/12 admite una sola sesión, por la mañana (Ajustes → Días: un examen, un bloque de 2 h o libre).

Lo completado, lo editado a mano y las tareas de OiG no se replanifican. Un evento de «todo el día» deja ese día sin planificar.

## Editar los datos iniciales

Los datos semilla (sesiones, exámenes, tareas de OiG y finales) están en `logic.js`, en `datosIniciales()` y `FINALES`. Al cambiarlos, sube `VERSION` en `app.js` y `version.txt`. Para aplicarlos en un móvil que ya tiene datos, usa *Ajustes → Restablecer* (antes, exporta una copia).

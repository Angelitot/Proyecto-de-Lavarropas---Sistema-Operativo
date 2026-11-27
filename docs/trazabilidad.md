# Trazabilidad: función del profesor → pantalla → código → prueba

Esta tabla sirve para responder «¿dónde está esta función?» en una sola mirada. Los nombres de las pruebas son los que aparecen en `pruebas.html` (o con `node tests/correr-en-node.js`). La columna **Modo presentación** es el botón que prepara la situación sola.

## Funciones pedidas por el profesor

| # | Función | Modo presentación | Dónde se ve en la pantalla | Archivo y función | Prueba que la verifica |
|---|---|---|---|---|---|
| 1 | Panel de control digital | 1 · Panel | Panel con perilla, teclas y pantalla LCD (tiempo estimado, temperatura, nivel, centrifugado) | `js/panel/control.js` · `C.isr`, `ACCIONES`; `js/panel/panel.js` | «Inicio/Pausa pausa y reanuda; mantenerlo cancela y desagota»; «Programa Normal completo…» |
| 2 | Sensor automático de carga | 2 · Sensor de carga | LCD «CARGA KG», pestaña Sensores, registro «Función 2 · Sensor de carga» | `js/sensores/sensores.js` · `S.tarea`; `js/nucleo/ciclo.js` · ejecutor `PESAJE` | «Detecta 4 kg y fija el nivel automático en 40 L» |
| 3 | Ajuste automático del nivel | 3 · Nivel automático | LCD «AGUA AUTO», pestaña Ciclo (nivel objetivo), registro «Nivel automático» | `js/sensores/sensores.js` · `S.nivelAuto`; `js/nucleo/ciclo.js` · `ajustarPorCarga`, `mantenerNivel` | «Nivel automático: 1 kg → 25 L, 6 kg → 50 L, 10 kg → 70 L»; «Mientras lava, repone agua cuando la ropa la absorbe» |
| 4 | Lavado con vapor | 4 · Vapor | Programa Vapor en la perilla, fase VAPOR en el LCD, pestaña Sensores (vapor y temperatura) | `js/nucleo/programas.js` · `L.programas`, `L.construirPlan`; `js/nucleo/ciclo.js` · ejecutor `VAPOR` | «Vapor: al abrir la tapa el generador se apaga en el mismo instante» |
| 5 | Lavado rápido | 5 · Rápido | Programa Rápido, tiempo estimado menor a 30 min | `js/nucleo/programas.js` · programa `rapido` | «Lavado rápido: con 3 kg termina en 30 minutos o menos»; «Límite por programa: Rápido admite hasta 3 kg» |
| 6 | Autolimpieza del tambor | 6 · Autolimpieza | Aviso al encender tras 30 lavados, contador en Mesa de pruebas → Memoria | `js/nucleo/programas.js` · programa `autolimpieza`; `js/panel/memoria.js` · `M.necesitaAutolimpieza` | «Autolimpieza: con ropa no arranca; vacía sí, y reinicia el contador de 30 lavados» |
| 7 | Inicio diferido | 7 · Diferido | Tecla Diferido, LCD «inicia en», estado PROGRAMADO | `js/panel/diferido.js` · `D.programar`, `D.tarea`, `D.restaurar` | «Inicio diferido de 30 min: arranca justo a la hora programada»; «Corte durante el inicio diferido…» (dos pruebas) |
| 8 | Carga desequilibrada (excede el kilaje) | 8 · Carga desequilibrada, Carga al azar | Mensaje E3 «Función 8» en el LCD, tarjeta **Balanza**, pestaña Sensores | `js/sensores/sensores.js` · `S.revisarLimite`, `S.balanza`; `js/seguridad/alarmas.js` · `CODIGOS_ERROR.E3` | «Con 10,5 kg no arranca (E3) y sigue solo al retirar 0,5 kg»; «Balanza: con la tapa abierta…»; «Agregar ropa que supera los 10 kg…»; «Carga al azar de más de 10 kg…» |
| 9 | Tapa de cierre suave | 9 · Tapa | Botón «Abrir/Cerrar la tapa», estado «Pausa: tapa», IRQ1 en el registro | `js/seguridad/tapa.js` · `T.isr` | «Abrir durante el lavado pausa al instante y al cerrar continúa»; «En pleno centrifugado la tapa se puede abrir…» |

## Funciones extra

| Extra | Modo presentación | Dónde se ve | Archivo y función | Prueba |
|---|---|---|---|---|
| Memoria de programas | Memoria M1 | Teclas M1, M2 y M3; pestaña Memoria → EEPROM | `js/panel/memoria.js` | «Memoria: guarda en M1, lo recupera y recuerda el último usado» |
| Selección de temperatura | Temperatura | Tecla Temp.; pestaña Sensores (temperatura) | `js/nucleo/ciclo.js` · `mezclaPara`, ejecutores `CALENTAMIENTO` y `LAVADO` | «60 °C sin agua caliente conectada…»; «Con agua caliente conectada, 40 °C llega casi sin usar la resistencia» |
| Centrifugado ajustable | Centrifugado | Tecla Centrif. (también en marcha) | `js/panel/control.js` · `ACCIONES.CENTRIFUGADO` | «El centrifugado se puede cambiar en marcha y el final usa la nueva velocidad» |
| Agregar ropa durante el ciclo | Agregar ropa | Tarjeta Balanza, registro «Ropa agregada durante el ciclo» | `js/sensores/sensores.js` · `S.alAbrirTapa`, `S.alCerrarTapa`; `js/nucleo/ciclo.js` · `cambiarCarga` | «Agregar ropa en marcha sin pasar el límite…»; «Agregar ropa que supera los 10 kg…» |
| Corte de luz de 19:59 | Corte 19:59 | Pantalla «Sin energía», pestaña Memoria | `js/seguridad/energia.js` · `E.arrancar` | «Corte de 19:59: continúa en el mismo paso y con el mismo avance» |
| Corte de luz de 20:00 | Corte 20:00 | Igual que el anterior; después se ve el paso Desagote | `js/seguridad/energia.js`; `js/nucleo/ciclo.js` · `reiniciarDesdeCero` | «Corte de 20:00: desagota y reinicia el programa desde cero» |
| Corte durante el pesaje | Corte 19:59 / 20:00 (con el pesaje en curso) | Pestaña Memoria | `js/nucleo/ciclo.js` · `restaurar` | «Corte durante el pesaje: con 5 min repite el pesaje…» |
| Carga al azar | Carga al azar | Botón «Cargar al azar» (0,5 a 15 kg) | `js/animacion/demo.js` · `L.cargaAleatoria` | «Cargar al azar: entre 0,5 y 15 kg…»; «En el tambor no entran más de 15 kg» |
| Desbalance al centrifugar (E4) | Desbalance | Botones «Amontonar la ropa»; E4 en el LCD | `js/nucleo/ciclo.js` · `ciclo.isrVibracion`; `js/sensores/sensores.js` (IRQ3) | «Desbalance que se corrige…»; «Desbalance que no se corrige: 3 intentos y centrifuga a 400 rpm (E4)» |
| E1 falta de agua | E1 sin agua | Casilla «Canilla cerrada»; E1 en el LCD | `js/seguridad/alarmas.js` · `A.tarea` | «Falta de agua: E1 y, al abrir la canilla y presionar Inicio, sigue» |
| E2 desagote tapado | E2 desagote | Casilla «Desagote tapado»; E2 en el LCD | `js/seguridad/alarmas.js` · `A.tarea` | «Desagote tapado: E2 y, al destaparlo y presionar Inicio, sigue» |

## Conceptos de sistemas operativos

| Concepto | Modo presentación | Dónde se ve | Archivo y función | Prueba |
|---|---|---|---|---|
| Ticks e interrupciones | 9 · Tapa | Pestaña Planificador (tabla de IRQ), registro | `js/nucleo/kernel.js` · `k.tick`, `k.irq`, `atender` | «La traza de la CPU registra cada tarea según su período y las interrupciones» |
| Planificador de tareas | (pestaña Planificador, «Congelar») | Gantt de la CPU y tabla de tareas | `js/nucleo/kernel.js` · `k.crearTarea`, `k.marcar` | «La traza de la CPU registra cada tarea…» |
| Máquina de estados | 4 · Vapor | Pestaña Ciclo (plan de pasos), chip de estado | `js/nucleo/ciclo.js` · `ciclo.tarea`, `EJ` | «Programa Normal completo: termina, sin agua…» |
| Exclusión mutua | Mutex tina | Líneas MUTEX del registro; sección «Recurso compartido: la tina» del Planificador | `js/nucleo/mutex.js` · `M.tomar`, `M.libera`; `js/hardware/planta.js` · `hw.setValvulas`, `hw.setBomba`, `hw.setMotor` | «Mutex: la bomba no deja abrir las válvulas…»; «Mutex: en un ciclo completo (con desbalance) nunca hay válvulas con bomba o centrifugado»; «Mutex: el corte de luz libera la tina…» |
| Memoria RAM y no volátil | Corte 19:59 | Pestaña Memoria | `js/seguridad/energia.js` · `E.guardar`; `js/nucleo/eeprom.js` | «Corte de 19:59…»; «Cerrar la página es como un corte: al volver en 5 min continúa» |
| Modo presentación | todos | Sección «Modo presentación» | `js/animacion/presentacion.js` · `L.crearEscenarios` | «Todos los botones del modo presentación dejan la situación esperada» |

Más detalle de las reglas en [`especificacion.md`](especificacion.md), del funcionamiento interno en [`arquitectura.md`](arquitectura.md) y el guion para exponer en [`presentacion.md`](presentacion.md).

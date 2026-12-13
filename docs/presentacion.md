# Guion de la presentación (30 minutos)

> **Aviso (versión simplificada, diciembre 2026):** el simulador ya no tiene Modo presentación, pestaña Planificador, sonidos ni agua caliente. Donde este guion dice «botón X del modo presentación», hacer la situación a mano con el panel y la Mesa de pruebas (ver `docs/botones-y-funciones.md`).

Son **10 partes de unos 3 minutos**. Cada parte la presenta una persona; se pueden armar 5 parejas con partes consecutivas (1+2, 3+4, 5+6, 7+8, 9+10). El profesor evalúa sobre todo la **lógica del sistema**, así que todas las partes explican *qué decide el sistema operativo y por qué*.

**Antes de empezar:** abrir `index.html` (o la página de GitHub Pages), elegir velocidad **x60** y abrir la sección **Modo presentación** de la Mesa de pruebas. Cada botón deja la máquina limpia, prepara la situación sola y escribe 2 o 3 líneas con la explicación. Entre parte y parte conviene tocar **«Dejar la máquina limpia»**.

**Cómo usar este guion:** cada parte tiene *Qué mostrar*, *Qué decir* (en palabras simples), *Código* (archivo y función para abrir si preguntan) y *Preguntas difíciles* con su respuesta. Cada integrante tiene que leer su parte, abrir su archivo y probar su botón varias veces antes del 14 de diciembre. Los números de las pruebas automáticas se pueden mostrar al final con `pruebas.html`. Las imágenes de los diagramas para las diapositivas están en [`diagramas.md`](diagramas.md).

| Parte | Tema | Botón del modo presentación |
|---|---|---|
| 1 | Visión general y arquitectura | Dejar la máquina limpia |
| 2 | Núcleo, ticks e interrupciones | 9 · Tapa |
| 3 | Planificador y diagrama de la CPU | Pestaña Planificador, con «Congelar» |
| 4 | Máquina de estados y programas (funciones 4, 5 y 6) | 4 · Vapor, 5 · Rápido, 6 · Autolimpieza |
| 5 | Sensor de carga y nivel automático (funciones 2 y 3) | 2 · Sensor de carga, 3 · Nivel automático |
| 6 | Carga desequilibrada y la balanza (función 8) | 8 · Carga desequilibrada, Carga al azar |
| 7 | Tapa y agregar ropa (función 9) | 9 · Tapa, Agregar ropa |
| 8 | Corte de luz y memoria RAM / EEPROM | Corte 19:59, Corte 20:00, pestaña Memoria |
| 9 | Exclusión mutua, desbalance y errores E1 a E4 | Mutex tina, Desbalance, E1 sin agua, E2 desagote |
| 10 | Panel, memoria de programas, inicio diferido, pruebas y conclusión | 1 · Panel, 7 · Diferido, Memoria M1 |

---

## Parte 1 · Visión general y arquitectura (3 min)

**Qué mostrar:** la pantalla completa, de izquierda a derecha: el lavarropas con su panel, la Mesa de pruebas (el «mundo real») y el Sistema operativo (lo que pasa adentro). Tocar «Dejar la máquina limpia».

**Qué decir:**
- LAVACRÁN OS es el sistema operativo de un lavarropas de carga superior de hasta 10 kg, de la marca Alacrán Group. Es un sistema operativo **embebido y de tiempo real**: no tiene ventanas ni archivos; su trabajo es controlar el hardware con seguridad.
- Tiene las piezas clásicas de un SO: **núcleo con reloj**, **interrupciones**, **planificador de tareas**, **máquina de estados**, **exclusión mutua** para un recurso compartido y **memoria no volátil** (EEPROM).
- La regla de oro: el sistema operativo **no ve el mundo**. Solo lee sensores (peso, nivel, temperatura, vibración, tapa) y da órdenes a actuadores (válvulas, bomba, motor, resistencia, vapor). La Mesa de pruebas simula el mundo.
- Las 9 funciones del profesor están implementadas y numeradas igual que en su lista; las extras (memoria, temperatura, centrifugado, agregar ropa, corte de luz) están marcadas como extras.

**Código:** `js/nucleo/sistema.js`, función `crearSistema` (arma todos los módulos y registra interrupciones y tareas). Diagrama en `docs/arquitectura.md`.

**Preguntas difíciles:**
- *¿Esto es realmente un sistema operativo?* Sí, uno embebido: planifica tareas por prioridad, atiende interrupciones, administra un recurso compartido con un mutex y guarda estado en memoria no volátil. No tiene sistema de archivos ni memoria virtual porque un lavarropas no los necesita.
- *¿Por qué está hecho en JavaScript?* Para poder verlo animado en cualquier computadora sin instalar nada. La lógica (ticks, interrupciones, estados) es la misma que se escribiría en C para un microcontrolador.
- *¿Cómo sabemos que funciona?* Hay 46 pruebas automáticas (`pruebas.html` o `node tests/correr-en-node.js`).

---

## Parte 2 · Núcleo, ticks e interrupciones (3 min)

**Qué mostrar:** botón **9 · Tapa** y mirar el registro del sistema: aparece la línea `IRQ1 Interruptor de tapa: tapa abierta` y enseguida la pausa. Después ir a la pestaña Planificador y mostrar la tabla de interrupciones.

**Qué decir:**
- El reloj del sistema avanza de a **ticks de 100 ms**. En cada tick el núcleo hace la física, atiende las interrupciones y ejecuta las tareas que les toca.
- Una **interrupción** es un aviso urgente de un dispositivo: la CPU deja lo que hace y corre una rutina de servicio (ISR). Hay cinco: **NMI** (falla de energía, no se puede ignorar), **IRQ0** temporizador, **IRQ1** tapa, **IRQ2** teclado del panel, **IRQ3** acelerómetro.
- Menor número significa más urgente. Si llegan varias a la vez, se ordenan por prioridad.
- Cada tecla del panel y cada apertura de tapa genera una interrupción, no un cambio directo: así el SO decide qué hacer según el estado.

**Código:** `js/nucleo/kernel.js`: `k.tick` (un tick), `k.irq` y `atender` (cola de interrupciones ordenada por prioridad), `k.registrarIRQ`. Las IRQ se registran en `js/nucleo/sistema.js`.

**Preguntas difíciles:**
- *¿Qué pasa si llega una interrupción mientras se atiende otra?* Las rutinas no se anidan: la nueva queda en una cola ordenada por prioridad y se atiende apenas termina la actual. Una NMI queda primera en esa cola.
- *¿Por qué IRQ0 no aparece en el registro?* Porque dispara en cada tick y llenaría la pantalla; está marcada como silenciosa pero se cuenta en la tabla.
- *¿Por qué ticks de 100 ms?* Es suficiente para leer sensores y reaccionar a la tapa sin sobrecargar; el peso se filtra con 10 muestras (1 s).

---

## Parte 3 · Planificador y diagrama de la CPU (3 min)

**Qué mostrar:** pestaña **Planificador**. Pasar a velocidad **x1**, tocar la tapa y marcar **Congelar** para mostrar el diagrama (Gantt): una fila por tarea y por interrupción, una columna por tick, últimos 3 s.

**Qué decir:**
- El planificador es de **prioridades fijas**, estilo RTOS. Hay cinco tareas: **T1** sensores cada 100 ms, **T2** supervisor de fallas cada 1 s, **T3** control del ciclo cada 200 ms, **T4** inicio diferido cada 1 s, **T5** guardado en EEPROM cada 5 s.
- En cada tick corren, de mayor a menor prioridad, las tareas cuyo período se cumplió. En el diagrama se ve que T1 corre en todas las columnas, T3 una de cada dos y T2 y T4 una cada diez.
- Las tareas son **cooperativas**: una tarea que empezó termina; ninguna otra la expropia. Las **interrupciones sí cortan el flujo** y se atienden antes que las tareas.
- Por qué T1 va primera: todos los demás dependen de lecturas frescas de los sensores.

**Código:** `js/nucleo/kernel.js`: `k.crearTarea`, `k.tick`, `k.marcar` (la traza que dibuja el diagrama). Diagrama en `js/nucleo/consola.js`, función `gantt`. Tareas creadas en `js/nucleo/sistema.js`.

**Preguntas difíciles:**
- *¿Es expropiativo?* No entre tareas (es cooperativo); sí entre interrupción y tarea. Es lo habitual en sistemas embebidos chicos, porque es predecible y simple de verificar.
- *¿Por qué prioridades fijas y no round robin?* Porque es tiempo real: lo urgente (sensores, seguridad) siempre va antes que lo que puede esperar (guardar en EEPROM).
- *¿Qué pasa si una tarea tarda más que su período?* El prototipo no mide plazos: la tarea se ejecuta en el tick siguiente con el tiempo realmente transcurrido. Las tareas son muy cortas, así que no se nota. En un equipo real se agregaría un watchdog; es una mejora posible.

---

## Parte 4 · Máquina de estados y programas (3 min)

**Qué mostrar:** botón **4 · Vapor** (llega a la fase de vapor), después **5 · Rápido** y **6 · Autolimpieza**. Mostrar en la pestaña Ciclo la tabla de pasos con el actual resaltado.

**Qué decir:**
- Estados generales: **APAGADO, REPOSO, PROGRAMADO, EN_MARCHA, FIN y SIN_ENERGIA**. Dentro de EN_MARCHA hay un **plan de pasos**: pesaje, llenado, calentamiento, lavado, desagote, vapor, enjuague, centrifugado, fin.
- Cada programa se convierte en un plan; la máquina de estados ejecuta un paso por vez. El tiempo estimado sale de simular ese plan.
- **Función 4, vapor:** lava a 40 °C y después hace 12 minutos de vapor hasta unos 75 °C. **Función 5, rápido:** hasta 3 kg y menos de 30 min (1 enjuague, sin centrifugado intermedio). **Función 6, autolimpieza:** solo con el tambor vacío, a 60 °C; el contador de lavados avisa cada 30.
- Una pausa puede tener **varios motivos a la vez** (usuario, tapa, sobrecarga, error). Recién continúa cuando no queda ninguno.

**Código:** `js/nucleo/programas.js`: `L.programas` y `L.construirPlan`. `js/nucleo/ciclo.js`: `ciclo.tarea`, `EJ` (un ejecutor por tipo de paso), `ciclo.pausar` y `ciclo.reanudar`, `estimarPlan`.

**Preguntas difíciles:**
- *¿Qué pasa si abro la tapa y además hay un error?* Hay dos pausas activas en un conjunto; cerrar la tapa quita solo una. Sigue en pausa hasta resolver el error y presionar Inicio.
- *¿Cómo sabe cuánto falta?* `estimarPlan` recorre los pasos que quedan y suma llenado (litros / caudal), calentamiento (energía / potencia), tiempos fijos y rampas del motor. Una prueba automática compara el tiempo estimado con el real de un programa completo.
- *¿Por qué la autolimpieza exige el tambor vacío?* Porque limpia el tambor, no la ropa: usa agua a 60 °C, vapor y mucha agitación. Se acepta hasta 0,3 kg por una media olvidada; con más marca la función 8.

---

## Parte 5 · Sensor de carga y nivel automático (3 min)

**Qué mostrar:** botón **2 · Sensor de carga** y mirar en el registro la línea `Función 2 · Sensor de carga`. Después **3 · Nivel automático** y la pestaña Sensores (peso bruto, nivel).

**Qué decir:**
- **Función 2.** Las celdas de carga miden todo lo que hay sobre ellas. Con el tambor sin agua, ropa = peso bruto − tara (18 kg de tina y tambor). El sistema pesa **20 segundos** para que el valor se asiente y recién después abre las válvulas.
- El sensor es ruidoso, por eso el peso se filtra con un promedio de las últimas 10 lecturas (1 s).
- **Función 3.** Nivel de agua = **20 L + 5 L por kg**, entre 25 y 70 L (6 kg → 50 L). La duración del lavado también se adapta a la carga.
- Mientras lava, la ropa absorbe agua y baja el nivel; si baja 3 L el sistema **repone** (línea `Ajuste automático de nivel` en el registro).

**Código:** `js/sensores/sensores.js`: `S.tarea` (T1), `S.nivelAuto`, `S.controlCruzadoKg`. `js/nucleo/ciclo.js`: ejecutor `PESAJE`, `ajustarPorCarga`, `mantenerNivel`.

**Preguntas difíciles:**
- *¿Por qué 20 segundos?* Porque la ropa se mueve y el valor oscila; con 20 s el promedio se estabiliza.
- *¿Cómo distingue ropa de agua?* Antes de cargar agua, todo el peso extra es ropa. Con el ciclo en marcha, mira la parte 7: se corta el agua y se mide lo que cambia.
- *¿Por qué esa fórmula de nivel?* Es la regla acordada para el proyecto: base de 20 L más 5 L por kilo, con mínimo y máximo para que ni sobre ni falte agua. Se puede cambiar en `js/config.js` sin tocar nada más.

---

## Parte 6 · Carga desequilibrada y la balanza (3 min)

**Qué mostrar:** botón **8 · Carga desequilibrada**: aparece E3. Después **Carga al azar** varias veces. Abrir la tapa con el ciclo en marcha para ver la tarjeta **Balanza**.

**Qué decir:**
- **Función 8:** el sistema detecta que la carga excede el kilaje. El límite es **10 kg**; **5** en Sintéticos y **3** en Delicado y Rápido.
- Si el pesaje da más, no abre las válvulas: muestra **E3** («Función 8: carga desequilibrada (excede el kilaje)») y dice cuánto sacar. Al bajar del límite se libera solo y continúa.
- La **balanza** muestra la cuenta que el SO hace: *peso total = tambor 18 + agua + ropa*, y cuánto falta o sobra para el límite.
- «Cargar al azar» pone entre 0,5 y 15 kg; en el tambor no entran más de 15 kg.

**Código:** `js/sensores/sensores.js`: `S.revisarLimite` (decide E3 y pausa/reanuda), `S.balanza` y `S.textoBalanza`. `js/seguridad/alarmas.js`: `CODIGOS_ERROR.E3`. Tarjeta en `js/nucleo/consola.js`: `renderBalanza`.

**Preguntas difíciles:**
- *¿Por qué se llama «carga desequilibrada» si es exceso de peso?* Así figura en la lista del profesor: «carga desequilibrada (excede el kilaje)». El desequilibrio físico de la ropa amontonada es otra cosa; lo tratamos aparte como función extra (E4, parte 9).
- *¿Por qué 15 kg?* Es lo que entra físicamente en el tambor (`capacidadFisicaKg`). El sistema solo admite 10 kg; los 5 kg de diferencia permiten probar la sobrecarga.
- *¿Cómo calcula el agua?* Agua = peso medido − tara − ropa registrada. Incluye el agua libre y la que absorbió la ropa. Hay un margen de 0,05 kg para que el ruido del sensor no dispare falsas alarmas.

---

## Parte 7 · Tapa y agregar ropa (3 min)

**Qué mostrar:** botón **9 · Tapa**: queda abierta y el ciclo en pausa. Cerrarla: continúa solo. Después **Agregar ropa**: ver la balanza y el registro `Ropa agregada durante el ciclo`.

**Qué decir:**
- **Función 9, tapa de cierre suave:** nunca se traba. Abrirla genera la IRQ1 y el ciclo se **pausa al instante**: el motor se frena y se cierran válvulas, bomba, resistencia y vapor. Cerrarla continúa en el mismo punto.
- Si hay vapor, la rutina de la tapa lo corta **antes que cualquier otra cosa**.
- **Agregar ropa en marcha:** al abrir se corta el agua, así que lo único que puede subir en las celdas de carga es ropa nueva. Ropa total = ropa registrada + (peso ahora − peso al abrir). Al cerrar, recalcula nivel de agua y duración.
- Si con lo agregado se pasa el límite, se detiene hasta que se saque el exceso.

**Código:** `js/seguridad/tapa.js`: `T.isr` (rutina de la IRQ1). `js/sensores/sensores.js`: `S.alAbrirTapa`, `S.alCerrarTapa`, `S.ropaEnVivoKg`. `js/nucleo/ciclo.js`: `ciclo.cambiarCarga`.

**Preguntas difíciles:**
- *¿Y si meten la mano a 800 rpm?* El sistema ordena apagar el motor en el mismo instante, pero el tambor tarda unos segundos en frenar por inercia (el freno simulado baja 150 rpm por segundo, unos 5 s desde 800 rpm). La tapa no se traba porque así lo definió el cliente. En un producto real se agregaría un freno más fuerte o un bloqueo; está probado que abrir en pleno centrifugado pausa y frena el tambor.
- *¿Cómo se sabe que lo que subió es ropa y no agua?* Porque la rutina de la tapa pausa primero y corta válvulas y bomba, y recién después guarda el peso de referencia.
- *¿Qué pasa si saco ropa con la tapa abierta?* El peso baja y la ropa total se recalcula hacia abajo; si estaba en E3 por exceso, se libera.

---

## Parte 8 · Corte de luz y memoria RAM / EEPROM (3 min)

**Qué mostrar:** pestaña **Memoria**. Botón **Corte 19:59**: la RAM aparece borrada y la EEPROM conserva el checkpoint. Usar «Adelantar fase» para que vuelva la luz. Repetir con **Corte 20:00**.

**Qué decir:**
- La **RAM** guarda lo que el SO sabe ahora (paso, pausas, ropa, nivel objetivo) y **se pierde** con el corte. La **EEPROM** no se borra: guarda el checkpoint, los favoritos M1 a M3, el último programa y el contador de lavados.
- Antes de apagarse, la **NMI** guarda el estado; además la tarea T5 guarda cada 5 s y en cada cambio de paso.
- Al volver la luz, el SO mide cuánto duró el corte con el **reloj RTC, que tiene batería propia**, y decide: **hasta 19:59 continúa donde quedó; desde 20:00 desagota y reinicia el programa**.
- Cerrar la pestaña del navegador cuenta como un corte.

**Código:** `js/seguridad/energia.js`: `E.guardar`, `E.isrFalla`, `E.cortar`, `E.arrancar` (la decisión). `js/nucleo/ciclo.js`: `ciclo.exportar`, `ciclo.restaurar`, `ciclo.reiniciarDesdeCero`, `ciclo.perderRAM`. `js/nucleo/eeprom.js`.

**Preguntas difíciles:**
- *¿Qué pasa si se corta la luz durante el pesaje?* Con un corte corto se repite el pesaje de 20 s (el valor a medias no sirve) y sigue. Con 20:00 o más se desagota y se vuelve a pesar desde cero. Hay una prueba automática para los dos casos.
- *¿Cómo guarda si no tiene energía?* En un equipo real, un capacitor da los milisegundos que necesita la NMI para escribir. Además el checkpoint periódico de cada 5 s hace que, en el peor caso, se pierdan pocos segundos de avance.
- *¿Por qué justo 20 minutos?* Es la regla acordada con el profesor: 19:59 continúa y 20:00 reinicia. El valor está en `js/config.js` (`corteLuzLimiteMs`).

---

## Parte 9 · Exclusión mutua, desbalance y errores (3 min)

**Qué mostrar:** botón **Mutex tina** (mirar las líneas `MUTEX` del registro y la pestaña Planificador). Después **Desbalance**, **E1 sin agua** y **E2 desagote**.

**Qué decir:**
- **Exclusión mutua.** La tina es un recurso compartido: el agua no puede entrar y salir a la vez. El núcleo tiene un **mutex**: lo toma una clase por vez, la **entrada** (válvulas) o la **salida** (bomba y motor centrifugando). Si hay conflicto, el pedido **espera**; todo queda en el registro como TOMA, LIBERA y ESPERA. La física verifica aparte que nunca ocurra y cuenta violaciones (siempre 0).
- **Desbalance (extra).** A rpm altas el acelerómetro dispara la **IRQ3**. El SO frena, llena 15 L, agita, desagota y reintenta, hasta **3 veces**. Si no se puede, muestra **E4** y centrifuga a 400 rpm.
- **E1 falta de agua:** válvulas abiertas y el nivel no sube en 90 s. **E2 desagote tapado:** la bomba funciona y el nivel no baja en 90 s. Los detecta la tarea T2. Al solucionarlo, se presiona Inicio y sigue.

**Código:** `js/nucleo/mutex.js`: `M.tomar`, `M.libera`. Se usa en `js/hardware/planta.js` (`hw.setValvulas`, `hw.setBomba`, `hw.setMotor`). `js/nucleo/ciclo.js`: `ciclo.isrVibracion`. `js/seguridad/alarmas.js`: `A.tarea`.

**Preguntas difíciles:**
- *¿Para qué un mutex si todo corre en un solo hilo?* Para que la regla no dependa de que cada programa se acuerde de cumplirla: los drivers piden la tina antes de energizar. Protege el hardware aunque haya un error en el código de un programa o una interrupción pida algo en mal momento.
- *¿Puede haber interbloqueo (deadlock)?* No. Hay un solo recurso y ningún titular pide uno mientras tiene otro; además el pedido no bloquea, devuelve «esperar» y se reintenta en el próximo tick. Sin espera circular no hay deadlock.
- *¿Por qué la bomba y el centrifugado pueden compartir la tina?* Porque son de la misma clase (salida): para centrifugar hay que estar desagotando. Lo que no pueden es convivir con el llenado.

---

## Parte 10 · Panel, memoria de programas, inicio diferido, pruebas y conclusión (3 min)

**Qué mostrar:** botón **1 · Panel** (perilla, temperatura, centrifugado, tiempo estimado), **Memoria M1** y **7 · Diferido**. Terminar abriendo `pruebas.html`.

**Qué decir:**
- **Función 1:** el panel digital tiene perilla de programas, Temp., Nivel, Centrif., Diferido, M1 a M3 e Inicio/Pausa (mantener 2 s cancela). Cada tecla es una interrupción IRQ2. Solo el centrifugado se puede cambiar con el programa en marcha.
- **Memoria de programas:** mantener M1, M2 o M3 por 1,5 s guarda la configuración; tocar el botón la recupera. También recuerda el último programa usado.
- **Función 7, inicio diferido:** de 30 minutos a 24 horas. La tarea T4 compara cada segundo contra el reloj RTC, que sigue con batería aunque se corte la luz.
- **Pruebas:** 46 pruebas automáticas simulan situaciones completas (una hora de lavado en milisegundos). Mostrar `pruebas.html` en verde.
- **Conclusión:** un lavarropas necesita un SO porque debe atender eventos del mundo real a tiempo, repartir un recurso compartido y sobrevivir a un corte de luz sin perder el trabajo.

**Código:** `js/panel/control.js`: `C.isr`, `ACCIONES`. `js/panel/memoria.js`. `js/panel/diferido.js`: `D.programar`, `D.tarea`. `tests/pruebas.js`.

**Preguntas difíciles:**
- *¿Cómo sabe el diferido la hora si se corta la luz?* El reloj RTC tiene batería propia; al volver la luz se compara la hora de inicio con el reloj. Si la hora de inicio pasó durante el corte, arranca ahora; si no, sigue esperando lo que falte (hay pruebas de los dos casos).
- *¿Qué se pierde si se borra la EEPROM?* Favoritos, último programa, contador y checkpoint: vuelve a estado de fábrica (botón «Volver a estado de fábrica»).
- *¿Qué mejorarían?* Medir plazos de las tareas (watchdog), un freno o bloqueo de tapa más seguro y más programas. Son mejoras de un producto real; el prototipo cumple las 9 funciones y las extras acordadas.

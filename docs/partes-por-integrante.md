# LAVACRÁN OS · Qué explica cada integrante

Para la entrega y las preguntas del examen. Cada integrante tiene su parte del trabajo práctico (la misma del Word de entrega), cómo funciona, el código que la hace y las preguntas que puede hacer el profesor. En los fragmentos de código, `// ...` y `/* ... */` marcan lo que se salteó.

## Lo que todos tienen que saber

- **Qué es:** el sistema operativo de un lavarropas de carga superior de 10 kg, simulado en una página web (HTML, CSS y JavaScript). La lógica es la misma que en C para un microcontrolador.
- **Cómo está separado:** el «mundo físico» (agua, ropa, motor, tapa, luz) está en `js/hardware/planta.js`. El sistema operativo no lo ve: solo lee sus sensores (peso, nivel, temperatura, vibración, tapa) y maneja los actuadores (válvula, bomba, motor, resistencia, vapor).
- **El núcleo** avanza de a ticks de 100 ms. En cada tick atiende las interrupciones y ejecuta las tareas cuyo período se cumplió.
- **Interrupciones:** NMI (falla de energía), IRQ0 (temporizador), IRQ1 (tapa), IRQ2 (teclado del panel), IRQ3 (acelerómetro). Menor número = más urgente.
- **Tareas (threads):** T1 Sensores (100 ms), T2 Supervisor de fallas (1 s), T3 Control del ciclo (200 ms), T4 Inicio diferido (1 s), T5 Memoria no volátil (5 s).
- **Validaciones:** sin ropa no arranca; más de 10 kg (o el límite del programa) marca E3 y no carga agua; tapa abierta pausa; sin agua E1; desagote tapado E2; desbalance E4; ropa agregada durante un corte se vuelve a pesar; si se saca toda la ropa, cancela.
- **Pruebas:** 46 pruebas automáticas (`pruebas.html`) simulan situaciones completas y todas pasan.

| Integrante | Parte del TP | Funciones del sistema que explica |
|---|---|---|
| Angel Vázquez | Almacenamiento permanente: Memorias M1–M3 | Función 1 · Panel de control y memoria de programas |
| Aldo Riveros | Thread: T4 Inicio diferido | Función 7 · Inicio diferido |
| Abdias Ruiz | Proceso: Pesaje de la ropa | Función 2 · Sensor automático de carga |
| Sergio Chamorro | Almacenamiento temporal: Muestras del sensor de peso | Función 8 · Carga excesiva (E3) y agregar ropa en marcha |
| Angel Patiño | Thread: T3 Control del ciclo | Núcleo: ticks, interrupciones, tareas y máquina de estados |
| Richard Peralta | Proceso: Lavado y enjuague | Funciones 4 (vapor), 5 (rápido) y 6 (autolimpieza) |
| Thiago Lovera | Almacenamiento permanente: Punto de control (EEPROM) | Corte de luz y función 9 · Tapa |
| Miqueas Oliva | Proceso: Centrifugado | Desbalance (E4), fallas E1 y E2, mutex de la tina |
| Pedro González | Proceso: Llenado de agua | Función 3 · Ajuste automático del nivel |
| Alma Cáceres | Almacenamiento temporal: RAM del ciclo de lavado | Validaciones de la carga después de un corte y tambor vacío |

## 1. Angel Vázquez · Memorias M1–M3 y panel de control

**Parte del TP (almacenamiento permanente):** las memorias M1, M2 y M3 guardan en la EEPROM los ajustes favoritos (programa, temperatura, nivel y centrifugado) y el último programa usado. No se borran con un corte de luz.

**Cómo funciona:**

1. Cada tecla del panel genera la interrupción **IRQ2**; la rutina busca la acción de esa tecla (función 1).
2. Tocar M1 carga el favorito. Mantenerlo 1,5 s lo guarda.
3. Se guarda en la EEPROM emulada (`localStorage` del navegador), que sobrevive a cerrar la página.
4. Al encender, el panel recuerda el último programa usado.

**Código:**

```js
// js/panel/control.js · cada tecla es una interrupción
C.presionar = function (tecla, extra) {
  // ...
  return s.kernel.irq('IRQ2', { tecla, extra, detalle });
};
```

```js
// js/panel/memoria.js · todo se guarda en la memoria no volátil
M.favorito = n => e.leer('favorito' + n);
M.guardarFavorito = function (n, sel) {
  e.escribir('favorito' + n, limpia(sel));
  s.kernel.log('PANEL', `Configuración guardada en M${n}`);
};
M.ultimo = () => e.leer('ultimo');
M.guardarUltimo = sel => e.escribir('ultimo', limpia(sel));
```

```js
// js/panel/control.js · ACCIONES.MEMORIA
if (o.guardar) {
  s.memoria.guardarFavorito(n, sel);
  return C.avisar(`Guardado en M${n}`);
}
const f = s.memoria.favorito(n);
if (!f) return C.avisar(`M${n} está vacío: mantenga el botón 1,5 s para guardar`);
C.sel = C.normalizar(f);
```

**Cómo mostrarlo:** elegir Sintéticos y 40 °C, mantener M1 1,5 s («Guardado en M1»), cambiar de programa, tocar M1 y vuelve Sintéticos a 40 °C. En la pestaña Memoria se ve M1 dentro de la EEPROM.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Por qué es almacenamiento permanente? | Se guarda en la EEPROM (en el simulador, `localStorage`): no se borra al cortar la luz ni al cerrar la página. |
| ¿Qué pasa si toco M2 y está vacío? | Avisa «M2 está vacío: mantenga el botón 1,5 s para guardar» y no cambia nada. |
| ¿Se puede cambiar el programa con el lavado en marcha? | No: solo el centrifugado. Las demás teclas avisan que el programa está en marcha. |
| ¿Cómo se entera el SO de que se tocó una tecla? | Por la interrupción IRQ2 del teclado; la rutina ejecuta la acción de esa tecla. |

## 2. Aldo Riveros · T4 Inicio diferido

**Parte del TP (thread):** la tarea T4 corre cada 1 s, revisa la cuenta regresiva de «Inicia en X horas» (de 30 min a 24 h) y arranca el lavado cuando llega la hora (función 7).

**Cómo funciona:**

1. La tecla Diferido suma 30 min por toque hasta 3 h y después de a 1 h, hasta 24 h.
2. Al presionar Inicio, el estado pasa a **PROGRAMADO** y se guarda la hora de inicio.
3. T4 compara el reloj del sistema con esa hora cada 1 s.
4. El reloj tiene batería: si se corta la luz, la espera sigue contando. Si la hora pasó durante el corte, arranca apenas vuelve la luz.

**Código:**

```js
// js/panel/diferido.js
D.programar = function (minutos, sel) {
  D.inicioMs = s.kernel.relojMs + minutos * 60000;
  // ...
  s.ciclo.estado = 'PROGRAMADO';
};

/** Tarea T4 (cada 1 s). */
D.tarea = function () {
  if (!D.activo() || s.ciclo.estado !== 'PROGRAMADO') return 'espera';
  if (s.kernel.relojMs >= D.inicioMs) {
    // ...
    s.ciclo.iniciar(sel);
  }
};
```

```js
// js/panel/diferido.js · al volver la luz
D.restaurar = function (dato, durCorteMs) {
  const resta = dato.restanteMs - durCorteMs;
  if (resta <= 0) {
    s.ciclo.iniciar(dato.sel);
    return 'el diferido arrancó al volver la luz';
  }
  D.inicioMs = s.kernel.relojMs + resta;
  // ...
};
```

**Cómo mostrarlo:** cargar ropa, tocar Diferido (30 min) e Inicio: la pantalla muestra la cuenta regresiva y el estado PROGRAMADO. «Adelantar fase» salta a la hora y arranca pesando.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Por qué T4 es un thread? | Es una tarea del planificador con su propio período (1 s) que corre junto a las demás. |
| ¿Qué pasa si se corta la luz durante la espera? | El reloj tiene batería y sigue contando; al volver la luz se descuenta lo que duró el corte. |
| ¿Y si la hora de inicio pasó durante el corte? | Arranca apenas vuelve la luz. |
| ¿Cómo se cancela un diferido? | Manteniendo Inicio/Pausa 2 s; vuelve a reposo. |

## 3. Abdias Ruiz · Pesaje de la ropa

**Parte del TP (proceso):** es el primer paso de todo lavado: con el tambor quieto, las celdas de carga pesan la ropa durante 20 s (función 2). Con ese peso se calculan el agua y el tiempo de lavado.

**Cómo funciona:**

1. Las celdas de carga miden todo junto: tina y tambor (tara de 18 kg) + agua + ropa.
2. Antes de cargar agua: ropa = peso medido − tara.
3. Espera 20 s para que el peso se asiente (la ropa se mueve y el sensor tiene ruido).
4. Validaciones: sin ropa (menos de 0,1 kg) cancela; si pasa el límite del programa marca E3 y no carga agua.
5. Con la carga medida calcula el nivel automático y la duración del lavado.

**Código:**

```js
// js/nucleo/ciclo.js · EJ.PESAJE.tick
p.t += dt;
if (p.t < 20000) return false;                      // 20 s para que se asiente el peso
const kg = Math.max(0, s.sensores.pesoNetoKg());
s.kernel.log('SENSOR', `Función 2 · Sensor de carga: ${u.kg(kg, 2)} kg de ropa`);
if (kg < 0.1 && (prog.tipo === 'lavado' || prog.tipo === 'enjuague')) {
  s.control.avisar('No hay ropa en el tambor');
  ciclo.cancelar(true);
  return false;
}
if (kg > ciclo.limiteKg() + ciclo.toleranciaKg()) {
  p.estado = 'sobrecarga';
  s.sensores.revisarLimite(kg);
  return false;
}
ciclo.ropaKg = kg;
ajustarPorCarga(false);
```

```js
// js/sensores/sensores.js
S.pesoNetoKg = () => S.pesoKg - c.taraKg;
```

**Cómo mostrarlo:** abrir la tapa, «Cargar 6 kg», cerrar e Inicio. A los 20 s el registro dice «Función 2 · Sensor de carga: 6,00 kg de ropa» y la pantalla muestra CARGA KG 6,0. Sin ropa: Inicio y a los 20 s avisa «No hay ropa en el tambor».

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Por qué tarda 20 s? | La ropa se mueve y la balanza tiene ruido: espera y promedia lecturas para un valor estable. |
| ¿Cómo separa la ropa del agua? | Pesa antes de cargar agua: ropa = peso − tara. Después, con la tapa abierta el agua se corta, y lo que cambia es ropa. |
| ¿Qué pasa si arranco sin ropa? | En lavado o enjuague cancela y avisa «No hay ropa en el tambor». |
| ¿Qué pasa si hay 10,5 kg? | E3: no carga agua y espera a que se retire el exceso. |

## 4. Sergio Chamorro · Muestras del sensor de peso y carga excesiva

**Parte del TP (almacenamiento temporal):** la tarea T1 guarda las últimas 10 lecturas de la balanza (1 s) y las promedia para filtrar el ruido. Se descartan al apagar.

**Función que explica (8 · carga excesiva y agregar ropa en marcha):** máximo 10 kg (Sintéticos 5, Delicado y Rápido 3). Si se pasa, pausa y marca E3 con los kg que sobran.

**Cómo funciona:**

1. T1 lee el peso cada 100 ms y mantiene una lista de 10 muestras (promedio de 1 s).
2. Al abrir la tapa con el lavado en marcha, el ciclo se pausa y se corta el agua: se guarda el peso en ese instante.
3. Todo lo que cambia el peso con la tapa abierta es ropa: ropa total = ropa registrada + (peso ahora − peso al abrir).
4. Si pasa el límite: E3 «retire X kg». Al bajar del límite y cerrar la tapa, sigue solo y recalcula el nivel.

**Código:**

```js
// js/sensores/sensores.js · lecturas de T1
S.leer = function () {
  S.pesoCrudoKg = s.hw.leerPesoKg();
  S.muestras.push(S.pesoCrudoKg);
  if (S.muestras.length > 10) S.muestras.shift();   // solo las últimas 10
  S.pesoKg = promedio(S.muestras);
  // ...
};
```

```js
// js/sensores/sensores.js · S.revisarLimite (función 8)
if (estimadaKg > lim + tol) {
  if (!o.activa) {
    o.activa = true;
    s.ciclo.pausar('sobrecarga');
    s.alarmas.activar('E3', { texto, excesoKg: o.excesoKg, limiteKg: lim, estimadaKg });
  }
} else if (o.activa) {
  o.activa = false;
  s.alarmas.desactivar('E3');
  s.ciclo.reanudar('sobrecarga');
}
```

```js
// js/sensores/sensores.js · S.alCerrarTapa
const agregado = s.hw.leerPesoKg() - S.tapa.pesoAlAbrirKg;
S.ropaEstimadaKg = Math.max(0, S.ropaEstimadaKg + agregado);
if (S.revisarLimite(S.ropaEstimadaKg)) s.ciclo.cambiarCarga(S.ropaEstimadaKg);
```

**Cómo mostrarlo:** lavar 9,5 kg, abrir la tapa y agregar un Jean y un Buzo: aparece E3 «retire 1,0 kg» y la tarjeta Balanza (tambor + agua + ropa). Tocar dos veces «Sacar la última prenda» (con una sola quedan 10,3 kg y sigue en E3): E3 se apaga; al cerrar, sigue lavando.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Por qué 10 muestras? | Un promedio de 1 s (10 × 100 ms) filtra el ruido sin tardar mucho en reaccionar. |
| ¿Cómo sabe que lo que sube es ropa y no agua? | Al abrir la tapa se cortan válvula y bomba: el agua no cambia, así que lo que sube es ropa. |
| ¿Por qué entran 15 kg si el máximo es 10? | 15 kg es lo que entra físicamente en el tambor; el sistema admite 10, y así se puede probar la sobrecarga. |
| ¿Qué pasa si cierro la tapa con exceso? | No sigue: queda en E3 hasta retirar el exceso. |

## 5. Angel Patiño · T3 Control del ciclo y núcleo

**Parte del TP (thread):** la tarea T3 corre cada 200 ms, ejecuta el paso actual del plan (llenar, lavar, desagotar, centrifugar) y avanza al siguiente cuando termina. En pausa deja todo apagado.

**Cómo funciona:**

1. Al iniciar, el programa se convierte en un **plan**: una lista de pasos (máquina de estados).
2. Estados generales: APAGADO, REPOSO, PROGRAMADO, EN_MARCHA, FIN, SIN_ENERGIA; dentro de EN_MARCHA puede haber PAUSA por usuario, tapa, sobrecarga o error.
3. El núcleo, en cada tick de 100 ms, ejecuta de mayor a menor prioridad las tareas cuyo período se cumplió. Las tareas son cooperativas: una que empezó termina sin que otra la corte.
4. Las interrupciones se atienden antes que las tareas, ordenadas por prioridad (la NMI primero).

**Código:**

```js
// js/nucleo/ciclo.js · tarea T3
ciclo.tarea = function (dt) {
  if (!ciclo.activo()) return 'espera';
  if (ciclo.pausas.size) { seguro(); return 'espera'; }   // en pausa: todo apagado
  const p = ciclo.paso;
  const ej = EJ[p.tipo];
  if (ej.tick(p, Math.min(dt, 1000))) siguiente();
};

function siguiente() {
  ciclo.indice++;
  if (ciclo.indice < ciclo.plan.length) entrar();
}
```

```js
// js/nucleo/kernel.js · un tick del reloj
k.relojMs += dt;
s.hw.actualizar(dt);                       // el lavarropas físico sigue existiendo
if (!k.enEjecucion) {                      // sin energía: la CPU no ejecuta nada
  s.energia.tickSinEnergia();
  return;
}
for (const t of k.tareas) {
  if (t.ultimaMs === null || k.relojMs - t.ultimaMs >= t.periodoMs) {
    // ...
    r = t.fn(dtTarea);
  }
}
```

```js
// js/nucleo/kernel.js · atender interrupciones por prioridad
k.pendientes.sort((a, b) => k.irqs[a.num].prioridad - k.irqs[b.num].prioridad);
const p = k.pendientes.shift();
// ...
e.isr(p.datos);
```

**Cómo mostrarlo:** con un lavado en marcha, la pestaña Ciclo muestra el plan de pasos y el avance del actual; el registro muestra cada «Paso N de M» y cada IRQ.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Es expropiativo? | Entre tareas no: es cooperativo con prioridades fijas. Las interrupciones sí cortan el flujo. |
| ¿Qué pasa si llegan dos interrupciones a la vez? | Se ordenan por prioridad en una cola; la NMI va primero. |
| ¿Por qué T1 es más prioritaria que T3? | Las decisiones del ciclo usan las lecturas de los sensores: primero se lee, después se decide. |
| ¿Qué hace T3 en pausa? | Deja todo apagado (estado seguro) y no avanza el paso. |

## 6. Richard Peralta · Lavado y enjuague

**Parte del TP (proceso):** el motor agita la ropa el tiempo programado, la resistencia mantiene la temperatura y se repone el agua que absorbe la ropa; el enjuague usa agua fría.

**Funciones que explica:** 4 · vapor, 5 · lavado rápido y 6 · autolimpieza (son programas que arman planes distintos).

**Cómo funciona:**

1. Lavado: agita, prende la resistencia si la temperatura baja 1 °C del objetivo y la apaga al llegar; el tiempo depende de los kg (70 % con el tambor vacío, 100 % con 10 kg).
2. Enjuague: igual, con agua fría. Entre enjuagues hay desagote y un centrifugado corto a 400 rpm.
3. **Vapor:** el programa Vapor agrega 12 min de vapor a unos 75 °C; si se abre la tapa, se corta al instante.
4. **Rápido:** hasta 3 kg, lavado de 12 min y un enjuague: termina en 30 min o menos.
5. **Autolimpieza:** solo con el tambor vacío (se toleran 300 g), 70 L a 60 °C y 8 min de vapor; con 30 lavados el panel la recomienda.

**Código:**

```js
// js/nucleo/ciclo.js · EJ.LAVADO.tick (el enjuague usa el mismo)
hw.setMotor('agitar', 0, p.intensidad || 'normal');
if (temp > 0) {
  const T = s.sensores.tempC;
  if (T < temp - 1) hw.setResistencia(true);
  else if (T >= temp) hw.setResistencia(false);
} else hw.setResistencia(false);
mantenerNivel(p);
p.t += dt;
if (p.t >= p.min * MIN) { /* ... */ return true; }
```

```js
// js/nucleo/ciclo.js · EJ.VAPOR.tick
hw.setMotor('volteo', 30);
hw.setVapor(s.sensores.tempC < c.tempMaxVaporC);     // no pasa de 75 °C
p.t += dt;
if (p.t >= p.min * MIN) { hw.setVapor(false); return true; }
```

```js
// js/nucleo/programas.js · los programas son datos
{ id: 'rapido', nombre: 'Rápido 30 min', corto: 'Rápido', tipo: 'lavado', maxKg: 3,
  temps: [0, 30, 40], tempDef: 0, rpms: [0, 400, 600, 800], rpmDef: 600,
  lavadoMin: 12, intensidad: 'normal', enjuagues: 1, enjuagueMin: 4, centrifIntermedio: false, centrifFinalMin: 5 },
// ...
{ id: 'autolimpieza', nombre: 'Autolimpieza del tambor', corto: 'Autolimpieza', tipo: 'autolimpieza', maxKg: 0,
  temps: [60], tempDef: 60, rpms: [400], rpmDef: 400, nivelFijo: 'extra', sinEscalar: true,
  lavadoMin: 10, intensidad: 'fuerte', vaporMin: 8, enjuagues: 1, enjuagueMin: 5, centrifIntermedio: false, centrifFinalMin: 2 }
```

**Cómo mostrarlo:** programa Vapor con 3 kg y «Adelantar fase» hasta el paso de vapor; abrir la tapa y el registro dice «Vapor cortado al instante». Rápido: la pantalla estima menos de 30 min. Autolimpieza con ropa: E3; vacía: arranca.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Cómo mantiene la temperatura? | Prende la resistencia si baja 1 °C del objetivo y la apaga al llegar (control de encendido y apagado). |
| ¿Por qué la autolimpieza no arranca con ropa? | Su límite es 0 kg (se toleran 300 g): con más marca E3. |
| ¿Cómo garantiza el Rápido 30 min? | Admite solo 3 kg, lava 12 min y hace un solo enjuague; con 3 kg termina en 30 min o menos. |
| ¿Qué pasa si abro la tapa con vapor? | El vapor se corta en el mismo instante y el ciclo se pausa. |

## 7. Thiago Lovera · Punto de control (EEPROM), corte de luz y tapa

**Parte del TP (almacenamiento permanente):** guarda el estado del ciclo y el peso cada 5 s, en cada cambio de paso y al cortarse la luz (NMI). Al volver la luz retoma (corte de hasta 19:59) o reinicia (desde 20:00). En el simulador, la EEPROM es el `localStorage` del navegador.

**Funciones que explica:** corte de luz y 9 · tapa de cierre suave.

**Cómo funciona:**

1. Al cortarse la luz, la interrupción no enmascarable (**NMI**) guarda el checkpoint antes de apagarse. La RAM se borra.
2. El reloj tiene batería: al volver la luz se sabe cuánto duró el corte.
3. **Hasta 19:59:** continúa en el mismo paso y con el mismo avance. **Desde 20:00:** desagota y reinicia el programa.
4. Cerrar o recargar la página cuenta como un corte.
5. **Tapa:** nunca se traba. Abrirla (IRQ1) pausa al instante; cerrarla continúa, salvo sobrecarga.

**Código:**

```js
// js/seguridad/energia.js · guardar el checkpoint
E.guardar = function (motivo) {
  const cp = {
    // ...
    ciclo: s.ciclo.exportar(),
    sensores: s.sensores.exportar(),
    // ...
  };
  s.eeprom.escribir('checkpoint', cp);
};

/** ISR de la NMI. */
E.isrFalla = function () {
  E.guardar('NMI: falla de energía');
  // ...
};
```

```js
// js/seguridad/energia.js · E.arrancar (al volver la luz)
const cp = s.eeprom.leer('checkpoint');
// ...
if (durCorteMs < c.corteLuzLimiteMs) {          // menos de 20:00
  s.ciclo.restaurar(cp.ciclo);
} else {                                        // 20:00 o más
  s.ciclo.reiniciarDesdeCero(cp.ciclo, repeso);
}
```

```js
// js/seguridad/tapa.js · T.isr (IRQ1)
if (d.abierta) {
  if (ciclo.activo()) {
    ciclo.pausar('tapa');           // también corta el agua
    s.sensores.alAbrirTapa();
  }
} else if (ciclo.activo()) {
  s.sensores.alCerrarTapa();
  ciclo.reanudar('tapa');
}
```

**Cómo mostrarlo:** con un lavado en marcha, «Cortar la luz 19:59», mirar la pestaña Memoria (RAM borrada, checkpoint en la EEPROM) y «Volver a dar luz ahora»: retoma el mismo paso. Con 20:00: desagota y reinicia. Tapa: abrir en pleno lavado y pausa; cerrar y sigue.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Cómo guarda si ya no hay luz? | La NMI se dispara al detectar la baja tensión y guarda el estado antes de apagarse; además T5 guarda cada 5 s. |
| ¿Cómo sabe cuánto duró el corte? | El reloj del sistema tiene batería propia. |
| ¿Por qué 20 minutos? | Es la regla acordada del proyecto: un corte corto se retoma donde quedó; uno largo se trata como lavado interrumpido, se desagota y empieza de nuevo. |
| ¿Y si meten la mano a 800 rpm? | El motor se apaga al instante, pero el tambor frena por inercia en unos 5 s; la tapa no se traba por decisión del proyecto. |

## 8. Miqueas Oliva · Centrifugado, desbalance, fallas y mutex

**Parte del TP (proceso):** desagota y gira hasta 800 rpm; si el acelerómetro detecta desbalance, redistribuye la ropa hasta 3 veces y después limita a 400 rpm (E4).

**Cómo funciona:**

1. Centrifugado en tres fases: rampa (sube 60 rpm por segundo), meseta (el tiempo del programa) y freno.
2. Si la vibración pasa de 50 con más de 100 rpm, el acelerómetro genera la **IRQ3**.
3. La rutina frena, carga 15 L, agita 30 s, desagota y vuelve a intentar (hasta 3 veces). Si no se corrige: 400 rpm y E4 (aviso, no detiene).
4. **Fallas:** la tarea T2 detecta E1 (válvula abierta 90 s sin que suba el nivel) y E2 (bomba 90 s sin que baje). Se arregla y se presiona Inicio.
5. **Mutex de la tina:** el agua no puede entrar y salir a la vez; la válvula espera si la bomba o el centrifugado tienen la tina.

**Código:**

```js
// js/nucleo/ciclo.js · ciclo.isrVibracion (IRQ3)
if (ciclo.intentosBalanceo < c.maxIntentosBalanceo) {
  const n = ++ciclo.intentosBalanceo;
  ciclo.plan.splice(ciclo.indice, 1,
    { tipo: 'FRENADO', /* ... */ }, { tipo: 'LLENADO', litros: 15, /* ... */ },
    { tipo: 'ENJUAGUE', min: 0.5, /* ... */ }, { tipo: 'DESAGOTE', /* ... */ }, repetir);
  entrar();
} else if (ciclo.rpmMaxForzado == null) {
  ciclo.rpmMaxForzado = c.rpmReducidoDesbalance;      // 400 rpm
  s.alarmas.activar('E4', { /* ... */ });
}
```

```js
// js/seguridad/alarmas.js · tarea T2 (E1)
if (hw.valvula) {
  if (sup.llenadoMs === 0) sup.nivelIniLlenado = nivel;
  sup.llenadoMs += dt;
  if (sup.llenadoMs >= c.timeoutLlenadoMs) {
    if (nivel - sup.nivelIniLlenado < 1) A.activar('E1', { texto: 'las válvulas están abiertas y el nivel no sube' });
    sup.llenadoMs = 0;
  }
}
```

```js
// js/nucleo/mutex.js · M.tomar
if (M.clase && M.clase !== clase) {
  // ...
  s.kernel.log('MUTEX', `ESPERA: ${titular} pide la ${nombre} pero la usa ${quienes()} (${M.clase})`);
  return false;
}
M.clase = clase;
M.titulares.add(titular);
```

**Cómo mostrarlo:** «Amontonar la ropa (no se corrige)» y lavar con «Adelantar fase» hasta el centrifugado: 3 intentos y E4 a 400 rpm. «Canilla cerrada» e Inicio: a los 90 s E1; destildar e Inicio, sigue. En el registro se ven las líneas MUTEX (TOMA, ESPERA, LIBERA).

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Por qué no se usa la tina a la vez? | Si entra y sale agua al mismo tiempo, el nivel no se controla; y no se centrifuga con agua entrando. |
| ¿Puede haber interbloqueo? | No: hay un solo recurso, nadie espera teniendo otro y el pedido no bloquea (reintenta en el próximo tick). |
| ¿Por qué E4 no detiene el lavado? | Porque se puede terminar a 400 rpm sin riesgo; solo avisa que centrifugó más lento. |
| ¿Cómo se sale de E1? | Se abre la canilla y se presiona Inicio: reintenta el llenado. |

## 9. Pedro González · Llenado de agua y nivel automático

**Parte del TP (proceso):** abre la válvula hasta el nivel elegido; en automático usa 20 L + 5 L por kg (de 25 a 70 L, función 3). Si en 90 s no sube el nivel, marca E1 (falta de agua).

**Función que explica (3 · ajuste automático del nivel):** con Nivel en AUTO el agua depende de los kg; mientras lava, si la ropa absorbe agua y el nivel baja 3 L, repone.

**Cómo funciona:**

1. Solo carga agua con el tambor quieto (menos de 5 rpm).
2. Abre la válvula (pidiendo la tina al mutex) hasta llegar a los litros del paso.
3. Litros automáticos = 20 + 5 × kg, limitado entre 25 y 70 L. Ejemplos: 1 kg → 25 L, 4 kg → 40 L, 6 kg → 50 L, 10 kg → 70 L.
4. Si se agrega ropa en marcha, recalcula: de 6 a 8 kg el nivel pasa de 50 a 60 L.

**Código:**

```js
// js/sensores/sensores.js · función 3
S.nivelAuto = function (kg) {
  const n = c.nivelAuto;                             // { baseL: 20, porKgL: 5, minL: 25, maxL: 70 }
  return Math.round(u.limitar(n.baseL + n.porKgL * kg, n.minL, n.maxL));
};
```

```js
// js/nucleo/ciclo.js · EJ.LLENADO.tick
if (Math.abs(s.sensores.rpm) > 5) { hw.setValvula(false); return false; }   // espera tambor quieto
if (s.sensores.nivelL >= p.litros) { hw.setValvula(false); return true; }
hw.setValvula(true);
```

```js
// js/nucleo/ciclo.js · mantenerNivel (repone lo que absorbe la ropa)
if (!p.reponiendo && nivel < obj - c.margenReposicionL) { p.reponiendo = true; p.repDesde = nivel; }
if (p.reponiendo) {
  if (nivel >= obj) { hw.setValvula(false); p.reponiendo = false; /* ... */ }
  else hw.setValvula(true);
}
```

**Cómo mostrarlo:** lavar 6 kg con Nivel en AUTO: el registro dice «Función 3 · Nivel automático: 50 L para 6,0 kg» y la pestaña Ciclo muestra el nivel objetivo. Abrir la tapa, agregar un Jean y una Campera (2 kg) y cerrar: el registro dice «Nivel automático recalculado: 60 L para 8,0 kg».

| Pregunta probable | Respuesta corta |
|---|---|
| ¿De dónde sale la fórmula? | Es la regla acordada: una base de 20 L más 5 L por kg, limitada al rango de la máquina (25 a 70 L). Está en `config.js`, así que se cambia en un solo lugar. |
| ¿Cómo sabe cuánta agua hay? | Por el presostato (sensor de nivel), que mide el agua libre en la tina. |
| ¿Por qué repone agua mientras lava? | La ropa absorbe agua al mojarse; si el nivel baja 3 L, vuelve a llenar hasta el objetivo. |
| ¿Qué pasa si no hay agua? | A los 90 s sin que suba el nivel, la tarea T2 marca E1 y pausa. |

## 10. Alma Cáceres · RAM del ciclo y validaciones de la carga

**Parte del TP (almacenamiento temporal):** la RAM mantiene el plan de pasos, el paso actual, la carga medida y las pausas mientras lava. Se borra cuando se corta la luz y se recupera desde el punto de control.

**Validaciones que explica:** la carga se vuelve a pesar al volver la luz, y el programa se cancela si se saca toda la ropa.

**Cómo funciona:**

1. Al cortarse la luz, `perderRAM` borra todo el estado del ciclo: lo único que sobrevive es el checkpoint de la EEPROM.
2. Al guardar el checkpoint también se anota el peso total. Sin energía el agua no se mueve, así que, al volver la luz, lo que cambió el peso es ropa: ropa = ropa al cortarse + (peso ahora − peso guardado).
3. Si agregaron ropa durante el corte y pasa el límite: E3 y no sigue (tampoco reinicia con el exceso adentro, aunque el corte sea de 20:00 o más).
4. Si en un lavado o enjuague se saca toda la ropa: avisa «No hay ropa en el tambor», cancela, desagota y vuelve a reposo. Antes lo confirma midiendo peso − tara − agua libre, porque la ropa mojada se lleva su agua.

**Código:**

```js
// js/nucleo/ciclo.js · sin energía la RAM se borra
ciclo.perderRAM = function () {
  ciclo.estado = 'SIN_ENERGIA';
  ciclo.plan = [];
  ciclo.indice = 0;
  ciclo.paso = null;
  ciclo.pausas = new Set();
  ciclo.sel = null;
  ciclo.programa = null;
  ciclo.ropaKg = 0;
  ciclo.cancelando = false;
};
```

```js
// js/sensores/sensores.js · S.repesarTrasCorte
const cambio = ahora - d.pesoTotalKg;
const antes = d.ropaConocidaKg;
const kg = Math.abs(cambio) < c.cambioMinimoCorteKg ? antes : Math.max(0, antes + cambio);
```

```js
// js/nucleo/ciclo.js · tamborVacioInvalido
if (kg >= 0.1 || !prog || !(prog.tipo === 'lavado' || prog.tipo === 'enjuague') || ciclo.cancelando) return false;
if (!s.sensores.tamborVacio()) return false;
s.control.avisar('No hay ropa en el tambor: programa cancelado');
ciclo.cancelar(true);
```

**Cómo mostrarlo:** lavar 6 kg a velocidad x1, «Cortar la luz 5:00», abrir la tapa, «Cargar 6 kg», cerrar y «Volver a dar luz ahora»: E3 «retire 2,0 kg». Otro caso: con el lavado en marcha abrir la tapa, «Vaciar el tambor» y cerrar: cancela y desagota. En `pruebas.html` se ven las 46 pruebas en verde.

| Pregunta probable | Respuesta corta |
|---|---|
| ¿Qué se pierde con un corte? | Todo lo que está en RAM: plan, paso, carga y pausas. Se recupera del checkpoint de la EEPROM. |
| ¿Qué pasa si agregan ropa con la luz cortada? | Al volver la luz se repesa: si pasa los 10 kg marca E3 y no sigue hasta retirar el exceso. |
| ¿Por qué no sigue lavando vacío? | Si el peso de la ropa queda en cero, cancela y desagota, igual que al arrancar vacío. |
| ¿Cómo saben que funciona? | 46 pruebas automáticas simulan situaciones completas y todas pasan. |

## Preguntas generales (responde quien el grupo elija)

| Pregunta | Respuesta corta |
|---|---|
| ¿Esto es realmente un sistema operativo? | Sí, uno embebido: planifica tareas, atiende interrupciones, protege un recurso con un mutex y guarda su estado en memoria no volátil. |
| ¿Por qué lo hicieron en JavaScript? | Para verlo funcionando en cualquier computadora sin instalar nada; la lógica es la misma que en C para un microcontrolador. |
| ¿Cuáles son los procesos, threads y almacenamientos? | Procesos: pesaje, llenado, lavado y enjuague, centrifugado. Threads: T3 y T4 (y T1, T2, T5). Permanentes: checkpoint y memorias M1–M3. Temporales: RAM del ciclo y muestras del sensor. |
| ¿Qué mejorarían? | Un watchdog, medir los plazos de las tareas, un bloqueo de tapa a altas rpm y probarlo en hardware real. |
| ¿Quién programó? ¿Usaron inteligencia artificial? | Contesten con la verdad y todos lo mismo; acuérdenlo antes del examen. |

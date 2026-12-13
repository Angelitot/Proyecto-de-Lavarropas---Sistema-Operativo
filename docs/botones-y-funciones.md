# Botones y funciones de LAVACRÁN OS, con su código

Guía para explicar el sistema en la defensa. Por cada botón dice qué hace, qué decide el sistema operativo y en qué parte del código está. Los fragmentos son copias del código del repositorio; `// ...` y `/* ... */` marcan lo que se salteó, y algunas líneas están juntadas para que entren.

## Cómo está armado (en una frase por parte)

| Parte | Qué es | Archivos |
|---|---|---|
| Mundo físico | El lavarropas simulado: agua, ropa, motor, tapa, luz. El SO no lo «ve»: solo lee sensores | `js/hardware/planta.js` |
| Núcleo | Reloj de 100 ms (tick), interrupciones (IRQ) y tareas periódicas (T1 a T5) | `js/nucleo/kernel.js`, `js/nucleo/sistema.js` |
| Máquina de estados | Convierte el programa elegido en una lista de pasos y los ejecuta uno por uno | `js/nucleo/programas.js`, `js/nucleo/ciclo.js` |
| Sensores | Peso, nivel, temperatura, vibración; nivel automático y control de sobrecarga | `js/sensores/sensores.js` |
| Seguridad | Tapa, corte de luz y alarmas E1 a E4 | `js/seguridad/` |
| Panel | Las teclas generan la interrupción IRQ2; memoria M1–M3 e inicio diferido | `js/panel/` |
| Memoria permanente | EEPROM emulada con `localStorage`: no se borra al cortarse la luz | `js/nucleo/eeprom.js` |
| Pantalla | Dibujo del lavarropas, Mesa de pruebas y consola del SO | `js/animacion/`, `js/nucleo/consola.js` |

Las tareas del planificador (se ejecutan en cada tick si se cumplió su período):

```js
// js/nucleo/sistema.js
k.crearTarea('T1', 'Sensores', 1, 100, s.sensores.tarea);
k.crearTarea('T2', 'Supervisor de fallas', 2, 1000, s.alarmas.tarea);
k.crearTarea('T3', 'Control del ciclo', 3, 200, s.ciclo.tarea);
k.crearTarea('T4', 'Inicio diferido', 4, 1000, s.diferido.tarea);
k.crearTarea('T5', 'Memoria no volátil', 5, s.config.checkpointCadaMs, s.energia.tarea);
```

## 1. Teclas del panel (función 1: panel de control digital)

Todas las teclas pasan por el mismo camino: la interfaz llama a `presionar`, que genera la **IRQ2**; la rutina de la interrupción busca la acción de esa tecla.

```js
// js/panel/control.js
C.presionar = function (tecla, extra) {
  // ...
  return s.kernel.irq('IRQ2', { tecla, extra, detalle });
};

C.isr = function (d) {
  const accion = ACCIONES[d.tecla];
  if (!accion) return;
  if (!C.encendido && d.tecla !== 'ENCENDIDO') return;   // apagado: solo responde Encendido
  accion(d.extra);
  // ...
};
```

### Encendido

Prende o apaga. No deja apagar con un programa en marcha. Al prender recuerda el último programa usado y avisa si toca la autolimpieza.

```js
// js/panel/control.js · ACCIONES.ENCENDIDO
if (C.encendido) {
  if (s.ciclo.activo()) return C.avisar('Para apagar, primero cancele el programa (mantener Inicio/Pausa)');
  // ...
  C.encendido = false;
} else {
  C.encendido = true;
  C.sel = C.normalizar(s.memoria.ultimo());
  if (s.memoria.necesitaAutolimpieza()) C.avisar('Se recomienda hacer la autolimpieza del tambor');
}
```

### Perilla y nombres de programa

Elige uno de los 9 programas. Solo se puede cambiar con la máquina en reposo. Cada programa es un objeto con sus límites:

```js
// js/nucleo/programas.js
{ id: 'rapido', nombre: 'Rápido 30 min', corto: 'Rápido', tipo: 'lavado', maxKg: 3,
  temps: [0, 30, 40], tempDef: 0, rpms: [0, 400, 600, 800], rpmDef: 600,
  lavadoMin: 12, intensidad: 'normal', enjuagues: 1, enjuagueMin: 4, centrifIntermedio: false, centrifFinalMin: 5 },
```

### Temp.

Pasa a la siguiente temperatura que admite el programa (fría, 30, 40, 60 °C). El agua entra fría y la resistencia la calienta en el paso **Calentamiento**.

```js
// js/panel/control.js · ACCIONES.TEMPERATURA
const t = C.programa().temps;
if (t.length === 1) return C.avisar('Este programa tiene la temperatura fija');
C.sel.temp = t[(t.indexOf(C.sel.temp) + 1) % t.length];
```

### Nivel

Recorre AUTO, 25, 40, 55 y 70 L. En AUTO el nivel lo calcula el sistema según los kg (función 3).

```js
// js/panel/control.js · ACCIONES.NIVEL
if (p.nivelFijo) return C.avisar('Este programa usa siempre el nivel extra');
if (p.tipo === 'centrifugado') return C.avisar('Este programa no carga agua');
C.sel.nivel = ORDEN_NIVEL[(ORDEN_NIVEL.indexOf(C.sel.nivel) + 1) % ORDEN_NIVEL.length];
```

### Centrif.

Cambia las rpm (sin, 400, 600, 800). Es la única tecla que funciona con el programa en marcha: el centrifugado final usa el nuevo valor.

```js
// js/panel/control.js · ACCIONES.CENTRIFUGADO
if (s.ciclo.activo()) {
  const sel = s.ciclo.sel;
  sel.rpm = p.rpms[(p.rpms.indexOf(sel.rpm) + 1) % p.rpms.length];
  // ...
  return;
}
```

### Diferido (función 7: inicio diferido)

Cada toque suma tiempo («inicia en» 30 min, 1 h, … hasta 24 h). Al presionar Inicio queda en estado **PROGRAMADO** y la tarea **T4** revisa cada 1 s si llegó la hora. El reloj tiene batería: si se corta la luz, la cuenta sigue.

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

### M1, M2 y M3 (memoria de programas)

Tocar = cargar el favorito. Mantener 1,5 s = guardar. Se guarda en la EEPROM, así que sobrevive a un corte de luz.

```js
// js/panel/memoria.js
M.favorito = n => e.leer('favorito' + n);
M.guardarFavorito = function (n, sel) {
  e.escribir('favorito' + n, limpia(sel));
  s.kernel.log('PANEL', `Configuración guardada en M${n}`);
};
```

### Inicio / Pausa

Tocar: arranca, pausa o reanuda. Si hay un error (E1, E2) reintenta. Mantener 2 s: cancela (frena, desagota y vuelve a reposo).

```js
// js/panel/control.js · ACCIONES.INICIO
if (ciclo.activo()) {
  if (ciclo.pausas.has('error')) { s.alarmas.reintentar(); return; }
  if (ciclo.pausas.has('usuario')) { ciclo.reanudar('usuario'); return; }
  if (ciclo.pausas.has('sobrecarga')) return C.avisar('Abra la tapa y retire ropa: la carga supera el límite');
  if (ciclo.pausas.has('tapa')) return C.avisar('Cierre la tapa para continuar');
  ciclo.pausar('usuario');
  return;
}
if (C.sel.diferidoMin > 0) { /* ... */ s.diferido.programar(min, C.sel); return; }
ciclo.iniciar(C.sel);
```

Al iniciar, el programa se convierte en un plan de pasos (pesaje, llenado, calentamiento, lavado, desagote, enjuagues, centrifugado):

```js
// js/nucleo/programas.js · L.construirPlan
if (opc.desagotePrevio) P({ tipo: 'DESAGOTE', grupo: 'lavado', previo: true });
if (!opc.sinPesaje) P({ tipo: 'PESAJE', grupo: 'lavado' });
// ...
P({ tipo: 'LLENADO', litros, auto: litros == null, temp: sel.temp, proposito: 'lavado', grupo: 'lavado' });
if (sel.temp > 0) P({ tipo: 'CALENTAMIENTO', temp: sel.temp, grupo: 'lavado' });
```

La tarea **T3** ejecuta el paso actual cada 200 ms y pasa al siguiente cuando termina:

```js
// js/nucleo/ciclo.js
ciclo.tarea = function (dt) {
  if (!ciclo.activo()) return 'espera';
  if (ciclo.pausas.size) { seguro(); return 'espera'; }   // en pausa: todo apagado
  const p = ciclo.paso;
  const ej = EJ[p.tipo];
  if (ej.tick(p, Math.min(dt, 1000))) siguiente();
};
```

## 2. Las funciones del profesor dentro del ciclo

### Función 2 · Sensor automático de carga (pesaje)

El primer paso pesa 20 s con el tambor quieto. Ropa = peso medido − tara (tina y tambor). Sin ropa cancela; si pasa el límite marca E3 y no carga agua.

```js
// js/nucleo/ciclo.js · EJ.PESAJE.tick
if (p.t < 20000) return false;                      // 20 s para que se asiente el peso
const kg = Math.max(0, s.sensores.pesoNetoKg());
if (kg < 0.1 && (prog.tipo === 'lavado' || prog.tipo === 'enjuague')) {
  s.control.avisar('No hay ropa en el tambor');
  ciclo.cancelar(true);
  return false;
}
if (kg > ciclo.limiteKg() + ciclo.toleranciaKg()) {
  p.estado = 'sobrecarga';
  s.sensores.revisarLimite(kg);                      // E3
  return false;
}
```

El peso se filtra: la tarea **T1** guarda las últimas 10 lecturas y las promedia (almacenamiento temporal).

```js
// js/sensores/sensores.js
S.leer = function () {
  S.pesoCrudoKg = s.hw.leerPesoKg();
  S.muestras.push(S.pesoCrudoKg);
  if (S.muestras.length > 10) S.muestras.shift();
  S.pesoKg = promedio(S.muestras);
  // ...
};
```

### Función 3 · Ajuste automático del nivel

Con Nivel en AUTO: 20 L + 5 L por kg, entre 25 y 70 L. Mientras lava, si la ropa absorbe agua y el nivel baja 3 L, repone.

```js
// js/sensores/sensores.js
S.nivelAuto = function (kg) {
  const n = c.nivelAuto;                             // { baseL: 20, porKgL: 5, minL: 25, maxL: 70 }
  return Math.round(u.limitar(n.baseL + n.porKgL * kg, n.minL, n.maxL));
};
```

```js
// js/nucleo/ciclo.js · mantenerNivel
if (!p.reponiendo && nivel < obj - c.margenReposicionL) { p.reponiendo = true; p.repDesde = nivel; }
if (p.reponiendo) {
  if (nivel >= obj) { hw.setValvula(false); p.reponiendo = false; /* ... */ }
  else hw.setValvula(true);
}
```

### Función 4 · Lavado con vapor

El programa Vapor agrega un paso **VAPOR** de 12 min a unos 75 °C. Si se abre la tapa, el vapor se corta en el mismo instante.

```js
// js/nucleo/ciclo.js · EJ.VAPOR.tick
hw.setMotor('volteo', 30);
hw.setVapor(s.sensores.tempC < c.tempMaxVaporC);     // no pasa de 75 °C
p.t += dt;
if (p.t >= p.min * MIN) { hw.setVapor(false); return true; }
```

```js
// js/seguridad/tapa.js · T.isr (al abrir)
if (s.hw.vapor) {
  s.hw.setVapor(false);
  s.kernel.log('SEGURIDAD', 'Función 9 · Vapor cortado al instante: la tapa se abrió');
}
```

### Función 5 · Lavado rápido

Es un programa con tiempos cortos y límite de 3 kg (ver el objeto `rapido` en la perilla). Con 3 kg termina en 30 minutos o menos.

### Función 6 · Autolimpieza del tambor

Límite de ropa 0 kg (se toleran 300 g): con ropa marca E3 y no arranca. Al terminar pone en cero el contador; con 30 lavados el panel recomienda hacerla.

```js
// js/panel/memoria.js
M.sumarLavado = function () { const n = M.lavados() + 1; e.escribir('lavados', n); return n; };
M.reiniciarLavados = () => e.escribir('lavados', 0);
M.necesitaAutolimpieza = () => M.lavados() >= s.config.lavadosParaAutolimpieza;   // 30
```

### Función 8 · Carga excesiva (E3)

Máximo 10 kg (Sintéticos 5 kg, Delicado y Rápido 3 kg). Si se pasa: pausa por sobrecarga y E3 con los kg que sobran. Al bajar del límite se apaga sola.

```js
// js/sensores/sensores.js · S.revisarLimite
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

### Función 9 · Tapa de cierre suave

La tapa nunca se traba. Abrirla genera la **IRQ1**: pausa al instante (motor, válvula, bomba, resistencia y vapor apagados). Cerrarla continúa, salvo que haya sobrecarga.

```js
// js/seguridad/tapa.js · T.isr
if (d.abierta) {
  if (ciclo.activo()) {
    ciclo.pausar('tapa');           // también corta el agua: así se puede medir la ropa agregada
    s.sensores.alAbrirTapa();
  }
} else if (ciclo.activo()) {
  s.sensores.alCerrarTapa();
  ciclo.reanudar('tapa');
}
```

## 3. Mesa de pruebas (el «mundo real»)

### Abrir la tapa / Cerrar la tapa

Mueve la tapa física; el interruptor genera la IRQ1 (función 9). Con la tapa abierta y el lavado en marcha se puede **agregar o sacar ropa**: el peso al abrir queda guardado y todo lo que cambia es ropa, porque el agua está cortada.

```js
// js/sensores/sensores.js · S.alCerrarTapa
const agregado = s.hw.leerPesoKg() - S.tapa.pesoAlAbrirKg;
S.ropaEstimadaKg = Math.max(0, S.ropaEstimadaKg + agregado);
if (S.revisarLimite(S.ropaEstimadaKg)) s.ciclo.cambiarCarga(S.ropaEstimadaKg);
```

Si se pasa del límite: E3 y no sigue hasta sacar el exceso. Si no: recalcula el nivel automático (por ejemplo, de 50 a 60 L al pasar de 6 a 8 kg).

### Prendas, Cargar 3 kg, 6 kg, 9,5 kg

Meten prendas en el tambor (solo con la tapa abierta y el tambor quieto). En el tambor entran 15 kg físicamente; el sistema admite 10 kg.

```js
// js/hardware/planta.js
hw.agregarPrenda = function (p) {
  if (!hw.tapaAbierta) return null;
  if (hw.ropaKg() + p.kg > c.capacidadFisicaKg + 1e-6) return null;   // el tambor está lleno
  // ...
};
```

### Cargar al azar

Elige un peso al azar entre 0,5 kg y lo que todavía entra (puede pasar los 10 kg) y junta prendas hasta llegar justo a ese peso. Sirve para probar la función 8.

```js
// js/animacion/demo.js · L.cargaAleatoria
const objetivo = min + Math.floor(azar() * (espacio - min + 1));   // en décimas de kg
while (resto > 0) {
  const caben = L.PRENDAS.filter(p => Math.round(p.kg * 10) <= resto);
  const p = caben[Math.floor(azar() * caben.length)];
  nombres.push(p.nombre);
  resto -= Math.round(p.kg * 10);
}
```

### Sacar la última prenda / Vaciar el tambor

Sacan ropa con la tapa abierta. Si en un lavado o enjuague se saca **toda** la ropa, al cerrar la tapa el sistema avisa «No hay ropa en el tambor», cancela, desagota y vuelve a reposo. Antes lo confirma midiendo peso − tara − agua libre (la ropa mojada se lleva su agua).

```js
// js/nucleo/ciclo.js · tamborVacioInvalido
if (kg >= 0.1 || !prog || !(prog.tipo === 'lavado' || prog.tipo === 'enjuague') || ciclo.cancelando) return false;
if (!s.sensores.tamborVacio()) return false;
s.control.avisar('No hay ropa en el tambor: programa cancelado');
ciclo.cancelar(true);
```

### Corte de luz: 5:00, 19:59, 20:00, 45:00, «Cortar la luz» y «Volver a dar luz ahora»

Regla: hasta **19:59** continúa en el mismo paso; desde **20:00** desagota y reinicia el programa. Al cortarse, la interrupción no enmascarable (**NMI**) guarda el estado en la EEPROM y la RAM se borra. «Volver a dar luz ahora» adelanta el reloj hasta que vuelve la luz.

```js
// js/seguridad/energia.js · E.cortar
s.kernel.irq('NMI', { /* ... */ });       // la NMI guarda el checkpoint antes de apagarse
s.hw.cortarEnergia();
s.kernel.enEjecucion = false;
s.ciclo.perderRAM();
```

Al volver la luz el SO arranca, lee la EEPROM, **vuelve a pesar la ropa** y decide:

```js
// js/seguridad/energia.js · E.arrancar
const repeso = s.sensores.repesarTrasCorte(cp.sensores);
if (durCorteMs < c.corteLuzLimiteMs) {          // menos de 20:00
  s.ciclo.restaurar(cp.ciclo);
  if (repeso) s.ciclo.verificarCargaTrasCorte(repeso);
} else {                                        // 20:00 o más
  s.ciclo.reiniciarDesdeCero(cp.ciclo, repeso);
}
```

El repesaje compara el peso total con el que se guardó al cortarse: sin energía el agua no se mueve, así que la diferencia es ropa. Si alguien agregó ropa durante el corte y pasa el límite, marca E3 y no sigue (ni reinicia con el exceso adentro); si sacaron toda, cancela.

```js
// js/sensores/sensores.js · S.repesarTrasCorte
const cambio = ahora - d.pesoTotalKg;
const kg = Math.abs(cambio) < c.cambioMinimoCorteKg ? antes : Math.max(0, antes + cambio);
```

La tarea **T5** también guarda un checkpoint cada 5 s y en cada cambio de paso. Cerrar o recargar la página cuenta como un corte.

### Canilla cerrada (E1) y Desagote tapado (E2)

Simulan fallas. La tarea **T2** (supervisor, cada 1 s) mira si el nivel cambia: con la válvula abierta 90 s sin que suba → E1; con la bomba 90 s sin que baje → E2. Después de arreglar, Inicio reintenta.

```js
// js/seguridad/alarmas.js · A.tarea
if (hw.valvula) {
  if (sup.llenadoMs === 0) sup.nivelIniLlenado = nivel;
  sup.llenadoMs += dt;
  if (sup.llenadoMs >= c.timeoutLlenadoMs) {
    if (nivel - sup.nivelIniLlenado < 1) A.activar('E1', { texto: 'las válvulas están abiertas y el nivel no sube' });
    sup.llenadoMs = 0;
  }
}
```

### Amontonar la ropa (se corrige / no se corrige)

Desbalance que se nota al centrifugar. El acelerómetro genera la **IRQ3**: el SO frena, agrega agua, agita y vuelve a intentar (hasta 3 veces). Si no se corrige, centrifuga a 400 rpm y muestra E4.

```js
// js/nucleo/ciclo.js · ciclo.isrVibracion
if (ciclo.intentosBalanceo < c.maxIntentosBalanceo) {
  const n = ++ciclo.intentosBalanceo;
  ciclo.plan.splice(ciclo.indice, 1,
    { tipo: 'FRENADO', /* ... */ }, { tipo: 'LLENADO', litros: 15, /* ... */ },
    { tipo: 'ENJUAGUE', min: 0.5, /* ... */ }, { tipo: 'DESAGOTE', /* ... */ }, repetir);
} else if (ciclo.rpmMaxForzado == null) {
  ciclo.rpmMaxForzado = c.rpmReducidoDesbalance;      // 400 rpm
  s.alarmas.activar('E4', { /* ... */ });
}
```

### Simular 30 lavados / Volver a estado de fábrica

«Simular 30 lavados» pone el contador en 30 para ver el aviso de autolimpieza. «Volver a estado de fábrica» borra la EEPROM (favoritos, contador y programa en curso) y recarga.

```js
// js/animacion/demo.js
$('btn-30-lavados').addEventListener('click', () => { s.memoria.fijarLavados(s.config.lavadosParaAutolimpieza); });
// ...
s.eeprom.borrarTodo();
location.reload();
```

## 4. Botones de la simulación y la consola

- **Velocidad x1, x10, x60:** cuántos ticks de 100 ms se ejecutan por segundo real. Con x60, 1 minuto de lavado dura 1 segundo.
- **Adelantar fase:** ejecuta ticks seguidos hasta que termina el paso actual (o hasta la hora del diferido, o hasta que vuelve la luz).
- **Ver por dentro:** muestra el interior y la lectura de cada sensor.
- **Pestañas Ciclo, Sensores y Memoria:** el plan de pasos con su avance, las lecturas de los sensores y actuadores, y la RAM (se pierde con el corte) contra la EEPROM (sobrevive).
- **Registro del sistema:** cada interrupción, cambio de estado, alerta y decisión del SO.

```js
// js/main.js · reloj de la página
acumulado += dtReal * 1000 * velocidad;
while (acumulado >= tick && n < 5000) { s.kernel.tick(); acumulado -= tick; n++; }
```

## 5. Conceptos de sistemas operativos que se ven en el código

### Tick, interrupciones y tareas

En cada tick (100 ms) el núcleo avanza el mundo físico y ejecuta, de mayor a menor prioridad, las tareas cuyo período se cumplió. Las tareas son cooperativas; las interrupciones se atienden antes, ordenadas por prioridad (la NMI primero). Sin energía la CPU no ejecuta nada.

```js
// js/nucleo/kernel.js · k.tick
k.relojMs += dt;
s.hw.actualizar(dt);                       // el lavarropas físico sigue existiendo
if (!k.enEjecucion) { s.energia.tickSinEnergia(); return; }
for (const t of k.tareas) {
  if (t.ultimaMs === null || k.relojMs - t.ultimaMs >= t.periodoMs) {
    t.ultimaMs = k.relojMs;
    r = t.fn(dtTarea);
  }
}
```

### Exclusión mutua (mutex de la tina)

El agua no puede entrar y salir a la vez. Antes de abrir la válvula o prender la bomba, el driver pide la tina; si la tiene la otra clase, espera (no se bloquea: reintenta en el próximo tick, así que no hay interbloqueo).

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

```js
// js/hardware/planta.js · hw.setValvula
if (abrir) {
  if (!s.tina.tomar('válvulas', 'entrada')) { hw.valvula = false; return; }   // espera
} else s.tina.libera('válvulas');
hw.valvula = !!abrir;
```

### Almacenamiento permanente y temporal

- **Permanente (EEPROM con `localStorage`):** checkpoint del ciclo y el peso, favoritos M1–M3, último programa y contador de lavados.
- **Temporal (RAM):** el plan de pasos, el paso actual, la carga y las pausas (`ciclo.perderRAM()` los borra al cortarse la luz) y las 10 muestras del sensor de peso.

```js
// js/nucleo/eeprom.js
L.crearEEPROM = function (prefijo = 'lavacran.') {
  // ...
  return envolver(
    k => ls.getItem(prefijo + k),
    (k, v) => ls.setItem(prefijo + k, v),
    // ...
  );
};
```

## 6. Pruebas automáticas

`pruebas.html` (o `node tests/correr-en-node.js`) corre 46 pruebas: arman un lavarropas nuevo, simulan una situación completa en tiempo simulado y verifican lo que decide el SO. Por ejemplo:

```js
// tests/pruebas.js
prueba('Corte corto: si agregan 8 kg durante el corte, al volver la luz marca E3 y no sigue', () => {
  const s = cortarLavando(5 * MIN, x => { x.hw.abrirTapa(); agregar(x, 4); agregar(x, 4); x.hw.cerrarTapa(); });
  afirmar(s.alarmas.activas.E3, 'debía marcar E3 al repesar');
  // ...
});
```

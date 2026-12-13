/*
 * LAVACRÁN OS — Pruebas automáticas de las reglas acordadas.
 * Se corren abriendo pruebas.html en el navegador (o con: node tests/correr-en-node.js).
 * Cada prueba arma un lavarropas nuevo, simula la situación y verifica el resultado.
 * El tiempo es simulado: una hora de lavado se prueba en milisegundos.
 */
(function (L) {
  'use strict';

  const { prueba, grupo, afirmar, cerca } = L.pruebas;
  const MIN = 60000;

  // ---------------- ayudas ----------------
  function nuevo() {
    const s = L.crearSistema({ eeprom: L.crearEEPROMMemoria(), relojInicialMs: Date.UTC(2026, 10, 2, 11, 0, 0), estricto: true });
    L.arrancarSistema(s);
    return s;
  }
  const agregar = (s, kg, nombre) => s.hw.agregarPrenda({ nombre: nombre || 'Prenda de prueba', kg, color: '#888' });
  function cargar(s, ...kgs) {
    s.hw.abrirTapa();
    kgs.forEach(kg => agregar(s, kg));
    s.hw.cerrarTapa();
  }
  function hasta(s, cond, maxMs = 4 * 60 * MIN, alPaso) {
    let t = 0;
    while (!cond() && t < maxMs) { s.kernel.tick(); t += 100; if (alPaso) alPaso(); }
    return !!cond();
  }
  const tipo = s => s.ciclo.paso && s.ciclo.paso.tipo;
  const hastaPaso = (s, t, maxMs) => hasta(s, () => tipo(s) === t, maxMs);
  function iniciar(s, programaId, cambios = {}) {
    s.control.presionar('PROGRAMA', programaId);
    Object.assign(s.control.sel, cambios);
    s.control.presionar('INICIO');
  }
  const contarLog = (s, texto) => s.kernel.registro.filter(e => e.mensaje.includes(texto)).length;
  /** Generador "al azar" repetible, para que las pruebas den siempre igual. */
  function generador(semilla) {
    let x = semilla >>> 0;
    return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
  }
  const kgDe = nombres => nombres.reduce((a, n) => a + L.PRENDAS.find(p => p.nombre === n).kg, 0);

  // =====================================================================
  grupo('2 y 3 · Sensor de carga y nivel automático');

  prueba('Detecta 4 kg y fija el nivel automático en 40 L', () => {
    const s = nuevo();
    cargar(s, 2, 2);
    iniciar(s, 'normal');
    afirmar(hastaPaso(s, 'LLENADO', 2 * MIN), 'no pasó del pesaje al llenado');
    cerca(s.ciclo.ropaKg, 4, 0.05, 'kg detectados');
    afirmar(s.ciclo.paso.litros === 40, `litros planificados: ${s.ciclo.paso.litros}`);
  });

  prueba('Nivel automático: 1 kg → 25 L, 6 kg → 50 L, 10 kg → 70 L', () => {
    const s = nuevo();
    afirmar(s.sensores.nivelAuto(1) === 25, 'con 1 kg');
    afirmar(s.sensores.nivelAuto(6) === 50, 'con 6 kg');
    afirmar(s.sensores.nivelAuto(10) === 70, 'con 10 kg');
  });

  prueba('La duración del lavado se adapta: con 2 kg es más corto que con 10 kg', () => {
    const a = nuevo(); cargar(a, 2); iniciar(a, 'normal', { temp: 0 }); hastaPaso(a, 'LAVADO');
    const b = nuevo(); cargar(b, 5, 5); iniciar(b, 'normal', { temp: 0 }); hastaPaso(b, 'LAVADO');
    afirmar(a.ciclo.paso.min < b.ciclo.paso.min, `2 kg: ${a.ciclo.paso.min} min, 10 kg: ${b.ciclo.paso.min} min`);
  });

  prueba('Mientras lava, repone agua cuando la ropa la absorbe', () => {
    const s = nuevo(); cargar(s, 4, 4); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO');
    afirmar(hasta(s, () => contarLog(s, 'Ajuste automático de nivel') > 0, 10 * MIN), 'nunca repuso agua');
  });

  // =====================================================================
  grupo('8 · Kilaje y sobrecarga');

  prueba('Con 10,5 kg no arranca (E3) y sigue solo al retirar 0,5 kg', () => {
    const s = nuevo();
    cargar(s, 6, 4, 0.5);
    iniciar(s, 'normal');
    afirmar(hasta(s, () => s.alarmas.activas.E3, 2 * MIN), 'debía marcar E3');
    afirmar(s.ciclo.estadoVisible() === 'PAUSA' && s.hw.aguaLibreL === 0, 'no debe cargar agua');
    s.hw.abrirTapa(); s.avanzar(1000);
    s.hw.quitarPrenda(); s.avanzar(1500);
    afirmar(!s.alarmas.activas.E3, 'E3 debía apagarse al quitar la ropa');
    s.hw.cerrarTapa();
    afirmar(hastaPaso(s, 'LLENADO', 2 * MIN), 'debía continuar');
    cerca(s.ciclo.ropaKg, 10, 0.06, 'carga final');
  });

  prueba('Límite por programa: Rápido admite hasta 3 kg', () => {
    const s = nuevo(); cargar(s, 2, 1.5); iniciar(s, 'rapido');
    afirmar(hasta(s, () => s.alarmas.activas.E3, 2 * MIN), '3,5 kg en Rápido debía ser sobrecarga');
    afirmar(s.alarmas.activas.E3.limiteKg === 3, 'el límite informado debía ser 3 kg');
    const t = nuevo(); cargar(t, 2, 0.9); iniciar(t, 'rapido');
    afirmar(hastaPaso(t, 'LLENADO', 2 * MIN) && !t.alarmas.activas.E3, '2,9 kg en Rápido debía arrancar');
  });

  prueba('Agregar ropa en marcha sin pasar el límite: continúa y sube el nivel', () => {
    const s = nuevo(); cargar(s, 3, 3); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(30000);
    afirmar(s.ciclo.litrosObjetivo === 50, `nivel con 6 kg: ${s.ciclo.litrosObjetivo}`);
    s.hw.abrirTapa(); s.avanzar(1500);
    agregar(s, 1); agregar(s, 1); s.avanzar(1500);
    s.hw.cerrarTapa();
    cerca(s.ciclo.ropaKg, 8, 0.06, 'carga después de agregar');
    afirmar(s.ciclo.litrosObjetivo === 60, `nivel con 8 kg: ${s.ciclo.litrosObjetivo}`);
    afirmar(!s.alarmas.activas.E3 && s.ciclo.estadoVisible() === 'EN_MARCHA', 'debía seguir lavando');
    afirmar(hasta(s, () => s.hw.aguaLibreL >= 59, 5 * MIN), 'debía reponer agua hasta 60 L');
  });

  prueba('Agregar ropa que supera los 10 kg: se detiene hasta retirar el exceso', () => {
    const s = nuevo(); cargar(s, 5, 4); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(30000);
    s.hw.abrirTapa(); s.avanzar(1000);
    agregar(s, 1); agregar(s, 1); s.avanzar(1500);
    afirmar(s.alarmas.activas.E3, 'debía marcar E3 con la tapa abierta');
    cerca(s.sensores.sobrecarga.excesoKg, 1, 0.08, 'exceso informado');
    s.hw.cerrarTapa(); s.avanzar(5000);
    afirmar(s.ciclo.pausas.has('sobrecarga'), 'con la tapa cerrada y sobrecarga no debía continuar');
    const t0 = s.ciclo.paso.t; s.avanzar(30000);
    afirmar(s.ciclo.paso.t === t0, 'el lavado no debía avanzar');
    s.hw.abrirTapa(); s.avanzar(1000);
    s.hw.quitarPrenda(); s.avanzar(1500);
    afirmar(!s.alarmas.activas.E3, 'al quitar 1 kg debía liberarse');
    s.hw.cerrarTapa();
    afirmar(s.ciclo.estadoVisible() === 'EN_MARCHA', 'debía continuar al cerrar');
    cerca(s.ciclo.ropaKg, 10, 0.08, 'carga final');
  });

  prueba('Cargar al azar: entre 0,5 y 15 kg, el peso justo, y a veces pasa los 10 kg', () => {
    const azar = generador(7);
    let mas = 0, menos = 0, maximo = 0;
    for (let i = 0; i < 400; i++) {
      const c = L.cargaAleatoria(15, azar, 0.5);
      cerca(kgDe(c.nombres), c.kg, 1e-6, 'las prendas debían sumar el peso elegido');
      afirmar(c.kg >= 0.5 && c.kg <= 15, `peso fuera de rango: ${c.kg}`);
      if (c.kg > 10) mas++; else menos++;
      maximo = Math.max(maximo, c.kg);
    }
    afirmar(mas > 50 && menos > 50, `más de 10 kg: ${mas} veces, hasta 10 kg: ${menos} veces`);
    afirmar(maximo >= 14.5, `debía llegar cerca de 15 kg y el máximo fue ${maximo}`);
    afirmar(L.cargaAleatoria(3.2, azar, 0.5).kg <= 3.2, 'con poco espacio no debía pasarse');
    afirmar(L.cargaAleatoria(0.05, azar, 0.5) === null, 'con el tambor lleno no debía cargar nada');
  });

  prueba('En el tambor no entran más de 15 kg', () => {
    const s = nuevo(); s.hw.abrirTapa();
    for (let i = 0; i < 6; i++) agregar(s, 2.5);
    cerca(s.hw.ropaKg(), 15, 1e-6, 'debían entrar 15 kg');
    afirmar(agregar(s, 0.1) === null, 'una prenda más no debía entrar');
    cerca(s.hw.ropaKg(), 15, 1e-6, 'carga final');
  });

  prueba('Carga al azar de más de 10 kg: el pesaje la detecta (E3) y no carga agua', () => {
    const azar = generador(11);
    let c;
    do { c = L.cargaAleatoria(15, azar, 0.5); } while (c.kg <= 10.5);
    const s = nuevo(); s.hw.abrirTapa();
    c.nombres.forEach(n => s.hw.agregarPrenda(L.PRENDAS.find(p => p.nombre === n)));
    s.hw.cerrarTapa();
    cerca(s.hw.ropaKg(), c.kg, 1e-6, 'debían entrar todas las prendas');
    iniciar(s, 'normal');
    afirmar(hasta(s, () => s.alarmas.activas.E3, 2 * MIN), `con ${c.kg} kg debía marcar E3`);
    afirmar(s.hw.aguaLibreL === 0, 'no debía cargar agua');
    cerca(s.sensores.sobrecarga.excesoKg, c.kg - 10, 0.06, 'exceso informado');
  });


  prueba('Balanza: con la tapa abierta el SO informa tambor + agua + ropa y el margen al límite', () => {
    const s = nuevo(); cargar(s, 4, 3); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO');
    s.hw.abrirTapa(); s.avanzar(1500);
    const b = s.sensores.balanza();
    cerca(b.ropaKg, 7, 0.1, 'ropa');
    cerca(b.pesoKg, b.taraKg + b.aguaKg + b.ropaKg, 0.01, 'la cuenta debe cerrar');
    afirmar(b.aguaKg > 20, `agua en la tina: ${b.aguaKg}`);
    cerca(b.margenKg, 3, 0.1, 'faltan 3 kg para 10');
    afirmar(contarLog(s, 'Balanza (tapa abierta)') === 1, 'debía registrar la cuenta al abrir');
    agregar(s, 4); s.avanzar(1500);
    const c2 = s.sensores.balanza();
    cerca(c2.ropaKg, 11, 0.15, 'ropa con lo agregado');
    afirmar(c2.margenKg < 0 && s.alarmas.activas.E3, 'debía sobrar 1 kg y marcar E3');
    afirmar(s.alarmas.activas.E3.titulo.startsWith('Función 8'), 'E3 debía llamarse Función 8');
  });

  // =====================================================================
  grupo('9 · Tapa de cierre suave (nunca se traba)');

  prueba('Abrir durante el lavado pausa al instante y al cerrar continúa', () => {
    const s = nuevo(); cargar(s, 5); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(MIN);
    const t0 = s.ciclo.paso.t;
    s.hw.abrirTapa();
    afirmar(s.ciclo.estadoVisible() === 'PAUSA', 'debía pausar');
    afirmar(s.hw.valvulaFria + s.hw.valvulaCaliente === 0 && s.hw.motor.modo === 'apagado', 'válvulas y motor debían cortarse');
    s.avanzar(2 * MIN);
    afirmar(s.ciclo.paso.t === t0 && Math.abs(s.hw.rpm) < 1, 'en pausa no avanza y el impulsor queda quieto');
    s.hw.cerrarTapa();
    afirmar(s.ciclo.estadoVisible() === 'EN_MARCHA', 'debía continuar');
    s.avanzar(10000);
    afirmar(s.ciclo.paso.t > t0, 'el lavado debía seguir contando');
  });

  prueba('En pleno centrifugado la tapa se puede abrir: el tambor frena y pausa', () => {
    const s = nuevo(); cargar(s, 3); iniciar(s, 'centrifugado');
    afirmar(hasta(s, () => tipo(s) === 'CENTRIFUGADO' && s.ciclo.paso.fase === 'meseta', 10 * MIN), 'no llegó a 800 rpm');
    s.hw.abrirTapa();
    afirmar(s.hw.tapaAbierta && s.ciclo.estadoVisible() === 'PAUSA', 'la tapa debía abrirse y pausar');
    s.avanzar(6000);
    afirmar(Math.abs(s.hw.rpm) < 1, 'el tambor debía frenar');
    s.hw.cerrarTapa(); s.avanzar(3000);
    afirmar(s.hw.rpm > 50, 'debía volver a acelerar');
  });

  prueba('Pausa del usuario + tapa: al cerrar sigue en pausa hasta presionar Inicio', () => {
    const s = nuevo(); cargar(s, 3); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.pausas.has('usuario'), 'Inicio/Pausa debía pausar');
    s.hw.abrirTapa(); s.hw.cerrarTapa();
    afirmar(s.ciclo.estadoVisible() === 'PAUSA', 'debía seguir pausado por el usuario');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.estadoVisible() === 'EN_MARCHA', 'Inicio debía reanudar');
  });

  // =====================================================================
  grupo('Corte de luz (hasta 19:59 continúa, desde 20:00 reinicia)');

  prueba('Corte de 19:59: continúa en el mismo paso y con el mismo avance', () => {
    const s = nuevo(); cargar(s, 5); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(5 * MIN);
    const indice = s.ciclo.indice, t0 = s.ciclo.paso.t;
    s.energia.cortar(19 * MIN + 59 * 1000);
    afirmar(s.ciclo.estado === 'SIN_ENERGIA' && !s.kernel.enEjecucion, 'debía apagarse');
    s.energia.restaurarYa();
    afirmar(s.ciclo.estado === 'EN_MARCHA' && s.ciclo.indice === indice, 'debía retomar el mismo paso');
    cerca(s.ciclo.paso.t, t0, 1000, 'avance del lavado');
    afirmar(s.energia.ultimoArranque.decision === 'continúa donde quedó', s.energia.ultimoArranque.decision);
  });

  prueba('Corte de 20:00: desagota y reinicia el programa desde cero', () => {
    const s = nuevo(); cargar(s, 5); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(5 * MIN);
    s.energia.cortar(20 * MIN);
    s.energia.restaurarYa();
    afirmar(s.energia.ultimoArranque.decision === 'desagota y reinicia el programa', s.energia.ultimoArranque.decision);
    afirmar(tipo(s) === 'DESAGOTE' && s.ciclo.paso.previo, 'el primer paso debía ser desagotar');
    afirmar(hastaPaso(s, 'LLENADO', 10 * MIN), 'después debía volver a cargar agua');
    afirmar(s.ciclo.desagotesHechos === 1 && s.ciclo.plan.some(p => p.tipo === 'LAVADO' && !p.iniciado), 'el lavado debía empezar de nuevo');
    cerca(s.ciclo.ropaKg, 5, 0.05, 'conserva la carga medida');
  });

  prueba('Corte durante el pesaje: con 5 min repite el pesaje; con 20:00 desagota y pesa de nuevo', () => {
    [5 * MIN, 20 * MIN].forEach(dur => {
      const s = nuevo(); cargar(s, 4); iniciar(s, 'normal', { temp: 0 });
      s.avanzar(8000);
      afirmar(tipo(s) === 'PESAJE' && s.ciclo.paso.estado === 'midiendo', 'debía estar pesando');
      s.energia.cortar(dur);
      s.energia.restaurarYa();
      afirmar(hastaPaso(s, 'LLENADO', 5 * MIN), `corte de ${dur / MIN} min: no llegó a cargar agua`);
      cerca(s.ciclo.ropaKg, 4, 0.1, `corte de ${dur / MIN} min: ropa medida`);
    });
  });

  prueba('Corte durante el inicio diferido: la cuenta regresiva sigue con la batería', () => {
    const s = nuevo(); cargar(s, 3);
    s.control.presionar('PROGRAMA', 'normal');
    s.control.presionar('DIFERIDO'); s.control.presionar('DIFERIDO');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.estado === 'PROGRAMADO', 'debía quedar programado');
    s.avanzar(10 * MIN);
    s.energia.cortar(15 * MIN); s.energia.restaurarYa();
    afirmar(s.ciclo.estado === 'PROGRAMADO', 'debía seguir programado');
    cerca(s.diferido.restanteMs(), 35 * MIN, 2000, 'tiempo restante');
  });

  prueba('Corte durante el inicio diferido: si la hora pasó durante el corte, arranca al volver la luz', () => {
    const s = nuevo(); cargar(s, 3);
    s.control.presionar('PROGRAMA', 'normal');
    s.control.presionar('DIFERIDO');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.estado === 'PROGRAMADO', 'debía quedar programado');
    s.avanzar(10 * MIN);
    s.energia.cortar(25 * MIN); s.energia.restaurarYa();
    afirmar(s.ciclo.estado === 'EN_MARCHA', 'la hora pasó durante el corte: debía arrancar');
  });

  prueba('Cerrar la página es como un corte: al volver en 5 min continúa', () => {
    const s = nuevo(); cargar(s, 4); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(2 * MIN);
    s.energia.guardar('prueba');
    const cp = s.eeprom.leer('checkpoint'); cp.realMs = Date.now() - 5 * MIN; s.eeprom.escribir('checkpoint', cp);
    const s2 = L.crearSistema({ eeprom: s.eeprom, estricto: true });
    afirmar(L.arrancarSistema(s2) === 'continúa donde quedó', 'debía continuar');
    afirmar(tipo(s2) === 'LAVADO' && s2.hw.prendas.length === 1, 'debía retomar el lavado con la misma ropa');
    cp.realMs = Date.now() - 25 * MIN; s.eeprom.escribir('checkpoint', cp);
    const s3 = L.crearSistema({ eeprom: s.eeprom, estricto: true });
    afirmar(L.arrancarSistema(s3) === 'desagota y reinicia el programa', 'a los 25 min debía reiniciar');
  });

  // =====================================================================
  grupo('Validación de la carga después de un corte y con el tambor vacío');

  /** Lava 6 kg y corta la luz a mitad del lavado; durante el corte se ejecuta "mientras". */
  function cortarLavando(dur, mientras, kgs = [3, 3]) {
    const s = nuevo(); cargar(s, ...kgs); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(MIN);
    s.energia.cortar(dur);
    if (mientras) mientras(s);
    s.energia.restaurarYa();
    return s;
  }

  prueba('Corte corto: si agregan 8 kg durante el corte, al volver la luz marca E3 y no sigue', () => {
    const s = cortarLavando(5 * MIN, x => { x.hw.abrirTapa(); agregar(x, 4); agregar(x, 4); x.hw.cerrarTapa(); });
    afirmar(s.alarmas.activas.E3, 'debía marcar E3 al repesar');
    cerca(s.sensores.sobrecarga.excesoKg, 4, 0.15, 'exceso informado');
    const t0 = s.ciclo.paso.t; s.avanzar(2 * MIN);
    afirmar(s.ciclo.estadoVisible() === 'PAUSA' && s.ciclo.paso.t === t0, 'no debía seguir lavando');
    s.hw.abrirTapa(); s.avanzar(1000);
    s.hw.quitarPrenda(); s.avanzar(1500);
    afirmar(!s.alarmas.activas.E3, 'al sacar 4 kg debía apagarse E3');
    s.hw.cerrarTapa(); s.avanzar(5000);
    afirmar(s.ciclo.estadoVisible() === 'EN_MARCHA', 'debía continuar');
    cerca(s.ciclo.ropaKg, 10, 0.15, 'carga final');
  });

  prueba('Corte de 25 min con ropa agregada: no reinicia el lavado con el exceso adentro', () => {
    const s = cortarLavando(25 * MIN, x => { x.hw.abrirTapa(); agregar(x, 4); agregar(x, 4); x.hw.cerrarTapa(); });
    afirmar(s.energia.ultimoArranque.decision === 'desagota y reinicia el programa', s.energia.ultimoArranque.decision);
    afirmar(s.alarmas.activas.E3, 'debía marcar E3');
    s.avanzar(5 * MIN);
    afirmar(!s.ciclo.plan.some(p => p.tipo === 'LLENADO' && p.iniciado), 'no debía volver a cargar agua');
    s.hw.abrirTapa(); s.avanzar(1000); s.hw.quitarPrenda(); s.avanzar(1500); s.hw.cerrarTapa();
    afirmar(hastaPaso(s, 'LLENADO', 10 * MIN), 'al retirar el exceso debía reiniciar');
    cerca(s.ciclo.ropaKg, 10, 0.15, 'carga con la que reinicia');
  });

  prueba('Sobrecarga (E3) seguida de un corte de 25 min: sigue detenido hasta retirar el exceso', () => {
    const s = nuevo(); cargar(s, 5, 4); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(30000);
    s.hw.abrirTapa(); s.avanzar(1000); agregar(s, 1); agregar(s, 1); s.avanzar(1500); s.hw.cerrarTapa();
    afirmar(s.alarmas.activas.E3, 'debía estar en E3 antes del corte');
    s.energia.cortar(25 * MIN); s.energia.restaurarYa();
    afirmar(s.alarmas.activas.E3 && s.ciclo.estadoVisible() === 'PAUSA', 'después del corte debía seguir en E3');
    cerca(s.sensores.sobrecarga.estimadaKg, 11, 0.15, 'carga informada');
    s.avanzar(5 * MIN);
    afirmar(!s.ciclo.plan.some(p => p.tipo === 'LLENADO' && p.iniciado), 'no debía reiniciar el lavado');
  });

  prueba('Si sacan ropa mojada y queda poca, no cancela: confirma con el sensor que el tambor no está vacío', () => {
    const s = nuevo(); cargar(s, 3, 3); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(5 * MIN);
    s.hw.abrirTapa(); s.avanzar(1000); s.hw.quitarPrenda(); s.avanzar(1500); s.hw.cerrarTapa(); s.avanzar(5000);
    afirmar(s.hw.ropaKg() === 3 && !s.ciclo.cancelando && s.ciclo.estadoVisible() === 'EN_MARCHA', 'con 3 kg adentro debía seguir lavando');
  });

  prueba('Corte corto sin tocar la ropa: el repesaje no cambia nada', () => {
    const s = cortarLavando(5 * MIN);
    afirmar(!s.alarmas.activas.E3 && s.ciclo.estadoVisible() === 'EN_MARCHA', 'debía seguir lavando');
    cerca(s.ciclo.ropaKg, 6, 0.01, 'la carga no debía cambiar');
  });

  prueba('Si sacan toda la ropa a mitad del lavado, cancela, desagota y vuelve a reposo', () => {
    const s = nuevo(); cargar(s, 3, 3); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO'); s.avanzar(MIN);
    s.hw.abrirTapa(); s.avanzar(1000); s.hw.vaciarTambor(); s.avanzar(1500); s.hw.cerrarTapa();
    afirmar(s.ciclo.cancelando && tipo(s) !== 'LAVADO', 'no debía seguir lavando vacío');
    afirmar(hasta(s, () => s.ciclo.estado === 'REPOSO', 5 * MIN), 'debía volver a reposo');
    afirmar(s.hw.aguaLibreL < 0.5 && s.ciclo.resultado === 'cancelado', 'debía desagotar y quedar cancelado');
  });

  prueba('Si vacían el tambor durante un corte, al volver la luz cancela y desagota', () => {
    [5 * MIN, 25 * MIN].forEach(dur => {
      const s = cortarLavando(dur, x => { x.hw.abrirTapa(); x.hw.vaciarTambor(); x.hw.cerrarTapa(); });
      afirmar(hasta(s, () => s.ciclo.estado === 'REPOSO', 5 * MIN), `corte de ${dur / MIN} min: debía cancelar y volver a reposo`);
      afirmar(s.ciclo.resultado === 'cancelado' && s.hw.aguaLibreL < 0.5, `corte de ${dur / MIN} min: debía desagotar`);
    });
  });

  // =====================================================================
  grupo('7 · Inicio diferido y memoria de programas');

  prueba('Inicio diferido de 30 min: arranca justo a la hora programada', () => {
    const s = nuevo(); cargar(s, 3);
    s.control.presionar('PROGRAMA', 'sinteticos');
    s.control.presionar('DIFERIDO');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.estado === 'PROGRAMADO', 'debía quedar programado');
    s.avanzar(29 * MIN + 50 * 1000);
    afirmar(s.ciclo.estado === 'PROGRAMADO', 'no debía arrancar antes');
    s.avanzar(15 * 1000);
    afirmar(s.ciclo.estado === 'EN_MARCHA' && s.ciclo.programa.id === 'sinteticos', 'debía arrancar Sintéticos');
  });

  prueba('Memoria: guarda en M1, lo recupera y recuerda el último usado', () => {
    const s = nuevo();
    s.control.presionar('PROGRAMA', 'delicado');
    s.control.presionar('TEMPERATURA');
    s.control.presionar('MEMORIA', { n: 1, guardar: true });
    s.control.presionar('PROGRAMA', 'pesado');
    s.control.presionar('MEMORIA', { n: 1 });
    afirmar(s.control.sel.programaId === 'delicado' && s.control.sel.temp === 30, 'M1 debía traer Delicado a 30 °C');
    cargar(s, 2); s.control.presionar('INICIO'); s.avanzar(1000);
    const otro = L.crearSistema({ eeprom: s.eeprom });
    afirmar(otro.control.sel.programaId === 'delicado', 'al encender debía recordar el último usado');
  });

  prueba('El centrifugado se puede cambiar en marcha y el final usa la nueva velocidad', () => {
    const s = nuevo(); cargar(s, 3); iniciar(s, 'normal', { temp: 0, rpm: 800 });
    hastaPaso(s, 'LAVADO');
    s.control.presionar('CENTRIFUGADO'); s.control.presionar('CENTRIFUGADO');   // 800 -> sin -> 400
    afirmar(s.ciclo.sel.rpm === 400, `quedó en ${s.ciclo.sel.rpm}`);
    afirmar(hasta(s, () => tipo(s) === 'CENTRIFUGADO' && s.ciclo.paso.final && s.ciclo.paso.fase === 'meseta', 3 * 60 * MIN), 'no llegó al centrifugado final');
    cerca(s.hw.rpm, 400, 6, 'velocidad final');
  });

  // =====================================================================
  grupo('4, 5 y 6 · Vapor, lavado rápido y autolimpieza');

  prueba('Lavado rápido: con 3 kg termina en 30 minutos o menos', () => {
    const s = nuevo(); cargar(s, 3); iniciar(s, 'rapido');
    const t0 = s.kernel.relojMs;
    afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 60 * MIN), 'no terminó');
    const dur = (s.kernel.relojMs - t0) / MIN;
    afirmar(dur <= 30, `duró ${dur.toFixed(1)} min`);
  });

  prueba('Vapor: al abrir la tapa el generador se apaga en el mismo instante', () => {
    const s = nuevo(); cargar(s, 4); iniciar(s, 'vapor');
    afirmar(hasta(s, () => tipo(s) === 'VAPOR' && s.hw.vapor, 3 * 60 * MIN), 'no llegó a la fase de vapor');
    s.hw.abrirTapa();
    afirmar(!s.hw.vapor, 'el vapor debía cortarse al instante');
    s.avanzar(5000);
    afirmar(!s.hw.vapor, 'no debía volver con la tapa abierta');
    s.hw.cerrarTapa(); s.avanzar(1000);
    afirmar(s.hw.vapor || s.sensores.tempC >= 74, 'al cerrar debía seguir el vapor');
  });

  prueba('Autolimpieza: con ropa no arranca; vacía sí, y reinicia el contador de 30 lavados', () => {
    const s = nuevo();
    s.memoria.fijarLavados(30);
    afirmar(s.memoria.necesitaAutolimpieza(), 'a los 30 lavados debía recomendarla');
    cargar(s, 1); iniciar(s, 'autolimpieza');
    afirmar(hasta(s, () => s.alarmas.activas.E3, 2 * MIN), 'con ropa debía avisar');
    s.hw.abrirTapa(); s.avanzar(500); s.hw.vaciarTambor(); s.avanzar(1500);
    afirmar(!s.alarmas.activas.E3, 'vacía debía liberarse');
    s.hw.cerrarTapa();
    afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 3 * 60 * MIN), 'no terminó');
    afirmar(s.memoria.lavados() === 0, 'el contador debía volver a 0');
  });

  // =====================================================================
  grupo('Desbalance y errores');

  prueba('Desbalance que se corrige: redistribuye y centrifuga a 800 rpm', () => {
    const s = nuevo(); cargar(s, 5); iniciar(s, 'centrifugado');
    s.hw.provocarDesbalance(true);
    let e4 = false, maxRpm = 0;
    s.kernel.on('alarma', a => { if (a.codigo === 'E4' && a.activa) e4 = true; });
    afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 60 * MIN, () => { maxRpm = Math.max(maxRpm, s.hw.rpm); }), 'no terminó');
    const intentos = contarLog(s, 'Desbalance: se redistribuye');
    afirmar(intentos >= 1 && intentos <= 3, `intentos: ${intentos}`);
    afirmar(!e4 && maxRpm > 795, `E4: ${e4}, rpm máx: ${Math.round(maxRpm)}`);
  });

  prueba('Desbalance que no se corrige: 3 intentos y centrifuga a 400 rpm (E4)', () => {
    const s = nuevo(); cargar(s, 5); iniciar(s, 'centrifugado');
    s.hw.provocarDesbalance(false);
    let e4 = false;
    s.kernel.on('alarma', a => { if (a.codigo === 'E4' && a.activa) e4 = true; });
    afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 60 * MIN), 'no terminó');
    afirmar(contarLog(s, 'Desbalance: se redistribuye') === 3, 'debían ser 3 intentos');
    afirmar(e4 && s.ciclo.rpmMaxForzado === 400, 'debía limitar a 400 rpm con E4');
  });

  prueba('Falta de agua: E1 y, al abrir la canilla y presionar Inicio, sigue', () => {
    const s = nuevo(); s.hw.canillaAbierta = false;
    cargar(s, 3); iniciar(s, 'normal', { temp: 0 });
    afirmar(hasta(s, () => s.alarmas.activas.E1, 5 * MIN), 'debía marcar E1');
    afirmar(s.ciclo.pausas.has('error'), 'debía detenerse');
    s.hw.canillaAbierta = true;
    s.control.presionar('INICIO');
    afirmar(!s.alarmas.activas.E1 && hastaPaso(s, 'LAVADO', 10 * MIN), 'debía seguir hasta lavar');
  });

  prueba('Desagote tapado: E2 y, al destaparlo y presionar Inicio, sigue', () => {
    const s = nuevo(); cargar(s, 3); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO');
    s.hw.desagoteTapado = true;
    afirmar(hasta(s, () => s.alarmas.activas.E2, 60 * MIN), 'debía marcar E2');
    s.hw.desagoteTapado = false;
    s.control.presionar('INICIO');
    afirmar(hasta(s, () => tipo(s) === 'LLENADO' && s.ciclo.paso.proposito === 'enjuague', 10 * MIN), 'debía terminar de desagotar y enjuagar');
  });

  // =====================================================================
  grupo('1 · Panel, temperatura y ciclo completo');

  prueba('60 °C sin agua caliente conectada: calienta con la resistencia', () => {
    const s = nuevo(); s.hw.aguaCalienteConectada = false;
    cargar(s, 4); iniciar(s, 'normal', { temp: 60 });
    afirmar(hastaPaso(s, 'CALENTAMIENTO', 10 * MIN) && s.sensores.tempC < 30, 'el agua debía entrar fría');
    afirmar(hastaPaso(s, 'LAVADO', 3 * 60 * MIN), 'no terminó de calentar');
    afirmar(s.sensores.tempC >= 59.5, `temperatura: ${s.sensores.tempC.toFixed(1)}`);
  });

  prueba('Con agua caliente conectada, 40 °C llega casi sin usar la resistencia', () => {
    const s = nuevo(); cargar(s, 4); iniciar(s, 'normal', { temp: 40 });
    afirmar(hastaPaso(s, 'CALENTAMIENTO', 10 * MIN), 'no llegó');
    const t0 = s.kernel.relojMs;
    hastaPaso(s, 'LAVADO', 60 * MIN);
    afirmar((s.kernel.relojMs - t0) < 10 * MIN, `calentó durante ${((s.kernel.relojMs - t0) / MIN).toFixed(1)} min`);
  });

  prueba('Inicio/Pausa pausa y reanuda; mantenerlo cancela y desagota', () => {
    const s = nuevo(); cargar(s, 4); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LAVADO');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.estadoVisible() === 'PAUSA', 'debía pausar');
    s.control.presionar('INICIO');
    afirmar(s.ciclo.estadoVisible() === 'EN_MARCHA', 'debía reanudar');
    s.control.presionar('CANCELAR');
    afirmar(hasta(s, () => s.ciclo.estado === 'REPOSO', 10 * MIN), 'debía volver a reposo');
    afirmar(s.hw.aguaLibreL < 0.5 && s.ciclo.resultado === 'cancelado', 'debía desagotar');
  });

  prueba('Programa Normal completo: termina, sin agua, ropa centrifugada y cuenta un lavado', () => {
    const s = nuevo(); cargar(s, 3, 3); iniciar(s, 'normal');
    const t0 = s.kernel.relojMs;
    let estimado = null;
    afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 3 * 60 * MIN, () => {
      if (estimado === null && tipo(s) === 'LLENADO') estimado = s.ciclo.restanteMs();
    }), 'no terminó');
    const dur = s.kernel.relojMs - t0;
    afirmar(dur > 45 * MIN && dur < 90 * MIN, `duró ${(dur / MIN).toFixed(1)} min`);
    afirmar(Math.abs(estimado - dur) < 12 * MIN, `estimado ${(estimado / MIN).toFixed(0)} min vs real ${(dur / MIN).toFixed(0)} min`);
    afirmar(s.hw.aguaLibreL < 0.5, 'quedó agua');
    afirmar(s.hw.aguaAbsorbidaL() < 6 * 0.75, `la ropa quedó con ${s.hw.aguaAbsorbidaL().toFixed(1)} L`);
    afirmar(s.memoria.lavados() === 1, 'debía contar 1 lavado');
  });

  prueba('Apagado: no se puede apagar con un programa en marcha', () => {
    const s = nuevo(); cargar(s, 2); iniciar(s, 'normal');
    s.avanzar(5000);
    s.control.presionar('ENCENDIDO');
    afirmar(s.control.encendido && s.ciclo.activo(), 'debía seguir encendido');
  });



  // =====================================================================
  grupo('Exclusión mutua de la tina (mutex del núcleo)');

  prueba('Mutex: la bomba no deja abrir las válvulas hasta que la libera (ESPERA, TOMA, LIBERA)', () => {
    const s = nuevo();
    s.hw.setBomba(true);
    s.hw.setValvulas(1, 0);
    afirmar(s.hw.bomba && s.hw.valvulaFria === 0, 'las válvulas no debían abrir con la bomba encendida');
    afirmar(contarLog(s, 'ESPERA: válvulas') === 1, 'debía registrar la espera una sola vez');
    s.hw.setValvulas(1, 0);
    afirmar(contarLog(s, 'ESPERA: válvulas') === 1, 'no debe repetir el aviso en cada tick');
    s.hw.setBomba(false);
    s.hw.setValvulas(1, 0);
    afirmar(s.hw.valvulaFria === 1 && s.tina.clase === 'entrada', 'al liberarse la tina, las válvulas debían abrir');
    s.hw.setMotor('girar', 800);
    afirmar(s.hw.motor.modo === 'apagado', 'el motor no debe centrifugar mientras entra agua');
    s.hw.setValvulas(0, 0);
    s.hw.setMotor('girar', 800); s.hw.setBomba(true);
    afirmar(s.hw.motor.modo === 'girar' && s.hw.bomba, 'bomba y centrifugado comparten la tina (misma clase)');
    afirmar(contarLog(s, 'TOMA:') >= 4 && contarLog(s, 'LIBERA:') >= 2, 'toma/libera deben quedar en el registro');
  });

  prueba('Mutex: en un ciclo completo (con desbalance) nunca hay válvulas con bomba o centrifugado', () => {
    ['normal', 'vapor'].forEach(id => {
      const s = nuevo(); cargar(s, 5);
      if (id === 'vapor') s.hw.provocarDesbalance(true);
      iniciar(s, id, { temp: 0 });
      let juntos = 0;
      afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 4 * 60 * MIN, () => {
        if (s.hw.valvulaFria + s.hw.valvulaCaliente > 0 && (s.hw.bomba || s.hw.motor.modo === 'girar')) juntos++;
      }), `${id}: no terminó`);
      afirmar(juntos === 0 && s.tina.violaciones === 0, `${id}: coincidieron ${juntos} veces (violaciones: ${s.tina.violaciones})`);
      afirmar(s.tina.tomas > 10, `${id}: el mutex casi no se usó (${s.tina.tomas} tomas)`);
    });
  });

  prueba('Mutex: el corte de luz libera la tina y al volver todo funciona', () => {
    const s = nuevo(); cargar(s, 4); iniciar(s, 'normal', { temp: 0 });
    hastaPaso(s, 'LLENADO', 2 * MIN); s.avanzar(5000);
    afirmar(s.tina.clase === 'entrada', 'llenando debía tener la tina');
    s.energia.cortar(5 * MIN);
    afirmar(s.tina.clase === null, 'sin energía la tina debía quedar libre');
    s.energia.restaurarYa();
    afirmar(hasta(s, () => s.ciclo.estado === 'FIN', 4 * 60 * MIN), 'debía terminar el programa');
    afirmar(s.tina.violaciones === 0, 'hubo violaciones del mutex');
  });
  // =====================================================================
  grupo('Planificador y línea de tiempo de la CPU');

  prueba('La traza de la CPU registra cada tarea según su período y las interrupciones', () => {
    const s = nuevo();
    s.avanzar(3000);
    const ult = s.kernel.ticks;
    const cuenta = id => s.kernel.traza.filter(m => m.id === id && m.tick > ult - 30).length;
    afirmar(cuenta('T1') === 30, `T1 (100 ms) corrió ${cuenta('T1')} veces en 3 s`);
    afirmar(cuenta('T3') === 15, `T3 (200 ms) corrió ${cuenta('T3')} veces en 3 s`);
    afirmar(cuenta('T2') === 3 && cuenta('T4') === 3, `T2: ${cuenta('T2')}, T4: ${cuenta('T4')} (cada 1 s)`);
    afirmar(cuenta('IRQ0') === 30, 'el temporizador interrumpe en cada tick');
    s.hw.abrirTapa();
    afirmar(s.kernel.traza.some(m => m.id === 'IRQ1' && m.tipo === 'irq'), 'abrir la tapa debía quedar anotado como IRQ1');
    afirmar(s.kernel.traza.length <= 60 * 8, 'la traza no debe crecer sin límite');
  });
  // =====================================================================
  grupo('Modo presentación (cada botón prepara su situación)');

  prueba('Todos los botones del modo presentación dejan la situación esperada', () => {
    const s = nuevo();
    const E = L.crearEscenarios(s);
    const ids = E.lista.map(e => e.id);
    afirmar(ids.length >= 20, `faltan botones: ${ids.length}`);
    const chequeo = {
      f1: () => s.control.sel.programaId === 'sinteticos',
      f2: () => s.ciclo.ropaKg > 4.4 && s.ciclo.ropaKg < 4.6,
      f3: () => s.ciclo.litrosObjetivo === 50,
      f4: () => s.ciclo.paso.tipo === 'VAPOR',
      f5: () => s.ciclo.programa.id === 'rapido' && s.ciclo.paso.tipo === 'LAVADO',
      f6: () => s.ciclo.programa.id === 'autolimpieza' && s.ciclo.paso.tipo === 'LAVADO',
      f7: () => s.ciclo.estado === 'PROGRAMADO',
      f8: () => !!s.alarmas.activas.E3,
      f9: () => s.ciclo.pausas.has('tapa') && s.hw.tapaAbierta,
      memoria: () => s.control.sel.programaId === 'rapido' && s.control.sel.rpm === 400,
      temperatura: () => s.ciclo.sel.temp === 60 && s.ciclo.paso.tipo === 'CALENTAMIENTO',
      rpm: () => s.ciclo.sel.rpm !== 800,
      agregar: () => s.sensores.balanza().ropaKg > 5.3,
      luz1959: () => !!s.energia.corte,
      luz2000: () => !!s.energia.corte,
      azar: () => s.hw.ropaKg() > 0,
      desbalance: () => !!s.alarmas.activas.E4,
      mutex: () => s.tina.esperas > 0 && s.hw.valvulaFria === 0 && s.tina.violaciones === 0,
      e1: () => !!s.alarmas.activas.E1,
      e2: () => !!s.alarmas.activas.E2
    };
    ids.forEach(id => {
      const r = E.ejecutar(id);
      afirmar(r && r.lineas.length >= 2 && r.lineas.length <= 3, `${id}: debía explicar en 2 o 3 líneas`);
      if (chequeo[id]) afirmar(chequeo[id](), `${id}: no quedó en la situación esperada`);
    });
    E.limpiar();
    afirmar(s.ciclo.estado === 'REPOSO' && s.hw.ropaKg() === 0 && !s.energia.corte, 'la máquina debía quedar limpia');
  });
})(globalThis.LAVACRAN = globalThis.LAVACRAN || {});

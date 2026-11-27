/*
 * LAVACRÁN — Modo presentación
 *
 * Un botón por cada función del profesor (1 a 9) y por cada extra. Cada botón
 * deja la máquina en estado limpio, prepara la situación sola (carga ropa, elige
 * el programa y adelanta el reloj simulado hasta la fase justa) y explica en 2 o 3
 * líneas qué decidió el sistema operativo y por qué.
 *
 * La lógica (L.crearEscenarios) no toca la pantalla, así las pruebas
 * automáticas pueden ejecutar cada escenario. El dibujo está más abajo.
 *
 * Responsable: Pareja 5 (animación y demo).
 */
(function (L) {
  'use strict';

  const MIN = 60000;

  L.crearEscenarios = function (s) {
    const u = L.util, hw = s.hw, ciclo = s.ciclo, ctrl = s.control, k = s.kernel;

    // ---------------- ayudas ----------------
    /** Avanza el reloj simulado hasta que se cumpla la condición (o se agote el tiempo). */
    function hasta(cond, maxMs = 4 * 60 * MIN) {
      let t = 0;
      while (!cond() && t < maxMs) { k.tick(); t += s.config.tickMs; }
      return cond();
    }
    const tipo = () => (ciclo.paso ? ciclo.paso.tipo : null);
    const hastaPaso = (t, maxMs) => hasta(() => tipo() === t, maxMs);

    /** Prendas que suman justo los kg pedidos (reparte entre varios tipos). */
    function prendasPara(kg) {
      const orden = ['Campera', 'Jean', 'Sábana', 'Buzo', 'Toalla', 'Camisa', 'Remera', 'Medias'];
      let resto = Math.round(kg * 10);
      const nombres = [];
      while (resto > 0) {
        let puso = false;
        for (const n of orden) {
          const d = Math.round(L.PRENDAS.find(p => p.nombre === n).kg * 10);
          if (d <= resto) { nombres.push(n); resto -= d; puso = true; if (resto <= 0) break; }
        }
        if (!puso) break;
      }
      return nombres;
    }
    function ponerRopa(kg) {
      const estabaAbierta = hw.tapaAbierta;
      if (!estabaAbierta) hw.abrirTapa();
      prendasPara(kg).forEach(n => hw.agregarPrenda(L.PRENDAS.find(p => p.nombre === n)));
      if (!estabaAbierta) hw.cerrarTapa();
    }

    /** Deja todo como recién comprado: sin luz cortada, sin ropa, sin fallas, en reposo. */
    function limpiar() {
      if (s.energia.corte) s.energia.restaurarYa();
      if (!ctrl.encendido) ctrl.presionar('ENCENDIDO');
      if (ciclo.estado === 'PROGRAMADO') s.diferido.cancelar();
      hw.canillaAbierta = true; hw.aguaCalienteConectada = true; hw.desagoteTapado = false;
      hw.quitarDesbalance();
      if (hw.tapaAbierta) hw.cerrarTapa();
      if (ciclo.activo()) { ciclo.cancelar(true); hasta(() => !ciclo.activo(), 90 * MIN); }
      if (ciclo.estado === 'FIN') ciclo.irAReposo();
      s.alarmas.limpiar();
      hw.abrirTapa(); hw.vaciarTambor(); hw.cerrarTapa();
      k.avanzar(500);
    }

    function programa(id, cambios) {
      ctrl.presionar('PROGRAMA', id);
      Object.assign(ctrl.sel, cambios || {});
    }
    const iniciar = () => ctrl.presionar('INICIO');
    const kg = x => u.kg(x);

    // ---------------- escenarios ----------------
    const lista = [
      // ----- funciones del profesor -----
      { id: 'f1', grupo: 'fn', etiqueta: '1 · Panel', titulo: 'Función 1 · Panel de control digital',
        preparar() {
          programa('sinteticos');
          ctrl.presionar('TEMPERATURA'); ctrl.presionar('CENTRIFUGADO');
          return [
            `Se giró la perilla a «${ctrl.programa().nombre}» y se tocaron Temp. y Centrif.: cada tecla es una interrupción IRQ2 que atiende ctrl.isr.`,
            `La pantalla muestra ${ctrl.sel.temp ? ctrl.sel.temp + ' °C' : 'agua fría'} y ${ctrl.sel.rpm} rpm, y el tiempo estimado (${u.hmm(ciclo.estimarSeleccionMs(ctrl.sel))} h) sale de simular el plan de pasos antes de empezar.`,
            'El panel no lava: solo cambia la selección. Quien ejecuta es la máquina de estados del ciclo.'];
        } },

      { id: 'f2', grupo: 'fn', etiqueta: '2 · Sensor de carga', titulo: 'Función 2 · Sensor automático de carga',
        preparar() {
          ponerRopa(4.5); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LLENADO', 2 * MIN);
          return [
            `Con la tapa cerrada el sensor pesó 20 s: peso bruto ${u.kg(s.sensores.pesoKg, 2)} kg − tara ${s.config.taraKg} kg = ${u.kg(ciclo.ropaKg, 2)} kg de ropa (real: ${u.kg(hw.ropaKg(), 1)} kg).`,
            'Recién después de pesar se abren las válvulas: el pesaje es el primer paso del plan.',
            'El peso se filtra con un promedio de 1 s porque la celda de carga es ruidosa.'];
        } },

      { id: 'f3', grupo: 'fn', etiqueta: '3 · Nivel automático', titulo: 'Función 3 · Ajuste automático del nivel de agua',
        preparar() {
          ponerRopa(6); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LLENADO', 2 * MIN);
          hasta(() => s.sensores.nivelL > 20, 5 * MIN);
          return [
            `Para ${kg(ciclo.ropaKg)} kg el SO calculó 20 L + 5 L × ${kg(ciclo.ropaKg)} kg = ${ciclo.litrosObjetivo} L (mínimo 25, máximo 70).`,
            `Va llenando: ${kg(s.sensores.nivelL)} L medidos por el presostato de ${ciclo.litrosObjetivo} L.`,
            'Durante el lavado repone el agua que la ropa absorbe (ver el registro: «Ajuste automático de nivel»).'];
        } },

      { id: 'f4', grupo: 'fn', etiqueta: '4 · Vapor', titulo: 'Función 4 · Lavado con vapor',
        preparar() {
          ponerRopa(4); programa('vapor', { temp: 40 }); iniciar();
          hastaPaso('VAPOR', 3 * 60 * MIN);
          hasta(() => hw.vapor, 2 * MIN);
          return [
            `Programa Vapor / Higiene: primero lava a 40 °C y ahora está en la fase de vapor (generador ${hw.vapor ? 'encendido' : 'apagado'}, ${kg(s.sensores.tempC)} °C).`,
            `El vapor se corta solo al llegar a ${s.config.tempMaxVaporC} °C.`,
            'Probá abrir la tapa: la ISR de la tapa corta el vapor al instante, antes que cualquier otra cosa.'];
        } },

      { id: 'f5', grupo: 'fn', etiqueta: '5 · Rápido', titulo: 'Función 5 · Lavado rápido',
        preparar() {
          ponerRopa(2.5); programa('rapido'); iniciar();
          hastaPaso('LAVADO', 5 * MIN);
          const total = ciclo.transcurridoMs() + ciclo.restanteMs();
          return [
            `Programa Rápido: duración estimada ${u.hmm(total)} h (menos de 30 min) con ${kg(ciclo.ropaKg)} kg.`,
            'Para llegar a 30 min el plan tiene 1 solo enjuague, sin centrifugado intermedio y agua fría.',
            `Su límite de carga es 3 kg: con más, el pesaje marca la función 8 en vez de arrancar.`];
        } },

      { id: 'f6', grupo: 'fn', etiqueta: '6 · Autolimpieza', titulo: 'Función 6 · Autolimpieza del tambor',
        preparar() {
          s.memoria.fijarLavados(s.config.lavadosParaAutolimpieza);
          ctrl.presionar('ENCENDIDO'); ctrl.presionar('ENCENDIDO');
          programa('autolimpieza'); iniciar();
          hastaPaso('LAVADO', 90 * MIN);
          return [
            `La memoria cuenta ${s.config.lavadosParaAutolimpieza} lavados, así que al encender el panel recomendó la autolimpieza.`,
            'Solo arranca con el tambor vacío (tolerancia 0,3 kg): agua a 60 °C, vapor y fuerte agitación, sin ropa.',
            'Con ropa adentro marca la función 8 hasta que se saque. Al terminar, el contador vuelve a 0.'];
        } },

      { id: 'f7', grupo: 'fn', etiqueta: '7 · Diferido', titulo: 'Función 7 · Inicio diferido',
        preparar() {
          ponerRopa(2.5); programa('rapido');
          ctrl.presionar('DIFERIDO'); ctrl.presionar('DIFERIDO');
          const min = ctrl.sel.diferidoMin;
          iniciar();
          return [
            `Se programó «inicia en ${u.hmm(min * 60000)} h»: el estado pasó a PROGRAMADO y la tarea T4 cuenta cada segundo contra el reloj RTC.`,
            'Como el RTC tiene batería propia, la cuenta sigue aunque se corte la luz.',
            'Usá «Adelantar fase» para saltar a la hora de inicio, o mantené Inicio para cancelar.'];
        } },

      { id: 'f8', grupo: 'fn', etiqueta: '8 · Carga desequilibrada', titulo: 'Función 8 · Carga desequilibrada (excede el kilaje)',
        preparar() {
          ponerRopa(10.5); programa('normal', { temp: 0 }); iniciar();
          hasta(() => s.alarmas.activas.E3, 2 * MIN);
          const e = s.alarmas.activas.E3;
          return [
            `El pesaje midió ${kg(s.sensores.sobrecarga.estimadaKg)} kg y el límite es ${kg(s.sensores.sobrecarga.limiteKg)} kg: sobran ${kg(s.sensores.sobrecarga.excesoKg)} kg.`,
            e ? `El SO muestra E3, no abre las válvulas y dice «${e.texto}».` : 'El SO muestra E3 y no abre las válvulas.',
            'Abrí la tapa y sacá ropa: al bajar del límite, se libera solo y continúa. Los límites son 10 kg, 5 en Sintéticos y 3 en Delicado y Rápido.'];
        } },

      { id: 'f9', grupo: 'fn', etiqueta: '9 · Tapa', titulo: 'Función 9 · Tapa de cierre suave',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LAVADO', 5 * MIN); k.avanzar(60000);
          hw.abrirTapa(); k.avanzar(1500);
          return [
            'La tapa nunca se traba. Al abrirla, el interruptor dispara la IRQ1 y el ciclo se pausa al instante: motor frenado, válvulas, bomba y resistencia apagadas.',
            `Estado actual: ${ciclo.estadoVisible()} (motivo: ${ciclo.motivoPausa()}).`,
            'Cerrá la tapa (el cierre suave tarda un instante) y el lavado continúa solo, en el mismo punto.'];
        } },

      // ----- extras -----
      { id: 'memoria', grupo: 'extra', etiqueta: 'Memoria M1', titulo: 'Extra · Memoria de programas',
        preparar() {
          programa('rapido', { temp: 30, rpm: 400 });
          ctrl.presionar('MEMORIA', { n: 1, guardar: true });
          programa('pesado');
          ctrl.presionar('MEMORIA', { n: 1 });
          return [
            'Se guardó «Rápido, 30 °C, 400 rpm» en M1, se cambió el programa a Pesado y se tocó M1 para recuperarla.',
            `El panel muestra de nuevo ${ctrl.programa().nombre}. Los favoritos viven en la EEPROM, así que sobreviven a un corte de luz.`,
            'El SO también recuerda el último programa usado y lo deja seleccionado al encender.'];
        } },

      { id: 'temperatura', grupo: 'extra', etiqueta: 'Temperatura', titulo: 'Extra · Selección de temperatura',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 60 }); iniciar();
          hastaPaso('CALENTAMIENTO', 10 * MIN); k.avanzar(60000);
          return [
            `Se eligió 60 °C. El agua caliente de la red llega a ${s.config.tempAguaCalienteC} °C, así que el SO mezcla agua caliente con fría y completa con la resistencia.`,
            `Ahora: ${kg(s.sensores.tempC)} °C y resistencia ${hw.resistencia ? 'encendida' : 'apagada'}.`,
            'Sin agua caliente conectada (casilla de la mesa de pruebas) calienta todo con la resistencia y tarda bastante más.'];
        } },

      { id: 'rpm', grupo: 'extra', etiqueta: 'Centrifugado', titulo: 'Extra · Centrifugado ajustable',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LAVADO', 5 * MIN);
          const antes = ciclo.sel.rpm;
          ctrl.presionar('CENTRIFUGADO');
          return [
            `Con el lavado en marcha se tocó Centrif.: el centrifugado final pasó de ${antes} a ${ciclo.sel.rpm || 'sin centrifugado'} rpm.`,
            'Es lo único que el panel deja cambiar mientras lava: el plan ya armado lee la selección recién al llegar a esa fase.',
            'Opciones: sin centrifugado, 400, 600 y 800 rpm (según el programa).'];
        } },

      { id: 'agregar', grupo: 'extra', etiqueta: 'Agregar ropa', titulo: 'Extra · Agregar ropa durante el ciclo',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LAVADO', 5 * MIN); k.avanzar(60000);
          hw.abrirTapa(); k.avanzar(1000);
          hw.agregarPrenda(L.PRENDAS.find(p => p.nombre === 'Sábana'));
          hw.agregarPrenda(L.PRENDAS.find(p => p.nombre === 'Toalla'));
          k.avanzar(1500);
          const b = s.sensores.balanza();
          return [
            `Con la tapa abierta el agua está cortada, así que lo que sube en las celdas de carga es ropa nueva: +${kg(s.sensores.tapa.agregadoKg)} kg.`,
            `Balanza: ${u.kg(b.pesoKg, 2)} kg = tambor ${b.taraKg} + agua ${kg(b.aguaKg)} + ropa ${kg(b.ropaKg)}; faltan ${kg(b.margenKg)} kg para el límite.`,
            'Al cerrar la tapa el SO recalcula el nivel de agua y la duración del lavado con la nueva carga.'];
        } },

      { id: 'luz1959', grupo: 'extra', etiqueta: 'Corte 19:59', titulo: 'Extra · Corte de luz de 19:59',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LAVADO', 5 * MIN); k.avanzar(2 * MIN);
          s.energia.cortar(20 * MIN - 1000);
          return [
            'Se cortó la luz por 19:59. La NMI guardó el estado en la EEPROM antes de apagarse y la RAM se perdió.',
            'Al volver la luz el SO mide el corte con el RTC (tiene batería): menos de 20:00, así que retoma el mismo paso con el mismo avance.',
            'Usá «Adelantar fase» para saltar el corte o esperá a que corra el tiempo simulado.'];
        } },

      { id: 'luz2000', grupo: 'extra', etiqueta: 'Corte 20:00', titulo: 'Extra · Corte de luz de 20:00',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LAVADO', 5 * MIN); k.avanzar(2 * MIN);
          s.energia.cortar(20 * MIN);
          return [
            'Se cortó la luz por 20:00 exactos. El estado se guardó igual, pero el corte llegó al límite.',
            'Al volver la luz el SO aplica la regla acordada: con 20:00 o más desagota el agua y arranca el programa de cero (sin volver a pesar: ya conoce la carga).',
            'Es la única diferencia con el caso 19:59: un minuto cambia la decisión.'];
        } },

      { id: 'azar', grupo: 'extra', etiqueta: 'Carga al azar', titulo: 'Extra · Carga al azar',
        preparar() {
          const c = L.cargaAleatoria(hw.espacioLibreKg(), Math.random, s.config.cargaAleatoriaMinKg);
          hw.abrirTapa();
          c.nombres.forEach(n => hw.agregarPrenda(L.PRENDAS.find(p => p.nombre === n)));
          hw.cerrarTapa();
          programa('normal', { temp: 0 }); iniciar();
          hasta(() => tipo() !== 'PESAJE' || s.alarmas.activas.E3, 2 * MIN);
          const pasa = c.kg > s.config.capacidadMaxKg;
          return [
            `Se cargaron ${kg(c.kg)} kg en ${c.nombres.length} prendas (entre 0,5 y 15 kg, que es lo que entra en el tambor).`,
            pasa ? `Pasa los ${s.config.capacidadMaxKg} kg: el pesaje lo detectó y marcó la función 8 sin cargar agua.` : `No pasa los ${s.config.capacidadMaxKg} kg: el pesaje lo aceptó y empezó a cargar agua.`,
            'Repetí el botón para ver los dos caminos.'];
        } },

      { id: 'desbalance', grupo: 'extra', etiqueta: 'Desbalance', titulo: 'Extra · Desbalance al centrifugar',
        preparar() {
          ponerRopa(5); programa('centrifugado'); hw.provocarDesbalance(false); iniciar();
          hasta(() => s.alarmas.activas.E4, 30 * MIN);
          return [
            'La ropa quedó trabada de un lado. A rpm altas el acelerómetro supera el umbral y dispara la IRQ3.',
            `El SO frena, llena 15 L, agita y desagota para redistribuir; lo intentó ${ciclo.intentosBalanceo} veces de ${s.config.maxIntentosBalanceo}.`,
            `No se pudo: muestra E4 y centrifuga a ${s.config.rpmReducidoDesbalance} rpm para no dañar la máquina.`];
        } },

      { id: 'mutex', grupo: 'extra', etiqueta: 'Mutex tina', titulo: 'Extra · Exclusión mutua de la tina',
        preparar() {
          ponerRopa(4); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('DESAGOTE', 3 * 60 * MIN); k.avanzar(3000);
          hw.setValvulas(1, 0);      // un programa con un error intenta llenar mientras desagota
          return [
            `La tina es un recurso compartido: ahora la usa «${s.tina.estado()}». Entrada (válvulas) y salida (bomba, centrifugado) nunca a la vez.`,
            `Se intentó abrir las válvulas con la bomba trabajando: el mutex lo hizo ESPERAR (válvulas abiertas: ${hw.valvulaFria + hw.valvulaCaliente > 0 ? 'sí' : 'no'}). Mirá las líneas MUTEX del registro.`,
            `En todo el ciclo: ${s.tina.tomas} tomas, ${s.tina.esperas} espera${s.tina.esperas === 1 ? '' : 's'} y ${s.tina.violaciones} violaciones.`];
        } },

      { id: 'e1', grupo: 'extra', etiqueta: 'E1 sin agua', titulo: 'Extra · E1 falta de agua',
        preparar() {
          hw.canillaAbierta = false;
          ponerRopa(3); programa('normal', { temp: 0 }); iniciar();
          hasta(() => s.alarmas.activas.E1, 5 * MIN);
          return [
            `Las válvulas están abiertas pero el nivel no subió en ${s.config.timeoutLlenadoMs / 1000} s: la tarea T2 (supervisor) declaró E1.`,
            'El ciclo queda en pausa por error y todo se apaga.',
            'Abrí la canilla (casilla de la mesa de pruebas) y presioná Inicio: reintenta y sigue.'];
        } },

      { id: 'e2', grupo: 'extra', etiqueta: 'E2 desagote', titulo: 'Extra · E2 desagote tapado',
        preparar() {
          ponerRopa(3); programa('normal', { temp: 0 }); iniciar();
          hastaPaso('LAVADO', 5 * MIN);
          hw.desagoteTapado = true;
          hasta(() => s.alarmas.activas.E2, 60 * MIN);
          return [
            `La bomba funciona pero el nivel no baja en ${s.config.timeoutDesagoteMs / 1000} s: la tarea T2 declaró E2.`,
            'El ciclo se pausa para no seguir con la tina llena.',
            'Destapá el desagote (casilla de la mesa de pruebas) y presioná Inicio: termina de desagotar y sigue.'];
        } }
    ];

    /** Prepara una situación. Devuelve {titulo, lineas}. */
    function ejecutar(id) {
      const e = lista.find(x => x.id === id);
      if (!e) return null;
      limpiar();
      k.log('SISTEMA', `Modo presentación: ${e.titulo}`);
      return { id: e.id, titulo: e.titulo, lineas: e.preparar() };
    }

    return { lista, ejecutar, limpiar, prendasPara };
  };

  // ---------------- Interfaz (solo en el navegador) ----------------
  L.crearPresentacion = function (s, maquina) {
    const $ = id => document.getElementById(id);
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const E = L.crearEscenarios(s);
    const salida = $('pres-resultado');

    function boton(e) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'boton-borde';
      b.textContent = e.etiqueta;
      b.title = e.titulo;
      b.addEventListener('click', () => {
        const r = E.ejecutar(e.id);
        salida.hidden = false;
        salida.innerHTML = `<h4>${esc(r.titulo)}</h4><ul>${r.lineas.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
        document.querySelectorAll('#pres-botones button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      });
      return b;
    }
    E.lista.filter(e => e.grupo === 'fn').forEach(e => $('pres-fn').appendChild(boton(e)));
    E.lista.filter(e => e.grupo === 'extra').forEach(e => $('pres-extra').appendChild(boton(e)));
    $('pres-limpiar').addEventListener('click', () => {
      E.limpiar();
      salida.hidden = false;
      salida.innerHTML = '<h4>Estado limpio</h4><ul><li>Tambor vacío, sin fallas, con luz y en reposo. Elegí una función para ver cómo responde el sistema.</li></ul>';
    });
    return E;
  };
})(globalThis.LAVACRAN = globalThis.LAVACRAN || {});

/*
 * LAVACRÁN OS — Exclusión mutua de la tina
 *
 * La tina es un recurso compartido: el agua no puede entrar y salir a la vez
 * (se inundaría o la bomba trabajaría en seco), y el motor no puede centrifugar
 * mientras entra agua. Por eso el núcleo da la tina a UNA CLASE de usuarios a la vez:
 *
 *   clase «entrada»  válvulas de agua
 *   clase «salida»   bomba de desagote y motor en centrifugado
 *
 * Los de la misma clase pueden compartirla (la bomba y el centrifugado trabajan
 * juntos). Si alguien de la otra clase la tiene, el pedido ESPERA: el actuador no se
 * enciende y el SO vuelve a pedirla en el próximo tick. Todo queda en el registro
 * como TOMA / LIBERA / ESPERA.
 *
 * Los drivers de los actuadores (hw.setValvulas, hw.setBomba, hw.setMotor) piden el
 * mutex ANTES de energizar: ningún programa puede saltearlo.
 *
 * Responsable: Pareja 3 (núcleo).
 */
(function (L) {
  'use strict';

  L.crearMutex = function (s, nombre) {
    const M = { nombre, clase: null, titulares: new Set(), esperando: new Set(), tomas: 0, esperas: 0, violaciones: 0 };
    const quienes = () => [...M.titulares].join(' y ');

    /** Pide la tina. Devuelve true si ya es del titular; false si debe esperar. */
    M.tomar = function (titular, clase) {
      if (M.titulares.has(titular)) return true;
      if (M.clase && M.clase !== clase) {
        if (!M.esperando.has(titular)) {
          M.esperando.add(titular);
          M.esperas++;
          s.kernel.log('MUTEX', `ESPERA: ${titular} pide la ${nombre} pero la usa ${quienes()} (${M.clase})`);
        }
        return false;
      }
      M.clase = clase;
      M.titulares.add(titular);
      M.esperando.delete(titular);
      M.tomas++;
      s.kernel.log('MUTEX', `TOMA: ${titular} toma la ${nombre} (${clase})`);
      return true;
    };

    M.libera = function (titular) {
      M.esperando.delete(titular);
      if (!M.titulares.has(titular)) return;
      M.titulares.delete(titular);
      s.kernel.log('MUTEX', `LIBERA: ${titular} libera la ${nombre}`);
      if (!M.titulares.size) M.clase = null;
    };

    /** Corte de luz: todos los actuadores se apagan y la RAM se pierde. */
    M.liberarTodo = function () {
      M.titulares.clear();
      M.esperando.clear();
      M.clase = null;
    };

    M.estado = () => (M.titulares.size ? `${M.clase}: ${quienes()}` : 'libre');
    return M;
  };
})(globalThis.LAVACRAN = globalThis.LAVACRAN || {});

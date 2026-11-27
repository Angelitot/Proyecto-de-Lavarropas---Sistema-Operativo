/*
 * LAVACRÁN OS — Lista de funciones pedidas por el profesor (con su numeración)
 * La interfaz, la consola y los documentos usan estos mismos números.
 * Responsable: integrador del grupo.
 */
(function (L) {
  'use strict';

  L.FUNCIONES = [
    { n: 1, nombre: 'Panel de control digital' },
    { n: 2, nombre: 'Sensor automático de carga' },
    { n: 3, nombre: 'Ajuste automático del nivel de agua' },
    { n: 4, nombre: 'Lavado con vapor' },
    { n: 5, nombre: 'Lavado rápido' },
    { n: 6, nombre: 'Autolimpieza del tambor' },
    { n: 7, nombre: 'Inicio diferido' },
    { n: 8, nombre: 'Carga desequilibrada (excede el kilaje)' },
    { n: 9, nombre: 'Tapa de cierre suave' }
  ];

  /** Etiqueta para el registro: "Función 8 · ...". */
  L.etiquetaFuncion = function (n) {
    const f = L.FUNCIONES.find(x => x.n === n);
    return f ? `Función ${n}` : '';
  };
})(globalThis.LAVACRAN = globalThis.LAVACRAN || {});

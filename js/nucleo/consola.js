/*
 * LAVACRÁN — Consola del sistema operativo (lo que pasa "adentro")
 *
 *  Ciclo:        programa, carga, plan de pasos y avance
 *  Sensores:     lecturas en vivo y estado de cada actuador
 *  Planificador: Gantt de la CPU, tareas (prioridad, período, ejecuciones), interrupciones y mutex
 *  Memoria:      qué hay en RAM (se pierde con un corte) y en EEPROM (sobrevive)
 *  Registro:     cada IRQ, cambio de estado, alerta y decisión del SO
 *
 * Responsable: Pareja 3 (núcleo).
 */
(function (L) {
  'use strict';

  const TIPOS_PASO = {
    PESAJE: 'Pesaje', LLENADO: 'Llenado', CALENTAMIENTO: 'Calentamiento', LAVADO: 'Lavado', ENJUAGUE: 'Enjuague',
    VAPOR: 'Vapor', DESAGOTE: 'Desagote', CENTRIFUGADO: 'Centrifugado', FRENADO: 'Frenado', FIN: 'Fin'
  };

  L.crearConsola = function (s) {
    const $ = id => document.getElementById(id);
    const u = L.util;
    const C = { vista: 'ciclo', firmaPlan: '', pegado: true, congelado: false, trazaCongelada: null, tickCongelado: 0 };

    // ---------------- Pestañas ----------------
    const pestanas = ['ciclo', 'sensores', 'planificador', 'memoria'];
    pestanas.forEach((t, i) => {
      const b = $('tab-' + t);
      b.addEventListener('click', () => mostrar(t));
      b.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const j = (i + (e.key === 'ArrowRight' ? 1 : pestanas.length - 1)) % pestanas.length;
        mostrar(pestanas[j]);
        $('tab-' + pestanas[j]).focus();
      });
    });
    function mostrar(t) {
      C.vista = t;
      pestanas.forEach(p => {
        $('tab-' + p).setAttribute('aria-selected', String(p === t));
        $('tab-' + p).tabIndex = p === t ? 0 : -1;
        $('so-' + p).hidden = p !== t;
      });
      C.firmaPlan = '';
      C.render();
    }

    // ---------------- Registro ----------------
    const lista = $('so-registro');
    lista.addEventListener('scroll', () => { C.pegado = lista.scrollTop + lista.clientHeight >= lista.scrollHeight - 12; });
    function agregar(e) {
      const li = document.createElement('li');
      li.className = 't-' + e.tipo;
      const t = document.createElement('time'); t.textContent = u.hora(e.t);
      const tipo = document.createElement('span'); tipo.className = 'tipo'; tipo.textContent = e.tipo;
      const m = document.createElement('span'); m.textContent = e.mensaje;
      li.append(t, tipo, m);
      lista.appendChild(li);
      while (lista.children.length > 300) lista.firstChild.remove();
      if (C.pegado) lista.scrollTop = lista.scrollHeight;
    }
    s.kernel.registro.forEach(agregar);
    s.kernel.on('log', agregar);
    $('btn-limpiar-log').addEventListener('click', () => { lista.textContent = ''; });

    // ---------------- Ayudas de dibujo ----------------
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function medidor(nombre, valor, texto, max, marca, nota) {
      const pct = Math.max(0, Math.min(100, valor / max * 100));
      const m = marca != null ? `<em style="left:${Math.max(0, Math.min(100, marca / max * 100)).toFixed(1)}%"></em>` : '';
      return `<div class="medidor"><div class="medidor-cab"><span>${esc(nombre)}</span><b>${esc(texto)}</b></div>
        <div class="medidor-barra"><i style="width:${pct.toFixed(1)}%"></i>${m}</div>${nota ? `<small>${esc(nota)}</small>` : ''}</div>`;
    }

    function detallePaso(p) {
      switch (p.tipo) {
        case 'LLENADO': return p.proposito === 'balanceo' ? `${p.litros} L para redistribuir` : `${p.litros != null ? p.litros + ' L' : 'según la carga'}${p.proposito === 'lavado' && p.temp ? ', agua a ' + p.temp + ' °C' : ', agua fría'}`;
        case 'CALENTAMIENTO': return `hasta ${p.temp} °C`;
        case 'LAVADO': return `${u.kg(p.min)} min, agitación ${p.intensidad}`;
        case 'ENJUAGUE': return p.balanceo ? `redistribución ${p.balanceo} de ${s.config.maxIntentosBalanceo}` : `${p.min} min`;
        case 'VAPOR': return `${p.min} min, hasta ${s.config.tempMaxVaporC} °C`;
        case 'DESAGOTE': return p.previo ? 'agua del corte de luz' : 'bomba encendida';
        case 'CENTRIFUGADO': {
          const rpm = p.final ? (s.ciclo.sel ? s.ciclo.sel.rpm : p.rpm) : p.rpm;
          return rpm ? `${p.final ? 'final' : 'intermedio'}, ${rpm} rpm, ${p.min} min` : 'sin centrifugado';
        }
        case 'PESAJE': return 'celdas de carga, 20 s';
        case 'FRENADO': return 'espera tambor quieto';
        default: return '';
      }
    }

    function avancePaso(p) {
      const sen = s.sensores;
      switch (p.tipo) {
        case 'PESAJE': return p.estado === 'midiendo' ? (p.t || 0) / 20000 : 1;
        case 'LLENADO': return p.litros ? sen.nivelL / p.litros : 0;
        case 'CALENTAMIENTO': return sen.tempC / p.temp;
        case 'LAVADO': case 'ENJUAGUE': case 'VAPOR': return (p.t || 0) / (p.min * 60000);
        case 'DESAGOTE': return sen.nivelL < 0.5 ? 0.6 + 0.4 * (p.vacioMs || 0) / 10000 : 0.5 * Math.max(0, 1 - sen.nivelL / 70);
        case 'CENTRIFUGADO':
          if (!p.fase || p.fase === 'rampa') return 0.1 * Math.abs(sen.rpm) / Math.max(1, p.rpmEfectivo || p.rpm);
          if (p.fase === 'meseta') return 0.1 + 0.85 * (p.t || 0) / (p.min * 60000);
          return 0.97;
        default: return 0;
      }
    }

    // ---------------- Vistas ----------------
    function vistaCiclo() {
      const ci = s.ciclo;
      const caja = $('so-ciclo');
      if (!ci.activo()) {
        const ult = s.energia.ultimoArranque;
        const extra = ult && ult.durMs > 0 ? `<p class="so-subtitulo">Último arranque: ${esc(ult.origen)}, corte de ${u.mmss(ult.durMs)}, ${esc(ult.decision)}.</p>` : '';
        const firma = 'quieto:' + ci.estado + (ult ? ult.enMs : '');
        if (C.firmaPlan !== firma) {
          C.firmaPlan = firma;
          caja.innerHTML = `<p class="so-subtitulo">${ci.estado === 'PROGRAMADO' ? 'Esperando la hora del inicio diferido.' : 'No hay un programa en marcha.'}</p>
            <p style="font-size:13px;color:var(--so-suave);max-width:52ch">Cuando empiece un programa, acá aparece el plan de pasos que arma la máquina de estados y el avance de cada uno.</p>${extra}`;
        }
        return;
      }
      const firma = ci.plan.length + ':' + ci.plan.map(p => p.tipo[0] + (p.litros || '') + (p.min || '')).join('') + ':' + ci.indice;
      if (C.firmaPlan !== firma) {
        C.firmaPlan = firma;
        const filas = ci.plan.map((p, i) => `<tr class="${i < ci.indice ? 'hecho' : i === ci.indice ? 'actual' : ''}" data-i="${i}">
          <td>${i + 1}</td><td class="txt">${esc(TIPOS_PASO[p.tipo] || p.tipo)}</td><td class="txt">${esc(detallePaso(p))}</td><td class="avance">${i < ci.indice ? '✓' : ''}</td></tr>`).join('');
        caja.innerHTML = `<div class="so-datos" id="so-datos"></div>
          <table class="so-tabla"><thead><tr><th>#</th><th>Paso</th><th>Detalle</th><th>Avance</th></tr></thead><tbody>${filas}</tbody></table>`;
      }
      const sel = ci.sel;
      $('so-datos').innerHTML = [
        ['Programa', ci.programa.nombre],
        ['Ropa registrada', `${u.kg(ci.ropaKg)} kg`],
        ['Límite del programa', ci.limiteKg() === 0 ? 'tambor vacío' : `${u.kg(ci.limiteKg(), 0)} kg`],
        ['Nivel objetivo', ci.litrosObjetivo ? `${ci.litrosObjetivo} L${ci.nivelAutoActivo() ? ' (auto)' : ''}` : '—'],
        ['Temperatura', sel.temp ? `${sel.temp} °C` : 'fría'],
        ['Centrifugado', ci.rpmMaxForzado != null ? `${Math.min(sel.rpm, ci.rpmMaxForzado)} rpm (limitado)` : (sel.rpm ? `${sel.rpm} rpm` : 'sin centrifugado')],
        ['Transcurrido', u.mmss(ci.transcurridoMs())],
        ['Restante', u.mmss(ci.restanteMs())],
        ['Pausa', ci.pausas.size ? [...ci.pausas].join(', ') : 'no'],
        ['Intentos de balanceo', `${ci.intentosBalanceo} de ${s.config.maxIntentosBalanceo}`]
      ].map(([a, b]) => `<div><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('');
      const fila = $('so-ciclo').querySelector(`tr[data-i="${ci.indice}"] .avance`);
      if (fila && ci.paso) {
        const pct = Math.max(0, Math.min(1, avancePaso(ci.paso))) * 100;
        fila.innerHTML = `${pct.toFixed(0)} %<span class="barrita"><i style="width:${pct.toFixed(1)}%"></i></span>`;
      }
    }

    function vistaSensores() {
      const sen = s.sensores, hw = s.hw, ci = s.ciclo, c = s.config;
      const cruzado = sen.controlCruzadoKg();
      const real = hw.ropaKg();
      const html = [
        medidor('Peso bruto (celdas de carga)', sen.pesoKg, `${u.kg(sen.pesoKg, 2)} kg`, 110, c.taraKg, `Tara de tina y tambor: ${u.kg(c.taraKg)} kg`),
        medidor('Ropa según el SO', sen.ropaEnVivoKg(), `${u.kg(sen.ropaEnVivoKg(), 2)} kg`, 12, ci.activo() ? ci.limiteKg() : c.capacidadMaxKg,
          `Real en el simulador: ${u.kg(real, 2)} kg${cruzado != null ? `; control cruzado (peso − tara − litros): ${u.kg(cruzado, 2)} kg` : ''}`),
        medidor('Nivel de agua (presostato)', sen.nivelL, `${u.kg(sen.nivelL)} L`, 80, ci.activo() ? ci.litrosObjetivo : null,
          `Caudalímetro: ${u.kg(hw.leerCaudalimetroL(), 0)} L cargados desde que se instaló`),
        medidor('Temperatura (NTC)', sen.tempC, `${u.kg(sen.tempC)} °C`, 90, ci.activo() && ci.sel.temp ? ci.sel.temp : null),
        medidor('Velocidad del tambor (tacómetro)', Math.abs(sen.rpm), `${Math.round(Math.abs(sen.rpm))} rpm`, 850),
        medidor('Vibración (acelerómetro)', sen.vibracion, `${Math.round(sen.vibracion)}`, 100, c.vibracionUmbral, `Umbral de desbalance: ${c.vibracionUmbral}`)
      ].join('');
      const chips = [
        ['Válvula fría', hw.valvulaFria > 0], ['Válvula caliente', hw.valvulaCaliente > 0], ['Bomba', hw.bomba],
        ['Resistencia', hw.resistencia, true], ['Vapor', hw.vapor, true],
        [`Motor: ${hw.motor.modo}`, hw.motor.modo !== 'apagado'], [`Tapa ${hw.tapaAbierta ? 'abierta' : 'cerrada'}`, hw.tapaAbierta],
        [hw.energia ? 'Con energía' : 'Sin energía', hw.energia]
      ].map(([n, on, calor]) => `<span class="actuador${on ? ' on' : ''}${on && calor ? ' calor' : ''}">${esc(n)}</span>`).join('');
      $('so-sensores').innerHTML = html + `<p class="so-subtitulo">Actuadores</p><div class="actuadores">${chips}</div>`;
    }

    /** RAM contra EEPROM: qué se pierde y qué sobrevive a un corte de luz. */
    function vistaMemoria() {
      const k = s.kernel, ci = s.ciclo, e = s.eeprom;
      const sinLuz = !k.enEjecucion;
      const fila = (a, b) => `<div><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
      const ram = sinLuz ? [fila('Estado', 'borrada: no hay energía')] : [
        fila('Estado del ciclo', ci.estadoVisible()),
        fila('Programa', ci.programa ? ci.programa.corto : '—'),
        fila('Paso actual', ci.activo() && ci.paso ? `${ci.indice + 1} de ${ci.plan.length}: ${L.nombrePaso(ci.paso)}` : '—'),
        fila('Avance del paso', ci.activo() && ci.paso ? `${u.mmss(ci.paso.t || 0)} transcurridos` : '—'),
        fila('Ropa registrada', ci.activo() ? `${u.kg(ci.ropaKg)} kg` : '—'),
        fila('Nivel objetivo', ci.activo() && ci.litrosObjetivo ? `${ci.litrosObjetivo} L` : '—'),
        fila('Pausas', ci.pausas.size ? [...ci.pausas].join(', ') : 'ninguna'),
        fila('Intentos de balanceo', ci.activo() ? `${ci.intentosBalanceo} de ${s.config.maxIntentosBalanceo}` : '—'),
        fila('Tina (mutex)', s.tina.estado()),
        fila('Lecturas de sensores', `peso ${u.kg(s.sensores.pesoKg, 2)} kg, nivel ${u.kg(s.sensores.nivelL)} L`),
        fila('Cola de interrupciones', `${k.pendientes.length} pendientes`)
      ];
      const cp = e.leer('checkpoint');
      const favs = [1, 2, 3].map(n => {
        const f = e.leer('favorito' + n);
        return fila('M' + n, f ? `${(L.programaPorId(f.programaId) || {}).corto}, ${f.temp ? f.temp + ' °C' : 'fría'}, ${f.rpm} rpm` : 'vacío');
      });
      const ult = e.leer('ultimo');
      const hace = s.energia.ultimoGuardadoMs != null ? Math.max(0, k.relojMs - s.energia.ultimoGuardadoMs) : null;
      const rom = [
        fila('Último guardado', hace == null ? '—' : `hace ${u.mmss(hace)}${cp ? ' (' + cp.motivo + ')' : ''}`),
        fila('Checkpoint: estado', cp ? cp.ciclo.estado : 'vacío'),
        fila('Checkpoint: paso', cp && cp.ciclo.plan && cp.ciclo.plan.length ? `${cp.ciclo.indice + 1} de ${cp.ciclo.plan.length}` : '—'),
        fila('Checkpoint: ropa', cp ? `${u.kg(cp.ciclo.ropaKg || 0)} kg` : '—'),
        ...favs,
        fila('Último programa usado', ult ? (L.programaPorId(ult.programaId) || {}).corto : '—'),
        fila('Contador de lavados', `${s.memoria.lavados()} (autolimpieza a los ${s.config.lavadosParaAutolimpieza})`)
      ];
      $('so-memoria').innerHTML = `
        <div class="mem-par">
          <section class="mem-col mem-ram"><h4>RAM <small>se pierde con el corte</small></h4><div class="so-datos">${ram.join('')}</div></section>
          <section class="mem-col mem-rom"><h4>EEPROM <small>sobrevive al corte</small></h4><div class="so-datos">${rom.join('')}</div></section>
        </div>
        <p class="gantt-nota">${sinLuz ? '<b>Sin energía:</b> la RAM quedó vacía. Todo lo que el SO sabe de este lavado está en la EEPROM (checkpoint), guardada por la NMI antes del apagón y cada 5 s por la tarea T5. ' : ''}Al volver la luz, el arranque lee el checkpoint y decide: menos de 20:00 de corte, retoma el mismo paso; 20:00 o más, desagota y reinicia. Los favoritos y el contador de lavados nunca estuvieron en RAM.</p>`;
    }

    const TICKS_GANTT = 30;      // 30 ticks de 100 ms = 3 s simulados
    /** Diagrama de Gantt: una fila por tarea y por interrupción, una columna por tick. */
    function gantt() {
      const k = s.kernel;
      const traza = C.congelado && C.trazaCongelada ? C.trazaCongelada : k.traza;
      const ultimo = C.congelado && C.trazaCongelada ? C.tickCongelado : k.ticks;
      const desde = ultimo - TICKS_GANTT + 1;
      const usados = new Set(traza.filter(m => m.tick >= desde).map(m => m.tick + ':' + m.id));
      const filas = [
        ...k.tareas.map(t => ({ id: t.id, etq: `${t.id} ${t.nombre}`, clase: 'tarea' })),
        ...Object.values(k.irqs).sort((a, b) => a.prioridad - b.prioridad).map(e => ({ id: e.num, etq: `${e.num} ${e.nombre}`, clase: 'irq' }))
      ];
      const cab = Array.from({ length: TICKS_GANTT }, (_, i) => `<i class="${(desde + i) % 10 === 0 ? 'seg' : ''}"></i>`).join('');
      const cuerpo = filas.map(f => {
        let celdas = '';
        for (let i = 0; i < TICKS_GANTT; i++) celdas += `<i class="${usados.has((desde + i) + ':' + f.id) ? 'on ' + f.clase : ''}${(desde + i) % 10 === 0 ? ' seg' : ''}"></i>`;
        return `<div class="gantt-fila"><span class="gantt-etq">${esc(f.etq)}</span><span class="gantt-celdas">${celdas}</span></div>`;
      }).join('');
      return `<div class="gantt" aria-label="Línea de tiempo de la CPU, últimos 3 segundos simulados">
        <div class="gantt-fila gantt-cab"><span class="gantt-etq">3 s simulados (1 columna = 1 tick)</span><span class="gantt-celdas">${cab}</span></div>${cuerpo}</div>`;
    }

    function vistaPlanificador() {
      const k = s.kernel;
      const tareas = k.tareas.map(t => `<tr><td>${t.id}</td><td class="txt">${esc(t.nombre)}</td><td>${t.prioridad}</td><td>${t.periodoMs >= 1000 ? t.periodoMs / 1000 + ' s' : t.periodoMs + ' ms'}</td><td>${t.ejecuciones.toLocaleString('es')}</td><td class="txt">${!k.enEjecucion ? 'sin CPU' : t.estado.toLowerCase()}</td></tr>`).join('');
      const irqs = Object.values(k.irqs).sort((a, b) => a.prioridad - b.prioridad)
        .map(e => `<tr><td>${e.num}</td><td class="txt">${esc(e.nombre)}</td><td>${e.prioridad}</td><td>${e.cuenta.toLocaleString('es')}</td><td>${e.ultimaMs != null ? u.hora(e.ultimaMs) : '—'}</td></tr>`).join('');
      // El esqueleto se arma una sola vez (así la casilla «Congelar» no se reemplaza mientras se hace clic)
      if (!$('chk-gantt')) {
        $('so-planificador').innerHTML = `
          <div class="gantt-barra"><p class="so-subtitulo">Línea de tiempo de la CPU</p>
            <label class="interruptor interruptor-mini"><input type="checkbox" id="chk-gantt"><span>Congelar</span></label></div>
          <div id="gantt-caja"></div>
          <p class="gantt-nota"><b>Las tareas son cooperativas:</b> una tarea que empezó se ejecuta hasta terminar y ninguna otra la expropia; la prioridad solo decide cuál corre primero en cada tick. <b>Las interrupciones sí cortan el flujo:</b> se atienden antes que las tareas (la NMI antes que todas). Con velocidad x60 el diagrama corre muy rápido: usá x1 o «Congelar».</p>
          <div id="plan-tablas"></div>`;
      }
      $('gantt-caja').innerHTML = gantt();
      $('plan-tablas').innerHTML = `
        <table class="so-tabla"><thead><tr><th>Tarea</th><th>Nombre</th><th>Prior.</th><th>Período</th><th>Veces</th><th>Estado</th></tr></thead><tbody>${tareas}</tbody></table>
        <p class="so-subtitulo">Recurso compartido: la tina (mutex)</p>
        <p class="gantt-nota" style="margin-top:0">Ahora: <b>${esc(s.tina.estado())}</b>. Tomas: ${s.tina.tomas.toLocaleString('es')}, esperas: ${s.tina.esperas.toLocaleString('es')}, violaciones: ${s.tina.violaciones}. Entrada (válvulas) y salida (bomba, centrifugado) nunca la usan a la vez.</p>
        <p class="so-subtitulo">Interrupciones (se atienden antes que las tareas)</p>
        <table class="so-tabla"><thead><tr><th>Línea</th><th>Dispositivo</th><th>Prior.</th><th>Veces</th><th>Última</th></tr></thead><tbody>${irqs}</tbody></table>
        <p style="font-size:12.5px;color:var(--so-suave);margin-top:10px;max-width:60ch">En cada tick de 100 ms el núcleo atiende las interrupciones pendientes y después ejecuta, de mayor a menor prioridad, las tareas cuyo período se cumplió.</p>`;
    }

    $('so-planificador').addEventListener('change', e => {
      if (e.target.id !== 'chk-gantt') return;
      C.congelado = e.target.checked;
      C.trazaCongelada = C.congelado ? s.kernel.traza.slice() : null;
      C.tickCongelado = s.kernel.ticks;
      C.render();
    });

    // ---------------- Balanza (con la tapa abierta y un ciclo en marcha) ----------------
    function renderBalanza() {
      const caja = $('balanza');
      if (!caja) return;
      const visible = s.ciclo.activo() && s.sensores.tapa.abierta;
      caja.hidden = !visible;
      if (!visible) return;
      const b = s.sensores.balanza();
      if (b.ropaKg == null) {
        $('balanza-cuenta').innerHTML = `<b>${u.kg(b.pesoKg, 2)} kg</b> = tambor ${u.kg(b.taraKg, 0)} + agua y ropa`;
        $('balanza-margen').textContent = 'La ropa todavía no se midió (el pesaje no terminó).';
        caja.classList.remove('sobra');
        return;
      }
      $('balanza-cuenta').innerHTML = `<b>${u.kg(b.pesoKg, 2)} kg</b> = tambor ${u.kg(b.taraKg, 0)} + agua ${u.kg(b.aguaKg)} + ropa ${u.kg(b.ropaKg)}`;
      const lim = b.limiteKg === 0 ? 'tambor vacío' : `${u.kg(b.limiteKg, 0)} kg`;
      const sobra = b.margenKg < -s.ciclo.toleranciaKg();
      $('balanza-margen').textContent = sobra
        ? `Límite de ropa: ${lim}. Sobran ${u.kg(-b.margenKg)} kg: hay que sacar ropa.`
        : `Límite de ropa: ${lim}. Faltan ${u.kg(Math.max(0, b.margenKg))} kg para llegar.`;
      caja.classList.toggle('sobra', sobra);
    }

    // ---------------- Cabecera ----------------
    C.render = function () {
      renderBalanza();
      const ci = s.ciclo, k = s.kernel;
      const v = ci.estadoVisible();
      const chip = $('so-estado');
      const motivo = ci.motivoPausa();
      const textos = { EN_MARCHA: 'En marcha', REPOSO: 'Reposo', PROGRAMADO: 'Programado', FIN: 'Fin', APAGADO: 'Apagado', SIN_ENERGIA: 'Sin energía' };
      chip.textContent = v === 'PAUSA' ? `Pausa: ${motivo}` : (textos[v] || v);
      chip.className = 'so-estado' + (v === 'EN_MARCHA' ? ' marcha' : v === 'PAUSA' ? (motivo === 'error' || motivo === 'sobrecarga' ? ' error' : ' pausa') : v === 'SIN_ENERGIA' ? ' sinluz' : '');
      $('so-reloj').textContent = u.hora(k.relojMs);
      $('so-ticks').textContent = k.ticks.toLocaleString('es');
      $('so-paso').textContent = !k.enEjecucion ? 'CPU sin energía' : ci.activo() && ci.paso ? `${ci.indice + 1} de ${ci.plan.length}: ${L.nombrePaso(ci.paso)}` : 'sin programa';
      if (C.vista === 'ciclo') vistaCiclo();
      else if (C.vista === 'sensores') vistaSensores();
      else if (C.vista === 'planificador') vistaPlanificador();
      else vistaMemoria();
    };

    mostrar('ciclo');
    return C;
  };
})(globalThis.LAVACRAN = globalThis.LAVACRAN || {});

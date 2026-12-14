# LAVACRÁN OS

Sistema operativo (simulado) de un **lavarropas de carga superior de 10 kg**, marca Alacrán Group.
Proyecto de la materia Sistemas Operativos. Prototipo 1.

**Pruébalo en el navegador:** https://angelitot.github.io/Proyecto-de-Lavarropas---Sistema-Operativo/
También funciona sin internet: descarga el repositorio y abre `index.html` con doble clic.

**Pruebas automáticas:** [`pruebas.html`](pruebas.html) verifica las 46 reglas acordadas en segundos.

![Simulador LAVACRÁN: panel, lavarropas por dentro, mesa de pruebas y consola del sistema operativo](docs/img/simulador.jpg)

## Qué hay en la pantalla

- **Panel de control**: perilla con 9 programas, pantalla digital y teclas (Temp., Nivel, Centrif., Diferido, M1–M3, Inicio/Pausa).
- **El lavarropas**: se ve el agua subir, la ropa girar, el vapor, la resistencia y el motor. «Ver por dentro» vuelve transparente el gabinete y muestra cada sensor con su lectura.
- **Mesa de pruebas**: simula el mundo real: cargar ropa (también una cantidad al azar, de 0,5 a 15 kg), abrir la tapa, cortar la luz, cerrar la canilla, tapar el desagote, amontonar la ropa.
- **Sistema operativo**: el plan de pasos del ciclo, los sensores, la memoria (RAM contra EEPROM) y el registro de todo lo que decide el SO.

La simulación corre a x60 (1 minuto de lavado = 1 segundo). «Adelantar fase» salta al paso siguiente.

## Funciones y dónde están en el código

| # | Función | Cómo se comporta | Código |
|---|---|---|---|
| 1 | Panel de control digital | Programa, temperatura, nivel y centrifugado desde la perilla y las teclas | `js/panel/control.js`, `js/panel/panel.js` |
| 2 | Sensor automático de carga | Pesa la ropa 20 s antes de cargar agua y adapta agua y duración | `js/sensores/sensores.js` |
| 3 | Ajuste automático del nivel | 20 L + 5 L por kg (entre 25 y 70 L). Mientras lava, repone el agua que absorbe la ropa | `js/sensores/sensores.js`, `js/nucleo/ciclo.js` |
| 4 | Lavado con vapor | Programa Vapor / Higiene: lava a 40 °C y después 12 min de vapor a ~75 °C | `js/nucleo/programas.js`, `js/nucleo/ciclo.js` |
| 5 | Lavado rápido | Hasta 3 kg, termina en menos de 30 min | `js/nucleo/programas.js` |
| 6 | Autolimpieza del tambor | Solo con el tambor vacío. Avisa cada 30 lavados | `js/nucleo/programas.js`, `js/panel/memoria.js` |
| 7 | Inicio diferido | "Inicia en X horas": de 30 min a 24 h | `js/panel/diferido.js` |
| 8 | Carga desequilibrada (excede el kilaje) | Máximo 10 kg; Sintéticos 5 kg, Delicado y Rápido 3 kg. Código E3, que en pantalla se muestra como «Función 8» | `js/sensores/sensores.js` |
| 9 | Tapa de cierre suave | Nunca se traba. Abrir = pausa; cerrar = sigue solo | `js/seguridad/tapa.js` |
| + | Memoria de programas | M1, M2, M3 (mantener 1,5 s para guardar) y recuerda el último usado | `js/panel/memoria.js` |
| + | Selección de temperatura | Fría, 30, 40 y 60 °C. El agua entra fría y la resistencia la calienta | `js/nucleo/ciclo.js` |
| + | Centrifugado ajustable | Sin, 400, 600 y 800 rpm. Se puede cambiar con el programa en marcha | `js/panel/control.js` |
| + | Agregar ropa en marcha | En cualquier momento. Si pasa el límite se detiene hasta que se saque el exceso | `js/sensores/sensores.js` |
| + | Corte de luz | Hasta 19:59 continúa donde quedó; desde 20:00 desagota y reinicia el programa | `js/seguridad/energia.js` |
| + | Desbalance al centrifugar (E4, función extra) | Redistribuye la ropa hasta 3 veces; si no puede, centrifuga a 400 rpm (E4) | `js/nucleo/ciclo.js` |
| + | Fallas | E1 falta de agua, E2 desagote tapado | `js/seguridad/alarmas.js` |

Las reglas completas y los valores técnicos están en [`docs/especificacion.md`](docs/especificacion.md).
Cómo funciona por dentro (planificador, interrupciones, máquina de estados) está en [`docs/arquitectura.md`](docs/arquitectura.md).
Dónde está cada función del profesor (pantalla, código y prueba) está en [`docs/trazabilidad.md`](docs/trazabilidad.md).
Para usarlo: [`docs/manual.md`](docs/manual.md) y qué hace cada botón en [`docs/botones-y-funciones.md`](docs/botones-y-funciones.md). Imágenes de los diagramas: [`docs/diagramas.md`](docs/diagramas.md).

## Reparto para el examen

Cada integrante explica una parte del trabajo práctico y las funciones del sistema que la usan. El detalle de cada parte (cómo funciona, el código y las preguntas probables) está en [`docs/partes-por-integrante.md`](docs/partes-por-integrante.md).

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

## Cómo trabajar con GitHub

Resumen (la guía paso a paso, también con GitHub Desktop, está en [`docs/guia-git.md`](docs/guia-git.md)):

```bash
git clone https://github.com/Angelitot/Proyecto-de-Lavarropas---Sistema-Operativo.git
cd Proyecto-de-Lavarropas---Sistema-Operativo
git switch pareja-2-sensores          # tu rama
# ... cambios ...
git add .
git commit -m "Sensores: filtro de mediana para el peso"
git push
```
Después, en GitHub, se abre un Pull Request de tu rama hacia `main` y Angel lo revisa.

## Estructura

```
index.html            simulador
pruebas.html          pruebas automáticas en el navegador
css/estilos.css
js/config.js          todos los valores técnicos en un solo lugar
js/nucleo/            núcleo: reloj, interrupciones, planificador, mutex, ciclo, programas, EEPROM, consola
js/hardware/          lavarropas físico simulado (agua, motor, ropa, sensores, actuadores)
js/sensores/          carga, nivel automático, sobrecarga, desbalance
js/seguridad/         tapa, corte de luz, alarmas
js/panel/             teclas, memoria de programas, inicio diferido, dibujo del panel
js/animacion/         dibujo del lavarropas y mesa de pruebas
tests/                pruebas (también corren con: node tests/correr-en-node.js)
docs/                 especificación, arquitectura, trazabilidad, manual, botones y funciones, partes por integrante, diagramas y guía de Git
assets/               logo de Alacrán Group
```

No hace falta instalar nada: es HTML, CSS y JavaScript puro.

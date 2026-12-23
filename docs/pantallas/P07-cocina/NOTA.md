# P07 · Cocina, su configuración

**Qué resuelve:** a dónde llega cada platillo, cuándo se considera que una comanda va atrasada y si el aparato la lee en voz alta. Empieza por `aprobada.jpg` y `momentos-aprobada.jpg`.

Es el pase de la cocina. Cada estación es un carril de color con su nombre al frente, su comanda colgada del riel y sus platillos encima. La mesa 7 pidió algo de cada parte de la carta, así que siempre se ve qué le toca a quién.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| Un carril | Se adelanta. Abajo salen su nombre, su color y qué prepara |
| Un platillo, y se arrastra a otro carril | Esa parte de la carta cambia de estación. Las dos comandas se acomodan |
| Entradas · Brasa · Del mar · Tacos · Postres · Bebidas | La toma esta estación. Si ya era suya, regresa a la general. Junto a cada una dice quién la tiene hoy |
| Añadir estación | Pregunta «¿Qué va a preparar?». Con ese toque se abre el carril con nombre, color y platillos. «Lo elijo después» la abre vacía |
| El nombre | Se escribe ahí mismo y se ve en el carril letra por letra. No deja repetir uno |
| Un color | Pinta el carril |
| Quitar | Se cierra y lo suyo pasa a la general, y lo dice. También los platillos que iban aparte a ella. La general no se puede quitar |
| Tiempos: el tope ámbar o el rojo | Se arrastra sobre los minutos. Las comandas de arriba cambian de color, se tuestan y se enroscan; el platillo deja de humear |
| Volver a 8 y 14 | Los minutos recomendados |
| Voz: La lee · No suena | Si este aparato lee cada comanda al llegar |
| Oír | La dice de verdad, con la voz del aparato |
| También cuando una se atrasa | Avisa otra vez al llegar al rojo. Si el aparato no suena, no aparece |

Todo se guarda solo y se deshace ahí mismo. Lo que se arrastra de un jalón se deshace de un jalón. No hay nada que confirmar.

## Imágenes
- `aprobada.jpg` la principal: Postres recién añadida, con el flan que ya cayó en su carril
- `momentos-aprobada.jpg`: añadir una estación (¿qué va a preparar?), el flan volando a su carril, las aguas llevadas con el dedo de la Barra a la Brasa, los minutos en 8 y 14 y en 6 y 10, la voz, y quitar Brasa
- `telefono.jpg` · `tablet.jpg` (acostada y de pie) · `terminal.jpg` (1366 y 1024) · `pc-noche.jpg`
- `ligera.jpg`: el pase ya dibujado, de frente, en computadora y teléfono
- `dificiles.jpg`: una sola estación, las seis que caben, nombres largos, nombre repetido, sin conexión, no se guardó, cargando, una estación vacía y un teléfono de 320

Los platillos y las mesas son inventados.

## Piezas
Reales: `Segmentado`, `Menu`, `Interruptor`, `Tarjeta`, `Boton` y la forma de Cajas (`cajas.css`). Paleta Eléctrico. Nuevo, todo en código: el pase, los seis platillos, la comanda que envejece y la regla de minutos.

**Ligera:** el pase y los platillos son diez dibujos: unos 110 KB de día y otros tantos de noche. Los carriles, los nombres y las comandas se pintan al cambiar algo. Ahí no se arrastran platillos: se cambian con sus casillas.

## Lo que se decidió
- **Un tiempo para toda la cocina, no uno por estación.** Una bebida tarda menos que un corte, pero un solo ajuste se entiende de un vistazo. Si la barra lo pide, se le pone el suyo después sin rehacer la pantalla.
- **La voz viene apagada.** Es de cada aparato: se prende una vez en la tableta de la cocina y las demás siguen calladas.
- **Los minutos son los mismos de la Cocina de diario** (8 y 14). Al moverlos aquí, allá cambian los colores al momento.

## Reglas que no llevan botón
- Cambiar de estación vale desde la próxima comanda. Lo que ya está en la cocina se queda donde llegó.
- Los minutos sí valen para las que ya están en cocina.
- La meta es el minuto rojo, como en la Cocina de diario. No hay un tercer número.
- En el teléfono se ve un carril a la vez, con su vecino asomado, y se elige con su botón. Ahí lo cómodo es cambiar los platillos con las casillas.
- Caben hasta seis estaciones. Con seis, el botón de añadir se quita y lo dice.
- Siempre hay una estación general, que recibe lo nuevo de la carta.
- Se reparte por parte de la carta. El platillo que va a otro lado (el postre frío que sale de la barra) se cambia en su ficha, en Carta (P17), y manda sobre su parte. Aquí se dice chico junto a ella: «2 van a Barra».
- La Cocina de diario se ve igual. Con más de cuatro estaciones, sus botones pasan al menú para que quepan en la tableta.
- Si se quita una estación a medio servicio, lo que ya tenía en el fuego conserva su nombre hasta salir.

## Ya funciona
Guarda en el aparato, sigue ahí al recargar, y la Cocina de diario lee de aquí sus estaciones, sus minutos y su voz. Cómo se une está en `ENTREGA.md`.

## El motor
Ya guarda las estaciones y a cuál va cada parte de la carta (`estaciones_preparacion`, `categorias.estacion_preparacion_id`), y los dos minutos con las llaves del viejo. Falta por dónde verlas y cambiarlas: la firma está en `D:\mpos-tmp\equipo\firmas\P07.ts`. «Hoy salen en 11 min» es el promedio de muestra que ya enseña Cocina; con el motor no aparece hasta que haya de dónde sacarlo.

## Sin comprobar
Un aparato de verdad, lector de pantalla, otros navegadores y oír la voz en la cocina con ruido.

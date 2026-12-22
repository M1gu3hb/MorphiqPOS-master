# P24 · Abrir caja y varias cajas

**Qué resuelve:** qué caja uso, con cuánto abre, quién tiene cada una y qué hacer con la que se quedó abierta de otro día. Empieza por `pc.jpg`, `ayer.jpg` y `momentos.jpg`.

La caja de este aparato está bajo la pantalla. Las demás, apiladas, con la llave y las iniciales de quien las tiene.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| $1,000 · $2,000 · $3,000 · Otro | El cajón se llena con esos billetes. «Otro» saca el teclado |
| Abrir Barra | El cajón se cierra, la llave queda con tus iniciales y sigue «Empezar a cobrar» |
| Una caja libre | Pasa bajo la pantalla |
| Una caja de otra persona | Dice quién, desde cuándo y dónde. Se trae o se deja |
| Traer a este aparato | Cambia de lugar con la tuya. El otro aparato se queda sin caja. Se puede deshacer |
| La que sigue abierta de ayer | Pantalla apagada y su tira de papel con la fecha. No cobra hasta hacer su corte. Mientras, se puede usar otra |

Al terminar ese corte, la pantalla vuelve a «Barra abre con…».

## Imágenes
- `pc.jpg` la principal · `ayer.jpg` · `momentos.jpg` otra cantidad, ya abierta, la tiene alguien, traída · `una-caja.jpg` el negocio con una sola
- `telefono.jpg` · `tablet.jpg` · `tablet-de-pie.jpg` · `terminal.jpg` · `terminal-1024.jpg` · `pc-noche.jpg`
- `ligera.jpg` y `ligera-otros.jpg`: el mostrador de frente, ya dibujado, con nombres, iniciales y fecha encima. Sin 3D.
- `telefono-otros.jpg`: ligera, de noche, no se abrió y el más angosto (320).
- `dificiles.jpg`: todas ocupadas, nombres larguísimos con siete dígitos, cargando y no se abrió.

Las personas y las cajas son inventadas.

## Piezas
Fondo, navegación, `Tarjeta`, `Boton`, `Cifra`, `Segmentado` y `Teclado` reales. Paleta Uva. Los cajones son código (`boceto/cajones.ts`). Un solo botón negro: el paso que sigue.

## Decide Miguel
1. **Traer una caja ajena.** Recomiendo que gerencia lo haga sola y los demás con PIN, y que el turno siga siendo de quien la abrió. Lo segundo ya está dibujado; el PIN, no.
2. **Cuántas cajas a la vez.** Está dibujado con cuatro. Recomiendo que el número salga de las cajas que el negocio dé de alta.

## Falta al construir
- La cantidad que sale puesta debe ser la que dejó el último corte. Si se cambia, el motor ya anota la diferencia; no está dibujado cómo se avisa.
- El PIN de quien no puede abrir solo: no está dibujado.
- Traer una caja: no encontré ese comando en el motor. Necesita permiso, auditoría y que dos aparatos no la tomen a la vez.
- Si es más vieja que ayer, en grande va el día («Viernes»).
- La ligera usa una imagen por caso. En la app, piezas sueltas por caja y color.
- Más de cuatro cajas, un aparato y un lector de pantalla de verdad.

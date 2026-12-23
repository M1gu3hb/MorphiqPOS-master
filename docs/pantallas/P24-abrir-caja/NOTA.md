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

## Construida el 22-12-2026
Sale en **Cobrar** y en **Corte** cuando este aparato no tiene caja abierta. En Corte, el botón «Cajas» enseña las demás.

- `src/routes/piezas/abrir-caja.tsx`, `src/ui/mostrador.tsx` (3D), `src/ui/mostrador-de-frente.tsx` (ligera), `src/maqueta/cajones*.ts`, `src/data/cajas.ts` y `src/site/cajas.ts`.
- **Para verla:** panel de la demostración → «La caja al empezar»: Abierta, Cerrada, De ayer, Ocupadas.
- **Ligera:** un dibujo de día y otro de noche con las piezas sueltas (`assets/cajas/`). El color de cada caja se pone al momento, con la misma luz que en 3D. Si cambian los cajones: `node scripts/imagenes-cajas.mjs`.

**Así quedó lo que faltaba decidir**
- Abren la dueña y la caja. A los demás les pide el PIN de gerencia.
- Traer la caja de otro pide gerencia. El turno sigue siendo de quien la abrió.
- Sale puesta la cantidad que dejó el último corte. Si no es la misma, dice cuánto falta o sobra.
- Si es más vieja que ayer, dice el día («desde el viernes»).

## Falta
- «Cargando» y «Sin red, por guardar»: salen cuando la pantalla se conecte al servidor. Hoy no espera a nadie.
- Agregar y quitar cajas, y fijar una sola vez con cuánto abren: P05.
- Un aparato y un lector de pantalla de verdad.

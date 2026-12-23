# P05 · Caja

**Qué resuelve:** cuáles cajas hay y con cuánto abren. Se deja puesto una vez y ya. Empieza por `pc.jpg` y `momentos.jpg`.

Usa el mismo mostrador de «Abrir caja» (P24). La caja que se toca pasa bajo la pantalla con su cajón abierto y ese dinero adentro.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| $1,000 · $2,000 · $3,000 · Otro | Todas abren con eso, desde hoy. El cajón se llena con esos billetes. «Otro» se guarda con «Listo»: irse antes la deja como estaba |
| Añadir caja | Un toque: cae una caja nueva, con el lugar y el color que siguen. El nombre queda listo para escribirse encima. Caben cuatro; con la cuarta, el botón se va |
| Una caja | Se abre ahí mismo: nombre, color y quitar |
| Como todas · Otro | La excepción: esa caja abre con otra cantidad. Su monto se ve en la lista |
| Los puntitos, y se arrastra | Cambia de lugar. Es el mismo orden en «Abrir caja» |
| Quitar | Se va, con «Deshacer». Si su último corte dejó dinero, lo dice: «Ahí quedaron $1,750». Con turno abierto, no: dice quién la tiene y desde cuándo |
| Un nombre que ya existe | Tiembla y lo dice. No se guarda: se queda el que tenía |
| Retiros y corte | Lo que se toca una vez en la vida, en su propia vista |

Todo se guarda solo. Un solo botón negro: Añadir caja.

Con una sola caja no hay «Todas», ni orden, ni quitar.

**En retiros y corte:** desde cuánto pide PIN un retiro, quién le paga a proveedores, quién cancela lo ya enviado, qué parte de la propina va a cocina, la comisión de la terminal, en qué sale el corte y si la caja ve los costos.

## Imágenes
- `pc.jpg` la principal · `momentos.jpg` otra cantidad, añadir, color, una distinta, ordenar, quitar, con turno abierto · `retiros-y-corte.jpg`
- `ya-puesto.jpg`: «Abrir caja» con el monto ya puesto. Un toque y se empieza a cobrar.
- `telefono.jpg` · `telefono-otros.jpg` · `tablet.jpg` · `tablet-de-pie.jpg` · `terminal.jpg` · `terminal-1024.jpg` · `pc-noche.jpg`
- `ligera.jpg`: el mostrador de frente, sin 3D. A la izquierda, Cajas; a la derecha, Corte
- `dificiles.jpg`: una sola caja, las cuatro que caben, nombres largos con seis cifras, nombre repetido, sin conexión, no se guardó y cargando

Las personas y las cajas son inventadas.

## Piezas
El mostrador, los cajones y la ligera de P24, sin cambios. `Tarjeta`, `Boton`, `Segmentado`, `Selector`, `Interruptor`, `Deslizador` y `Teclado` reales. Paleta Eléctrico. Lo nuevo es código (`boceto/adornos.ts`): el candado sobre los billetes y los dos tarros de propina.

**Ligera:** «Cajas» usa el dibujo que ya existe. El candado y los tarros tienen el suyo en `assets/cajas/`, de día y de noche; se dibujan con `scripts/imagenes-cajas.mjs`.

## Decide Miguel
**El monto fijo manda.** Hoy «Abrir caja» propone lo que dejó el último corte. Con esto propondría siempre el fijo, y si el corte dejó otra cantidad, lo diría en una línea. Lo recomiendo.

## Reglas que no llevan botón
- Un retiro siempre pide motivo. A gerencia y a la dueña no les pide PIN.
- Un corte cerrado no se borra: se corrige, y sólo la dueña lo reabre.
- Siempre queda al menos una caja. Quitar una no borra sus cortes.
- Cambiar el monto no toca los turnos ya abiertos.
- La hora en que termina el día está en «El negocio» (P02).

## El motor
Ya están agregar, cambiar, ordenar y quitar cajas, y el monto fijo (`packages/app/src/caja/cajas-del-negocio.ts`). Falta:
- El monto propio de una caja. Hoy es uno para todas.
- «Siempre» en retiros: hoy sólo acepta un número mayor que cero, o nunca.
- Las otras reglas de retiros y corte: quién paga a proveedores, quién cancela lo enviado, la parte de cocina, la comisión, en qué sale el corte y si la caja ve los costos.
- El reparto de `routes/corte.tsx` ya usa 30 % para cocina: ese número saldría de aquí.

## Falta al construir
- `boceto/` es la muestra: guarda en memoria y su ficha de casos (`casos.ts`) sobra.
- `cambios-afuera.patch` toca el mostrador y los cajones compartidos con P24, sólo para sumar el candado y los tarros.
- Ordenar con el teclado y anunciarlo al lector de pantalla.
- Un aparato de verdad.

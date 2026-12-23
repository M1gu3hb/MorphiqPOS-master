# P03 · Ventas y cobro

**Qué resuelve:** cómo se cobra. Propina, descuentos, quién cobra y el IVA, visto en una cuenta de $100. Empieza por `pc.jpg` y `momentos.jpg`.

La cuenta está en papel, sobre su tablita. Lo que se cambia se acomoda en su renglón, la cifra rueda y el marcador amarillo pasa por encima. Al pie cae lo que cambió: las monedas de la propina, el precio de la carta, el gafete del puesto o con qué se paga.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| Ninguna · 10 · 15 · 20 % | Con cuánto sale puesta la propina al cobrar. Caen las monedas exactas. «Ninguna»: el renglón se cierra |
| Uno de los tres que se ofrecen | Se escribe otro y se guarda al salir. Si era el que salía puesto, sigue puesto |
| La elige | Caja y cliente · Sólo caja · También el mesero |
| El deslizador del descuento | Hasta cuánto descuenta ese puesto sin PIN, de 0 a 50 %. En 0, siempre pide PIN |
| Mesero · Caja | De quién es ese tope. Si además tiene un máximo en dinero, lo dice su renglón. Gerencia no tiene: ella da el PIN |
| ¿El mesero también cobra? | Sí, en su nombre · No, sólo caja. Pide el PIN de administración. El último renglón de la cuenta dice quién cobró |
| Efectivo · Tarjeta · Transferencia | Se apaga y se va de la mesa. La última que queda no se puede apagar, y lo dice |
| Al dividir | Partes iguales · Cada quien lo suyo |
| Tus cuentas llevan IVA | **Apagado de fábrica: la cuenta va sin subtotal ni IVA.** Al encenderlo salen 16 %, 8 % frontera y si el precio ya lo trae. **Se ve en el papel y no se guarda** hasta confirmar |
| Encender el IVA · Cambiar a 8 % · Quitar el IVA | Pide el PIN de administración y se guarda. «Dejarlo como está» lo regresa |

Todo se guarda solo y se puede deshacer ahí mismo. Lo único que se confirma es el IVA: por eso el único botón negro sale ahí. Dice en cuánto se cobra lo de $100 y que las cuentas abiertas no cambian, con su número de verdad.

Si el negocio tenía los descuentos o la propina apagados, la pantalla lo dice y ahí mismo se encienden.

## Imágenes
- `pc.jpg` la principal: la propina recién puesta en 15 %
- `momentos.jpg`: sin propina, el tope de la caja, siempre con PIN, sin tarjeta, sin IVA, encenderlo, sumarlo aparte y 8 % en la frontera
- `telefono.jpg` · `tablet.jpg` (acostada y de pie) · `terminal.jpg` (1366 y 1024) · `pc-noche.jpg`
- `ligera.jpg`: la mesa ya dibujada, de frente, en computadora y teléfono
- `dificiles.jpg`: sin conexión, no se guardó, la única forma de pago y un teléfono de 320

La cuenta, la mesera y los precios son inventados. Las sumas cuadran al centavo.

## Piezas
Reales: `Segmentado`, `Deslizador`, `Interruptor`, `Selector`, `Tarjeta`, `Boton`, la hoja del PIN y la forma de Cajas (`cajas.css`). Paleta Eléctrico. Nuevo, todo en código: la tablita, el papel que se acomoda (`maqueta/cuenta-papel.ts`) y lo que cae al pie.

**Ligera:** el mismo papel, pintado una vez al cambiar algo. La mesa y sus cosas son un solo dibujo por tamaño y tema, de unos 160 KB.

## Reglas que no llevan botón
- La propina se calcula sobre lo consumido ya con IVA y no lleva IVA encima.
- Las cuentas abiertas terminan con las reglas con que empezaron.
- El mesero que cobra lo hace a su nombre, y el dinero entra a una caja abierta.
- La propina de cocina, la comisión de la terminal y los retiros están en Cajas (P05). Aquí no se repiten.
- Con «Sólo caja», el mesero ve la propina en la cuenta y no la cambia.
- La hoja del PIN no está en las imágenes: enseña un PIN de prueba.

## Qué falta
- Probarla en un aparato de verdad.

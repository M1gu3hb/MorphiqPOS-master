# P03 · Ventas y cobro

**Qué resuelve:** cómo se cobra. IVA, propina, descuentos y quién cobra, visto en una cuenta de $100. Empieza por `pc.jpg` y `momentos.jpg`.

La cuenta está en papel, sobre su tablita. Lo que se cambia se acomoda en su renglón, la cifra rueda y el marcador amarillo pasa por encima. Al pie cae lo que cambió: las monedas de la propina, el precio de la carta, el gafete del puesto o con qué se paga.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| Ninguna · 10 · 15 · 20 % | Con cuánto sale puesta la propina al cobrar. Caen las monedas exactas. «Ninguna»: el renglón se cierra |
| Uno de los tres que se ofrecen | Se escribe otro y se guarda al salir. Si era el que salía puesto, sigue puesto |
| La elige | Caja y cliente · Sólo caja · También el mesero |
| 16 % · 8 % frontera · Sin IVA | **Se ve en el papel y no se guarda** hasta confirmar |
| El precio ya trae el IVA | Igual: primero se ve. «Lo de $100 se cobra en $116. Las 6 cuentas abiertas no cambian.» |
| Sumar el IVA · Cambiar a 8 % | Pide el PIN de la dueña o de administración y se guarda. «Dejarlo como está» lo regresa |
| El deslizador del descuento | Hasta cuánto descuenta ese puesto sin PIN, de 0 a 50 %. En 0, siempre pide PIN |
| Mesero · Caja | De quién es ese tope. Gerencia no tiene: ella da el PIN |
| ¿El mesero también cobra? | Sí, en su nombre · No, sólo caja. El último renglón de la cuenta dice quién cobró |
| Efectivo · Tarjeta · Transferencia | Se apaga y se va de la mesa. La última que queda no se puede apagar, y lo dice |
| Al dividir | Partes iguales · Cada quien lo suyo |

Todo se guarda solo y se puede deshacer ahí mismo. Lo único que se confirma es el IVA: por eso el único botón negro sale ahí.

## Imágenes
- `pc.jpg` la principal: la propina recién puesta en 15 %
- `momentos.jpg`: otra propina, sin propina, 8 % en la frontera, el tope de la caja, siempre con PIN, sin tarjeta, sólo caja cobra y sin IVA. El IVA sumado aparte está en `telefono.jpg` y `terminal.jpg`
- `telefono.jpg` · `tablet.jpg` (acostada y de pie) · `terminal.jpg` (1366 y 1024) · `pc-noche.jpg`
- `ligera.jpg`: la mesa ya dibujada, de frente, en computadora y teléfono
- `dificiles.jpg`: sin conexión, no se guardó, cargando, la única forma de pago y un teléfono de 320

La cuenta, la mesera y los precios son inventados. Las sumas cuadran al centavo.

## Piezas
Reales: `Segmentado`, `Deslizador`, `Interruptor`, `Selector`, `Tarjeta`, `Boton` y la forma de Cajas (`cajas.css`). Paleta Eléctrico. Nuevo, todo en código: la tablita, el papel que se acomoda (`boceto/p03/papel.ts`) y lo que cae al pie.

**Ligera:** el mismo papel, pintado una vez al cambiar algo. La mesa y sus cosas son trece dibujos: unos 160 KB de día y otros tantos de noche.

## Decide Miguel
**La propina de fábrica: 10 %, ya puesta.** Así cobra hoy la demostración. Como sale puesta, conviene que el cliente la vea y la pueda quitar: por eso «La elige» empieza en «Caja y cliente». Recomiendo dejarlo así.

## Reglas que no llevan botón
- La propina se calcula sobre lo consumido ya con IVA, igual que hoy en Cobrar, y no lleva IVA encima.
- Las cuentas abiertas terminan con las reglas con que empezaron.
- El mesero que cobra lo hace con tarjeta o efectivo, a su nombre, y el dinero entra a una caja abierta.
- La propina de cocina, la comisión de la terminal y los retiros están en Cajas (P05). Aquí no se repiten.

## El motor
Ya calcula el IVA incluido o aparte y revisa el tope de descuento de cada puesto. Falta:
- Guardar todo esto: hoy el IVA y los topes se leen, pero no hay por dónde cambiarlos.
- **Que el mesero pueda cobrar.** Hoy sólo cobran caja y gerencia (`venta/cobrar.ts`).
- Apagar una forma de pago por negocio: hoy son fijas.
- Guardar las propinas que se ofrecen, cuál sale puesta y quién la elige.
- Que la cuenta abierta recuerde su IVA.

## Falta al construir
- `boceto/` es la muestra: guarda en memoria y su ficha de casos (`casos.ts`) sobra. Además de esa carpeta, sólo lleva una entrada en `site/routes.ts` y una línea en `app.css`.
- El PIN al confirmar el IVA es la hoja «Lo autoriza gerencia» que ya existe. La muestra todavía no la abre, y no está en las imágenes porque esa hoja enseña un PIN de prueba.
- El tope de descuento y «Al dividir» se mudan aquí desde el panel de la demostración.
- En Cobrar, «Cambiar porcentajes» trae a esta pantalla.
- Un aparato de verdad.

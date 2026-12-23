# P26 · Portal del comensal

Imagen principal: `telefono.jpg`. También: `momentos.jpg`, `telefono-noche.jpg`, `tallas.jpg` (360, 320 y computadora), `ligera.jpg`, `dificiles.jpg`.
No hay `pc`, `tablet` ni `terminal`: es sólo para el teléfono del cliente. Si alguien lo abre en una computadora, se queda del ancho de un teléfono (última de `tallas.jpg`).

## Qué resuelve

El cliente lee el código de su mesa y desde su teléfono ve la carta, pide junto con los demás, llama a su mesero, pide la cuenta con su propina y dice cómo estuvo. No instala nada ni crea una cuenta.

La idea que lo une: **su mesa**. Es la misma mesa del mapa del mesero, vista desde arriba. Cada silla se enciende con el color de quien ya abrió el código, y lo que pide cada quien cae enfrente de su lugar. Con eso se ve quién ya pidió y quién falta.

## Qué pasa al tocar

- **La carta.** El nombre de la sección es el título y también el menú: tocar «Brasa» baja a Brasa. Cada sección sube con su color, el mismo que ya tiene en Orden.
- **Más (+).** Un toque lo suma y vuela a su lugar de la mesa. Si el platillo pide término, primero se abre para elegirlo. Las iniciales dicen quién de la mesa ya lo pidió.
- **El platillo.** Lo que no quiere se tacha. Los extras dicen cuánto suman. La alergia se escribe una vez y va en todo lo que pida ese teléfono.
- **Mesa 5.** Un plato con aro es algo que todavía no se pide. Al pedir, el plato se sirve pálido y toma color cuando la cocina lo termina. Debajo va la misma línea de paradas de Orden.
- **Llamar.** Un toque avisa, otro lo cancela. En el mapa del mesero es la señal que ya existe.
- **Cuenta.** El papel con todo, la propina y cuánto fue lo suyo. «Mejor la dejo al pagar» la quita del total.
- **¿Cómo estuvo?** Entre mejor, más limpio queda el plato. Con «Mal» o «Regular» la pregunta cambia a qué pasó.

Cada quien quita sólo lo suyo.

## Decide Miguel

1. **¿Quién suelta el pedido a la cocina?** Recomiendo que **el mesero lo confirme** (así viene dibujado). Evita pedidos de broma y errores; quien quiera que salga directo lo cambia en «Portal QR».
2. **¿Se le pide el nombre al cliente?** Recomiendo que **sea opcional**: entra sin escribir nada como «Teléfono 4» y lo cambia con el lápiz si quiere.
3. **¿Mostrar cuánto fue lo de cada quien?** Recomiendo que **sí, sólo como dato**. Se sigue cobrando una cuenta por mesa; dividirla se hace en Cobrar.
4. **¿Abre con una propina ya elegida?** Recomiendo que **no** (así funciona el boceto: en la imagen ya tocaron 15 %; sin tocar se ve en `tallas.jpg`). Que la ponga el cliente y nadie sienta que se la cobraron.

## El motor

Existe en el motor viejo y hay que traerlo revisado: código por mesa, pedido compartido (un pedido por mesa, 60 renglones, se borra a las 3 horas sin movimiento), avisos de ordenar, ayuda y cuenta, propina, calificación de 1 a 5 y lo que se prende o se apaga.

Falta:
- El **nombre** del cliente. Hoy sólo sabe «Teléfono 2», por orden de llegada.
- **Quién pidió cada cosa después de mandarla.** Hoy se pierde al salir a cocina; sin eso no se puede decir «lo que pediste tú» ni dejar los platos en su lugar.
- **En qué silla va cada quien.** Por ahora sería por orden de llegada.
- La **alergia de una persona**. Hoy se anota al abrir la mesa o en cada platillo. Tampoco encontré alérgenos por platillo, así que la carta no advierte nada: sólo lleva la nota.
- La **parada de cocina** hacia el teléfono del cliente.

## Falta al construir

- Es público: va fuera de la puerta de la muestra, con límite de intentos y con todo validado en el servidor.
- «Buscar», «Cambiar mi nombre», «Otra» propina y «Ver la carta mientras» están dibujados, pero sus pasos no.
- El teléfono del cliente no debe sonar: sus gestos sólo vibran.
- `Recorrido` está copiado en el boceto; se saca a su archivo para que lo usen Orden y el portal.
- Otro idioma queda como idea.
- La foto del platillo la dibuja otro compañero. De fábrica no hay fotos y esta carta está pensada para verse bien sin ellas.

## Lo que medí

- La página pesa 185 KB comprimida, con letra incluida, sin 3D ni WebGL. No carga el punto de venta.
- Contraste, de día y de noche: textos de 4.5 o más y nombres apagados de las secciones, que son grandes, de 3.9 o más. En la carta lo calculé con los colores; en La cuenta, sobre la imagen.
- En 320, 360 y 390 nada se sale y todo botón mide 44 o más.

# P04 · Ticket y folios

**Qué resuelve:** decidir qué dice cada papel viendo el papel, no una lista de interruptores. Empieza por `lamina.jpg`.

No hay «antes»: esta pantalla no existe hoy.

## Qué pasa al tocar
- **Un renglón del ticket:** sale del papel, el ticket se acorta y su tira cae a un lado. Tocar la tira lo regresa a su lugar. La impresora no se mueve.
- **Se pueden quitar:** logo, sucursal, dirección, teléfono, RFC, quién atendió, cliente, subtotal e IVA, forma de pago, código QR y mensaje. **No se quitan:** mesa y orden, fecha, platillos y total.
- **Rollo 58 / 80:** cambian el papel y el rollo que se ve por la ventana.
- **Siguiente folio:** cada rueda sube su cifra. Nunca baja.
- **Papel:** ticket, precuenta, comanda y corte. La comanda sólo enseña rollo y copias.
- **Teléfono:** el ticket ocupa la pantalla; los ajustes suben en una hoja.

## Piezas
`PapelImpreso` y `papeles.ts` (el mismo papel que se imprime), `Segmentado`, `Contador`, `CAMPO`, `Boton`, `Tarjeta`, `Hoja`. Paleta Eléctrico. La impresora está hecha con código (`boceto/impresora.js`), con la luz de los demás objetos; pesa 12 KB por imagen.

## Falta al construir
- «Imprimir prueba» y «Guardar en PDF» son sólo dibujo en el boceto. Al construir: la hoja sale, se corta y se imprime de verdad (`ui/impresion.tsx`).
- Darle clave a cada parte en `papeles.ts`, para que quitar un renglón cambie igual la pantalla, la térmica y el PDF.
- Los renglones de la comanda y del corte: en el boceto sólo se ven.
- Que el servidor rechace un folio menor al último usado, no sólo la pantalla.
- Oscuro, Calma, teclado, lector de pantalla y un aparato real: sin probar.
- Dirección, teléfono, RFC y nombres son de ejemplo.

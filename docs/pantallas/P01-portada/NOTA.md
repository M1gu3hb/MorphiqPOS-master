# P01 · Portada de la configuración

**Qué resuelve:** encontrar qué cambiar viendo el restaurante, no una lista gris. Empieza por `pc-despues.jpg` y `negocios.jpg`.

No hay «antes»: esta pantalla no existe hoy.

## La maqueta es del negocio (pedido de Miguel, 22-12-2026)
| Se cambia en | Cambia en la maqueta |
|---|---|
| El negocio: logo y nombre | El letrero y el ticket |
| El negocio: dirección | La placa al frente de la base |
| Apariencia: paleta | Zoclo, sillas, lámparas, mandiles, cocina, pintura y el fondo de la pantalla |
| Apariencia: día o noche | De noche se prenden las lámparas |

Mientras no se personaliza, lleva el logo y el nombre de MorphiqPOS. «Fonda Maíz» y «La Lumbre» son inventados.

## Qué pasa al tocar
- **Un objeto, o su renglón:** se levanta, se acerca y se vuelve el encabezado de su sección (`momentos.jpg`). Al volver, regresa a su lugar.
- **Lo que falta por configurar está sin luz.** Al terminarlo, recupera su color.
- **Seguir con…:** lleva a lo siguiente que falta.
- **Buscar «quitar teléfono del ticket»:** da el interruptor ahí mismo, sin entrar a la sección.
- **Teléfono:** la maqueta arriba; mandan el buscador y la lista.

## Los trece objetos
Letrero (El negocio), mesa (Salón), pase (Cocina), código en la mesa (Portal QR), repisa y báscula (Catálogo e insumos), terminal (Ventas y cobro), impresora (Ticket y folios), cajón (Caja), mandiles (Personas y permisos), tablet (Aparatos), campana (Avisos y sonido), bote de pintura (Apariencia), caja de archivo (Datos).

## Piezas
Fondo, navegación, `Boton`, `Interruptor`, cristal y tinta reales. Paleta Eléctrico, la de Ticket y folios. La maqueta es código (`boceto/restaurante.js`), con la luz de estudio de los demás objetos; cada imagen pesa entre 80 y 91 KB.

## Falta al construir
- La maqueta en vivo, cargada aparte; en equipos lentos y en Calma, la imagen. Con logo propio, esa imagen se hace una vez y se guarda.
- Los colores salen de la paleta fija que ya existe en `prefs.ts`, no de un ajuste nuevo.
- Sólo se ofrecen las secciones ya construidas. Hoy es una, Ticket y folios: las demás salen conforme existan.
- «Falta» y los valores de cada renglón deben salir de datos. En el boceto son de ejemplo.
- Un nombre largo y un logo muy ancho en el letrero.
- Teclado, lector de pantalla, Calma, contraste medido y un aparato real: sin probar.

# P02 · El negocio

**Qué resuelve:** que el dueño ponga su nombre, su logo y su dirección viéndolos ya puestos en su local y en su ticket. Empieza por `pc.jpg` y `momentos.jpg`.

No hay «antes»: esta pantalla no existe hoy. Se llega tocando el letrero de la portada.

## Qué pasa al tocar
| Se cambia | Se ve al momento en |
|---|---|
| Nombre | El letrero, la cabeza del ticket y, si no hay logo, los tres fondos |
| Logo | El letrero (el de fondo oscuro), el ticket (el de una tinta) y la pantalla (el claro) |
| Dirección | La placa de la calle, el canto de la banqueta y el ticket |
| Teléfono y RFC | Su renglón del ticket |
| Meta del día | La cifra, junto a lo que se vendió ayer |
| Hora en que cambia el día | Mientras se mueve, la fachada toma la luz de esa hora |

- **Se guarda solo.** «Guardado · Deshacer» sale junto a lo que se tocó.
- **Un logo, tres fondos.** De uno solo salen los tres; tocar uno cambia sólo ése.
- **La portada también cambia:** `portada.jpg` es la miniatura con el negocio ya puesto, su dirección y su ticket.
- **Teléfono:** cada dato abre su hoja con el teclado. Con nombre y dirección se ve el letrero; con teléfono y RFC, el ticket.

## Imágenes
- `pc.jpg` la principal · `momentos.jpg` escribir, poner logo, cambiar dirección, mover la hora · `portada.jpg`
- `telefono.jpg` · `tablet.jpg` · `tablet-de-pie.jpg` · `terminal.jpg` · `terminal-1024.jpg` · `pc-noche.jpg`
- `ligera.jpg` y `ligera-noche.jpg`: la fachada de frente, ya dibujada, con el nombre y el logo encima. Sin 3D.
- `telefono-otros.jpg`: ligera, de noche y el más angosto (320).
- `dificiles.jpg`: nombre larguísimo (dos renglones), logo muy ancho (sube arriba del nombre) y sin logo (va el nombre).
- `faltantes.jpg`: correo y horario; el logo que ya trae el nombre, quitarlo, el que no se lee en el ticket y el archivo que no sirve; cargando, sin conexión y no se guardó. Cada aviso, junto a su dato. 

«Fonda Maíz», «Marea Alta» y «La Perla del Pacífico» son inventados.

## Piezas
Fondo, navegación, `Tarjeta`, `Boton`, `Cifra`, `Deslizador`, campos y ticket reales. Paleta Eléctrico, la de la configuración. La fachada es código (`boceto/fachada.ts`) con el mismo taller de la maqueta de la portada. Un solo botón negro: el del logo.

## Construida el 22-12-2026
`src/routes/el-negocio.tsx`, `src/ui/fachada.tsx`, `src/maqueta/fachada.ts`, `src/site/negocio-vivo.ts` y `src/site/logo-negocio.ts`.

**Distinto de la imagen:** el «Guardado · Deshacer» de la meta va debajo de «Ayer vendiste», porque la cifra es larga.

**Lo de `faltantes.jpg`, construido el mismo día:** correo y horario; el logo que ya trae el nombre; quitar el logo; el que no se lee en el ticket; el archivo que no sirve (hasta 5 MB) y lo que no se pudo guardar en el aparato. «Cargando» y «Sin conexión» llegan con el servidor.

## Falta
- Guardar en el servidor: el comando con permiso, su auditoría y la sucursal desde la sesión.
- Un aparato y un lector de pantalla de verdad.

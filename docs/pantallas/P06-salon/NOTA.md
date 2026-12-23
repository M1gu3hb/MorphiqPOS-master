# P06 · Salón (el editor de mesas)

**Qué resuelve:** poner, mover, agrandar, nombrar y quitar mesas con el dedo o el mouse, en uno o varios pisos. Empieza por `pc.jpg` y `momentos.jpg`.

El plano y las mesas son los de hoy, en el mismo lugar y del mismo tamaño. Fuera de la edición no cambia nada.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| Añadir mesa | Cae sola en el mejor hueco, con el número que sigue y la forma y sillas más usadas ahí. Tres toques, tres mesas |
| Una forma, y se arrastra | La huella punteada dice dónde va a caer |
| Una mesa | Sale su esquina y su ficha, y nada más |
| La esquina | Se jala: la mesa crece y suma sillas, con las personas a la vista |
| Una silla de la mesa elegida | Se pasa a otro lado |
| El número | Se escribe ahí mismo: número o nombre. Si ya existe, tiembla y dice dónde está la otra |
| Acomodar | Ordena todo lo que se ve. Con una mesa o sección elegida, sólo su sección |
| El nombre de una sección, y se arrastra arriba | Se vuelve su propia pestaña. De regreso al plano, se junta |
| El interruptor de una sección | La cierra, por ejemplo la terraza cuando llueve: sus mesas dejan de salir en Mesas. No se borra nada: al prenderlo vuelven igual. Con mesas ocupadas no se puede |
| + | Piso nuevo, con el nombre listo para escribirse |
| Quitar | Se va, con «Deshacer». Con cuenta abierta o unida, no: dice por qué y lleva a la mesa |

Todo se guarda solo. Deshacer y rehacer, siempre arriba.

## Imágenes
- `pc.jpg` la principal · `momentos.jpg` añadir, acomodar, arrastrar, jalar la esquina, mover una silla · `momentos-pisos.jpg` pestañas, Piso 2, otra sección, nombre, quitar
- `mesas-de-diario.jpg`: la pantalla de Mesas con un piso (igual que hoy) y con tres. La pestaña que no se ve lleva cuántas mesas piden algo.
- `secciones.jpg`: nada elegido, una sección, reservas y meseros
- `telefono.jpg` · `telefono-otros.jpg` (piso nuevo, cuenta abierta, muchas mesas, no se guardó, de noche, ligera y 320 de ancho) · `tablet.jpg` · `tablet-de-pie.jpg` · `terminal.jpg` · `terminal-1024.jpg` · `pc-noche.jpg` · `ligera.jpg`
- `dificiles.jpg`: nombre repetido, 33 mesas con cinco pestañas, sin conexión, no se guardó, cargando

El círculo gris es el dedo; no es parte de la pantalla. Las personas y las mesas son inventadas.

## La regla con que se acomodan
El plano mide 100 de ancho y 62 de alto. Una mesa de 4 mide 11.

| Dato | Valor |
|---|---|
| Cuadrícula | 0.5 |
| Pasillo mínimo, de silla a silla | 2 |
| Orilla de la sección | 1 |
| Se pega a la línea de la vecina | a 1.5 o menos |
| Mesas que se recorren al soltar | hasta 3 |
| Son la misma fila | centros a menos de 0.7 del alto de la más baja |

**Añadir**, en este orden:
1. Un hueco de una fila que ya existe, sin mover a nadie.
2. Una fila donde cabe si las suyas se recorren.
3. Una fila nueva abajo, juntando las demás hacia arriba.
4. Si ya no cabe, el plano crece hacia abajo. Nunca dice que no. La barra baja con él.

**Soltar:** se pega a la línea de la vecina. Las encimadas se recorren lo menos posible. Si harían falta más de 3, o no hay para dónde, cae en el hueco más cercano.

**Acomodar:** cada fila en su línea, filas a la misma distancia y mesas en columnas, desde arriba y al centro de su sección. Nunca más de 8 entre mesas ni de 8.5 entre filas. No cambia números, sillas, formas ni orden. Hacerlo dos veces da lo mismo.

**Tamaños:** redonda de 2, 4, 6, 8 y 10 mide 9, 11, 13.5, 16 y 18.5. Larga de 6, 8, 10 y 12 mide 16, 20, 24 y 28 de largo. Cuadrada de 4 y 8 mide 11 y 14. A las que ya existen se les guarda el tamaño que tienen hoy, para que nada cambie.

**Ya probado** (`boceto/prueba-acomodo.mjs`, sobre el plano de muestra):
- 4,752 lugares donde soltar una mesa: ninguna quedó encimada ni sin pasillo.
- 2,400 secciones desacomodadas al azar: ninguna quedó mal. Con mesas corridas hasta 3 puntos, todas volvieron a sus filas; hasta 4, 761 de 800.
- 7 mesas seguidas en cada sección, sin encimarse.

`boceto/acomodo.ts` son puras cuentas, sin pantalla: se puede usar tal cual al construir.

## Piezas
`MesaObjeto`, el plano, `Tarjeta`, `Boton`, `Segmentado`, `Contador`, `Selector` e `Interruptor` reales. Paleta Eléctrico. Lo nuevo: la esquina, la huella, las cuatro formas y arrastrar pestañas. Un solo botón negro: Añadir mesa. No hay 3D; la ligera sólo quita el vidrio vivo y el movimiento.

En el teléfono se ve una sección a la vez, y la barra de abajo se guarda mientras se edita.

## Decide Miguel
1. **Por dónde se entra.** Está dibujado desde Configuración. Recomiendo también un «Editar» en Mesas, sólo para dueña y gerencia. No está dibujado.
2. **Editar con el servicio andando.** Recomiendo que se pueda: mover una mesa con cuenta no toca su cuenta. Lo único que no se puede es quitarla.

## Falta en el motor
Hoy guarda número, nombre, personas, forma, tamaño (chica, mediana, grande), lugar, mesero y zona. Falta, sólo agregando columnas:
- **Zona:** en qué pestaña va, su lugar en ella y si es barra. **Pestaña:** nombre, orden y alto.
- **Mesa:** ancho y alto libres, si está girada, sillas por lado y la forma «banco».
- **El lugar es entero** y aquí se usan medios puntos: guardarlo en décimas.
- **Comandos** de crear, mover, cambiar y quitar mesas, secciones y pestañas, con permiso, clave de intento y auditoría. En el motor nuevo no encontré ninguno. Un gesto que mueve varias mesas es una sola escritura.
- **Reglas del viejo que se conservan:** no se quita una mesa en servicio o unida; quitar es apagar, no borrar; una sección con mesas ocupadas no se cierra.

## Falta al construir
- `cambios-afuera.patch` va contra `e5c7bd6`. `data/salon.ts` ya cambió en el repo: hay que pasarlo a mano.
- Mover con el teclado y anunciar los cambios al lector de pantalla.
- Acercar con dos dedos en el teléfono: no está dibujado.
- Dos personas editando a la vez.

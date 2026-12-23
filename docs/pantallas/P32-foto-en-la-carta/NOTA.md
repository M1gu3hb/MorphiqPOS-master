# P32 · La tarjeta de la carta con foto

**Qué resuelve:** que la carta pueda llevar la foto del platillo sin dejar de leerse. De fábrica va sin foto y se ve igual que hoy. Empieza por `las-tres.jpg` y `pc.jpg`.

La foto va arriba y se deshace en su propio color. El nombre y el precio se escriben sobre ese color, nunca sobre la foto: por eso se leen con cualquiera.

## Las tres
| | Cómo se ve |
|---|---|
| Sin foto | La de hoy, sin un solo cambio |
| Con foto | La foto arriba. La tarjeta crece de 190 a 284 puntos en computadora |
| Con desenfoque | Sólo los colores de la foto. Mide lo mismo que hoy |

**Se elige una vez para todo el negocio.** En la muestra: panel de la demostración, «Carta de muestra». Al construir: Negocio, en la carta. No se elige platillo por platillo.

**Un platillo sin foto entre otros que sí tienen** no deja hueco: lleva el color de su sección, más vivo arriba y deshecho a la misma altura. El renglón queda parejo aunque sólo uno tenga foto (`dificiles.jpg`).

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| La tarjeta o el «+» | Lo de siempre: sale la gota, se cuenta en la tarjeta y sube el total |
| Personalizar | La foto entra junto al nombre, en la esquina. Todo lo que se elige sigue a la vista |
| Con foto · Con desenfoque · Sin foto | Cambia toda la carta en vivo |

Mientras la foto llega ya se ve su color y ya se puede pedir. Si no llega o falla, se queda el color: nunca un cuadro roto.

## Cómo se sube una foto
La subida es de P17. Aquí sólo cómo queda: se elige la foto, se marca con el dedo qué parte importa y la tarjeta se ve al momento en sus tres maneras. Al guardarla se preparan solas dos medidas y sus dos colores, el de día y el de noche.

## Imágenes
- `pc.jpg` la principal · `las-tres.jpg` sin foto, con foto y con desenfoque, de día y de noche · `momentos.jpg`
- `telefono.jpg` (incluye 320 de ancho) · `tablet.jpg` · `tablet-de-pie.jpg` · `terminal.jpg` (1280 y 1024) · `pc-noche.jpg`
- `ligera.jpg`: la foto aparece sin transición, sobre el fondo y los botones sin vidrio vivo
- `dificiles.jpg`: carta a medias, un renglón con una sola foto; foto blanca, negra, de cuadros y chillona; siete cifras; la que no llega, la que falla y la agotada
- `portal.jpg`: las tres en el portal, sobre el portal ya dibujado (P26)

## Comprobado
- **Sin foto contra lo publicado hoy**, punto por punto en la zona de la carta: computadora de día y de noche, 0 diferencias. Teléfono, 1 punto distinto, y 1024 × 768, 9, todos invisibles (1 o 2 de 255). Las medidas y los estilos, iguales en las cuatro.
- **Contraste medido** en toda la carta y en las fotos difíciles, con foto y con desenfoque, de día y de noche, en computadora; con foto, también en teléfono. Ningún texto baja de 4.5. El peor: 4.53, de noche.
- **Sin comprobar:** el contraste de la ficha y del portal (sólo a la vista), un teléfono o una terminal de verdad, y la velocidad con una carta de cien fotos.

## Piezas
La tarjeta, la ficha, los botones y la gota son los reales. Lo nuevo es `ui/platillo-foto.tsx`, `ui/mancha.ts` (saca el color de la foto) y `styles/partes/foto-mancha.css`. El portal usa el mismo tratamiento.

En la muestra, cada foto pesa entre 16 y 95 KB, según la medida, y su color menos de 6 KB.

## Decide Miguel
**Con cuál se enseña el producto.** De fábrica va sin foto, como pediste. Recomiendo que la demostración abra con foto, porque es la que vende, y que cada negocio encienda la suya cuando tenga al menos la mitad de sus fotos.

## El motor
El motor viejo ya guarda la dirección de una foto por platillo y sólo acepta las que se subieron al propio negocio (`catalogo/esquemas.ts`, `archivos/referencias.ts`). Falta: la foto en dos medidas, su color de día y de noche, qué parte importa, y la elección del negocio.

## Falta al construir
- La subida (P17) y mover la elección a Negocio.
- Quitar los casos de prueba de `data/menu.ts` y la muestra del portal (`boceto/portal.tsx`).
- Llevar los créditos a `docs/FOTOS.md` si las fotos de muestra se publican.

## Las fotos
Ya estaban en la computadora, en el motor viejo. Todas son de Wikimedia Commons, con licencia libre; se recortaron y se cambiaron de tamaño. No se bajó nada de internet. Los créditos van aquí y en los datos de la muestra (`data/fotos.ts`), no encima de la tarjeta. Las fotos difíciles se hicieron con código.

| Foto | Autor | Licencia |
|---|---|---|
| Esquites | [Alondrapr](https://commons.wikimedia.org/wiki/File:Traditional_%22esquites%22.jpg) | CC BY-SA 4.0 |
| Guacamole | [Bernard DUPONT](https://commons.wikimedia.org/wiki/File:Guacamole_with_Tortilla_Chips_-_Colonial_Quarter,_Campeche.jpg) | CC BY-SA 2.0 |
| Queso fundido | [MX](https://commons.wikimedia.org/wiki/File:Queso_fundido_con_chorizo_-_Puebla.jpg) | CC BY-SA 4.0 |
| Sopa de tortilla | [Wikiwrimo](https://commons.wikimedia.org/wiki/File:Tortilla_Soup.jpg) | CC BY-SA 4.0 |
| Arrachera | [Michael C. Berch / MCB at en.wikipedia](https://commons.wikimedia.org/wiki/File:Hanger-steak-cooked-MCB.jpg) | CC BY-SA 2.5 |
| Pollo | [Ovruni](https://commons.wikimedia.org/wiki/File:Pollo_a_la_Plancha.jpg) | CC BY-SA 4.0 |
| Pulpo | [Daderot](https://commons.wikimedia.org/wiki/File:Grilled_octopus_with_potatoes_and_chorizo_-_Cambridge,_MA.jpg) | CC0 1.0 |
| Tacos de rib eye | [T.Tseng](https://commons.wikimedia.org/wiki/File:Tacos_de_Arrachera.jpg) | CC BY 2.0 |
| Tacos de hongos | [T.Tseng](https://commons.wikimedia.org/wiki/File:Tacos_al_pastor,_taco_de_panza.jpg) | CC BY 2.0 |
| Tacos de camarón | [Missvain](https://commons.wikimedia.org/wiki/File:Shrimp_tacos_at_Casa_Del_Sol_-_2021-08-24_-_Sarah_Stierch.jpg) | CC BY 4.0 |
| Flan | [Cary Bass](https://commons.wikimedia.org/wiki/File:Homemade_Flan.jpg) | CC BY-SA 2.5 |
| Churros | [mike from New York, NY, US](https://commons.wikimedia.org/wiki/File:Churros_con_chocolate_Mexico_%2832539051653%29.jpg) | CC BY-SA 2.0 |
| Agua de jamaica | [City Foodsters](https://commons.wikimedia.org/wiki/File:Agua_Fresca_-_Jamaica_%2811380609434%29.jpg) | CC BY 2.0 |
| Cerveza | [AxtImHause](https://commons.wikimedia.org/wiki/File:Glass_beer_mug_full.jpg) | CC BY 4.0 |

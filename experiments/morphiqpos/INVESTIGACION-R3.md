# MorphiqPOS · Investigación de la ronda 3

Lo que vi antes de escribir una línea de UI de la ronda 3: qué hace cada referencia, qué tomamos y qué
**no** vamos a hacer, qué trae el kit nuevo, y la primera auditoría anti-slop de toda la interfaz. Las
decisiones de cada punto (3.1 a 3.11) están al final; las que cambien al construir se anotan en
`NOTAS.md` (sección «Ronda 3»).

## 0. Fuentes y cómo se revisaron

- **Ron Design Lab** (principal). Las páginas de cada shot de Dribbble no se dejan leer desde aquí
  (responden vacías a un cliente sin navegador), así que trabajé con las tres páginas públicas del
  perfil `rondesignlab` y sus archivos originales del CDN: imágenes de 3200×2400 y los videos
  originales (1440×1080). Series vistas: Whirp, Sotto, Smart Ring, Vexto, Plaud, Luma, CreativeJuice,
  Aera, Fishbowl, Dynamic 365, Metria, Hydroflask, SuperPower, Payrix, Credit Karma, Sales Goals,
  Spinetic, Campaign Insights, «Your whole financial picture», Metrix.
- **Video «UI Inspiration»** (Drive, 604 s, feed de Instagram grabado en el teléfono): muestreado a un
  cuadro cada 2 s y, en los tramos clave (aviso de Campaign Insights, factura que sale de la tarjeta),
  a 3-4 cuadros por segundo.
- **Las 4 grabaciones de la ronda 2** (Drive): resultaron ser más referencias (Metrix y «financial
  picture» de rondesignlab, AI Cooking de sogaso, «Goals» de tamal215529); revisadas cuadro a cuadro.
- **sogaso**: perfil `sogasoux` (DINEOS escritorio y móvil, Domus, HeadThing) y su AI Cooking del video.
- **Juice Lab**: perfil `juice-lab` (licitaciones, ZIKO finanzas, Analytics).
- **Orbix Studio**: el usuario `orbix` de Dribbble es otra persona; quedó lo que sale en el video.
- **Kit Liquid Glass** original (github bilalgursen/liquid-glass, 3.4.26, commit `eb79ea7`): código,
  registro de cambios (`src/docs/content.ts`) y el laboratorio `src/lab/popup-motion/`.
- **La interfaz de entonces**: capturas de las 8 pantallas a 1440, 1024 y 390 px, en claro y oscuro, más el código.

Capturas de referencia (fuera del repo, en el contenedor de la sesión): `~/r3/dribbble/` (originales y
hojas de contacto), `~/r3/video/` (cuadros y hojas), `~/r3/shots/a/` (la interfaz antes de la ronda 3).

## 1. Ron Design Lab

### Estados y cifras de apoyo sin la ficha con punto (lo más importante)

Lo que hace, visto en sus pantallas:

- **La palabra sola, en su color, junto a la cifra.** Payrix: «Active» en verde, debajo del monto, sin
  contenedor. Vexto: «Accident», «Breakdown» en color sobre un vidrio oscuro apenas teñido.
- **Cifra + rótulo diminuto volado.** SuperPower: «80 ^Optimal  21 ^In range  5 ^Out of range». Credit
  Karma: «832» con «−1 pts» chico arriba a la izquierda y «Excellent / Checked Daily» en dos líneas a la
  derecha. El estado es tipografía alrededor de la cifra.
- **Comparación como texto con flecha de trazo fino**, gris, sin ficha: Metria y Metrix «↗ +12%» al pie
  de la tarjeta; Campaign Insights «$19K +14% ↗» con el porcentaje volado.
- **Comparación como frase**: Dynamic 365 «Since yesterday your sales have increased by $2,756.50»;
  «$44,357.23 more than this time last month». Sotto: «Your normal 62 dB».
- **Comparación como objeto**: Aera «4.9 Previous ← regla con rango normal y una perilla de vidrio →
  5.4 Today»; SuperPower, regla de edad con la marca central encendida; Payrix, regla vertical de marcas
  con un marcador rojo; Spinetic «Speed 90 RPM» sobre una regla con una marca de color.
- **El estado dibujado en el objeto**: Vexto pinta de rojo el tramo del autobús averiado; Plaud llena de
  líquido rosa el objeto de metal hasta el 81 % con una línea discontinua en el nivel.
- **Color como luz dentro del material**: Sotto «Pause for 1h», una cápsula de vidrio oscuro con una luz
  magenta difusa que entra por su borde izquierdo. No hay punto: el color vive en el vidrio.
- **Pestaña en el borde**: Whirp pone la batería «80%» en una pestaña escarchada pegada al canto de la
  tarjeta; Aera pone lecturas en cápsulas de vidrio con el valor adentro, sobre la propia gráfica.
- **Instrumento**: Aera «In 2 hours», una cápsula con un mini dial y su aguja.

Qué tomamos: la jerarquía *cifra → palabra → comparación* sin contenedores; la flecha de trazo fino; la
frase como comparación; el color como luz dentro de un material; la pestaña en el canto; la regla con
aguja para comparar. Qué **no**: Ron también usa fichas sólidas (la limón «Best Seller», «On track» verde
y rosa en Active Challenges, «+2» en mini ficha en Dynamic 365, «Total» limón en SuperPower). Eso es
justo lo que sacamos de la interfaz.

### Avisos

- Campaign Insights: el aviso «$19K +14% ↗ upcoming this week» es una tarjeta suave, apenas girada, con su
  ×, con logos que asoman por detrás de su borde, y **anclada a un punto de la gráfica**: nace de su
  fuente, no de una esquina de la pantalla.
- Tarjetas apiladas como cartera («Date of payment / Payment Plan / …»): cada una asoma bajo la de
  arriba. Es el modelo de la pila de avisos que se abre en lista.

Qué tomamos: el aviso que nace de algo (la barra, la mesa, la comanda) y la pila que asoma. Qué **no**: el
rectángulo que baja del borde superior igual para todo, ni puntos de color para decir el tipo.

### Fondos y tarjetas con gradiente

- Smart Ring: widgets altos donde el gradiente **nace abajo** (magenta/rosa) y se funde hacia arriba en
  vidrio oscuro, con un bisel brillante en la curva superior.
- «Design Sprint»: lavanda frío arriba → horizonte naranja encendido en el canto de abajo.
- SuperPower: una mancha radial centrada que se apaga hacia los bordes; Fishbowl: mancha naranja que
  entra por una esquina sobre vidrio gris; Plaud: luz azul que entra por la esquina inferior izquierda de
  un widget oscuro. Spinetic: centro oscuro, luz en los bordes.
- Archivos «Contact.xls / CDB.accdb»: la tarjeta **es** una mancha de color muy difuminada que se funde
  al blanco en las orillas; encima, el icono en vidrio claro.
- Campaign Insights: bandas de aurora horizontales saturadas (azul → rojo → magenta) y una ola líquida
  grande; «financial picture»: tablero naranja → rosa con cápsulas de vidrio que refractan el gradiente.
- Los fondos de sus videos no giran: derivan muy lento, como luz que cambia; el movimiento grande es de la
  cámara, no del gradiente.

Qué tomamos (3.5 y 3.7): el relleno nunca al 100 %, que nace de un borde, una esquina o el centro y se
apaga en el vidrio, con desenfoque en la orilla; capas de luz y sombra; grano fino; la aurora en bandas
como opción. Qué **no**: gradientes de arcoíris sin dirección, ni el gradiente girando rápido.

### Bordes y luz

- El filo es **luz en un lado**: un bisel brillante en la curva superior (Smart Ring), un hilo blanco
  sólo arriba, que se adelgaza hacia los costados. Dos tonos: claro arriba, tinta del color abajo.
- Metal líquido cromado como objeto (Sales Goals), no como borde decorativo de todo.

Qué tomamos (3.9): grosor que se adelgaza hacia los lados, dos tonos, la luz que viaja lenta sólo en lo
importante, el filo que reacciona al tocar. Qué **no**: un borde de gradiente brillante en cada tarjeta.

### Cifras

- Numerales delgados enormes con la unidad chica en la línea base («5.4 mmol/L», «73.3 %»); el % antes
  del número a veces («%18»); decimales diminutos y más claros.
- Matriz de puntos («78 dB», «$42,520», «Total Savings $42.520»), cursiva delgada con la unidad en
  cursiva («2.4 m»).
- Juice Lab: decimales en gris claro («$578,395.00»).

Qué tomamos (3.10): tambor, segmentos delgados, trazo de contorno, decimales apilados, matriz más fina,
y controles de peso, tamaño de decimales y moneda. Qué **no**: cifras con brillo de neón.

### Ticket (3.11)

- La factura de rondesignlab (video, t ≈ 216-232 s y la grabación 1CVcex): una hoja **sale por una
  ranura** cerca del canto superior de una tarjeta de vidrio rosa «375.00 / Pay in full»; la tarjeta tapa
  la parte baja de la hoja, que asoma por arriba. La ranura es una línea fina horizontal.

Qué tomamos: la ranura en el canto, el papel que asoma y crece, la tarjeta que lo tapa. Qué **no**: un
modal con un PDF.

## 2. Juice Lab, sogaso, Orbix

- **sogaso · DINEOS**: «Order status» en cuatro celdas oscuras, **cada una un dial** con su sector de
  avance y marcas: «14 % New (6)», «48 % Preparing (20)», «29 % Ready (12)», «9 % Delayed (4)». El estado
  es un instrumento con cifra. «Table occupancy»: arco con el extremo rojo y «25 Occupied · 05 Available
  · 02 Reserved» como cifras con rótulo diminuto debajo, sin fichas. «Current preparation 68 %» con barra
  de segmentos finos. **No**: la etiqueta limón sólida «Dish of the day» ni la comida a sangre de fondo.
- **sogaso · AI Cooking**: temperatura como columna de barras verticales que va de blanco a gris
  («120 °C»), fichas de platillo de vidrio con la foto y una flecha en círculo blanco.
- **Juice Lab**: grises fríos, decimales claros, sparkline junto a cada cifra, «▲ 4.3 %» diminuto, tarjetas
  en abanico (la elegida al frente), lectura «+8.2 %» en cápsula oscura anclada al punto de la gráfica.
  **No**: sus listas de licitación con fichas de texto coloreado «Submitted / Complete / Missing 4 of 6».
- **Orbix** (video, t ≈ 580-596 s): cifras finas con anillos de progreso al preparar café; es la idea del
  progreso como anillo que se cierra.

## 3. Video de inspiración y grabaciones

Además de lo anotado arriba: Metrix pone la meta como **línea fina con un punto en el avance y lo que
falta en punteado** («Progress 77 %»), no una barra gruesa; «Date of payment» hace del día elegido una
cápsula blanca más alta dentro de una fila de cápsulas de vidrio; «Goals» funde el pie de cada pantalla
en un degradado azul → amarillo que sube; Neka pone una lente de vidrio con la cifra sobre una foto.

## 4. El kit original, 3.2.11 → 3.4.26

Nuestra copia (`experiments/liquid/src/components/liquid-glass/`) es 3.2.11. Lo que trae el original
(registro de cambios del propio kit), en lo que toca al POS:

- **3.4.6 · Menu abre como un menú de iOS 26**: el vidrio del botón se lanza hacia donde va el menú como
  una píldora, lo pasa y vuelve. Es el «crecer» del brief.
- **3.4.7 / 3.4.8 · `GlassCounter`**: cada dígito gira en un tambor 0-9 hasta el nuevo (130 ms por número,
  90 ms entre columnas, aterriza con un pequeño rebote; `follow` gira hacia donde fue el valor). No es
  vidrio: no usa motor. Es el «tambor» de 3.10.
- **3.4.0-3.4.18 · `GlassCarousel`** (nuevo), 3.4.1 el vidrio relee la página menos al mover el puntero,
  3.4.4 la foto de la página cuesta menos y los contextos WebGL piden menos memoria (≈ 0.6 MB por botón),
  3.4.9-3.4.10 la onda de `Sweep` se reúne antes de salir y tiene versión para páginas claras, 3.4.12 la
  sombra del botón ya no brinca al jalar, 3.2.12-3.2.13 bordes de un solo lado y sin píxeles sueltos en
  Checkbox, 3.4.25 listas largas de Select se desplazan antes.
- Archivos nuevos: `glass-carousel.tsx`, `glass-counter.tsx`. Mismo UI SDK (`0.1.0-beta.13` en ambos
  paquetes): **no hay que subir versiones**. Las importaciones del kit son relativas: se puede copiar byte
  por byte.

Los verbos del kit y dónde van en el POS (3.4):

| Verbo | Pieza | En el POS |
| --- | --- | --- |
| Crecer (grow) | `GlassMenu` | acciones de la mesa, menú del estado de la mesa, ajustes rápidos |
| Abrir (open) | `GlassDropdownMenu` | filtros de Cocina (estación, orden) |
| Desplegar (unfold) | `GlassPopover` | «Personalizar» en pantallas anchas (en teléfono sigue la hoja) |
| Estirar (stretch) | `GlassSelect` | otro método de pago (vales, transferencia, mixto), propina personalizada |
| Llegar (arrive) | `GlassToaster` | una de las opciones de avisos (3.2) |
| Fluir (flow) | `GlassBadge` | sólo una palabra de ≤ 6 letras: «Nuevo» en un platillo |

La gota del kit (`data-glass-drop` de `GlassLayer`, BUD) sólo separa o funde una gota **al lado** de su
anfitrión (la usa `GlassActionButton`); no viaja. Lo que viaja es `fly` de `experiments/liquid/src/
originals/fx.ts`: monta un `GlassLayer` transparente real en una capa fija con `data-glass-skip`, lo
mueve en arco con estiramiento según la velocidad y, por cohesión, se funde con el vidrio de un botón al
tocarlo. La gota de la comanda (3.3) sale de ahí, con código del POS y sin tocar el kit.

## 5. Skills

- **emil-design-eng** (principal): cada animación responde «¿por qué se mueve?» y «¿cada cuánto se ve?».
  Lo que se toca decenas de veces por turno (agregar platillo, teclas, filtros) va rápido o sin
  animación; las salidas son más cortas que las entradas; nada nace de `scale(0)`; los menús crecen desde
  su botón; transiciones interrumpibles antes que keyframes; sólo `transform` y `opacity` en movimiento.
- **audit-ai-design-slop / no-ai-design-slop**: auditoría al inicio (abajo) y al final; quitar antes que
  reestilizar.
- **liquid-glass**: instalar, nunca reimplementar; el kit no se edita; personalizar con props,
  `className` y `--glass-tint`; botones de vidrio a ≥ 8 px entre sí; el vidrio claro necesita algo que
  doblar.
- El resto (impeccable, high-end-visual-design, design-taste-frontend, ui-ux-pro-max,
  vercel-react-view-transitions, 21st, web-design-guidelines y las de MengTo) se usan en su bloque: se
  anota en `NOTAS.md` qué se tomó de cada una.

## 6. Auditoría anti-slop (inicio de la ronda 3)

### Verdict

La interfaz tiene una dirección clara (malla viva, cristal lechoso, cifras delgadas) y la estropea un mismo
hábito repetido en todas las pantallas: **fichas de texto con punto de color para todo** (estado,
cifra de apoyo, comparación, contexto, marcas de platillo). Compiten con las cifras, dicen el estado
casi sólo con color y son el patrón genérico que el brief prohíbe. Lo primero que hay que quitar es el
punto y el contenedor; después, las filas de píldoras blancas que repiten contexto.

### Checked scope

- Inicio, Día, Mesas, Orden, Cobrar, Cocina, Corte y Piezas a 1440, 1024 y 390 px, claro y oscuro,
  movimiento normal (Chromium, WebGL por software).
- Código: `ui/controles.tsx` (`Pildora`, `Delta`), `ui/chips.tsx`, `ui/aviso.tsx`, `routes/*.tsx`,
  `styles/partes/*.css`, `tokens.ts`.

### Findings

| Priority | Class | Pattern | Evidence | Harm | Remove or fix |
|---|---|---|---|---|---|
| P1 | Quality defect | El «+» del platillo no responde | `routes/orden.tsx:146-153`: la seña «+» lleva `pointer-events-none`, pero su contenedor `relative z-10` sí recibe el toque y queda encima del `::after` que hace tocable la ficha; el toque cae en un `div` sin acción | El gesto más repetido del POS falla justo donde el ojo apunta | Que el contenedor deje pasar el toque (o que el «+» sea el botón); toda la ficha agrega (3.3) |
| P1 | Slop pattern | Ficha con punto de color como vocabulario de estado | `Pildora punto` en `dashboard.tsx:131,150` («● 3 por cobrar», «● Meta de 14 min»), `cobrar.tsx:404,489`, `corte.tsx:261` («● Faltan $4.00»), encabezado de Cocina («● 1 atrasada», «● 1 por apurar»), lista de Mesas («● Pidieron la cuenta», «● Por cobrar»), «● Abierto» en el Día; `Chip` con punto que late en `ui/chips.tsx` | Ruido junto a cada cifra; el estado depende del color; es el patrón prohibido | Quitar punto y contenedor; estado como palabra junto a la cifra, luz dentro de un material o instrumento (3.1) |
| P1 | Slop pattern | «↗ +X %» en ficha verde | `Delta` (`ui/controles.tsx:48`) en `dashboard.tsx:46,100`, `ui/metrica.tsx:55`, Piezas | El patrón literal que el brief prohíbe; pelea con la cifra grande | Flecha de trazo fino + cifra + «vs ayer» sin ficha, o regla con aguja |
| P2 | Slop pattern | Filas de píldoras blancas que repiten contexto | «6 personas · Atiende Itzel · 38 min» (`orden.tsx:453-463`, `cobrar.tsx:393-398`), «Brenda Solís · Abrió 13:00 · 142 tickets» (`corte.tsx:187-197`), «Pantalla 1/2» y «Morphiq Lab · experimento 004» en Inicio | Parecen etiquetas o filtros tocables; aplanan el título | Una sola línea de meta en tipografía («6 personas · Itzel · 38 min») |
| P2 | Slop pattern | Marcas de platillo y categorías en color | Píldoras «Popular / Vegetariano / Nuevo / Picante / Agotado» en cada ficha (`orden.tsx:115-117`); puntos de color en las pestañas de categoría y en las secciones de la comanda | Cada ficha empieza con ruido; la categoría se codifica sólo con color | Marcas como meta tipográfica; categorías sin punto; «Nuevo» como única gota |
| P2 | Slop pattern | Tarjetas idénticas | Orden: todas las fichas con el mismo relleno verde saturado al 100 %, misma estructura y dos botones; a 390 px la comanda queda debajo de todo el menú | No hay jerarquía; en teléfono se pierde de vista lo que se agrega | Relleno difuminado que nace de un borde (3.7) y comanda visible en teléfono |
| P2 | Slop pattern | Aviso genérico | `ui/aviso.tsx`: cápsula de cristal que baja del borde superior, igual para todo | No dice de dónde viene la noticia; no es parte del POS | Avisos que nacen de su fuente y se apilan (3.2) |
| P3 | Quality defect | Sombras negras | `styles/partes/piezas-controles.css:99-1198` (hasta `rgb(0 0 0 / 0.6)`), `cobro.css:110` | Ensucian el cristal; el brief las prohíbe | Sombras teñidas desde `tokens.ts` |

### Unknowns

- Rendimiento real en una terminal: aquí el WebGL es por software; las cifras de cuadros son relativas.
- Safari y Android de gama baja no se probaron en esta pasada.

**La corrección con más efecto:** quitar el punto y el contenedor de todos los estados y comparaciones.

## 7. Decisiones para la ronda 3

- **3.1 Estados.** Un solo componente `Estado` (y `Comparacion`) con cinco caminos en el panel («Estilo
  de estados»), todos sin punto: *Tipográfico* (palabra en su tono junto a la cifra, cifra con rótulo
  volado, comparación con flecha de trazo fino o como frase), *Grabado* (placa física con bisel, la tinta
  grabada y un filete de color abajo), *Luz en el vidrio* (cápsula clara con la luz del tono entrando por
  su borde, como Sotto), *Canto* (el estado vive en el borde de su tarjeta o fila: pestaña en el canto o
  filo encendido) e *Instrumento* (dial de sector para estados, regla con aguja para comparaciones). Por
  defecto, *Tipográfico*: es lo que hace Ron en sus mejores pantallas y deja que mande la cifra. El estado
  nunca sólo con color: la palabra siempre está, y el instrumento lleva su lectura.
- **3.2 Avisos.** Dos opciones en el panel: *Llegar* (`GlassToaster` del kit: la página se inclina, el
  aviso sube, onda, pila que se abre en lista) y *Desde la barra* (la barra flotante se estira y suelta
  el aviso como una gota). Ambos con «Deshacer» y cerrar; sin punto.
- **3.3 Gota.** Toda la ficha agrega; la gota es vidrio real del kit montado en una capa propia (como
  `fly`), del tamaño del control, que viaja al canto de la comanda; la comanda es un cuerpo de vidrio del
  kit que la absorbe con una onda chica; la línea aparece en ese momento. Sin vidrio, en calma o sin
  WebGL2, la línea aparece directo. Se mide con toques rápidos.
- **3.4 Menús.** Los de la tabla de la sección 4; el kit se copia entero (3.4.26) antes de usarlos.
- **3.5 Fondos.** Mejorar el shader propio (`src/fondo/`): más capas, deriva orgánica lenta, grano fino,
  zonas de luz y sombra y una reacción leve a eventos. `@paper-design/shaders-react` sólo si su licencia
  es permisiva (se revisa en el bloque 5). Panel: «Estilo de fondo» e intensidad.
- **3.6 Mesas.** Leyenda plegable; los 11 estados se distinguen por forma y material; fuera el llenado
  que sube de «Esperando comida».
- **3.7-3.9.** Relleno difuminado con dirección e intensidad en el panel; vidrio sutil opcional; bordes
  con luz que viaja, grosor que se adelgaza, dos tonos y reacción al tocar; arreglar «máscara» y
  «esquina» y sumar las técnicas pedidas.
- **3.10 Cifras.** `GlassCounter` del kit (tambor), segmentos delgados, contorno, decimales apilados,
  matriz fina; peso, decimales y moneda en el panel.
- **3.11 Ticket.** Ranura en el canto de la tarjeta, papel que asoma y crece hasta el ticket completo;
  `useImpresora` con estados `enviando → imprimiendo → impreso | fallo` (sin papel, tapa abierta, sin
  conexión) y una impresora simulada en el panel.

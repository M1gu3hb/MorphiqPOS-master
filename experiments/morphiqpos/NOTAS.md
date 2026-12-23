# MorphiqPOS · notas de diseño

La interfaz final de MorphiqPOS (restaurante): aquí se graban los videos de lanzamiento, los de cómo funciona
y los pósters. Todo vive en `experiments/morphiqpos/`; el repo del POS no se toca. Este archivo se escribió **antes** de construir y se
actualiza al cerrar cada bloque.

## 1. Lectura del estilo (video «UI Inspiration», 10 min)

Se bajó fuera del repo, se sacaron sus 600 cuadros clave con ffmpeg y se revisaron los 514 distintos
en hojas de contacto. Se ignoraron los reels de código; se leyeron fotos y carruseles.

### Lo que se repite en todos

- **El gradiente es el material principal.** Nunca es un fondo plano con un degradado encima: es una
  malla de 3 a 5 manchas de color muy desenfocadas que ocupan todo el lienzo, con una zona casi blanca
  por donde «entra la luz». Las tarjetas flotan encima o directamente dentro de él.
- **Tarjeta de cristal lechoso.** Blanca o translúcida, radio de 24 a 40 px, un filo interior claro de
  1 px y sombras largas y muy difusas. Por dentro siempre la misma anatomía: etiqueta chica arriba a la
  izquierda, botón redondo arriba a la derecha (icono o flecha), cifra enorme y delgada abajo a la
  izquierda con la unidad o los decimales más chicos, y una mini gráfica abajo a la derecha.
- **Cifras delgadas.** Peso 200 a 300, tracking apretado, símbolo de moneda y decimales a la mitad del
  tamaño. Dos variantes de carácter: numerales en *matriz de puntos* (Metria, Orbix) y cursiva fina
  (rondesignlab).
- **Mini gráficas de trazo fino.** Barras delgadas con punta redonda y una sola resaltada; línea
  ondulada con puntos (uno negro, uno de acento) sobre una base punteada; barras rayadas para lo que
  aún no pasa (pronóstico).
- **Píldoras.** Estado («En tiempo», «Por cobrar»), filtros y botones son cápsulas completas. El botón
  primario es negro o del acento; el secundario es blanco con sombra suave.
- **Barra flotante.** La navegación es una cápsula suelta (arriba o abajo), nunca una barra pegada.

### Por perfil

| Perfil | Qué se toma |
| --- | --- |
| **rondesignlab** (el principal): Metria, Wise/PayPal, Campaign Insights, CreditKarma, Neko | Lima→blanco→lila; naranja→magenta→rosa; cifras blancas flotando directo sobre el gradiente; tarjeta que se despega y flota girada sobre el fondo en el cierre («Save this design»); mosaico de fichas blancas con una ficha protagonista en gradiente; barra inferior en cápsula. |
| **juicelab.uiux** (smart home, Zenva, Realto) | Modo oscuro cálido: cristal ahumado, acento naranja, dial circular «24 °C» con anillo de marcas, deslizadores con regla de marcas. |
| **sogaso** (AI Cooking, Domus, DINEOS) | Deslizador de horno hecho de barras verticales (blancas las activas, grises las demás), deslizador de bloque grande, ficha de platillo con foto y botón redondo, interruptores con volumen, barras rayadas. |
| **Orbix Studio** (Coffee Brewing) | Perilla circular grande con anillo punteado y la cifra en matriz de puntos al centro; fila de fichas chicas de estado; botón negro en cápsula. |
| juli_fella («Gradient Reveal») | La transición literal: un borde de gradiente en forma de domo, muy desenfocado, que sube y descubre la sección. |
| Restro (dashboard de restaurante) | Estructura de datos de un restaurante: ganancias, órdenes, estado de órdenes, ocupación por día con una barra resaltada. |

Se toma **estructura y sensación**; ninguna pantalla se copia.

## 2. Traducción al POS

- **Negocio de ejemplo:** MorphiqPOS (en la ronda 1 se llamó «Lumbre · cocina de brasa»), restaurante
  mexicano con 22 mesas. Datos falsos
  pero creíbles (pesos mexicanos con IVA, meseros, propinas, tickets), en `src/data/`.
- **Tipografía:** Geist variable (ya está en `/fonts.css`), pesos 200 a 500. Cifras en peso 200/300.
  Numerales de matriz de puntos como componente propio (SVG), para relojes, contadores y perillas.
- **Paletas** (cada pantalla la suya; al navegar se funden, no se cortan):

  | Paleta | Colores | Pantalla |
  | --- | --- | --- |
  | `lima` | lima → blanco → lila | Dashboard del día |
  | `electrico` | azul eléctrico → cielo → blanco | Mapa de mesas |
  | `cielo` | cielo pastel → crema → durazno | Tomar orden |
  | `brasa` | naranja → magenta → rosa | Cobrar |
  | `uva` | morado → magenta → rosa | Corte de caja |
  | `humo` | ahumado cálido con brasa naranja | Cocina (KDS) y todo el modo oscuro |

- **Temas:** claro (por defecto) y **oscuro cálido** (cristal ahumado + naranja). Cada paleta tiene sus
  dos versiones.
- **Intensidad de movimiento:** calma / normal / viva. `prefers-reduced-motion` fuerza «calma».
- **Tokens en un solo archivo:** `src/tokens.ts` (paletas, radios, desenfoques, sombras, resortes,
  tiempos). De ahí salen las variables CSS (se inyectan al arrancar) y los números que usa el código.
  Cambiar un radio, un resorte o un color es tocar ese archivo y nada más.

## 3. Gradiente + Liquid (experimento 002)

**El problema que anunciaba el README:** el kit de vidrio WebGL2 no «ve» gradientes ni filtros.

**Lo que se encontró leyendo `dom-snapshot.ts`:** la foto del DOM que el kit refracta sí pinta colores
de fondo, degradados lineales y radiales, imágenes, texto, SVG en línea, **elementos `<canvas>`** (con
`drawImage`) y velos de `backdrop-filter: blur()`. No pinta sombras, degradados cónicos, máscaras,
rotaciones, pseudo-elementos ni filtros CSS.

**Solución (sin editar el kit):**

- **A. El gradiente es un `<canvas>` propio en el DOM.** `src/fondo/` pinta la malla con un shader
  WebGL pequeño a baja resolución (≈ 1/6 del viewport, lo estira el navegador: el contenido es de baja
  frecuencia y no se nota) con `preserveDrawingBuffer`, para que la foto del kit lo pueda leer. El
  vidrio transparente del kit con `live` refracta ese lienzo en movimiento. Es lo que usan la barra
  flotante, el botón líquido, el control segmentado y, más adelante, cobrar, avisos y el selector de mesa.
- **B. Las tarjetas son cristal CSS**, no vidrio WebGL: son estructura, no controles (regla del
  propio kit: vidrio para controles, paneles planos para estructura), hay muchas en pantalla y deben
  costar poco en una tablet. Relleno translúcido lechoso, filo interior claro, brillo arriba y sombras
  largas teñidas. **No llevan `backdrop-filter`** (ver mediciones): detrás de una tarjeta sólo hay un
  gradiente suave, y desenfocar algo que ya es suave no cambia lo que se ve, pero era lo más caro de
  toda la página. Sólo desenfoca lo que flota sobre contenido: la barra (cuando no es vidrio del kit)
  y la hoja de ajustes.
- **La barra flotante, en tres versiones para comparar** (Ajustes → Barra flotante): **vivo** (vidrio
  del kit que mira la página en cada cuadro; refracta la malla que respira y las tarjetas que pasan
  por debajo), **quieto** (el mismo vidrio, pero sólo vuelve a mirar al desplazarse) y **cristal**
  (lechoso de CSS, sin WebGL). El botón líquido tiene las mismas dos primeras.
- **El vidrio se enciende tarde, a propósito.** Encender el kit (compilar shaders y tomar la primera
  foto de la página) ocupa el hilo principal; si se hacía al montar, retrasaba la primera pintura. Ahora
  cada pieza de vidrio espera a que la pantalla se arme (`TIEMPOS.vidrio`) y a un rato libre; mientras
  tanto se ve como cristal claro de CSS, parecido al vidrio para que el relevo no salte.
- **Versión ligera, por pasos.** En «Auto» el fondo se mide solo (ignora los primeros 3 s) y, si baja de
  50 fps sostenidos, ahorra en este orden: 1) el vidrio de la barra deja de mirar en cada cuadro;
  2) el fondo pasa a degradados radiales CSS estáticos y la barra a cristal. También se puede forzar
  «WebGL» o «CSS» a mano.

### Mediciones

Chromium sin GPU (render por software, el peor caso posible: sirven para comparar entre sí, no como
cifra absoluta), `/morphiqpos/dashboard` a 1440 × 900:

| Configuración | fps |
| --- | --- |
| Malla WebGL, tarjetas **con** `backdrop-filter`, barra de cristal | 17 |
| Malla WebGL, tarjetas sin `backdrop-filter`, barra de cristal | 55 |
| Lo mismo + barra de vidrio **vivo** | 38 |
| Lo mismo + barra de vidrio **quieto** | 60 |
| Malla WebGL sola, sin desenfoques ni vidrio | 60 |
| Fondo CSS animado + tarjetas con `backdrop-filter` | 18 |
| Fondo CSS animado, sin desenfoques | 46 |

Lo que salió de ahí: el desenfoque de las tarjetas costaba más que todo lo demás junto; la malla en
WebGL a baja resolución es **más barata** que la capa CSS animada (por eso la versión ligera es
estática); y el vidrio vivo es el único lujo con costo real, así que es lo primero que se apaga.
Primera pintura del dashboard: 3.2 s con el vidrio encendido al montar → 0.45 s encendiéndolo después.
Falta medir en la tablet real del POS.

Paper Shaders (MeshGradient / GrainGradient) fue la referencia visual. No se instaló: con un shader
propio de ~150 líneas se controla lo que aquí importa (fundir paletas entre pantallas, la revelación
inicial, resolución baja y 30 fps para la tablet) sin sumar dependencia. Si se prefiere su aspecto, es
un cambio de un archivo.

## 4. Movimiento

Coreografía de entrada de pantalla («gradient reveal»):

1. Esqueleto blanco: la página en blanco con las siluetas de las tarjetas.
2. El gradiente sube en forma de domo desenfocado desde abajo y llena la pantalla.
3. Las tarjetas entran escalonadas (desenfoque + escala 0.94 + resorte), en orden de importancia.
4. Las cifras cuentan y las gráficas se dibujan.

Entre pantallas el gradiente **se funde** hacia la paleta siguiente mientras las tarjetas salen (rápido)
y entran (escalonadas). Variante con el vidrio líquido del kit (`sweepPage` vía `turn`) elegible.

Momento «hero»: una tarjeta se despega de la retícula y flota sola, un poco girada, sobre el gradiente
(botón de la esquina de la venta, los platillos y las propinas; Esc o tocar fuera la regresa). Lo
demás se desenfoca y se apaga sin moverse de su sitio.

Reglas: resortes con rebote suave (0.1 a 0.3) generados desde los tokens como `linear()` de CSS (corren
fuera del hilo principal); sólo `transform`, `opacity` y `filter`; salidas más rápidas que entradas;
nada de animación en acciones de teclado; hover sólo con puntero fino; «calma» deja sólo fundidos.

## 5. Plan

1. **Bloque 1 (hecho):** andamiaje, tokens, fondo de malla, índice con ajustes (tema, movimiento,
   cambio de pantalla, fondo, barra y paleta), **Dashboard del día** y 8 componentes (tarjeta de
   métrica, cifra animada con su matriz de puntos, mini gráficas, píldoras, botones, botón líquido,
   control segmentado, barra flotante) + galería de fondos. Revisado a 1440, 1024 y 390 px, en claro
   y oscuro, con teclado y en «calma».
2. **Bloque 2 (hecho):** **Mapa de mesas** y **Tomar orden**, con contador de cantidad, hoja y modal,
   avisos, la mesa como objeto y el selector de mesa. Revisado a 1440, 1024 y 390 px (táctil), en
   claro y oscuro, con teclado y en «calma».
3. **Bloque 3 (hecho):** **Cobrar**, **Cocina** y **Corte de caja**, con interruptor, deslizador de
   horno, perilla y teclado de cobro. Revisado a 1440, 1024 y 390 px (táctil), en claro y oscuro,
   con teclado y en «calma».
4. **Cierre (hecho, menos la tablet):** repaso de la transición líquida en las pantallas nuevas y
   revisión de accesibilidad con `web-design-guidelines`. Queda medir en la tablet real del POS.

### Bloque 2: cómo quedó

- **Las pantallas comparten turno.** `src/site/sesion.ts` guarda en memoria el estado de las mesas, la
  mesa que se atiende y la comanda de cada una. Abrir una mesa en el mapa, tomarle la orden, mandarla
  a cocina o pedir la cuenta se ve en las dos pantallas. Al recargar vuelve al ejemplo: no se guarda nada.
- **La mesa es un objeto, no una ficha.** Vista desde arriba, con sus sillas. El estado se lee por la
  forma y el relleno además del color: libre es hueca, ocupada es sólida con las sillas de sus
  comensales oscuras, por cobrar va en el acento y late, reservada es una silueta punteada con su hora.
  Todo el plano se mide con una sola unidad (`--a-mesa-u`), así que escala entero de la tablet al monitor.
- **El plano cambia de forma, no de tamaño.** De 640 px en adelante es el salón dibujado; en el
  teléfono las zonas se apilan como filas de mesas. El detalle de la mesa es una tarjeta al lado del
  plano desde 1280 px, un panel a la derecha en la tablet y una hoja que sube desde abajo en el teléfono.
- **Hoja y modal son un `<dialog>` nativo.** El foco se queda dentro, Esc cierra y lo de atrás no se
  puede tocar, sin escribir nada de eso a mano. Una sola pieza con tres posturas: centrada, panel a la
  derecha y hoja inferior.
- **Los avisos viven en la capa superior del navegador** (`popover="manual"`): un aviso que nace con
  una hoja abierta sale encima de ella y no borroso detrás. Entran por arriba, se van solos a los
  4 s (el reloj espera mientras el puntero o el foco están encima) y se pueden cerrar.
- **Tomar orden: tocar la ficha agrega uno.** Es lo que un mesero hace cien veces por turno, así que
  no abre nada ni anima de más; el contador aparece en la ficha y la línea se abre paso en la comanda.
  «Personalizar» (término, picante, sin…, nota para cocina) es un segundo botón, sólo en los platillos
  que tienen opciones. La comanda separa lo que ya está en cocina de lo que falta por enviar.
- **En el teléfono la comanda es un botón líquido flotante** («Ver comanda · $260») encima de la barra;
  desde 1024 px la comanda siempre está a la vista y ese botón no existe.
- **Sin fotos de platillos.** Las fichas son tipográficas (nombre, descripción, precio y marcas como
  «Popular» o «Agotado»). Una carta real traerá fotos; aquí habrían sido fotos de archivo.

### Bloque 3: cómo quedó

- **El turno sigue de pantalla en pantalla.** Lo que se manda desde Tomar orden aparece como comanda
  en Cocina; lo que se cobra en Cobrar libera la mesa en el mapa y ya viene sumado en el Corte (venta
  por método y efectivo esperado). Sigue en memoria: al recargar vuelve al ejemplo.
- **Cobrar: el total es la pantalla.** La cifra va enorme y directa sobre el gradiente, sin tarjeta;
  lo demás (propina, dividir, forma de pago, la cuenta) son tarjetas alrededor. En tablet y escritorio
  la forma de pago se queda fija a la derecha mientras lo demás se desplaza.
- **Dividir es por partes iguales.** Se elige en cuántas partes y cada una se cobra con su propia
  forma de pago; la última se lleva los centavos que sobran. Desde que se cobra la primera, propina y
  partes quedan bloqueadas. Dividir por platillo no está: es otra pantalla.
- **El éxito cambia el aire.** Al cobrar la última parte el fondo se funde a otra paleta, la palomita
  se dibuja y la mesa queda libre. La tarjeta bancaria es un objeto de gradiente que late mientras «el
  banco contesta» (un retraso fingido de 1.9 s; 0.9 s en calma).
- **Cuatro controles con volumen**, todos con su control nativo o su rol por debajo: el interruptor
  (`role="switch"`), el deslizador de horno (barras que se encienden sobre un `<input type="range">`
  invisible), la perilla (`role="slider"`, 270° con tope en los dos extremos; se gira arrastrando
  alrededor o con flechas, Re Pág, Av Pág, Inicio y Fin) y el teclado de cobro (también acepta el
  teclado físico). Hugeicons no trae icono de retroceso: el de la tecla de borrar es un trazo propio.
- **Cocina se lee de lejos.** Cada comanda es una ficha con su reloj en matriz de puntos que pasa de
  verde a ámbar a rojo (8 y 14 min, la meta del dashboard) y una barra de tiempo. El estado va con
  texto además de color («En tiempo», «Apurar», «Atrasada»). Las alergias salen en rojo.
- **Dos formas de terminar.** En «Todo» (el pase) la ficha sale entera con «Sale» y queda un rato en
  «Salieron hace poco» por si hay que regresarla. Con el filtro de estación cada quien ve sólo sus
  piezas y termina las suyas. Al salir una ficha las demás se deslizan a su lugar (FLIP a mano con
  `element.animate`; en calma no se mueven). Entran cuatro comandas de ejemplo, una cada 13 s, que
  se pueden apagar con el interruptor.
- **Corte: contar es el trabajo.** Billetes y monedas son objetos con su contador; el total contado
  se compara solo con lo que debe haber (fondo + ventas en efectivo − salidas). El ejemplo arranca
  con cuatro pesos de faltante: sumar dos monedas de $2 lo cuadra. Las dos perillas son para lo que
  de verdad se decide al cerrar: el fondo de mañana (y con él, el depósito) y la parte de la propina
  que va a cocina. Cerrar pide confirmación en una hoja y deja anotada la diferencia.
- **La barra ya tiene ocho paradas.** Desde 1024 px lleva todos los nombres; en tableta vertical sólo
  la parada elegida lleva nombre; en el teléfono van las ocho en icono (40 px de ancho, 44 de alto).
- **El escalonado tiene tope.** Lo que entra después del lugar 14 llega junto: en pantallas con
  muchas fichas (cocina, la página de componentes) lo último empieza a entrar a los 0.8 s en
  movimiento normal (1.1 s en «viva»), no cada vez más tarde.

### Cierre: cómo quedó

Revisión con las Web Interface Guidelines de Vercel (`web-design-guidelines`) sobre todo `src/`.

Lo que se corrigió:

- **Lo que sólo lleva a otra pantalla es un enlace.** «Abrir el dashboard», «Ver las piezas», «Ir al
  mapa de mesas», «Cobrar la mesa», «Volver al mapa» y «Ver el día» eran botones con `onClick`. Ahora
  son `BotonEnlace` (y `BotonLiquido` con `a`): se ven igual, pero se abren en otra pestaña con
  Ctrl/Cmd o el botón de en medio, y se precargan al acercarse. Los que además hacen algo («Tomar
  orden» elige la mesa) siguen siendo botones.
- **Liberar una reserva se puede deshacer.** Borraba nombre, hora y personas de un toque. Ahora el
  aviso trae «Deshacer» y dura 7 s (los demás, 4.2 s). Los avisos aceptan una `accion`.
- **Una hoja abierta no viaja a la otra pantalla.** Al navegar desde dentro de una hoja (la de la mesa,
  en tablet), la hoja se quedaba quieta encima y desaparecía de golpe. Ahora se cierra con su propia
  salida, a la par de las tarjetas. Con la transición líquida era peor: el giro del kit se dibuja
  debajo de la capa superior del navegador, que es donde vive un `<dialog>` modal, así que pasaba
  tapado. Ahora el giro nace de la parada de la pantalla destino en la barra flotante. El kit no se
  tocó (él mismo se salta el giro cuando su hoja de menú tapa la página).
- **La fila con interruptor es una etiqueta de verdad** (`<label>`), no un `div` con `onClick`.
- **Tomar orden tiene su nivel de encabezado** entre «Mesa 5» y cada platillo («Carta», sólo para
  lectores de pantalla); el campo de nota lleva `name` y su ejemplo termina en «…»; «MorphiqPOS» y
  «Morphiq Lab» van con `translate="no"`.

Lo que se revisó y ya cumplía: foco visible en todo (los dos `outline: none` son el contenido y el
panel de ajustes, que sólo reciben foco por programa); ningún `transition: all`; los estados `:hover`
sólo con puntero fino; controles de 32–34 px a la vista con 44 px al tacto; hojas con
`overscroll-behavior: contain`; áreas seguras en la barra y los avisos; título de pestaña por
pantalla y `theme-color` por tema; salto al contenido; cifras con `tabular-nums`; avisos con
`role="status"`; alternativa de movimiento reducido.

Lo que se dejó como está, a propósito:

- **El estado no va en la URL.** Filtros, pestañas y la mesa atendida viven en memoria: es un
  laboratorio y al recargar vuelve al ejemplo. En el POS, la mesa sí debe ir en la ruta.
- **Un aviso que llega con una hoja abierta se ve, pero no recibe toques.** Un `<dialog>` modal vuelve
  inerte todo lo que queda fuera, también la capa de avisos. Por eso «Liberar reserva» cierra la hoja
  antes de avisar. Si en el POS hace falta «Deshacer» con una hoja abierta, el aviso tiene que
  pintarse dentro de la hoja.
- **El segmentado del kit mide 32 px de alto** (27 en su talla chica). Pasa el mínimo de 24 px y el
  kit no se edita.

**Para medir en la tablet real:** abrir `/morphiqpos/dashboard`, Ajustes → Fondo. Ahí sale la cifra en vivo
(«Malla en WebGL · N cuadros por segundo»). Anotarla con la barra en Vivo, Quieto y Cristal, y con el
fondo en WebGL y CSS; en «Auto» el propio fondo baja de nivel si no sostiene 50.

## 6. Dependencias y licencias

Se usa lo que el repo ya trae: React 19, Tailwind 4, `@number-flow/react` (MIT), `@hugeicons/react` +
`core-free-icons` (MIT), `@ui-sdk/*` y el kit Liquid Glass UI (MIT, se importa de
`experiments/liquid/src/components/liquid-glass/` sin editarlo, salvo `prepareGlassEngine` en `engine.ts`: sólo se agregó, para
preparar el vidrio durante el PIN). Después se sumaron dos: `jsqr` (Apache-2.0, lee el QR
de las mesas) y `uqr` (MIT, sin dependencias, hace el QR del ticket). La letra del ticket es Geist Mono (OFL, sólo el
archivo y su licencia en `site/fonts/`).

## 7. Skills consultadas

`emil-design-eng`, `impeccable` (animate, colorize, polish), `high-end-visual-design`,
`design-taste-frontend`, `vercel-react-view-transitions`, `ui-ux-pro-max`, `web-design-guidelines`
(revisión final, ver «Cierre»), `21st-ui-explore` + 21st
(búsquedas de tarjeta de cristal, malla de gradiente, número animado y deslizador como punto de
partida de estructura; no se copió código). De MengTo/Skills (MIT, clonado fuera del repo):
`refract-liquid-glass`, `skeuomorphic-ui`, `high-contrast-skeuomorphic-clean`,
`mesh-gradient-dark-blue-clean`, `masked-reveal`, `staggered-word-reveal`, `beautiful-shadows`,
`progressive-blur`, `gradient-border-flashlight`, `liquid-metal-border`, `number-details`,
`no-ai-design-slop`. No se usaron `minimalist-ui` ni `base44-minimalist`.

Tensiones resueltas a favor del encargo: `impeccable` veta el cristal, la «cifra héroe» y las
retículas de tarjetas como reflejo; aquí son el encargo explícito. Se conserva de esas skills lo que
no choca: contraste ≥ 4.5:1, nada de texto en gradiente, sombras teñidas (no negras), un solo sistema
de radios, estados completos, movimiento con propósito y alternativa de movimiento reducido.

## 8. Ronda 2

Encargo: subir el nivel en personalización (todo se puede activar y ajustar), UX fluida y continua en
todo el POS, y más y mejores componentes. Referencias nuevas (cuatro grabaciones cortas, bajadas fuera
del repo): Metria de rondesignlab (tarjeta blanca con brillo lila en el canto, tarjeta de gradiente
completo, cifras de matriz de puntos), «Your whole financial picture» de rondesignlab (fichas de vidrio
transparente que refractan, calendario de gradiente naranja a rosa), AI Cooking de sogaso (vidrio
ahumado, deslizadores tipo horno y de bloque) y Goals de tamal215529 (la pantalla que se construye por
secciones y la píldora que se vuelve barra).

### Bloque 1: cambios rápidos

- **Marca.** Todo dice MorphiqPOS: títulos, metadatos, el beneficiario de Cobrar y el folio (`MP-`).
  Con espacio duro, para que el nombre no se parta entre líneas. Los platillos y datos se quedan.
- **Giro de tema como en Liquid.** `site/tema.ts` llama a `sweepPage` del kit con los mismos números y
  las mismas dos paletas que `experiments/liquid/src/site/theme.ts` (la demo «Toggle the theme» de
  glimm), desde el mismo botón de la cabecera. El kit no se tocó; lo que hubo que resolver en el POS:
  - **La foto salía vacía.** El giro inclina una foto de la página que el kit pinta en un lienzo, y pinta
    lo fijo (`position: fixed`) al final, encima de todo, para que se vea lo que va pegado a la ventana.
    El fondo del POS es fijo y opaco: la foto era sólo la malla. Mientras dura el giro el fondo pasa a
    `absolute`, en el scroll actual y del alto de la ventana (ocupa lo mismo y no se mueve), y vuelve a
    `fixed` cuando `<html>` suelta `data-sweep` (con un tope de 9 s por si acaso).
  - **La cifra grande se corría en la foto.** El lienzo no aplica `tabular-nums`, así que el número de
    respaldo que el kit pinta salía con dígitos proporcionales, más angostos que los de NumberFlow.
    `ui/cifra.tsx` pone cada dígito del respaldo en una celda del ancho tabular medido en el DOM:
    ahora miden lo mismo (314.56 px los dos en la cifra de Cobrar).
  - **Una costura cruzaba las tarjetas.** El campo que inclina la página acaba a 1.15 veces el alcance
    alrededor del clic, y el alcance de serie (el lado corto de la ventana) dejaba ese borde a media
    tarjeta, partiendo una cifra. El alcance es ahora el mínimo que cubre toda la ventana desde el botón.
    (Con la diagonal tampoco había costura, pero toda la página hacía zoom y el giro iba más lento.)
  - Al acercar el puntero o enfocar el botón se precarga el giro (`warmSweep`), como en Liquid. Con
    movimiento reducido, en «calma» o si el navegador no puede, el tema cambia al instante.
  - Medido sin GPU (Chromium con render por software): la inclinación se ve a ~1.8–2 s del clic y la
    banda entre ~2.8 y 4 s; en Liquid, ~1 s. En algunas corridas con la máquina cargada la banda no
    llega a verse y la página pasa directo al tema nuevo; el tema siempre queda bien. Falta medirlo en
    la tableta y en la terminal reales.
- **Pantalla completa.** Botón en la cabecera (Fullscreen API sobre `<html>`, con los prefijos de
  Safari), ícono de entrar y salir, estado sincronizado con `fullscreenchange`. Se oculta donde el
  navegador no deja (Safari en iPhone).
- **Por qué F11 no funciona bien.** F11 es la pantalla completa del navegador, no la de la página: son
  dos estados distintos. Con F11, `document.fullscreenElement` sigue en `null`, no se dispara
  `fullscreenchange` y `exitFullscreen()` no puede sacar de ahí (sólo el usuario, con F11 otra vez).
  Un botón que sólo mire la API diría «Pantalla completa» estando ya en pantalla completa, y al
  pulsarlo entraría a la de la API encima de la de F11. No hay API para leer F11: el botón la deduce con
  `matchMedia('(display-mode: fullscreen)')` (Firefox la marca con la ventana en pantalla completa; en
  Chrome no está comprobado) y, con puntero fino, comparando el área de la ventana con la de la
  pantalla. En ese caso se muestra como «Salir» y avisa «Sal con F11». La comparación puede dar falso
  positivo en un kiosco o una ventana sin marco que ocupe toda la pantalla. Además, entrar o salir de
  F11 cambia el tamaño de la ventana, y eso hacía parpadear el fondo (siguiente punto).
- **Parpadeo del fondo.** Reasignar `canvas.width/height` borra el lienzo de la malla y ésta sólo se
  repinta a 30 fps, así que cada cambio de tamaño (F11, arrastrar la ventana, la barra de URL del
  teléfono) dejaba uno o dos cuadros en negro: medido, 6 cambios de 30 px = 6 cuadros vacíos.
  `medir()` ya no reasigna el búfer si el cambio es menor al 6 % (el navegador estira el lienzo y la
  malla es de baja frecuencia) y, cuando sí lo reasigna, repinta en el mismo cuadro: 0 cuadros vacíos.
  Al llegar al tope o al fondo del scroll no cambia nada en el lienzo ni en el DOM (ni ResizeObserver,
  ni búfer, ni atributos de `<html>`), así que ni el ResizeObserver ni el vidrio de la barra son la
  causa del tirón en los extremos. La sospecha que queda es el rebote elástico de Chrome en Windows
  con touchpad, que desplaza la página y deja ver `--a-papel` detrás del fondo fijo: `html` lleva
  ahora `overscroll-behavior: none`, y el fondo fijo lleva por arriba y por abajo bandas de 60vh con el
  color de su borde, para que si algún navegador rebota igual no se asome el papel. Ese rebote no se
  puede reproducir en Linux sin pantalla (es del compositor y pide gestos de touchpad con fases): está
  sin demostrar y conviene confirmarlo en la máquina con Windows.


### Bloque 2: personalización (tarjetas, vidrio, color, tipografía)

- **Dónde vive.** Todo sale de `site/prefs.ts` y se guarda en `localStorage` (`morphiqpos-personal`,
  un JSON; las seis claves de la ronda 1 siguen como estaban). `assets/head.js` aplica lo mismo antes de
  pintar, para que no haya un cuadro con los valores de serie. En `<html>` quedan atributos
  (`data-desenfoque`, `data-bordes`, `data-borde-tecnica`, `data-relleno`, `data-brillo`,
  `data-fichas-liquidas`, `data-color-categoria`, `data-cifras`, `data-sin` con las animaciones
  apagadas, `data-ahorro`) y unas variables (`--a-transparencia`, `--a-desenfoque`, `--a-borde-fuerza`,
  `--a-borde-grosor`, `--a-fondo-intensidad`, `--a-fondo-saturacion`): el CSS de cada parte sólo mira
  eso. Los límites de cada deslizador están en `RANGOS`. «Copiar configuración» saca un JSON que empieza
  con `"morphiqpos": 1`; «Pegar» acepta sólo lo que reconoce y dice qué ignoró.
- **El panel** (`site/panel/`, estilos en `styles/partes/panel.css`). El engrane de la cabecera abre un
  panel pegado a la derecha (desde 768 px, 25 rem) o, en el teléfono, una hoja que sube desde abajo (85 %
  del alto). No es modal: la pantalla de atrás se sigue usando mientras se ajusta, y Esc lo cierra y
  devuelve el foco a quien lo abrió. Arriba lleva un índice para saltar a sus seis secciones:
  - Apariencia: el tema, con el giro de página, y la paleta.
  - Tarjetas y vidrio: dos tarjetas de muestra sobre la malla de la paleta.
  - Color: fichas de categoría de muestra, más la intensidad y la saturación del fondo.
  - Movimiento: la intensidad y un interruptor por animación. Cada interruptor aparece cuando su
    animación existe (`site/panel/animaciones.ts`, campo `disponible`).
  - Tipografía: las tres cifras de muestra.
  - Rendimiento: el fondo, la barra y el modo Auto, con su escalón dicho en palabras y «Volver a
    intentar al máximo».

  En Inicio, la tarjeta «Personalización» resume lo elegido y abre el panel.
- **El costo, a la vista.** Las opciones caras llevan una etiqueta fija: desenfoque real y fichas
  líquidas, alto; barra viva alto, quieta medio y cristal bajo; fondo WebGL medio y CSS bajo. Al cambiar
  una, el panel anota los cuadros por segundo de ese momento y, 3.2 s después, los nuevos (p. ej.
  «58 → 41 cuadros por segundo»). El medidor vive en la cabecera, así que la medida termina aunque el
  panel se cierre. En el navegador de pruebas, sin GPU, el desenfoque dio 15 → 9; en una tablet real
  los números serán otros.
- **Copiar, pegar y restablecer.**
  - Copiar usa el portapapeles; si el navegador no lo deja, muestra el JSON ya seleccionado para
    copiarlo a mano.
  - Pegar funciona igual, con una caja para pegar y «Aplicar». Lista lo que no reconoce (p. ej.
    «colorinche, animaciones.zzz») y ajusta los números fuera de rango a su límite.
  - Restablecer se puede deshacer desde el aviso.
- **Contraste del panel y del segmentado.** La superficie del panel es papel al 91 %; el peor caso de la
  tinta suave es 6.6:1 en claro y 8.6:1 en oscuro. El segmentado del kit pinta las opciones no elegidas en
  un gris de ~4.3:1. Ahora, en todo el POS, van en tinta suave (la que pasa 4.5:1 sobre las tarjetas) y en
  tinta al pasar el puntero. Es una regla global en `app.css`, junto a `.a-segmentado`.
- **La cabecera sube de capa** (`z-[45]`): el panel vive dentro de ella y la barra flotante (capa 40) le
  tapaba el pie. Las tarjetas despegadas (60) y los avisos (60) siguen encima de todo.
- **Material de tarjeta** (`styles/partes/materiales.css`, colores en `tokens.ts` → «Material de
  tarjeta»). Con los valores de serie la tarjeta es la de la ronda 1 salvo el filo de arriba (un destello
  que se apaga hacia las puntas en vez de una línea pareja) y un anillo tenue en las destacadas.
  - Transparencia de 0 a 0.85. El alfa del cristal es `1 − transparencia` (en oscuro un poco menos). Desde
    0.4 las tintas se van acercando a la tinta máxima y en 0.7 ya son la principal: debajo de una
    tarjeta hay manchas saturadas y así el texto sigue pasando 4.5:1 (medido sobre las cinco manchas de
    las seis paletas, claro y oscuro; en píxeles reales sale mejor que en el cálculo). El costo: con mucha
    transparencia el texto secundario pierde su gris.
  - Desenfoque real (`backdrop-filter`) apagado de serie: es lo más caro de la página. Sólo existe con el
    interruptor encendido; el modo Auto lo apaga en su escalón 2.
  - Bordes de gradiente en tres técnicas para comparar, todas sin filtros: **máscara** (anillo con
    `mask-composite`), **esquina** (el canto brilla en una esquina y se apaga, con un resplandor
    interior, como la tarjeta blanca de la referencia 1) y **bisel** (sólo sombras interiores, sin
    pseudo-elemento). Alcance: ninguna, destacadas o todas; fuerza y grosor ajustables. En claro los
    colores salen de los tonos de la paleta pero saturados, para que el anillo se lea con la fuerza de serie.
  - Relleno de gradiente completo (ninguna, destacadas, todas): en claro, pastel vivo (la paleta brasa da
    el naranja a rosa del calendario de la referencia 2); en oscuro, profundo con una esquina encendida.
  - Brillo en el filo superior, encendido o apagado.
  - Contraste: con la transparencia de serie la tinta tenue no pasaba 4.5:1 sobre las manchas más
    saturadas del fondo (2.8 en claro, 3.2 en oscuro) y la suave tampoco en claro (4.2). Ahora: tenue
    claro `#6c7080` → `#4e515c`, tenue oscuro `#a39589` → `#bfb5ac`, suave claro `#525666` → `#4b4f5e`.
    Medido en píxeles reales (Día y Cobrar, paletas lima, eléctrico, uva y brasa), el peor caso es 4.76
    en claro y 4.83 en oscuro. El texto de color (deltas, píldoras) no entra en esa medición.
- **Color por categoría** (`routes/orden.tsx`, `styles/partes/categorias.css`; paletas por categoría en
  `tokens.ts` → «Categorías de la carta»). Cada sección de la carta tiene su gradiente en las tarjetas de
  platillo y un punto en su pestaña. La comanda agrupa sus líneas por categoría, en el orden de la carta,
  con un punto por línea: lleno si falta enviar, anillo si ya está en cocina (además del gris de siempre,
  para no depender sólo del color). Apagado, todo queda como antes. Contraste: tinta sobre el gradiente
  8.2–12.3:1 en claro y 5.7–9.1:1 en oscuro; el texto secundario es 90 % tinta y 10 % del color (≥ 4.9:1).
- **Fondo: intensidad y saturación.** Los colores de la malla se recalculan sólo cuando cambia un valor o la
  paleta (la saturación escala el croma en OKLab sin mover el tono; la intensidad mezcla hacia el papel),
  nunca por cuadro, en WebGL y en la versión CSS. Con intensidad 0 queda el papel liso con su grano.
- **Modo Auto por escalones.** Un medidor propio (`requestAnimationFrame`, no depende del WebGL) cuenta
  cuadros en ventanas de 2 s y se para con la pestaña oculta. Tres ventanas seguidas bajo 50 fps suben un
  escalón: 1 sin fichas líquidas, 2 además sin desenfoque real, 3 además barra flotante en cristal CSS, 4
  además fondo CSS. Tras cada escalón espera 4 s a que se asiente antes de volver a medir, así que entre
  escalones pasan unos 10 s. Nunca baja solo durante la sesión (no oscila); al salir de Auto vuelve a 0.
  Ignora los primeros 4 s tras cargar, 2.5 s tras cambiar de pantalla o de tema y 1.5 s al volver a la
  pestaña. Probado con la CPU 6 veces más lenta: subió 0→1→2→3→4 a los ~10, 22, 31 y 41 s y luego midió
  ~60 fps estables sin oscilar. Pendiente: una pantalla de 30 Hz contaría como lenta.

- **Fichas de vidrio líquido** (`ui/ficha-liquida.tsx`, `styles/partes/fichas.css`; panel → Tarjetas y
  vidrio, apagadas de serie). En el Día, tres de las cuatro fichas pequeñas pasan a vidrio del kit
  (`GlassLayer`) y doblan la malla de atrás.
  - El vidrio: refracción de bisel en el borde, franja de color y un hilo de luz en el filo. El centro queda
    casi plano, con un velo lechoso para que el texto se lea sobre cualquier mancha.
  - La ficha sólida: la cuarta, «Tickets», va del color de la paleta, para que el vidrio tenga con qué
    contrastar. Su letra es blanca o casi negra según lo claro del acento (corte en L = 0.58 de oklch), así
    pasa 4.5:1 en las seis paletas.
  - Tienen el mismo marco y la misma retícula que `Tarjeta`: al encender o apagar sólo se monta o se
    desmonta la capa de vidrio, nada se mueve. El vidrio espera a que la pantalla se arme y, sin WebGL2, la
    ficha se queda en cristal lechoso.
  - Costo, medido sin GPU en tres rondas:

    | Fichas | Cuadros por segundo |
    | --- | --- |
    | Sin fichas de vidrio | 60 |
    | Tres de vidrio, quieto | 12–14 |
    | Tres de vidrio, al desplazar | ~2 |
    | Vidrio en `live` | ~2 siempre |

    Por eso no va en `live`: se vuelve a fotografiar sólo cuando la página se mueve o cambia de tamaño, y
    como la malla respira lento no se nota. El modo Auto las apaga en su escalón 1.
- **Estilos de cifra** (`ui/cifra.tsx`, `styles/partes/cifras.css`; panel → Tipografía, con una muestra de cada
  uno).
  - **Delgada**: la de siempre.
  - **Matriz de puntos**: cada dígito es una rejilla de puntos del alto de las mayúsculas (0.72em), así que
    ocupa el lugar del número delgado y se alinea con su línea base. Los puntos apagados se ven tenues,
    como en el visor de un aparato. Al cambiar un dígito, los puntos se encienden o se apagan con un
    barrido en diagonal (14 ms por paso, fundido de 240 ms); en «calma», el cambio es directo.
  - **Delgada cursiva**: Geist no trae cursiva, así que el navegador inclina la delgada. Lleva un respiro a
    la derecha y la máscara de NumberFlow es más chica, para que la rueda de dígitos no recorte el rabo
    del 6 y del 0.

  Las tres se leen igual con lector de pantalla: la cifra es una imagen con su valor dicho
  (`role="img"`).

### Bloque 3: gota líquida, listas que se estiran y cobro continuo

- **Gota líquida** (`ui/gota.tsx`, `styles/partes/gota.css`; interruptor «Gota»). En Tomar orden, al agregar
  un platillo, una gota del color de su categoría se despega del control tocado. Viaja en arco hasta la
  comanda (en el teléfono, hasta la píldora «Ver comanda»), se estira con la velocidad y deja una estela de
  gotitas que se funden con ella. Al llegar, el destino la absorbe con un abultamiento y un aro. La línea
  nueva aparece justo antes de que la gota toque, y la comanda se desplaza hasta ella.
  - Vuelo de 560 a 720 ms según la distancia, más 380 ms de remate.
  - El efecto gotoso es un filtro SVG (desenfoque de 5.5 y umbral del alfa) sobre círculos que sólo se
    mueven con `transform` (Web Animations API). Vive en una capa del tamaño del recorrido, no de la
    pantalla, y fuera de la foto del vidrio líquido.
  - Hay como máximo tres a la vez; las demás no se dibujan. El platillo se agrega siempre, con o sin gota.
  - En «calma», la línea aparece al instante (medido: menos de 60 ms).
- **Listas que se estiran** (`ui/estirar.ts`, `styles/partes/listas.css`; interruptor «Listas»). Al agregar,
  quitar, reordenar o cambiar de alto una línea, las demás se deslizan a su lugar (FLIP). El alto del
  contenedor sigue con el resorte firme (~410 ms).
  - La línea nueva crece desde cero con un fundido.
  - La que sale se pliega, y su nodo se queda, inerte y sin divisor, hasta que termina.
  - Se usa en la comanda (líneas y grupos por categoría) y en Cocina (las piezas, las comandas y
    «Salieron»).
  - En las líneas sólo cambian `translate`, `scale` y la opacidad; además, el alto de un único contenedor.
- **Cobro continuo** (`ui/cobro/`, `styles/partes/cobro.css`, `routes/cobrar.tsx`; interruptor «Cobro»). Cobrar
  es una sola secuencia por forma de pago:
  - Tarjeta: la tarjeta se acerca a la terminal y salen ondas NFC durante la espera (1.5 s simulados).
  - Efectivo: caen los billetes y, si hay cambio, se cuenta y sale en billetes y monedas.
  - SPEI: un aro que respira.

  Todo se pliega en una palomita (550 ms), hay una pausa breve, el resto de la pantalla se desvanece (240 ms)
  y llega el recibo, que recibe la palomita.

  | Forma de pago | Duración total |
  | --- | --- |
  | Tarjeta | ~3.1 s (1.5 s son la terminal) |
  | SPEI | ~2.3 s |
  | Efectivo exacto | ~1.9 s |
  | Efectivo con cambio | ~2.5 s |

  - Cada fase es un `data-fase` que el CSS anima con los resortes (sólo transform, opacidad y `clip-path`).
    Un guion de temporizadores (`useGuion`) cambia de fase; nada corre por cuadro desde JS.
  - El fondo se funde a una paleta por forma de pago (tarjeta eléctrico, efectivo cielo, SPEI uva) y a la
    lima al confirmar. Si el usuario fijó una paleta, no cambia. Si sales a media secuencia, vuelve.
  - Cada paso se anuncia (`aria-live`) y el foco cae en «Cobro completado».
  - Apagado o en «calma», queda el cobro de antes.
- **Resortes donde no hay `linear()`** (`tokens.ts`). Los resortes son curvas CSS `linear()`. Safari anterior a
  17.2 no las entiende, y la Web Animations API lanza un error con ellas. `resorteCss` lo detecta y devuelve
  una curva de respaldo con la misma duración: con rebote si el resorte rebota y ease-out si no.
- **Costo** (medido sin GPU; sólo indicativo).
  - Una ráfaga de gotas o de listas cuesta de 0 a 5 cuadros por segundo.
  - La secuencia del efectivo a 1440 px midió ~14 cuadros por segundo en esa máquina: es la que hay que
    medir en la tableta.

### Bloque 4: la pantalla se arma, controles que se transforman, indicador líquido y gráficas

- **La pantalla se arma por secciones** (`ui/construir.ts`, `styles/partes/construccion.css`; interruptor «Pantalla
  por secciones»). Al entrar a una pantalla, cada tarjeta llega en dos tiempos:
  1. Su cristal, la silueta: aparece y asienta unos px (240 ms).
  2. Unos 80 ms después, lo de adentro se revela con una cortina (`clip-path`) que baja y un desplazamiento
     corto de 10 px (320 ms). Las etiquetas llegan antes que las cifras, que entran 90 ms después.

  El orden de las tarjetas es el `i` de cada una: 0 es lo que más importa, y las que comparten número llegan
  juntas.

  | Pantalla | Orden |
  | --- | --- |
  | Inicio | El titular, las pantallas del índice por filas y el resumen |
  | Mesas | El plano con su título, luego el resumen de la mesa |
  | Tomar orden | Título y categorías; la primera fila de la carta y la comanda; el resto de la carta |
  | Cobrar | El total; la forma de pago; la propina; dividir; la cuenta |
  | Cocina | Cuántas hay y las atrasadas; los filtros; las comandas, de la más vieja a la más nueva |
  | Corte | La venta y lo que debe haber; el conteo; lo de mañana y el cierre |

  - Tiempos: cada lugar llega ~38 ms después del anterior (0.7 del escalón del movimiento), y desde el lugar 8
    todo llega junto. En el peor caso la pantalla queda lista en 700–750 ms. La primera tarjeta llega a los
    40 ms y se puede usar al instante.
  - Nada se oculta con una clase que pueda no llegar: son animaciones con `backwards` sobre contenido
    visible. Sólo cambian transform, opacidad y `clip-path`.
  - El interruptor se lee una vez, al montar cada tarjeta. Apagado, en «calma» o con movimiento reducido,
    rige la entrada de siempre.
  - Con el cambio de pantalla «Líquida», la construcción espera 160 ms, para verse mientras la ola destapa la
    pantalla nueva. Es un valor estimado: con render por software la ola dura varios segundos y no se pudo
    afinar.
  - Todo termina antes de que el vidrio líquido despierte, así que su primera foto ya ve cada tarjeta en su
    lugar.
  - Costo: sin GPU, ~9–11 cuadros por segundo al cambiar de pantalla, con el interruptor encendido y
    apagado. La construcción no añade un costo medible.
- **Indicador líquido de la barra flotante** (`site/barra.tsx`, `styles/partes/indicador.css`; interruptor
  «Indicador líquido»). La marca de la pantalla actual es la misma lente del segmentado «Hoy / Ayer»
  (`GlassLens` del kit): se estira, se agranda y se asienta en la parada elegida.
  - Mientras la lente viaja, la parada elegida se pinta como las demás, para que se lea a través del vidrio.
  - Cada parada lleva su nombre en `aria-label`; en el teléfono los nombres no se ven.
  - Sin WebGL2, en «calma» o en el escalón de ahorro que pone la barra en cristal, vuelve la píldora de CSS.
  - Costo medido sin GPU: ~20 % menos cuadros por segundo que la píldora mientras la lente viaja.
- **Píldora que se abre en barra de acción** (`ui/barra-accion.tsx`, `styles/partes/morph.css`; interruptor
  «Controles que se transforman»). Referencia: la píldora gris de «Goals» que se vuelve barra negra con
  tres íconos. Al tocarla se abre en una barra oscura con 2 a 4 acciones. Vuelve a ser píldora con Esc, con
  «Cancelar», tocando fuera o al correr una acción.
  - Es una sola superficie. La barra vive a su tamaño final y se recorta con `clip-path: inset(… round r)`.
    El navegador interpola ese recorte de la píldora a la barra (tamaño y radio a la vez) con el resorte
    firme, sin reflujo y sin deformar el texto. Se descartó FLIP con `scale`, que obligaba a contraescalar
    cada hijo.
  - La sombra es una capa hermana. El color se funde entre las dos capas y las etiquetas se cruzan con un
    desenfoque corto. Si se cierra a medio abrir, vuelve desde donde va.
  - Teclado: la barra es una `toolbar` (flechas, Inicio y Fin) y Esc devuelve el foco a la píldora.
  - En Corte, «Cerrar turno» ya no abre una hoja: se abre en la barra con el aviso (cuadra, faltante o
    sobrante) y el resumen del turno.
  - En Componentes hay una sección con sus estados: normal, abierta, cargando y deshabilitada.
  - Apagado o en «calma», la barra no viaja: se funde.
- **Gráficas animadas y nuevas** (`ui/graficas.tsx`, `ui/graficas2.tsx`, `styles/partes/graficas.css`, `data/metas.ts`;
  interruptor «Gráficas animadas»).
  - Cuándo arranca la entrada: cada gráfica espera dos cosas. Que su tarjeta termine de entrar (cualquier
    animación finita de sus ancestros, sea `a-entra` o la cortina de «pantalla por secciones») y estar a la
    vista (IntersectionObserver al 20 %). Las de abajo arrancan al hacer scroll hasta ellas. No hay tiempos
    fijos.
  - Cómo entra cada una:
    - Las columnas crecen desde la base con el resorte firme, 30 ms una de otra.
    - Las barras horizontales crecen desde la izquierda, 70 ms una de otra.
    - Las líneas se trazan en 1.1 s; el área aparece a los 0.7 s y los puntos brotan a lo largo de la línea.
    - El medidor y los anillos barren en 1.1 s; los anillos, 130 ms uno de otro.
    - El mapa de calor aparece en una ola diagonal (24 ms por paso).
    - El reparto se destapa de izquierda a derecha en 0.9 s.
  - Al cambiar los datos («Hoy / Ayer») la entrada no se repite: cada marca va de su valor viejo al nuevo.
    Columnas y barras usan el resorte firme, los trazos 700 ms, y el medidor y los anillos 1.1 s.
  - Sólo hay transiciones de transform, opacidad, `clip-path`, `stroke-dashoffset` y la forma del trazo (`d`).
    Safari no anima `d`: ahí el trazo cambia de golpe.
  - Nuevas en el Día, cada una para una pregunta del dueño:
    - Meta del día: un medidor de media luna contra $65,000. ¿Llego a la meta?
    - Hoy contra ayer: la venta acumulada, con ayer como línea fantasma. ¿Voy mejor que ayer a esta hora?
    - Metas del turno: anillos de comensales, ticket promedio y comandas en menos de 14 min.
    - Cuándo se llena el salón: un mapa de calor de día por hora, con la celda de ahora marcada.
    - Lo más pedido pasa a barras horizontales, y los últimos 7 días a un área con gradiente.

    La gráfica por hora ganó la etiqueta «AHORA», el pronóstico con rayas y las marcas de ayer, que se
    deslizan con los datos.
  - Estados: cada gráfica tiene «cargando» (su silueta, sin números inventados) y «vacía» (un mensaje que
    dice por qué y qué pasa después). Todo está en Componentes → Gráficas, con un botón «Repetir la entrada».
  - Accesibilidad: cada gráfica dice sus cifras clave (`role="img"`). El área, hoy contra ayer, la gráfica
    por hora y el mapa de calor se leen con el puntero y con las flechas. El mapa de calor tiene además su
    tabla completa, oculta. El color nunca va solo: «AHORA», rayas en el pronóstico, palomita y texto en los
    anillos cumplidos, y un aro en la celda de ahora.
  - Contraste: las marcas secundarias y la línea de ayer son tinta al 48 % (3.1:1 en claro, 4.0:1 en
    oscuro); la marca destacada da 16.5:1 y 12.8:1. Las celdas más pálidas del mapa de calor no llegan a 3:1
    (1.2–2.7 en claro, 1.3–2.1 en oscuro): son las de «pocas mesas», pálidas a propósito, y su valor está en
    la lectura, la leyenda y la tabla.
  - Una tabla con `sr-only` no se encoge, porque las tablas ignoran el tamaño de 1 px: en el teléfono la
    página se desplazaba de lado. La tabla va dentro de un `div` con `sr-only`.
- **Arreglos de paso.**
  - La muestra de dígitos de la cifra (bloque 1) empujaba la página 25 px de lado en el teléfono. Ahora se
    mide dentro de una caja de 0 × 0 que la recorta.
  - La barra de muestra de seis paradas, en Componentes, no cabía a 390 px. Seis paradas ya cuentan como
    «muchas»: en el teléfono van todas en ícono.

  Medido en las ocho pantallas a 390 px: ninguna se desplaza de lado.
- **Pendiente para la revisión final** (resuelto en el bloque 7). En `app.css` siguen las clases `.a-barra`,
  `.a-traza` y `.a-brota`, que las gráficas ya no usan. En la muestra de anillos de Componentes sobra aire arriba.

### Bloque 5: estados de mesa

El mapa se queda como estaba. Ahora cada mesa tiene uno de once estados (`EstadoMesa` en `data/restaurante.ts`).
`data/salon.ts` le da a cada uno su nombre, su momento del servicio, lo que significa y el paso que sigue. Las
formas viven en `styles/partes/mesas.css`. Cada estado se distingue por la forma o el relleno, no sólo por el color:

| Estado | Cómo se ve |
| --- | --- |
| Libre | Hueca, con las sillas tenues |
| Reservada | Silueta punteada que se cierra, con la hora de la reserva |
| Sentados sin pedir | Tabla hueca con filo de tinta; las sillas se oscurecen |
| Esperando comida | Un relleno que sube desde abajo según lo que llevan esperando |
| Comiendo | Sólida |
| Pidieron la cuenta | Sólida, con filo de tinta y la marca del ticket |
| Por cobrar | El color de alerta del POS, y late despacio |
| Pagada / por limpiar | Tenue, con rayas diagonales que barren de izquierda a derecha |
| Llamando / tiempo excedido | Un doble anillo que late alrededor de la mesa, encima de su estado de antes, con la campana |
| Unida | Contorno doble y la marca de cadena; el plano dibuja el contorno común y un puente entre las mesas |
| Fuera de servicio | Apagada, con una tacha diagonal que se dibuja |

- **Transiciones.** Cada estado enciende o apaga capas con transiciones de CSS. Si el estado cambia a media
  transición, la capa sigue desde donde va. Sólo se animan transform, opacidad, `clip-path` y colores. En
  «calma» o con movimiento reducido nada late ni barre: las capas sólo se funden.
- **Leyenda.** Agrupa los estados en cinco momentos: Antes, En servicio, Cierre, Atención y Otras. Cada estado
  lleva su figura chica y cuántas mesas lo tienen. Tocarlo resalta esas mesas en el plano (`aria-pressed`).
- **Tarjeta lateral.** Dice el estado, qué significa y qué sigue, con los datos que importan en ese momento.
  Llamando también dice qué había antes («Antes estaba comiendo»), unida dice con qué mesa, y por limpiar
  cuánto se cobró y quién atendió. Las acciones van con el estado: sentar, servir, llevar la cuenta, cobrar,
  marcar la mesa limpia, atender, unir y separar, y poner o quitar fuera de servicio con su motivo.
- **Sesión** (`site/sesion.ts`). Una acción por cada paso: `abrirMesa`, `servirMesa`, `pedirCuenta`,
  `llevarCuenta`, `cobrarMesa`, `limpiarMesa`, `llamar`, `atender`, `unirMesas`, `separarMesas`, `ponerFuera` y
  `quitarFuera`. Cobrar ya no libera la mesa: la deja por limpiar. Orden, Cobrar e Inicio preguntan con los
  mismos predicados (`enServicio`, `esperaCobro`, `sePuedeSentar`).
- **Accesibilidad.** Cada mesa dice su estado con palabras en su nombre accesible, y el color nunca va solo
  (hay forma, relleno y marca). Sobre las rayas y la tacha, el texto lleva un halo del color del papel. Sin el
  halo, la cifra chica bajaba a 3.5:1 donde cruza una raya; con él, se lee contra el papel (5.7:1).
- **Ajustes al integrar.** El puente de las mesas unidas era una barra sólida de tinta que pesaba más que las
  mesas: ahora tiene el mismo trazo que el contorno común (tinta al 40 %). En la figura chica de la leyenda, el
  anillo de «Llaman» invadía la fila de arriba en el teléfono: ahora queda más cerca de la mesa. Una mesa recién
  cobrada decía «se cobró hace 0 minutos»: ahora dice «se acaba de cobrar».
- **Pendiente.** Una mesa que espera no pasa sola a «tiempo excedido», porque la hora de la muestra está fija.
  Al separar dos mesas unidas, el puente desaparece sin animación de salida.

### Bloque 6: componentes rehechos y nuevos

Componentes se partió en archivos: `routes/piezas/marco.tsx` (`Seccion` y `Estado`), `routes/piezas/controles.tsx`,
`routes/piezas/mesas.tsx` y `routes/piezas/superficies.tsx`. Los estilos viven en
`styles/partes/piezas-controles.css` y `styles/partes/piezas-superficies.css`.

- **Estados de cada pieza.** Todas tienen estos estados, y la galería los enseña uno junto a otro:
  - Normal.
  - Encima: sólo con puntero fino.
  - Presionado: se hunde en 160 ms o menos.
  - Deshabilitado: se lee igual, sin bajar la opacidad del texto.
  - Cargando: una silueta, o un indicador que conserva el ancho del control.

  Para enseñar «encima» y «presionado» sin cursor, cada pieza acepta `forzar`, que pone
  `data-forzar='encima'|'presionado'`. Todas respetan «calma», el brillo, el ahorro y los colores del panel.
- **Controles rehechos.**
  - Botones: primario, acento, secundario y fantasma, más el chico y el redondo.
  - Botón líquido.
  - Píldoras: el texto de las tonales se mezcla con la tinta para llegar a 4.5:1.
  - Segmentado, contador, interruptor y deslizador de barras tipo horno.
  - Perilla, con anillo de marcas o punteado y la cifra en matriz.
  - Teclado de cobro.
- **Controles nuevos** (`ui/chips.tsx`, `ui/bloque.tsx`, `ui/dial.tsx`, `ui/progreso.tsx`, `ui/linea-tiempo.tsx`,
  `ui/calendario.tsx`):
  - Chips de estado: con punto (el punto vivo late), con ícono y como filtro.
  - Deslizador de bloque: la cifra va dos veces y la capa de arriba se recorta con `clip-path`, así que nada
    se redimensiona.
  - Dial de temperatura: el brillo es un degradado que gira con transform y se apaga con «brillo: no».
  - Barra de progreso con punto y meta.
  - Línea de tiempo: una regla de horas que se arrastra y cae en cuartos de hora.
  - Selector de fecha: rejilla de seis semanas, la fecha elegida en una píldora que viaja con resorte, y
    manejo completo con teclado.
- **Superficies nuevas** (`ui/barra-iconos.tsx`, `ui/pila.tsx`, `ui/carrusel.tsx`, `ui/avatares.tsx`,
  `ui/servicio.tsx`, `ui/recibo.tsx`, `ui/sugerencias.tsx`, `ui/hexagonos.tsx`, `ui/metrica.tsx`,
  `ui/figura-matriz.tsx`):
  - Barra vertical de íconos de vidrio.
  - Pila de tarjetas, con una que asoma detrás de otra.
  - Carrusel con puntos.
  - Fila de avatares con «>>» y «+».
  - Tarjeta de servicio y tarjeta de ticket.
  - Burbujas de sugerencias.
  - Mapa de calor en panal.
  - Tarjeta métrica con mini gráfica.
  - Figura en matriz de puntos.

  Ninguna usa `backdrop-filter`.
- **Arreglos al integrar.**
  - La regla nueva `.a-pildora { position: relative }` no tiene capa, así que le ganaba a la utilidad
    `absolute` de Tailwind. La etiqueta flotante de las gráficas (que también es una píldora) quedaba fuera de
    su lugar, y Dashboard y Componentes se desplazaban de lado entre 72 y 200 px. Se quitó la regla.
  - El bloque deshabilitado se pintaba con tinta llena y se veía más fuerte que el normal. Ahora es gris de
    tinta.
  - En claro, el interruptor apagado casi no se veía. Ahora su carril lleva tinta al 13 % y una orilla.
- **Revisión.** Las ocho pantallas, a 1440, 1024 y 390 px, en claro y en oscuro: ninguna se desplaza de lado y
  no hay errores de consola. Se revisaron desde la carpeta compilada, sin servidor.
- **Dependencias.** Ninguna nueva.
- **Pendiente para la revisión final** (el bloque 7 resolvió los cuatro primeros).
  - Borrar en `app.css` las reglas viejas de botones, píldoras, contador, interruptor, deslizador, teclado y
    perilla, que `piezas-controles.css` ya rehace.
  - El verde de «bien» (`--a-bien`) da 3.7–4.4:1 en texto chico sobre fondos teñidos.
  - La máscara de la línea de tiempo repinta mientras se arrastra.
  - El canto de la pila de tarjetas se ve como una losa café.
  - Arriba en Componentes quedan secciones viejas que repiten piezas nuevas (tarjeta de métrica, mini
    gráficas).

### Bloque 7: revisión final y pase de fluidez

Cinco revisiones en paralelo, cada una dueña de sus archivos:

- Base y controles.
- Orden y Cobrar.
- Componentes y superficies.
- Día y gráficas.
- Mesas, Cocina, Corte, navegación y panel.

Cada una revisó sus archivos contra las guías de interfaz de Vercel y pasó por su parte del recorrido de
fluidez. Al integrar, cada parte se probó sola sobre la última versión publicada antes de subirla.

- **Base y controles** (`styles/app.css`, `styles/partes/piezas-controles.css`, `tokens.ts`).
  - Cada control vive sólo en `piezas-controles.css`: base, estados y variantes. `app.css` soltó las
    secciones viejas de botones, píldoras, contador, interruptor, deslizador, teclado y perilla, y las clases
    muertas `.a-barra`, `.a-traza` y `.a-brota` con sus keyframes. Pasó de 1749 a 1157 líneas; entre los dos
    archivos quedan 251 líneas menos.
  - El estilo calculado de cada elemento quedó igual, en reposo, con el puntero encima y al presionar. Sólo
    cambian dos fugas viejas de `app.css`: un botón en «cargando» ya no se levanta ni se hunde, y un botón
    redondo o una tecla deshabilitados ya no se hunden al presionarlos.
  - Textos de estado: cada estado tiene un tono para letras (`--a-bien-texto`, `--a-alerta-texto`,
    `--a-mal-texto`), y `text-bien`, `text-alerta` y `text-mal` lo usan. El tono crudo sigue en íconos,
    barras y puntos, donde basta 3:1. Antes, en claro, el verde bajaba a 3.54:1 («En tiempo» en Cocina).
    Peor caso medido en 237 textos (ocho pantallas, tres configuraciones):

    | | claro 1440 | claro 390 | oscuro 1440 |
    |---|---|---|---|
    | verde | 5.47 | 5.38 | 7.65 |
    | ámbar | 5.02 | 5.43 | 7.03 |
    | rojo | 5.95 | 6.09 | 6.95 |

    En oscuro, el verde y el ámbar ya leían bien y conservan su tono; el rojo sube a `#ff97a1`.
  - «Saltar al contenido»: `.a-boton` no tiene capa y le ganaba a `sr-only`, así que el enlace ocupaba 38 px
    arriba de todas las pantallas y, con foco, no quedaba fijo. Ahora no ocupa lugar y, al enfocarlo,
    aparece fijo arriba a la izquierda. El encabezado conserva esos 38 px con un margen propio
    (`site/marco.tsx`).
  - Línea de tiempo (`ui/linea-tiempo.tsx`): al arrastrar, la regla se repintaba 44 veces en 60 cuadros. La
    causa era el fundido de color de los rótulos de hora, no la máscara. Mientras se arrastra, los rótulos
    cambian de golpe y quedan 4 repintados. Además se suelta aunque pierda el puntero.
  - El hover del segmentado sólo aparece con puntero fino, y la barra de tiempo de Cocina salta al valor en
    calma.
- **Navegación** (`site/router.tsx`).
  - Un toque durante una transición ya no se pierde: el último destino queda pendiente, la barra lo marca de
    inmediato y se navega en cuanto termina la transición. Sólo la navegación más reciente asienta su pantalla.
  - Si la URL ya cambió y la pantalla todavía no, la siguiente navegación reemplaza esa entrada del historial
    en vez de apilar una que nunca se vio.
  - Al volver atrás, cada pantalla recupera su scroll; al ir hacia delante, empieza arriba
    (`history.scrollRestoration = 'manual'`).
  - Una región `status` fuera de vista anuncia la pantalla nueva al lector de pantalla.
  - En calma, con movimiento reducido o con la pestaña oculta se toma el camino corto (`seMueve()`).
  - Ajuste al integrar: con otro destino ya pedido, la barra regresaba un instante a la pantalla que se
    asentaba. Ahora sigue marcando el destino pendiente.
- **Tomar orden.**
  - A 1024×768 y 1280×720, «Enviar a cocina» quedaba debajo de la barra flotante o fuera de la pantalla.
    Ahora la comanda mide el espacio entre la retícula y la barra (`--comanda-y`, `--comanda-barra`). El pie
    queda fijo y las líneas se desplazan por dentro.
  - En pantallas bajas, el encabezado y el pie se compactan.
  - En el teléfono, el carrito se oculta cuando el pie ya está a la vista.
  - Al quitar una línea, el foco pasa a la siguiente, a la anterior o al título de la comanda.
- **Cobrar.**
  - En oscuro, el disco de pago se perdía contra el fondo. Ahora es un cristal más claro que la tarjeta (sale
    de `--a-solido` y `--a-solido-tinta`), con el aro en el color del anillo.
  - El lado que se apaga al cobrar se funde con `--ease-out` y no se mueve en calma.
  - Botones con nombre completo: «Cambiar mesa» y «Enviar por WhatsApp».
- **Día y gráficas.**
  - Mapa de calor: la rampa sube a `.10, .27, .48, .72, .95`. Del tercer tono en adelante, el relleno solo
    pasa de 3:1. Los dos tonos más pálidos llevan además un filo de tinta al 46 %, que da 3.5:1 en claro y 4.5:1
    en oscuro. La celda de «ahora» lleva siempre un doble anillo.
  - Las etiquetas flotantes se posan con `translate` y `clamp(50%, X cqw, 100cqw − 50%)`, así que su ancho
    real decide hasta dónde llegan y nunca se cortan. En el teléfono siguen al dedo (`touch-pan-y`) y no
    desaparecen al levantarlo.
  - Al pasar de Hoy a Ayer, la página ya no cambia de alto: las leyendas, las píldoras de la meta y el pie de
    las metas reservan su sitio. A 390 px mide 4284 px en los tres estados.
  - «Hoy contra ayer»: la escala llega al dato más alto (ayer cerró arriba de $60k), y la marca de ayer a las
    19:40 cae sobre su línea.
  - El lector de pantalla sólo anuncia lo que se recorre con teclado. Con el puntero era una ráfaga de avisos.
- **Mesas, Cocina y Corte.**
  - Al separar dos mesas unidas, el contorno y el puente salen cerrándose hacia el centro (200 ms, la inversa
    de su entrada).
  - La tarjeta lateral ya no repite «Tomar orden» en las mesas unidas ni en las que llaman.
  - Cocina usaba la clase de la comanda de Tomar orden y heredaba su alto máximo. Se quitó.
  - En Cocina, tras «Sale» y «Regresar», el foco cae en un lugar lógico.
  - Al cerrar o reabrir el turno, Corte vuelve arriba con el foco en el título.
- **Panel.** Las paletas son un grupo de radios con una sola parada de Tab; se recorren con las flechas,
  Inicio y Fin. Los hovers sólo aparecen con puntero fino.
- **Componentes.**
  - La pila de tarjetas asoma como cristal; antes, un velo sólido de acento la volvía una losa café.
  - El panal sube su borde a tinta al 50 % y los ejes a 13 unidades, y el foco lleva un halo de papel.
  - Los anillos de progreso se centran en su muestra.
- **Revisión.**
  - Las ocho pantallas, a 1440, 1024 y 390 px, en claro y en oscuro, y en calma: ninguna se desplaza de lado y
    no hay errores de consola. Se revisaron desde la carpeta compilada, sin servidor.
  - La base de controles se comparó contra la versión anterior píxel a píxel y por estilo calculado. Sólo
    cambian los textos de estado recoloreados y el ruido de las animaciones que siguen vivas.
  - Con eso se cierran los pendientes de los bloques 4 y 6, salvo las secciones viejas de Componentes.
- **Dependencias.** Ninguna nueva.
- **Queda pendiente.**
  - Arriba en Componentes siguen las secciones viejas que repiten piezas nuevas (tarjeta de métrica, mini
    gráficas). Falta decidir si se borran.
  - Los filtros de Mesas y Cocina no se guardan en la URL: al recargar vuelven a «todo».
  - No se probó en WebKit (Safari) ni en pantallas táctiles reales; el tacto se emuló en Chromium.

## 9. Ronda 3

Pedido: quitar el «slop» y subir la calidad para vender esta interfaz como la final de MorphiqPOS. Todo lo
hace la sesión principal; los agentes, si los hay, sólo leen código. La investigación completa, la primera
auditoría anti-slop y las decisiones por punto están en `INVESTIGACION-R3.md`.

### Bloque 1: investigación, skills y auditoría

- **Referencias.** Ron Design Lab (perfil y archivos originales del CDN; las páginas de cada shot no se
  dejan leer sin navegador), el video «UI Inspiration», las cuatro grabaciones de la ronda 2 (resultaron
  ser referencias de rondesignlab, sogaso y tamal215529), sogaso (DINEOS, AI Cooking), Juice Lab y el kit
  original 3.4.26. Las capturas quedaron fuera del repo.
- **Skills instaladas** (en `~/.claude/skills`, fuera del repo): `liquid-glass` del kit y, de MengTo/Skills,
  audit-ai-design-slop, no-ai-design-slop, refract-liquid-glass, shade-glass-button-press,
  black-liquid-glass, moss-glass-controls, css-border-gradient, framed-tech-dark-border-gradient,
  gradient-border-flashlight, liquid-metal-border, beam-glow-states, css-alpha-masking, progressive-blur,
  atmosphere-background, mesh-gradient-dark-blue-clean, gooey-blob-system, animation-systems,
  optimize-web-animations, skeuomorphic-ui, high-contrast-skeuomorphic-clean, beautiful-shadows,
  number-details y video-to-superprompt.
- **Auditoría.** Ocho hallazgos; el mayor es la ficha con punto usada para todo. Se encontró la causa del
  «+» que a veces no responde: su contenedor (`relative z-10`) se queda con el toque que la seña deja pasar
  (`orden.tsx`, ficha del platillo). Se arregla en el bloque 4 junto con la gota.
- **Decisiones.** Estados en cinco caminos con *Tipográfico* por defecto; avisos en dos (el `GlassToaster`
  del kit y uno que sale de la barra); gota con vidrio real del kit en capa propia; el kit se copia entero
  a 3.4.26 (mismo UI SDK, no hay que subir versiones).

### Bloque 2: el kit, de 3.2.11 a 3.4.26

- **Copia.** `experiments/liquid/src/components/liquid-glass/` se reemplazó entera por la del original en el
  commit `eb79ea7` (3.4.26), byte por byte; antes se comprobó que la copia vieja era idéntica a `476bd84`
  (3.2.11). Sólo cambia la cabecera de `LICENSE`, que dice de qué commit viene. Archivos nuevos:
  `glass-carousel.tsx` y `glass-counter.tsx` (y `GlassCounter` en `index.ts`).
- **UI SDK.** El original sigue en `@ui-sdk/core` y `@ui-sdk/react` `0.1.0-beta.13`, igual que nosotros: no se
  sube nada.
- **Lo que cambia por dentro** (del registro del kit): el Menu abre como en iOS 26 (se lanza como píldora, se
  pasa y vuelve: resortes `reach`, `size`, `reachAcross`, `sizeAcross` en `MENU`, que reemplazan a `lead` y
  `follow`); `GlassCounter` (dígitos en tambor); `GlassCarousel`; el vidrio relee la página menos al mover el
  puntero; la foto de la página cuesta menos y cada contexto WebGL pide menos memoria; la onda de Sweep se
  reúne antes de salir y tiene aspecto para páginas claras; la sombra del botón ya no brinca al jalar;
  bordes de un solo lado; Checkbox sin píxeles sueltos.
- **Lo que hubo que ajustar fuera del kit** (en `/liquid`, que es nuestro): el laboratorio de Menú usaba las
  perillas `lead` y `follow`; ahora trae las del original (los ocho resortes de la forma y el aumento del
  contenido). El laboratorio de Sweep da más aire arriba al deslizador, como el original. El conductor de la
  ola (`site/wave/wave.ts`) toma el aspecto claro (`appearance`, `lightStyle`, `lightSinglePalette`). El enlace
  «carpeta liquid-glass» de las páginas de documentación apunta al commit nuevo.
- **Comprobado.** `typecheck`, `build` y `npm test` en verde. Las 46 páginas de `/liquid` (documentación,
  originales y laboratorios) y Morfi (`/pet`) cargan sin errores de consola en Chromium; el menú se abrió
  cuadro por cuadro en el laboratorio; el POS se ve igual que antes (comparadas Día y Cobrar).
- **Pendiente.** `/liquid` no tiene todavía páginas de documentación para Carousel y Counter.

### Bloque 3: estados sin punto (3.1) y avisos (3.2)

- **Familia de estados** (`ui/estado.tsx`, `styles/partes/estados.css`). Dos piezas: `Estado` (cómo va algo:
  tono `bien | alerta | mal | neutro`, opcional `vivo`, icono y talla grande) y `Comparacion` (cuánto cambió
  contra algo, con flecha fina, `mejorBaja` para lo que conviene que baje, como la merma). Cinco caminos de
  verdad distintos, en el panel → *Estados y avisos* → «Estilo de estados», y en Piezas → Estados:
  - **Tipográfico** (por defecto): la palabra en el tono de su texto (no el color crudo), sin contenedor. Vivo
    = un subrayado que aparece y se va; en «calma» y con ahorro no hay.
  - **Grabado**: placa con bisel y un filete de color incrustado abajo.
  - **Luz en el vidrio**: la luz del tono entra por el borde izquierdo de una cápsula de cristal.
  - **Canto**: la palabra como en Tipográfico y, además, se enciende el filo de abajo de su tarjeta
    (`:has()`; sólo la tarjeta más interna, y «mal» gana a «alerta»).
  - **Instrumento**: un dial con aguja (la aguja dice el tono por su ángulo, no sólo por color); la
    comparación usa una regla con la marca de «antes» al centro.
  Se eligió Tipográfico por defecto porque es el que menos ruido mete en pantallas con muchas cosas (Mesas,
  Cocina) y el que mejor sirve de primer nivel; los otros cuatro quedan para que elijas.
- **Dónde se aplicó.** Día (abierto, cuentas por cobrar, meta de la comanda, «va a llegar»), Mesas (cabecera de
  la ficha con su tono por estado, llamadas, «llevan más tiempo»), Cocina (estado de cada comanda y resumen de
  cabecera), Cobrar, Corte (cuadre del cajón), Orden, Inicio, Componentes, Servicio y Métrica.
- **Lo que se quitó.** El punto de luz en todas partes (píldoras, pestañas de categoría, líneas y grupos de la
  comanda, sugerencias). `Delta` y las píldoras de tono: `Pildora` quedó sólo con material (`neutro`,
  `acento`, `solido`, `cristal`) y sin punto. `ui/chips.tsx` se borró (nadie la usaba fuera de Piezas). Las
  filas de píldoras de las cabeceras («6 personas», «atiende Itzel», «38 min») son ahora una línea de datos
  («6 personas · atiende Itzel · llevan 38 min»), que se lee de un vistazo y no compite con la acción.
- **Pills de Cobrar.** Propina rápida: un `Segmentado` (Sin propina · 10 · 15 · 20 %), con material y sin punto.
  «Parte X de Y» es texto. La forma de pago ya era un segmentado; en el bloque 4 pasa a `GlassSelect`.
- **Avisos** (`ui/aviso.tsx`). La API no cambia (`avisar()`, `cerrarAviso()`, 51 llamadas). Dos caminos en el
  panel → «Estilo de avisos»:
  - **Desde la barra** (por omisión). La barra flotante se estira hacia arriba (520 ms, desde su borde de
    abajo) y suelta una gota de su mismo cristal; un hilo con forma de reloj de arena las une y se corta; la
    gota sube y se abre en una isla con resorte (`--a-resorte-vivo`, rebota un poco de ancho) y el texto entra
    desenfocado. Al irse, la isla se cierra en gota, cae y la barra se la traga. Los que siguen ahí se apilan
    detrás (asoman 9 px) y la pila se abre en lista al pasar el ratón, al tocarla o al entrar el foco; mientras
    está abierta, ningún aviso se va. «Deshacer» y cerrar en cada aviso. En «calma» aparecen y se van
    fundiéndose, sin gota ni barra que se mueve. Por qué no el vidrio del kit en la gota: la cohesión del
    motor sólo une vidrios que se hinchan (`swell`), y la barra no se hincha; y la gota que el kit sabe soltar
    (`data-glass-drop="above"`) estira el cuerpo entero hacia arriba, que en una barra ancha se ve como si la
    barra creciera. La gota es CSS (anchura y altura con resorte), así que cuesta poco en tabletas.
  - **Llegar**: el `GlassToaster` del kit tal cual, abajo al centro sobre la barra. La página se inclina hacia
    donde va a quedar el aviso y suelta una onda al llegar (sin eso en «calma»); la pila se abre en lista con
    «Mostrar menos» y «Borrar todo». `avisar()` lo manda a la cola del kit (`createToaster`) cuando ese es el
    estilo; «mal» se anuncia de inmediato (tipo `error`), lo demás con cortesía.
  En los dos: sin círculo de color ni punto; el icono, si lo hay, va en tinta suave y sólo «alerta» y «mal» lo
  tiñen. Al cambiar de estilo, lo que estaba a la vista se va.
- **Comprobado.** `typecheck`, `build` y `npm test` en verde. Capturas de las siete pantallas a 1440, 1024 y
  390 px, claro y oscuro, y a 1024 en «calma»; el panel en claro y oscuro. La llegada y la salida del aviso
  se revisaron cuadro por cuadro (animaciones en pausa y llevadas a 0, 50, 100… 700 ms, con el reloj de la
  página detenido para que el aviso no se fuera solo), a 1440 claro, 390 oscuro y 1024 «calma». A 390 el
  rebote de ancho pasaba de la orilla: se limita a 5 px de cada lado.
- **Para elegir.** «Estilo de estados» (Tipográfico, Grabado, Luz en el vidrio, Canto, Instrumento) y «Estilo
  de avisos» (Desde la barra, Llegar).

### Bloque 4: gota de la comanda (3.3) y menús líquidos (3.4)

**3.3 · La gota.**

- **Comanda de vidrio** (`ui/tarjeta.tsx`, panel → *Tarjetas y vidrio* → «Comanda de vidrio líquido»). En Tomar
  orden la comanda es un `GlassLayer` del kit. Va con `slack` (la gota la hunde al llegar) y sin `lightGlass`:
  sobre papel claro el tinte claro del kit la lavaba. La onda vive en un cupo fijo (`.a-onda-cupo`), así una
  ráfaga de toques redibuja la comanda 5 a 8 veces en lugar de 14.
- **La gota** (`ui/gota.tsx`). Es vidrio del kit del tamaño del control que se tocó. Viaja en arco de 300 a
  560 ms, según la distancia, y se funde en el borde de la comanda. En el teléfono se hunde en la píldora «Ver
  comanda». Va en una capa fija propia, fuera de toda foto de la página, y su vidrio no mira el fondo
  (`except=".a-fondo"`): si lo mirara, llevaría consigo el color del fondo y no el de la tarjeta de la que salió.
  Hay un tope de 4 gotas en el aire; las demás agregan sin vuelo.
- **La línea nueva** aparece cuando la gota toca el borde (`alLlegar`, con `useConLaGota` en `ui/estirar.ts`). La
  lista espera a que termine su estiramiento (`getAnimations()` del primer hijo) antes de desplazarse a la
  línea.
- **El «+» que a veces no respondía** (hallazgo del bloque 1) quedó arreglado: el contenedor de los botones de
  la ficha es `pointer-events-none` y cada botón es `pointer-events-auto`.
- **Ráfagas** (SwiftShader, que es más lento que una GPU de verdad):

  | Ancho | Toques | Movimiento | p50 | p95 | Peor |
  | --- | --- | --- | --- | --- | --- |
  | 1440 | 12, cada 70 ms | normal | 87 ms | 348 ms | 433 ms |
  | 390 | 8, cada 120 ms | normal | 43 ms | 67 ms | 405 ms |
  | 1440 | 6, cada 120 ms | calma | 71 ms | 102 ms | — |

- **Ahorro.** Auto apaga la comanda de vidrio (y con ella la gota) desde el nivel 1.

**3.4 · Menús líquidos** (`ui/menus.tsx`, `styles/partes/menus.css`).

- **Cómo se armaron.** Con las piezas que exporta el kit (`useGlassPopup`, `GlassPopupAnchor`,
  `GlassPopupSurface`, `GlassPopupContext` y el contenido y las filas de `glass-menu`, `glass-popover` y
  `glass-select`). El kit no se editó. Sus disparadores traen clases fijas, así que el POS tiene los suyos con su
  tipografía, su tinta y sus tallas: 48 px, o 40 px en talla chica. Tres familias:
  - **`Menu`**: el vidrio del botón se lanza hacia donde va el menú, se pasa y vuelve, como en iOS 26.
    `apertura="estirar"` es la del `GlassDropdownMenu`: la lista sale por un cuello que se adelgaza y se
    rompe.
  - **`Desplegable`**: el botón mismo se vuelve la tarjeta, ahí donde está.
  - **`Selector`**: una lista para elegir un valor, con el cuello gotoso y el ícono de cada opción.
- **Dónde quedaron.**
  - **Mesas.** «⋯» junto al estado de la mesa ocupada: llamar al mesero, «Unir con otra mesa» (un submenú con
    las mesas libres de la zona) y separar. «Fuera de servicio» con su «¿Por qué?» también funciona dentro de
    la hoja del teléfono, que es un `<dialog>` modal.
  - **Tomar orden.** «Cambiar mesa» es un desplegable con el selector de mesas; antes era una hoja. A partir
    de 1024 px, «Personalizar» se despliega desde el botón de la ficha. En el teléfono sigue siendo hoja,
    porque la tarjeta no cabe junto al dedo.
  - **Cobrar.** «Cobrar otra mesa» es un desplegable. La forma de pago es un `Selector`, o los botones de
    antes si así se elige.
  - **Cocina.** Un menú de vista con el orden (más viejas primero, más nuevas primero o por mesa) y «Mostrar
    las que salieron». Si se elige así, también lleva la estación.
  - **Cabecera.** El engrane abre los ajustes rápidos: movimiento, pantalla completa y «Personalización…». El
    tema se queda en su botón, porque es lo que más se toca y su giro sale de ahí.
  - **Mesas (3.6).** El menú de los estados de mesa llega en el bloque 6, con la leyenda nueva.
- **Sin vidrio.** El vidrio se quita si «Menús de vidrio líquido» está apagado, si Auto lo apaga (nivel 2), en
  «calma» o sin WebGL2. Entonces el mismo menú aparece desde su botón en un cristal sencillo: 90 % del sólido,
  desenfoque de 20 px, escala de 0.96 a 1 en 200 ms, salida en 120 ms y sin escala en «calma». En ese modo la
  tarjeta cae 8 px debajo del botón y no encima.
- **Tempo.** «Rápido» es la opción `quick` del kit: abre en unos 250 ms y cierra en 200. Va por defecto porque
  estos menús se abren decenas de veces por turno. «El del kit» tarda unos 0.6 s.
- **Velo.** El vidrio del kit está afinado sobre una página de texto: tiñe 60 % y deja pasar un 11 % de la
  página nítida. Sobre las tarjetas del POS, llenas de nombres y cifras, esas letras se leían entre las filas.
  Cuando el vidrio aterriza (260 ms con el tempo rápido) entra un tinte más del sólido del tema, al 46 %. Al
  cerrar se va en 70 ms, antes que el vidrio. Tiene su interruptor en el panel.
- **Detalles.**
  - La opción elegida lleva la misma palomita en menús, casillas y selector; ya no lleva el punto del kit.
  - Los rótulos de grupo van al 100 % de opacidad (el kit los deja al 55 % y no llegaban a 4.5:1).
  - Si una tarjeta no cabe ni arriba ni abajo (Personalizar en una tableta de 768 px de alto), se queda en la
    ventana y su parte de en medio se desplaza, con un desvanecido abajo mientras quede algo por ver.
- **El fondo y las fotos del kit.** Este arreglo vale para todo el vidrio del POS.
  - **El problema.** El kit pinta lo `position: fixed` al final de su foto de la página, encima de todo. El
    fondo del POS es fijo, así que el vidrio refractaba la malla pura y no las tarjetas. En oscuro, cada menú
    se encendía de naranja unos 300 ms al abrir.
  - **El arreglo.** `.a-fondo` queda fuera de las fotos (`data-glass-skip`). En su lugar, `<body>` lleva la
    misma malla en CSS, fija a la ventana (`--a-malla`, que publica `fondo.tsx`). Nadie la ve, porque el fondo
    de verdad la tapa, pero en la foto queda debajo de todo.
  - **El costo.** Medido: 20 pasos de desplazamiento dan 4 pintadas sin la malla y 6 con ella. Chrome compone
    aparte el fondo fijo de la raíz.
  - **El giro de tema** sí vuelve a meter el fondo de verdad mientras dura (`fondoEnLaFoto`).
  - **La barra flotante** va también fuera de las fotos: se veían sus íconos dentro del vidrio de los menús.
- **Comprobado.** `typecheck`, `build` y `npm test` en verde. Cada menú se abrió cuadro por cuadro:
  - Orden y Mesas a 1440 claro.
  - Cobrar a 1440 claro y oscuro, y a 1024 claro.
  - Cocina a 1440 claro, a 390 oscuro y a 1024 en cristal sencillo.
  - «Fuera de servicio» en la hoja del teléfono, a 390 claro y oscuro.
  - «Cambiar mesa» a 390 oscuro.
  - Personalizar a 1024 y 1440, claro y oscuro.
  - Los ajustes rápidos a 1440 claro y en «calma» oscuro.

  Con el teclado: Tab llega al engrane, Enter abre, las flechas recorren las opciones, Esc cierra y el foco
  vuelve al engrane; al cerrar el panel, también. En Cocina el orden se cambia sin ratón. No hubo errores de
  consola. El 404 de `/fonts/geist.woff2` en local ya estaba antes: la fuente no está en el repo.
- **Para elegir** (panel → *Menús*, sección nueva):
  - «Menús de vidrio líquido» (sí o no).
  - «Velo bajo el texto» (sí o no).
  - «Tempo» (Rápido o El del kit).
  - «Forma de pago» (Lista líquida o Botones a la vista).
  - «Estación en Cocina» (Botones a la vista o Dentro del menú).
  - «Engrane de la cabecera» (Ajustes rápidos o Panel directo).

  Y en *Tarjetas y vidrio*: «Comanda de vidrio líquido».

### Bloque 5: fondos vivos (3.5), relleno difuminado (3.7), vidrioso (3.8) y bordes (3.9)

**3.5 · Fondos de gradiente vivos** (`fondo/malla.ts`, `fondo/fondo.tsx`).

- **Paper Shaders, evaluado y descartado.** `@paper-design/shaders-react` (0.0.84) es Apache-2.0 y pide atribución
  («Powered by Paper Shaders»). El núcleo pesa unos 22 KB, más unos pocos por shader. Su `MeshGradient` es la misma
  técnica que ya teníamos: manchas por distancia inversa, con distorsión y giro. Traerlo nos quitaba lo que cuida el
  presupuesto: la malla a 1/6 de resolución y 30 cuadros, el fundido de paleta y el modo Auto. Se mejoró nuestro
  shader. **No hay dependencias nuevas en este bloque.**
- **Cuatro estilos**, con los cinco colores de la paleta y su papel:
  - **Malla** (`fluida`, por defecto): siete manchas sobre un espacio que se pliega dos veces (ruido sobre ruido) y
    gira despacio alrededor del centro, así el color fluye en lugar de sólo respirar. Encima, zonas anchas de luz y
    de sombra que siguen el mismo plegado. La sombra ahonda el color y le sube el croma (`ahondar`): multiplicar a
    secas agrisaba los pasteles. Dos tonos opuestos mezclados se agrisaban; se les devuelve el croma.
  - **Grano**: un horizonte en arco, como el borde de un planeta, que ondula y enciende el cielo desde abajo, con
    el grano CSS 2.6 veces más marcado. Es el estilo de las tarjetas granuladas de Ron Design Lab.
  - **Aurora**: tres cintas de luz que cruzan en diagonal y ondulan, con un alma brillante, estrías finas y un ancho
    que respira a lo largo. Las cortinas verticales de una aurora de verdad se probaron primero: en claro parecían
    tiras de papel encimadas.
  - **Seda**: la malla sobre una tela con pliegues anchos. La pendiente de cada pliegue contra la luz de arriba a la
    izquierda ahonda un lado y aclara el otro, con un brillo de satín.
- **Movimiento** (panel → *Color y fondo* → «Movimiento del fondo», de 0 a 100 %, 50 % por defecto): da la
  velocidad y la amplitud de los pliegues. Con 50 % va a la velocidad de antes, pero fluye. En 0 se queda quieto y
  la malla deja de pintar. «Calma» lo deja quieto siempre.
- **Cambio de estilo**: el nuevo se funde sobre el anterior en 1.1 s (dos pasadas en el mismo lienzo, sólo mientras
  dura). Cada estilo compila su shader la primera vez que se elige.
- **El fondo responde** (`avivarFondo`, con su interruptor). Una luz se abre desde un punto: el color se aviva, toma
  el tono del pulso y el líquido se empuja un poco; en oscuro, además, se enciende. Sube en 340 ms y se apaga en
  1.9 s. Sale de la palomita al confirmarse un cobro (fuerza 1), del botón «Enviar a cocina» (0.7), de arriba a la
  derecha cuando entra una comanda a Cocina (0.55) y del centro al cambiar de pantalla (0.6). En el fondo CSS es un
  resplandor del tono de la paleta que crece y se apaga. Nunca en «calma».
- **Versión CSS** (`mallaCss`): cada estilo tiene su aproximación (manchas, horizonte, cintas o pliegues). Es la
  versión ligera para terminales lentas y lo que el vidrio del kit refracta en su foto de la página.
- **El presupuesto no cambió**: el lienzo sigue a 1/6 de resolución y 30 cuadros. El grano es CSS a resolución
  completa. Auto pasa el fondo a CSS en su último escalón, como antes. Los cuatro estilos cuestan casi lo mismo en
  la GPU (de 4 a 12 muestras de ruido por píxel, a baja resolución); el panel mide el efecto al cambiar de estilo.

**3.9 · Bordes** (`styles/partes/materiales.css`, `ui/canto.ts`).

- **Máscara y esquina ya no se ven inclinadas.** La causa era la misma en las dos. «Máscara» pintaba el anillo con
  un degradado a 135°, y sobre una tarjeta ancha esas líneas de color quedan en diagonal. «Esquina» usaba una elipse
  de 135 % × 115 % arriba a la derecha y un reflejo abajo a la izquierda: un eje diagonal. Ahora ninguna técnica usa
  ángulos fijos:
  - «Máscara», que en el panel se llama **Anillo**, va en cónico desde el centro: arriba el primer tono, a los lados
    el acento y abajo el segundo, simétrico de izquierda a derecha.
  - **Esquina** enciende la de arriba a la derecha con una luz en círculo, que cae en los mismos píxeles por arriba y
    por el lado. Abajo lleva el segundo tono, tenue.
- **Seis técnicas nuevas**, todas sin filtros:
  - **Lados**: cada lado lleva color en sus puntas y se desvanece hacia su centro.
  - **Esquinas** (el combo): escuadras en las cuatro esquinas, en dos tonos cruzados.
  - **Opuestas**: se encienden dos esquinas encontradas.
  - **Fundido**: el color del filo entra en la tarjeta y se funde con el cristal.
  - **Metal**: canto de metal líquido, en bandas de luz y sombra teñidas de la paleta.
  - **Bisel fino**: el canto pulido de 1 px de una pieza de vidrio.

  «Bisel» se queda como estaba. Las nueve están en el panel, cada una con su muestra viva.
- **Más vida y acabado:**
  - **Dos tonos** en todas: el primero manda arriba y el segundo abajo.
  - **Luz que viaja**: un arco recorre el borde de las destacadas en 18 s, con un ángulo registrado (`@property`)
    que sólo repinta el anillo de esas tarjetas. En «Metal» no hay arco: giran sus reflejos. Tiene interruptor, con
    costo bajo. Auto la apaga en su primer escalón, y nunca corre en «calma» ni con menos movimiento.
  - **El canto responde al toque** (`ui/canto.ts`, un solo oyente para toda la página). Al presionar dentro de una
    tarjeta, su anillo se enciende alrededor del dedo en 90 ms. Al soltar se apaga en medio segundo. Una tarjeta
    sin borde lo enciende sólo para eso.
  - **Un grosor que se adelgaza**: el brillo del filo de arriba es ahora un lente, más grueso y brillante cerca del
    centro-izquierda, que se adelgaza hasta desaparecer hacia los lados, con un resplandor corto debajo. Sustituye a
    la línea pareja.
- **La técnica por defecto sigue siendo Esquina**, ya sin la diagonal.

**3.7 · Relleno de gradiente: difuminado y con vidrio.**

- **Nunca al 100 %.** El color entra por un lado o una esquina y se vuelve cristal antes de llegar al otro. Las
  paradas van suavizadas (seis, de 100 % a 0) para que el paso se vea desenfocado y no como una raya. En los cantos,
  un halo del propio cristal lo esmerila. Encima lleva el brillo vidrioso de 3.8, siempre.
- **Dirección** (panel, en tejas con muestra): Diagonal (de esquina a esquina, por defecto), Vertical, Lateral y
  Esquinas (dos esquinas encontradas, cada una con su tono). Las formas siguen la proporción de la tarjeta: en una
  tarjeta ancha nada queda inclinado.
- **Fuerza** (de 10 a 100 %, 60 % por defecto): cuánto color lleva y hasta dónde llega. Con 60 %, el color se
  vuelve cristal al 73 % del recorrido.
- **Contraste.** Las tintas son las del relleno, que pasan 4.5:1 sobre el color pleno. Con la transparencia alta se
  acercan a la tinta máxima, como en el cristal. En oscuro el relleno se levantó un poco para que se vea al
  difuminarse sobre el cristal oscuro: el peor caso, la tinta tenue sobre Brasa, queda en 4.79:1.

**3.8 · Efecto vidrioso** (panel → *Tarjetas y vidrio* → «Efecto vidrioso», encendido por defecto).

- **Qué hace.** El canto refracta: luz adentro arriba a la izquierda, sombra abajo a la derecha, un hilo de
  dispersión (rosado de un lado y cian del otro) y un contorno de medio píxel. Un brillo fino baja desde el filo. A
  partir de 50 % de transparencia entra además un esmerilado finísimo, ruido gris al 9 %.
- **Cuándo entra.** Gradual, entre 35 y 65 % de transparencia. Con el 40 % de siempre apenas se nota; con 70 % la
  tarjeta se lee como una pieza de vidrio. En Componentes, la muestra «0.7, sin vidrioso» queda al lado de la de
  «0.7, vidrioso».
- **Cuánto cuesta.** Son sombras y un degradado más por tarjeta, sin filtros. El esmerilado es una imagen de
  120 px que se decodifica una sola vez.

**Comprobado.**

- `typecheck`, `build` y `npm test` en verde.
- Los fondos se fotografiaron solos (sin la app), en claro y en oscuro, con Lima, Brasa y Eléctrico.
- El pulso se midió cuadro por cuadro al cambiar de pantalla, en WebGL claro, WebGL oscuro y CSS.
- La luz que viaja se tomó en tres cuadros. El toque, apretado y soltado, en claro y en oscuro. En «calma» no corre
  ninguna animación del borde.
- El Día y el Inicio se revisaron a 1440 claro y oscuro, a 1024 claro y a 390 oscuro. La galería de Componentes,
  a 1440 claro y oscuro. El panel, a 1440 y a 390.

**Para elegir:**

- *Color y fondo*: «Estilo de fondo» (Malla, Grano, Aurora o Seda), «Movimiento del fondo» (0 a 100 %) y «El fondo
  responde» (sí o no).
- *Tarjetas y vidrio*:
  - «Efecto vidrioso» (sí o no).
  - «Técnica del borde»: Esquina, Anillo, Lados, Esquinas, Opuestas, Fundido, Metal, Bisel fino o Bisel.
  - «Luz que viaja» (sí o no).
  - «Relleno de gradiente», con «Hacia dónde se difumina» (Diagonal, Vertical, Lateral o Esquinas) y «Fuerza del
    relleno».
- La galería de Componentes (*Materiales*) enseña todo lado a lado.

### Bloque 6: mesas (3.6), cifras (3.10) y el ticket que se imprime (3.11)

**3.6 · Los estados de la mesa, por forma y material** (`ui/mesa.tsx`, `styles/partes/mesas.css`).

- **Ninguno depende de un relleno de color.** Cada estado se lee por el contorno, el material o las sillas. El
  color sólo se suma en los dos que piden actuar ya (por cobrar y llaman), y siempre junto con una forma y un ícono.
  - **Libre**: cristal claro, con un filo fino y su brillo arriba.
  - **Reservada**: sin sombra y con una costura de puntos alrededor, como un lugar apartado. Lleva la hora.
  - **Sentados (sin pedir)**: un contorno fino.
  - **Esperando comida**: un arco rodea la mesa y crece con la espera. Al pasar la meta se pone en ámbar y el dato
    de minutos también.
  - **Comiendo**: el arco se cierra y se desvanece.
  - **Pidieron la cuenta**: un contorno más firme, una sombra, y la marca de la cuenta.
  - **Por cobrar**: el canto se enciende en ámbar y respira despacio (3.4 s), con la marca del billete.
  - **Por limpiar**: cristal esmerilado, y las sillas quedan chuecas y levantadas.
  - **Unida**: un segundo contorno separado de la mesa. Fuera del plano lleva además la marca de la cadena.
  - **Fuera de servicio**: hundida, con una raya en diagonal y las sillas metidas bajo la mesa.
  - **Llaman**: un anillo quieto y una onda que sale de él, con la marca de la campana.
- **Las marcas son fichas de cristal** con su ícono; las urgentes llevan la tinta ámbar de texto (pasa 4.5:1).
- **Cada cambio se anima a su manera:** el arco crece o se cierra, la costura se cose, el esmerilado y la raya
  barren, y las sillas se mueven con un resorte. En «calma» todo es un fundido de 160 ms: el arco, el esmerilado y
  la raya aparecen sin barrer, y las sillas saltan a su lugar.
- **La leyenda tiene dos versiones** (panel → *Menús* → «Estados en Mesas»):
  - **Menú** (por defecto): un botón «Estados» en la cabecera, junto a las zonas, abre la leyenda en menú líquido,
    agrupada por momento del servicio y con cuántas mesas hay en cada estado. Al elegir uno se resaltan sus mesas
    en el plano y el botón dice cuál y cuántas; «Dejar de resaltar» lo quita.
  - **Pliegue**: la leyenda vive al pie del plano y se abre jalando su asa. Basta un tirón rápido (0.11 px/ms) para
    abrirla o cerrarla; si no, decide la mitad del recorrido. Pasado el tope resiste como liga y llega con el resorte
    firme. Un toque también la abre o la cierra.
- En la galería de Componentes, «Los once estados» y una mesa de muestra que recorre todos los cambios.

**3.10 · Cifras** (`ui/cifra.tsx`, `styles/partes/cifras.css`; panel → *Tipografía*).

- **Ocho estilos**, todos con el mismo lenguaje: el número grande y fino, y lo chico en segundo plano.
  - **Delgada** (por defecto) y **Cursiva**: los de antes.
  - **Contorno**: el número en trazo, con Geist más pesado por dentro para que el contorno no se vea flaco. Antes se
    dibujaba doble; ya no.
  - **Apilada**: los centavos suben y se subrayan, como en una etiqueta de precio.
  - **Tambor**: cada dígito gira como el tambor de una caja registradora (el `GlassCounter` del kit).
  - **Segmentos**: dígitos de siete segmentos en SVG. Los apagados se quedan al 8 %; al cambiar, los segmentos se
    encienden en orden, uno tras otro.
  - **Matriz** y **Matriz fina**: una retícula de puntos. La fina parte cada punto en cuatro más chicos.
- **Peso** (150 a 450, 250 por defecto): Geist es variable, así que todos los estilos se engrosan juntos. Los trazos
  de los segmentos y los puntos de las matrices siguen al peso.
- **Centavos** y **Signo y unidad** (0.3 a 0.7 em, 0.42 por defecto): el tamaño de lo chico respecto al número.
- **Cambio de valor**:
  - **Su manera** (por defecto): la rueda, el tambor, los segmentos o los puntos, según el estilo.
  - **Contando**: pasa por los valores de en medio en 900 ms.
  - **Fundido**: el valor nuevo entra desenfocado en 340 ms.
  - **Directo**: sin animación.

  «Calma» siempre va directo. El panel tiene una cifra viva con «Probar» para verlo.
- **Sin dependencias nuevas**: el tambor es del kit.

**3.11 · El ticket que se imprime** (`ui/impresora.ts`, `ui/impresion.tsx`, `ui/ticket.tsx`,
`styles/partes/impresion.css`).

- **Qué se ve.** Una ranura de vidrio, con su canto encendido y una rendija oscura, y el papel que sale de ella.
  - **Enviando**: una luz corre por dentro de la rendija.
  - **Imprimiendo**: se abre una ventana sobre la ranura y el papel sube a paso constante (una térmica no acelera).
    Sólo se ve la última parte: lo ya impreso se pierde en un difuminado hacia arriba.
  - **Impreso**: sale la cola en blanco y la rendija destella (el corte). El ticket gana su perforado de abajo, se
    separa 4 px y la ventana crece con el resorte firme: el ticket cae completo, tal como quedó.
  - **Falló**: si ya había papel afuera, se regresa a la ranura; la ventana se cierra y aparece «Reintentar».
  - La página (o el panel) sigue al ticket si se sale de la vista, sin quedar bajo la barra flotante.
- **Es el ticket real.** `PapelTicket` es el mismo papel del recibo de la galería. En Cobrar lleva las líneas de la
  cuenta, que se guardan al cobrar porque la mesa se queda sin comanda: rondas anteriores, platillos, subtotal, IVA,
  propina, total, cambio si hubo, forma de pago y folio.
- **Dónde:**
  - En **Cobrar**, al terminar, «Imprimir ticket» saca el ticket debajo de la tarjeta.
  - En el **recibo** (Componentes → Recibo), el recibo ahora es el último ticket sobre su ranura. «Imprimir» se lleva
    el anterior hacia arriba y saca uno nuevo.
  - En **Corte**, con el turno cerrado, «Imprimir otra vez» saca el corte en papel: efectivo contado, diferencia,
    lo que va al banco, el fondo de mañana y la venta.
  - En el panel, «Probar aquí».
- **Los fallos que se enseñan**, uno de cada forma:
  - **Sin conexión**: la impresora no contesta; tras 2.4 s se rinde y no sale papel.
  - **Tapa abierta**: contesta al instante, sin papel.
  - **Sin papel**: se acaba el rollo a medio ticket y el papel se regresa.
  - Atasco y papel por acabarse se quedaron fuera: el primero se ve igual que «sin papel», y el segundo es un aviso,
    no un fallo.
- **El simulador** (panel → *Impresora*): Imprime, Sin papel, Tapa abierta o Sin conexión. Se guarda en
  `morphiqpos-impresora`, fuera de la personalización, porque no es una preferencia del producto. Al reintentar,
  la simulada imprime bien, como si ya se hubiera puesto el rollo; así se ve la vuelta completa sin ir al panel.
  Imprimir otra vez después de un fallo cuenta como reintentar.
- **«Calma» y reduced motion**: nada se mueve. El pie dice lo que pasa y el ticket aparece con un fundido al
  imprimirse.
- **Lo que cuesta**: transform y opacidad, salvo el alto de la ventana al abrir, cortar y cerrar (medio segundo cada
  vez). La sombra del papel se compone una vez y viaja con él.

**Para conectar la impresora real en el POS** (`ui/impresora.ts`):

```ts
type FaseImpresora = 'lista' | 'enviando' | 'imprimiendo' | 'impreso' | 'fallo'
type FalloImpresora = 'sinConexion' | 'tapaAbierta' | 'sinPapel'
type Impresora = {
  nombre: string
  // Manda el trabajo y avisa lo que la impresora confirme. Devuelve cómo cancelarlo.
  imprimir(trabajo: { id: string; ms: number }, avisos: { empezo(): void; termino(): void; fallo(f: FalloImpresora): void }, intento: number): () => void
}
const impresora = useImpresora(miImpresora) // { fase, fallo, trabajo, intento, ocupada, imprimir, reintentar, cerrar }
```

- `lista → enviando → imprimiendo → impreso`, o `→ fallo` desde enviando o imprimiendo. «Reintentar» manda el mismo
  trabajo otra vez (`intento` sube).
- **El adaptador real** sólo llama `empezo` cuando la impresora acepta el trabajo, `termino` cuando confirma el corte
  y `fallo(...)` con la causa. En ESC/POS eso sale del estado automático (ASB) o de `DLE EOT`; en un servicio de
  impresión, de su respuesta.
- **Los avisos se cuidan solos**: uno de otro trabajo o de otro intento, o fuera de orden, se ignora. Si la impresora
  sólo avisa al final (`termino` sin `empezo`), también vale.
- **La vista nunca se adelanta.** El papel sale a paso estimado (`msDeImpresion`, unos 76 ms por renglón de alto). Si llega
  al final antes de la confirmación, espera con la cola adentro. Si la confirmación llega antes (lo normal con una
  térmica), termina de salir y entonces corta.
- **`ocupada`** dice si se puede mandar otro: sigue ocupada mientras la vista enseña el desenlace. `vistaTermino()`
  lo llama la vista; sin vista, usa `fase`.
- **Los tiempos** viven en `tokens.ts` → `IMPRESION`: ventana, difuminado, cola, hueco, lo que tarda en irse el
  ticket anterior, el regreso y el resorte.

**Comprobado.**

- `typecheck`, `build` y `npm test` en verde.
- La impresión, cuadro por cuadro:
  - en el recibo: claro y oscuro, éxito, sin papel y sin conexión;
  - en Cobrar: a 1440 claro y a 390 claro y oscuro;
  - en Corte: a 1440 claro y a 390 oscuro;
  - en el panel: falla, reintenta y sale;
  - en «calma».
- El plano de Mesas, a 1440 claro y oscuro, 1024 claro en «calma» y 390 oscuro en «calma». La leyenda en menú y en
  pliegue: tocar, jalar despacio y tirón.
- Las transiciones de la mesa de muestra, cuadro por cuadro. Las ocho cifras, con sus cambios, en el panel y la
  galería, con peso normal y con 420. El Día a 1024 con segmentos en «calma» y a 390 oscuro.

**Para elegir:**

- *Menús* → «Estados en Mesas»: Menú o Pliegue.
- *Tipografía*:
  - el estilo de cifra (ocho, con muestra viva);
  - «Peso», «Centavos» y «Signo y unidad»;
  - «Cambio de valor»: Su manera, Contando, Fundido o Directo.
- *Impresora* → «Qué contesta la impresora»: Imprime, Sin papel, Tapa abierta o Sin conexión, con «Probar aquí».


### Bloque 7: segunda auditoría anti-slop, guías web y pase de fluidez

Lo hizo la sesión principal. Los agentes sólo leyeron el código contra las *Web Interface Guidelines*: cinco
grupos (pantallas, galería, piezas, gráficas y sitio, estilos) y 89 hallazgos, algunos repetidos entre grupos. Cada uno se comprobó en el código
antes de tocarlo; los que no se arreglaron están abajo, con la razón.

**Anti-slop (lo que quedaba del catálogo).**

- **La comparación ya no lleva flecha** (Día, Inicio, Métrica, galería). La cifra va con peso y en tinta; la
  dirección la dicen «más / menos que ayer» o el signo (`+4.8 %`, `−3.1 %`). Sólo lo malo toma su tono, como en los
  estados. Se ve igual en los cinco estilos de estado: Tipográfico, Grabado, Luz, Canto e Instrumento.
- **La métrica de la galería** ya no aprieta la comparación junto a la etiqueta. Va etiqueta, cifra y debajo la
  frase. La cifra se mide contra el ancho de la tarjeta (`min(2.5rem, 22cqi)`): en tres columnas a 1024 baja un poco
  en vez de tocar el canto.
- **El costo del panel ya no es una píldora con punto.** Es un nivel de tres barras (bajo, medio, alto) junto a la
  palabra: el nivel se lee por cuántas están llenas, no por el color.
- **«Color por categoría»** se previsualiza con fichas chicas que llevan el gradiente de su categoría, como en la
  carta, en vez de puntos de color.
- **Orden: la comanda empieza arriba.** La cabecera (Mesa 5, quién atiende) pasó a la columna de la carta, así que
  a 1440 la comanda ya enseña tres líneas o más antes de doblar, no una y media. El final de su lista se desvanece
  (18 px) cuando hay más abajo.
- **Las pestañas de la carta en el teléfono** avisan que hay más: el borde por donde siguen se desvanece, ligado al
  desplazamiento (CSS `animation-timeline: scroll()`; sin soporte, no hay velo). La primera ya no queda corrida 6 px:
  el ajuste de la tira ahora respeta su aire (`scroll-padding-inline`).
- **Cocina** se queda como está. El color de las palabras y del reloj es la convención de una pantalla de cocina,
  y siempre lleva la palabra («Atrasada», «Apurar», «En tiempo»). No es relleno.

**Desbordes.** Un barrido por todas las pantallas a 390 y 1024 buscó texto fuera de la pantalla o de su caja
recortada. Encontró dos:

- la propina rápida se salía de su tarjeta a 390 (ahora baja a su propia línea);
- la comparación larga ensanchaba la galería a 1024 (ahora se parte en líneas).

**Guías web: lo que se arregló.**

- **Teclado y lector de pantalla**:
  - Los avisos se anuncian desde dos regiones vivas fijas (una cortés y una de alerta) que existen desde el
    principio. Antes cada isla nacía ya llena dentro de un popover oculto y a veces no se leía.
  - Con una tarjeta despegada (modo héroe), lo de atrás queda `inert`: el Tab no cae en controles invisibles.
  - En el teléfono, la hoja del panel deja inerte la página de atrás; en pantallas anchas no, porque ahí se ve
    al lado.
  - Los saltos de sección del panel mueven el foco al título de la sección.
  - «Quién atiende» (Mesas) y «Elige uno» (personalizar un platillo) son grupos de radios con flechas y una sola
    parada de Tab. El helper es `teclasRadio` en `ui/base.tsx`, el mismo de las paletas.
  - La carta vuelve a ser lista: el `tabpanel` es un `div` y adentro va el `ul`.
  - Títulos de tarjeta como `h2` en Día y Mesas.
  - El error de pantalla avisa con `role="alert"` y lleva `h1`; la carga anuncia «Cargando la pantalla…».
  - El foco ya se ve en:
    - la muestra de paleta elegida (el contorno cambia al anillo);
    - el título de Corte;
    - las mesas apagadas y las piezas tachadas (vuelven enteras con el foco);
    - la primera y la última fila del elegidor de mesas.
- **Gestos con alternativa**: la línea de tiempo también se usa tocando; la hora tocada va a la aguja.
- **Etiquetas que se tocan**: «Entran comandas de ejemplo» (Cocina) es un `label` del interruptor.
- **Botones honestos**:
  - «Quitar» deja deshacer.
  - «6 menos / 6 más» en lugar de «Una menos / Seis más».
  - «Enviar por correo» en lugar de «Enviar».
  - «Sumar una venta» en lugar de «Probar».
  - Los botones que cambian de texto ya no llevan además `aria-pressed`.
  - Una sugerencia agregada se quita con otro toque.
- **Cifras**: los centavos se calculan en centavos enteros (12.996 era «12.99» y se leía «12.100»; ahora «13.00»).
  Los montos de la galería salen de `mxn0`. Lo tecleado en el teclado de cobro lleva separador de miles. «Cambio /
  Faltan» es la región viva; la hora de la reserva ya no se anuncia dos veces.
- **Copia**:
  - los textos de carga terminan en «…»;
  - los conteos van en cifras («8 semanas», «2 perillas»);
  - «1 minuto» en singular;
  - la marca va con `translate="no"` (Día, Inicio, ticket, corte).
- **Estados**: hover con puntero fino donde faltaba:
  - la ficha de mesa;
  - «Deshacer» del aviso;
  - el botón de menú sin vidrio;
  - las tejas y opciones del panel;
  - las filas del resumen de Mesas;
  - las muestras de paleta;
  - el platillo (se afirma el canto; luz en el borde, no relleno).
- **Calma y reduced motion**:
  - nada se mueve al presionar: botones, teclas, pestañas, platillos, leyenda, carrito y «Deshacer»;
  - la mesa ya no crece al elegirla, lo dice el anillo;
  - la equis de la leyenda sólo se funde.
- **Modo Auto**: el desenfoque de entrada de las tarjetas cuenta como «desenfoque real» y se apaga desde el ahorro 2.
- **Pulso del fondo**: crece desde donde cae la luz (`transform-origin`), no desde el centro de la capa.

**Lo que no se cambió, y por qué.**

- **Porcentajes con espacio** («12.4 %»): es la norma del español (RAE) y es igual en todo el POS. `Intl` de es-MX da
  «12.4%», así que se arman a mano a propósito.
- **Animar alto o ancho en piezas chicas**: la isla del aviso, el pie y la ventana de la impresora, el perno del
  interruptor, el asa del pliegue, el punto del carrusel y el reparto. Así se ve que es el mismo objeto creciendo; con
  `scale` se deformaría el texto. Son cajas chicas y aisladas, de medio segundo o menos.
- **El desenfoque al entrar y en los fundidos de texto**: es lo que une las dos fases de un fundido. En calma es 0 y
  el modo Auto lo apaga.
- **La tarjeta de servicio entera se toca con el puntero.** El botón visible hace lo mismo con teclado.
- **El eje «$20k», las horas «20:15» y los días «lu, ma»**: formato corto elegido para gráficas y calendario.

**Pase de fluidez.**

- La entrada de Orden cuadro por cuadro a 390, en cámara lenta ×4: el cristal llega desenfocado y enfoca, la tira
  de pestañas entra con su sección y el fondo cambia de color sin saltos.
- Las cifras grandes de Corte, que en una foto salieron revueltas, eran la rueda de entrada a medio camino: a 1.5,
  6 y 9 s ya están quietas.

**Comprobado.**

- `typecheck`, `build` y `npm test` en verde.
- Con un script en el navegador:
  - radios con flechas y una parada de Tab (Mesas y personalizar);
  - etiqueta de Cocina;
  - región viva del aviso;
  - héroe inerte y de vuelta;
  - panel a 390 inerte y de vuelta (a 1440 la página sigue viva), y salto de sección con foco;
  - la carta como lista;
  - la galería en calma sin errores;
  - la línea de tiempo por toque.
- Capturas de Día, Mesas y Corte a 1024 en claro y oscuro. Cobrar, Cocina, Orden, Mesas y Día a 390. «Quién atiende»,
  el personalizador y el recibo en claro (1440) y oscuro (390). La comparación en los cinco estilos de estado.
- **Sin dependencias nuevas.**

**Para elegir:** nada nuevo en el panel. Las decisiones de este bloque son correcciones, no estilos.

## 10. Ronda 4

El experimento deja de llamarse Aura: es MorphiqPOS, con su marca y sin nada de laboratorio a la vista. El
avance, bloque por bloque, está en `RONDA-4.md`.

### Bloque 1 · Nombre y marca

**Qué cambió.** La carpeta es `experiments/morphiqpos/` y la ruta `/morphiqpos` (cada pantalla en
`/morphiqpos/<sección>`). `/aura` y `/aura/<sección>` redirigen con 308 a la misma pantalla nueva, con su
consulta, en `vercel.json` (`redirects`) y en `middleware.js` (`rutaNueva`). Las preferencias guardadas con
`morphiq-aura-*` pasan solas a `morphiqpos-*` en `assets/head.js`, antes de pintar: si ya hay una clave nueva, gana
la nueva, y la vieja se borra. Los títulos de pestaña son «Pantalla · MorphiqPOS» (`tituloDe` en `routes.ts`).

**Lecturas elegidas.**

- *La redirección con el mismo candado.* Sin código, `/aura` muestra la pantalla de acceso tal cual, sin
  `Location`: nadie sin acceso se entera de la ruta nueva. Con código, 308. En Vercel, corra antes la redirección de
  `vercel.json` o el middleware, el candado se sostiene: `/morphiqpos` está detrás del mismo candado. `dev.mjs`
  aplica las redirecciones de `vercel.json` igual que Vercel y `test-api.mjs` prueba los dos casos.
- *El logo, por un solo mapa de nombres* (`ARCHIVOS_LOGO` en `src/ui/logo.tsx`):
  `morphiq-<composición>[-oscuro|-sobre-color]-sin-fondo.svg` para la interfaz y
  `morphiq-ticket-una-tinta-<composición>.svg` para el ticket. En esta ronda la carpeta `site/brand/logo/` no
  existía; los 16 vectores llegaron después (ver «Marca MorphiqPOS», al final). Si faltara uno, va el nombre en
  texto, con el mismo alto, y un solo `console.info`. Los PNG y WEBP de `site/brand/` son la marca del laboratorio
  y aquí no se usan.
- *`<img src>` y no SVG en línea.* Cada SVG es su propio documento: sus `id` de degradados no chocan entre
  composiciones ni pinturas, y no hay que reprefijarlos. Se pintan las dos pinturas y el CSS deja ver la del
  tema (`[data-theme]`): cambiar de tema no recarga ni parpadea. Donde las letras ya no se leerían se usa `icon`
  (`ALTO_MINIMO_LETRAS`, por composición).
- *La pantalla de carga.* En esta ronda fue el logo sobre el color del tema. Hoy es el degradado de la marca con el
  ícono que se arma: ver §12.4. Sus colores van fijos en el CSS porque los tokens llegan con el JS.
- *El ticket.* El papel térmico es blanco en los dos temas, con una sola tinta (`termico`, `termico-tinta` en
  `tokens.ts`): es un objeto, no interfaz. El ancho del papel se elige en el panel (80 o 58 mm). Hoy es el de la
  marca: ver §12.5.
- *Folios.* Tickets `MP-` (los cobros siguen en `MP-4181`; la muestra es `0142`), corte `MP-C-0213`.
- *El prefijo `a-` de las clases se queda.* No se ve, y cambiarlo en miles de usos arriesga regresiones sin
  ganancia visible. Al importar preferencias se sigue aceptando el marcador `aura` de los archivos exportados
  antes.
- *Favicon.* `favicon.ico` y PNG de 16, 32 y 48, con un dibujo simplificado para esos tamaños (el SVG a 16 px es una
  mancha), y el de 180 sin transparencia para el iPhone, porque iOS rellena de negro lo transparente. Vienen hechos
  en el paquete de la marca: no hay script que los saque.
- *El título del día.* Era «El día en {nombre}», que ahora leería «El día en MorphiqPOS»: es «El día en Roma
  Norte», con la fecha sola arriba.

**Dónde más se aplicó el patrón.**

- *Nada de laboratorio a la vista:* el enlace «Morphiq Lab · 004» del encabezado, la nota de laboratorio del
  inicio (ahora un pie con el `stack` y la sucursal), `meta.json`, `og:*`, `noscript`, `aria-label` de la barra y
  del logo, y las notas del panel y de Piezas que hablaban «del kit» o «de la ronda 2» (el tempo «El del kit» es
  «Pausado»).
- *La marca donde se imprime:* recibo, corte y la prueba de impresora del panel comparten `EncabezadoTicket`.
- *El aviso de la impresora dice qué salió:* «Ticket impreso», «Corte impreso», «Prueba impresa» (antes, todo
  era «Ticket impreso»).

**Opciones nuevas del panel.** Impresora → «Ancho del papel»: 80 mm o 58 mm.

**Faltaba de fuera.** Los vectores de `site/brand/logo/`: ya están.

### Bloque 2 · Barras nativas, vidrio teñido y vidrio tardío

**1 · Sin barras nativas.** La comanda sacaba su barra en cada platillo agregado (y con ella el ancho saltaba).
Ahora ninguna zona del POS dibuja barra: `scrollbar-width: none` y `::-webkit-scrollbar` para todo, en
`@layer base`, y fuera el `scrollbar-gutter` de la página. Lo que se desplaza avisa que hay más con sus bordes:

- `.a-desliza` (de arriba abajo) y `.a-desliza-x` (de lado). El borde por donde queda algo se desvanece con una
  máscara; el de arriba crece en los primeros 3 rem desplazados y el de abajo se va en los últimos 3, así que el
  renglón que sigue asoma a medias. De lado, el velo es de 2.5 rem.
- *Lectura elegida: los velos se miden en JS* (`ui/desliza.ts`, un oyente de `scroll` en captura para toda la
  página, más `ResizeObserver` y `MutationObserver` por zona, un cuadro como mucho). Primero fueron con
  `animation-timeline: scroll()`, pero la entrada de las tarjetas (`a-c-adentro`, `partes/construccion.css`)
  anima a los hijos directos del cristal y les pisaba la propiedad `animation`: la comanda se quedaba sin velo.
  Medir también se lo da a Safari antes del 26, que no tiene líneas de tiempo de desplazamiento. Las variables
  van registradas con `inherits: false`: medir no recalcula los renglones.

**2 · El vidrio se teñía.** *Causa.* El motor del kit decide qué vidrio está «visible» sólo con un
`IntersectionObserver`, que no ve la opacidad. La pastilla «Ver comanda» (teléfono y tablet) se escondía en su
lugar con opacidad 0: su vidrio seguía dibujándose encima de la ficha del platillo, refractaba su color y, por
cohesión (los botones líquidos se funden a menos de 2–6 px), se fundía con «Enviar a cocina» y con la barra al
desplazarse. Así el color de la tarjeta pasaba al botón y se quedaba. Lo mismo, en menor medida, las dos gotas
que se calientan al entrar, invisibles sobre la carta. *Arreglo:*

- La pastilla escondida, después de su fundido, se estaciona fuera de la pantalla (`translate: 0 100vh` con la
  `visibility`): su vidrio sale del viewport y el motor lo apaga. Igual en `[data-heroe]` (la cifra a pantalla
  completa) y en calma.
- Las gotas que se calientan esperan pegadas al borde izquierdo, a 1 px adentro, lejos de todo otro vidrio
  (`calentarGota`, `ui/gota.tsx`).
- Medido cuadro por cuadro (un vidrio invisible a menos de 6 px de uno visible) en Día, Mesas, Orden, Cobrar
  (con el cobro completo), Cocina, Corte e Inicio, a 1440, 768 y 390, claro y oscuro: quedan sólo las gotas entre
  sí en vuelo (un cuadro) y el roce buscado gota ↔ comanda. Con 20 platillos seguidos y 30 toques al mismo, el
  color medio de «Enviar a cocina» no cambia a 1440, 1024 ni 390, en claro ni en oscuro, y es el del fondo que
  tiene detrás, no el verde de las fichas.

**3 · El vidrio llegaba tarde.** *Causa.* El vidrio del kit se montaba casi un segundo después de la pantalla
(`useVidrioDespierto`), y mientras tanto se veía el cristal de CSS que lo esperaba, más plano y de otro tono: la
comanda transparente, «Enviar a cocina» y la barra cambiando a la vista. *Arreglo:*

- Fuera la espera: cada vidrio se monta con su pantalla (`BotonLiquido`, `VidrioTarjeta`, fichas líquidas,
  barra).
- `ui/vidrio-listo.ts` sostiene el anfitrión invisible (`data-vidrio-espera`) hasta que el kit pone
  `data-glass-ready`, que llega después del primer cuadro dibujado; la tarjeta que entra espera con su entrada en
  pausa y la sigue desde el principio; lo demás aparece con un fundido de 220 ms (160 en calma). Tope de 700 ms: si
  el vidrio no dibuja, la pieza se muestra con su cristal de CSS, como antes. Sin WebGL2 no se espera nada.
- Se llama en el primer `useLayoutEffect` de la app (el marco) y de cada pantalla, y durante 1.5 s vigila los
  vidrios que se montan un render después (el engrane, que espera a saber si los menús son líquidos).
- Ya armada la pantalla, cada vidrio retoma su foto de la página (`glass-measure` a los `TIEMPOS.vidrio`): la
  primera se tomó con todo entrando.
- No se sostienen los menús líquidos (`data-glass-popup`), las gotas ni la lente del segmentado: no están en
  reposo.
- Medido cuadro por cuadro (anfitrión visible sin `data-glass-ready`) al entrar a cada pantalla a 1440, 1024 y
  390, claro y oscuro, normal y calma: cero cuadros.

**Dónde más se aplicó el patrón.**

- *Velos en vez de barra:* la comanda, el cuerpo de las hojas, los menús de selección, la lista del panel, el
  desplegable de mesas (Orden, Mesas y «Cambiar mesa»), el contenido de Cobrar; de lado, las pestañas de la carta
  (que ya tenían su velo con línea de tiempo y lo perdían igual), las secciones del panel (cortaban «Movimiento»
  en seco) y los carriles del carrusel de Piezas. La raya del panel pasó de arriba de la lista a abajo de las
  secciones, para que el velo no la borre.
- *Ningún vidrio invisible en pantalla:* la pastilla, también con la cifra a pantalla completa y en calma; las
  gotas de calentamiento.
- *Ningún vidrio se pinta tarde:* todo `GlassLayer` del POS (tarjetas, botones líquidos, fichas, barra, engrane,
  `MenuBoton`).

**Opciones nuevas del panel.** Ninguna: son arreglos.

**Portada.** `assets/cover.webp`, 1200×900. Hoy lleva el logo y los colores de la marca: ver §12.6.

### Bloque 3 · Tomar orden, Cobrar y Corte

**1 · La comanda sale de su píldora** (Orden, teléfono y tablet; `ComandaPildora` en `routes/orden.tsx`). La
píldora «Ver comanda» ya no desplaza la página: es el botón de un `Desplegable` con apertura `morph`, la misma
familia que la forma de pago, y se vuelve la comanda entera (líneas, cantidades, quitar, totales y «Enviar a
cocina»). Al enviar se cierra a los 520 ms y vuelve a ser píldora, que dice «✓ Comanda · total». En pantallas
anchas la comanda sigue junto a la carta (la misma pieza `Comanda`, con su tarjeta).

- *Lectura elegida: las gotas se funden en la cuenta de la píldora, no en la píldora.* El ancla de un menú del kit
  no es un botón de vidrio (no se funde por cohesión), así que la cuenta (el número de piezas por enviar) es su
  propio botón de vidrio (`GlassLayer` con `swell`, `trigger` a la píldora y `pulse` con cada pieza): la gota
  vuela a su centro, se encoge adentro y la cuenta se hincha. Con la píldora cerrada sigue funcionando igual.
- La píldora aparece en cuanto sale la primera gota (`llega`): escondida, la gota volaba a 100vh.
- Al abrir con piezas por enviar, la lista baja sola hasta ellas. El total no vuelve a contar desde cero en cada
  apertura (`Cifra` con `ya`).
- El velo de los menús que son cuentas (la comanda, la cuenta de Cobrar) es más denso (`.a-velo-denso`, 80 % del
  sólido): detrás se leían el total enorme y otras tarjetas.
- Las anclas de menú retoman su foto de la página al terminar de entrar la pantalla (`remirar` en
  `ui/vidrio-listo.ts`: su vidrio sólo vuelve a mirar con un cambio de tamaño, así que se le da 1 px por dos
  cuadros). Antes la píldora se veía lechosa hasta la primera gota.

**2 · Cobrar cabe en una pantalla.** Se quedan el total enorme, la mesa, la forma de pago (lista líquida o
segmentado), el teclado y las tres animaciones de cobro. Debajo del total va una sola tarjeta de tres renglones:

- *Propina:* Sin propina · 10 · 15 · 20 % en el segmentado y «Otra» para un porcentaje o un monto propio
  (`OtraCifra`, pieza nueva): el botón se vuelve una tarjeta con Porcentaje/Monto, la cifra tecleada, lo que
  equivale («= $120.50» o «= 1.8 %») y «Usar esta propina». Ya elegida, «Otra» lleva la cifra con filo de tinta. El
  monto siempre a la vista, arriba a la derecha; en monto, también su porcentaje. El ticket usa el porcentaje
  equivalente.
- *Dividir:* el contador, con lo que toca por persona.
- *La cuenta:* «N platillos · consumo» y, si hay, «piezas sin enviar». *Lectura elegida: resumen en menú
  líquido, por secciones de la carta* (no por ronda: la comanda no guarda rondas). «Ver la cuenta» se vuelve la
  cuenta con su propia zona que se desplaza (velos de borde), los grupos con el filo de su sección y el desglose
  (subtotal, IVA, propina, total).
- Los billetes rápidos quedan en una fila que se desliza de lado. En pantallas bajas (≤ 920 px de alto) el total
  y los renglones se aprietan; en ≤ 820 el marco y el teclado también.
- Medido con 25 platillos agregados: la página mide exactamente la ventana a 1440 × 900 y a 1024 × 768 (nada
  queda bajo la barra); a 390 y 360 se ve ordenada y no se desplaza de lado. En el teléfono las cifras rápidas
  van en el segmentado mediano y «Otra» a todo el ancho.

**3 · El marco hacía desplazar todas las pantallas.** El margen de arriba del encabezado se escapaba por el
cuerpo (`a-app` sin contexto de bloque): toda pantalla medía 38 px más que la ventana. `display: flow-root` en
`.a-app`. En pantallas bajas el encabezado sube y abajo se reservan 6 rem para la barra (antes 9). Y en el
teléfono el vidrio del engrane se asomaba 1 px a la derecha y toda la página se movía de lado: `overflow-x: clip`
en `.a-app` (no crea zona de desplazamiento). Medido en Inicio, Mesas, Orden, Cobrar y Corte a 360: 360 exactos.

**4 · Corte.**

- *«¿Cuánto contaste?»* empieza compacto: la cifra, su estado (sin contar, cuadra al centavo, faltan, sobran) y
  el teclado. «Contar billete por billete» lo abre hacia abajo sin saltos (la fila pasa de `0fr` a `1fr`, lo de
  adentro con un fundido) y lo tecleado se queda. *Lectura elegida: manda el último que se usó* — teclear hace
  mandar lo tecleado; cambiar una pieza, el conteo por billete. Lo dice arriba de la cifra («Lo que tecleaste» o
  «Billete por billete») y abajo nombra al otro («Billete por billete da $X», «Tecleaste $X: ya no cuenta»);
  abierto, el conteo dice si es el que cuenta. Sin contar, «Cerrar turno» espera («Cuenta el cajón para poder
  cerrar»). Billetes y monedas van en dos columnas sólo si la tarjeta las aguanta (consulta de contenedor).
- *Fondo de caja para mañana:* $1,000 · $2,000 · $3,000 en el segmentado y «Otro» con la misma `OtraCifra`
  (monto, con «al banco $X» como equivalente). La perilla se queda en Piezas.
- *Propina para cocina:* `Repartir`, pieza nueva: la propina del turno es una barra partida donde está la perilla,
  cocina a la izquierda con el color de la brasa y piso a la derecha, cada parte con su porcentaje y su monto, y la
  raya de «hasta 50 %». Debajo es un rango de verdad (flechas, Inicio, Fin, lector de pantalla).
- *«Cerrar turno», de la familia del cobro continuo* (`ui/cobro/corte.tsx`). La barra de confirmación se queda y
  se desvanece con la tarjeta; entra el disco de cristal con el candado rodeado de un aro de tramos, uno por cada
  cosa que de verdad se hace al cerrar (cuadrar o anotar la diferencia, guardar el corte, imprimirlo, enviar el
  resumen): cada tramo se traza mientras la leyenda lo dice. Luego el aro se recoge en el disco, el candado da
  paso a la palomita, la luz se abre desde el disco (`avivarFondo`), el fondo pasa de uva a cielo, el resto del
  Corte se desvanece y la palomita vuela a su lugar en el resultado. Ahí, si se pidió imprimir, sale el corte
  impreso en cuanto se asienta. Con la animación apagada o en calma: directo al resultado, que también imprime.
  El aviso flotante de «Corte impreso y enviado» se quitó: lo dicen los pasos, el papel y la línea bajo la cifra.

**Dónde más se aplicó el patrón.**

- *Lo compactado en píldora se abre como menú líquido desde ella:* la comanda (teléfono y tablet); «Personalizar»
  en el teléfono (antes abría una hoja genérica; ahora el `Desplegable` de su botón, como en tablet y escritorio);
  la cuenta de Cobrar; «Otra» propina y «Otro» fondo. El mapa de mesas de «Cambiar mesa» se quedó en hoja: es una
  retícula grande, no algo compactado en el botón.
- *Cada dato con su control:* propina y fondo (cifras rápidas + propia), partes (contador), reparto (barra),
  conteo (teclado y piezas).
- *Todo «terminado» transforma:* el cobro y el cierre del turno comparten escena, disco, palomita, fases y vuelo.
- *Las anclas de menú retoman su foto:* todas las del POS (`remirar`).

**Piezas nuevas.** «Otra cifra» y «Repartir» (Componentes → Controles, con su estado elegido o presionado).

**Opciones del panel.** «Cobro continuo» ahora es «Cobro y cierre continuos» (Movimiento): el mismo interruptor
enciende las dos secuencias.

### Bloque 4 · Sonido de Sound Lab

**Sólo Sound Lab.** El motor (`react-bits-sound.ts`) y 63 sonidos se copiaron tal cual del registro de React Bits
(`reactbits.dev/r/Sound<Nombre>-TS.json`) a `src/sonido/sound-lab/`, sin tocarlos. Versión, fecha, lista y el
texto de la licencia (MIT + Commons Clause) en `LICENCIA-SOUND-LAB.md`. Ningún otro sonido existe en el POS: no hay
`<audio>`, archivos de audio ni otro `AudioContext`. Se eligen y se afinan con las perillas del propio motor
(`Tune`: volumen en dB, tono en semitonos, variación); nada se inventa. (Desde la ronda 5 hay dos familias más, de
archivos de biblioteca, que tocan por este mismo motor: §11.6.)

**La arquitectura es la de MorphiqPOS** (`apps/web/src/sonidos/`), en chico:

- `src/momentos.ts`: **la lista de momentos del turno, compartida con el fondo** (bloque 5). Quien hace algo
  llama a `momento(id, { desde })`; cada momento tiene su peso (0 de paso, 1 control, 2 acción, 3 hito).
- `sonido/mapa.ts`: qué suena en cada momento, su afinado y las opciones que se pueden elegir en su lugar.
- `sonido/gestor.ts`: `sonar(id)` y sus reglas; el perfil del aparato; `oir()` para el panel.
- `sonido/clic.ts`: un solo oyente de toques en la pestaña decide lo genérico (como `evento-del-clic.ts`).
- `sonido/biblioteca.ts`: los 63 con su nombre y lo que se oye; cada uno se carga cuando hace falta (los de
  teclado traen muestras y pesan más; los demás, menos de 1 KB). Tras el primer toque se dejan sintetizados en
  ratos libres.

**Las reglas** (en `gestor.ts`, en este orden):

1. *Nada antes del primer toque.* Lo que quiso sonar antes no se guarda: se pierde. (MorphiqPOS lo guarda para el
   primer toque; el encargo pide que nada suene antes, y que una comanda vieja suene al tocar otra cosa confunde.)
2. *Un toque, un sonido.* Lo que se pide en el mismo evento (el oyente de toques y lo que la pantalla hace al
   responderle) se junta y sale en la siguiente tarea: suena sólo lo que pesa más. Así, quitar la última pieza con
   «−» suena a quitar y no a cantidad y quitar.
3. *Lo de paso cede.* Tocar un botón, abrir y cerrar esperan 32 ms y se callan si en ese rato, o en los 250 ms
   anteriores (400 tras una acción), sonó otra cosa: abrir un menú suena a menú, elegir en él suena a elegir y el
   cierre que sigue calla. Entre dos de paso gana lo que se abre.
4. *Sin ráfagas:* un mismo sonido no se repite antes de 80 ms.
5. *Sin encimarse:* durante el cuerpo de un hito (600 ms) lo de paso no entra.
6. *Pestaña oculta:* nada. *Apagado:* nada (ni el toque que lo apaga). *Calma y reducir movimiento no apagan el
   sonido*: el sonido no es movimiento; el perfil del aparato sí lo apaga.
7. *En el mismo cuadro:* los momentos de una escena suenan donde cambia lo que se ve (el pliegue del cobro y del
   cierre en `useLayoutEffect`, antes de pintar; la gota al tocar la comanda; el ticket al cortarse el papel).

**Qué suena** (lo de fábrica; el panel deja elegir entre las opciones de cada uno):

| Momento | Sonido | Afinado |
| --- | --- | --- |
| Tocar un botón | Felt | variación 0.12 |
| Abrir / cerrar un menú, una hoja, el panel o una barra de confirmación | Popover / Fold | −1 / −4 dB |
| Elegir una opción, pestaña, radio o fila de lista | Notch | variación 0.1 |
| Ir a otra pantalla (barra, enlaces, atrás) | Glide | −1 dB |
| Tecla / borrar del teclado de cifras | el teclado elegido: Nib, Keycap, Thock o Chiclet | borrar, 3 semitonos abajo |
| Encender / apagar un interruptor | Clasp / Unclasp | |
| Cambiar una cantidad | Bead | −2 dB, variación |
| Mover el reparto con el dedo | Level | |
| Pasar a claro / oscuro | Daylight / Nightfall | −2 dB |
| Agregar un platillo (al tocar la gota la comanda) | Pebble | variación |
| Quitar un platillo | Flick | |
| Mandar a cocina | Dispatch | |
| Abrir mesa · unir · separar · servida · llevar la cuenta · atendida · limpia | Plush · Snap · Release · Place · Leaf · Boop · Dew | |
| Mesa fuera de servicio / otra vez en servicio | Hold / Roll | |
| Alguien entra al turno | Arrive | −2 dB |
| Entra una comanda · tachar una pieza · sale la comanda | Ping · Mark · Settle | |
| Cobro hecho | Halo | |
| Ticket impreso (al cortarse) / enviado por WhatsApp o correo | Leaf / Receipt | |
| Cada paso del cierre / turno cerrado | Mark / Seal | −2 dB / — |
| Una mesa llama al mesero | Callout | −2 dB |
| Algo pide atención (todo aviso de alerta) / deshacer / algo salió mal | Nudge / Undo / Shrug | |

**Lo que calla** (no hay un sonido que le quede, o sonaría de más): la espera de la terminal y de la
transferencia (un turno lleno de pulsos de espera cansaba); el cambio en efectivo (el cobro ya lo dice un instante
después); los avisos «bien» (lo que los causó ya sonó); los deslizadores del panel (85 pasos por arrastre); el
teclado físico (ya hace su ruido; sólo suenan los toques); pasar el puntero, desplazar y la entrada de cada
pantalla; las gráficas del Día.

**Lecturas elegidas.**

- *Agregar suena cuando la gota toca la comanda, no al tocar la ficha* (la ficha calla con `data-sonido="ninguno"`):
  un toque, un sonido, y cae justo cuando el platillo entra. Sin gota (calma, apagada) suena al agregar.
- *Cobrar suena dos veces, pero no a la vez:* el toque del botón y, cuando la escena se pliega, el cobro. En calma,
  sólo el cobro (pesa más que el toque).
- *Perfil de fábrica: Suave al 70*, como MorphiqPOS. Para grabar video conviene «Normal».
- *Borrar sigue al teclado* con tres semitonos menos (Erase existe, pero es una tecla de laptop: con Nib sonaba a
  otro teclado).

**Dónde más se aplicó el patrón** («cada toque responde» con un solo oyente, no botón por botón):

- Todos los interruptores, radios, pestañas, segmentados y filas de lista del POS y del panel.
- Abrir y cerrar en las seis familias que abren algo: `Menu`, `Desplegable`, `Selector`, `Hoja`, el panel y
  `BarraAccion`.
- Todo aviso de alerta suena a atención y todo aviso de error a error, desde `avisar()`; todo «Deshacer» de un
  aviso suena a deshacer.
- La impresora suena igual en Cobrar, el recibo de Componentes, el corte impreso y la prueba del panel; su fallo
  (sin papel, tapa abierta, sin conexión) suena a error.

**Opciones del panel:** sección nueva **«Sonido»** (después de Movimiento): este aparato (Apagado · Suave ·
Normal), volumen (se oye un toque al soltar), teclado de cifras (Nib · Keycap · Thock · Chiclet, se oye al
elegir) y los momentos por grupo, cada uno con su botón para oírlo y, al tocar su nombre, las opciones que le
quedan con lo que se oye (se oye al elegir; «de fábrica» marcado). «Oír un turno» toca doce momentos seguidos para
juzgar si suena como una sola cosa. «Oír» suena aunque el aparato esté apagado. Todo entra en copiar, pegar y
restablecer la configuración.

**Revisado en el navegador** (cada sonido que de verdad arranca el motor, registrado): una comanda que entra
antes de tocar nada no suena; después, cada toque da un solo sonido (tabla de arriba, en Cocina, Orden, Cobrar,
Mesas, Corte, el panel y el tema); los menús suenan al abrir y el cierre calla tras elegir; Apagado calla todo
salvo «Oír»; en calma suenan el cobro y el cierre sin escena. A 1440, 1024 y 390, claro y oscuro.

### Bloque 5 · El fondo que responde

**Investigación** (consultada el 17 dic 2026; las notas de diseño de Apple, Stripe y Arc no son públicas, así que
se tomó lo que se ve y lo que reportan quienes lo estudiaron):

- *Apple, la luz de Siri* (iOS 18): nace del botón lateral, el que se tocó, y se vuelve el borde de la pantalla;
  responde a la voz y deja seguir usando el teléfono ([9to5Mac](https://9to5mac.com/2024/11/03/new-apple-intelligence-siri-looks-different-works-the-same/),
  [hilo de Apple](https://discussions.apple.com/thread/255820845)). → **La luz sale del origen** y nunca estorba.
- *Stripe, la malla de su portada*: un shader chico con los colores como uniformes y un tiempo que avanza; la queja
  conocida es la batería ([Bram.us](https://www.bram.us/2021/10/13/how-to-create-the-stripe-website-gradient-effect),
  [Codrops](https://tympanus.net/codrops/?p=65195)). → Todo cabe en la malla que ya existía: mismo lienzo a 1/6 de
  resolución y 30 cuadros; las reacciones son uniformes, no pasadas nuevas.
- *Arc*: el color del tema tiñe el marco; el gradiente saturado se guarda para un solo punto focal; los paneles
  son vidrio sobre el gradiente ([open-design: Arc](https://open-design.ai/systems/arc/)). → **El color del significado se
  guarda para los momentos** (un cobro, el cierre); lo que dura minutos entibia un rincón, no todo el fondo.
- *Stripe, Linear, Apple, Vercel* (skill `animation-systems`): contención, un solo momento fuerte, lo demás de
  apoyo. → Cuatro niveles y casi todo en los dos de abajo.
- *@rondesignlab* (INVESTIGACION-R3 §1): sus fondos derivan muy lento, como luz que cambia. → Los estados lentos
  entran en segundos y se van más despacio.
- Skills: `atmosphere-background` (el brillo se junta hacia un rincón, deriva lenta, sin parpadeo) → el estado lento
  vive en la mancha de abajo a la derecha; `beam-glow-states` (un solo efecto dominante por vista; lo de cargar más
  lento que lo de elegir; el significado nunca sólo en el efecto) → una reacción a la vez, y todo lo que el fondo
  dice también lo dicen el texto, el aviso o el sonido; `gooey-blob-system` (dos formas que se juntan se leen como
  un solo sistema, no como dos círculos) → dos pulsos que coinciden se suman en el mismo campo de luz, con tope;
  `emil-design-eng` → sube rápido (ease-out), se va despacio, nada en lo que se hace cien veces al día.

**Cómo está hecho.** `fondo/reaccion.ts` es el director; `momento()` (la misma lista del sonido) lo llama en el
mismo instante en que suena. `avivarFondo` y `asomar` siguen siendo la base: el director decide y `avivarFondo`
pinta. La malla (`fondo/malla.ts`) ganó tres cosas: **dos pulsos** (el nuevo sube y el anterior se sigue apagando a
su ritmo: nada se corta), **color, alcance y duración** por pulso, y **una paleta que puede llegar desde un punto**
(el shader mezcla por píxel los colores de antes y los nuevos, con un borde ancho que avanza rápido y frena). La
versión CSS hace lo mismo con dos resplandores que se turnan y una máscara radial de borde difuso.

**Los niveles.**

| Nivel | Qué se ve | Dura |
| --- | --- | --- |
| Susurro | Una luz chiquita (anillo fino, alcance 0.42 del alto) desde donde pasó | 1.3 s |
| Respuesta | La luz se abre y viaja por la pantalla | 1.9 s |
| Momento | La paleta del significado llega desde el origen con su luz, se queda 1.5 s y vuelve en 2.6 s | ~5 s |
| Estado lento | La mancha de abajo a la derecha (y un poco la del centro) toma el color del estado, mezclado en OKLab | lo que dure: entra en 3.2 s, se va en 5 s |

**Qué hace cada momento.**

- *Susurro*: otra pantalla (con su paleta llegando desde el botón que se tocó), agregar un platillo (desde donde la
  gota toca la comanda), quitar, unir y separar mesas, servida, cuenta llevada, atendida, limpia, fuera de servicio y
  de vuelta, alguien entra al turno, tachar una pieza, ticket impreso (desde la ranura), ticket enviado, cada paso
  del cierre, deshacer.
- *Respuesta*: mandar a cocina (desde el botón), abrir mesa, entra una comanda (arriba a la derecha, donde aparece
  su aviso), sale una comanda (luz de éxito, lima), una mesa llama y todo aviso de alerta (luz cálida, humo), algo
  salió mal (luz de brasa, sin rojo plano).
- *Momento*: el cobro (lima, desde la palomita) y el turno cerrado (cielo, desde el disco).
- *Estado lento*: una comanda que pasó la meta de cocina (brasa) y, si no hay ésa, una mesa que llama (humo). Uno
  a la vez; se mira cada 10 s.
- *Nada*: tocar un botón, abrir y cerrar, opciones y pestañas, interruptores, teclas, cantidades, el reparto, el
  tema (ya cambia todo el fondo). Pasan decenas de veces por minuto.

**Las reglas** (en `soltar` de `reaccion.ts`):

1. *De dónde sale:* del elemento que lo causó, del punto que se dio, o de donde cayó el dedo hace menos de 1.5 s. Un
   susurro sin origen calla; lo demás, sin origen, sale del centro un poco abajo.
2. *Una a la vez:* lo que pasa en el mismo toque se junta y sale lo más grande, en la tarea siguiente (como el
   sonido). Tras una respuesta, los susurros callan 650 ms; tras un momento, 1.6 s. Dos del mismo nivel no van a
   menos de 260 ms (susurros) o 450 ms (respuestas).
3. *Nada mientras se escribe una cifra:* 2.2 s tras cada tecla del teclado de cifras, y mientras un campo numérico
   tenga el foco. Un momento sí sale: es el final de esa cifra. Además, `aquietar(ms)` queda para quien lo necesite.
4. *Nada detrás de texto chico:* el centro del pulso no se enciende (un hueco de ~8 % del alto); la luz es un anillo
   que se aleja. Agregar sale del canto de la comanda, no de su lista; la comanda que entra, del rincón de su aviso.
5. *Color con material:* la luz es la misma malla más viva (más croma) y teñida del tono a un 40 %; en claro además
   se aclara (el texto oscuro gana contraste), en oscuro se enciende con tope. Nunca un destello plano.
6. *Sube rápido, se va despacio:* el pulso llega a su máximo en el 18 % de su vida y su frente frena; el color de un
   momento llega en 1.3 s y se va en 2.6 s; lo lento, 3.2 s y 5 s.
7. *El vidrio no cambia de color:* `data-paleta` (acento, bordes, rellenos del cristal) es el de la pantalla.
   `asomar()` ahora sólo cambia el **fondo**; el vidrio lo refracta, nada más.
8. *Calma y reducir movimiento:* sin pulsos ni nada que crezca desde un punto. El color de un momento y los estados
   lentos sí, fundidos despacio (lo que el encargo dejó abierto: «quizá un cambio de paleta muy lento»).

**Lecturas elegidas.**

- *«Asomar» ya no tiñe el vidrio.* Antes, la paleta del método en Cobrar y la del cierre en Corte cambiaban también
  el acento y los bordes de las tarjetas. Con «el vidrio refracta pero no cambia de color», ahora sólo cambia el
  fondo. Lo mismo al pasar por las pantallas del inicio.
- *Otra pantalla es un susurro*, pero su paleta llega desde el botón que se tocó (si el fondo responde y no hay
  calma). Atrás del navegador no tiene origen: se funde en todo el lienzo.
- *El estado lento es un rincón*, no un velo: teñir las cinco manchas de naranja agrisaba las paletas frías.
- *Lo que dura minutos ya está al abrir:* la demo arranca con la mesa 14 llamando y la comanda de la mesa 12
  atrasada. El fondo empieza tibio y se enfría al atenderlas: es la historia que cuenta.
- *Pruebas del panel:* sin las reglas de espaciado (para verlas), pero con la intensidad y la calma.

**Dónde más se aplicó el patrón** (una sola fuente para «pasó algo»):

- Se quitaron las cuatro llamadas sueltas a `avivarFondo` (Orden, Cocina, Cobrar, Corte) y la luz del centro al
  cambiar de pantalla en `fondo.tsx`: todo pasa por `momento()`.
- `<html data-ultima-luz>` dice qué respondió por última vez («cobro·momento», «cobro·color» en calma), como
  `data-ultimo-sonido`: así se revisó en el navegador que cada toque da una sola luz y en el mismo paso que su
  sonido.

**Opciones del panel.** «Color y fondo» se partió: **«Color»** (color por categoría) y **«Fondo»** (intensidad,
saturación, estilo y movimiento de la malla, y debajo, lo nuevo): *El fondo responde* (sí/no), *Cuánto responde*
(Sutil · Normal · Expresiva; Normal de fábrica), *Susurros* (sí/no), *Lo que dura minutos* (sí/no, con lo que pasa
ahora) y *Probar*: Susurro, Respuesta y Momento salen de su botón; Estado lento se queda 12 s o hasta volver a
tocarlo. **Piezas nuevas:** «Fondo que responde» en Componentes, junto a «Fondos»: los cuatro niveles, qué los causa
y un botón para lanzar cada uno sobre el fondo de verdad.

**Revisado en el navegador** (turno completo en WebGL a 1440 claro, en CSS a 1024 claro y en calma a 390 oscuro;
cada nivel cuadro a cuadro en WebGL claro y oscuro y en CSS; el panel a 1440 claro y 390 oscuro): un turno completo da
una luz por toque y ninguna en lo de a cada rato; el vidrio conserva la paleta de su pantalla durante el cobro; en
calma no hay pulsos y el cobro sólo funde su color. En claro la luz de una respuesta subía apenas 8 niveles de brillo
sobre las paletas pastel: se le sumó el aclarado. En CSS el color de un momento crecía con un filo de círculo: ahora
es una máscara de borde difuso. Que diez minutos no cansen se decidió por diseño (nada en los controles, respiros
entre reacciones, susurros bajo el vidrio); verlo diez minutos seguidos queda para el recorrido del bloque 6.

### Bloque 6 · Pase final y un turno completo

**El recorrido.** Un turno entero, de punta a punta y sin atajos: mapa → mesa 4 → «Abrir mesa» → «Tomar orden» →
dos platillos → «Enviar a cocina» → Cocina (tachar una pieza, «Sale») → Cobrar (efectivo exacto) → escena del
cobro → «Imprimir ticket» → Corte (teclear lo contado) → «Cerrar turno» → confirmar → escena del cierre → corte
impreso. Se corrió en escritorio (1440 claro, con ratón), tableta (1024 claro, táctil) y teléfono (390 oscuro,
táctil, con la comanda en su hoja), con el fondo WebGL y el sonido de verdad; en cada paso se anotó qué receta sonó
(`data-ultimo-sonido`) y qué respondió el fondo (`data-ultima-luz`). Los tres tamaños dan lo mismo:

| Paso | Suena | El fondo |
| --- | --- | --- |
| Tocar la mesa | popover | — |
| Abrir mesa | plush | respuesta |
| Tomar orden, Cocina, Cobrar, Corte | glide | susurro (desde el botón) |
| Cada platillo | pebble | susurro (desde la comanda) |
| Enviar a cocina | dispatch | respuesta |
| Tachar / Sale | mark / settle | susurro / respuesta lima |
| Cobrar | felt, felt, halo | momento |
| Imprimir ticket | felt, leaf | susurro |
| Teclear lo contado | nib por tecla | — (quieto al teclear) |
| Cerrar el turno | felt, mark, mark… seal, leaf | dos susurros y el momento del cierre |

Sin errores en consola y sin desborde horizontal en ningún paso. El primer toque del teléfono respondió en las dos
corridas a 390.

**El fondo, largo rato.** Dos minutos quietos en el mapa (oscuro) y en Cocina (claro), una foto cada 6 s: entre
foto y foto el fondo cambia de 0.8 a 1.3 niveles de 255 en el mapa y de 1.0 a 3.8 en Cocina (ahí también cambian
los relojes y entran las comandas). Nunca se queda quieto y nunca salta. En Cocina las cuatro comandas de ejemplo
dan cuatro respuestas, una cada 13 s, y después nada. Diez minutos seguidos no se vieron: con dos minutos a ritmo
parejo y sin picos, lo demás se sostiene por las reglas del bloque 5 (respiros, nada en los controles).

**Auditoría anti-slop** (sobre las 50 capturas del recorrido y el código):

| Prioridad | Clase | Qué | Dónde | Qué se hizo |
| --- | --- | --- | --- | --- |
| P2 | Defecto | El «−» de un monto quedaba solo al final de la línea y «$3,000.00» bajaba a la siguiente | Corte → Efectivo en el cajón, a 390 | El signo va pegado (U+2060) y la celda del importe no se parte; el concepto sí |
| P3 | Defecto | «16 %», «12 min», «14 h» con espacio normal: se pueden partir en una columna angosta | Cobrar, Orden, mapa, Día, gráficas, ticket, panel | Espacio duro (`\u00a0` o `&nbsp;`) en los formateadores y en el texto |

Lo que pasó la prueba de quitarlo y se queda: «Piezas» en la barra (decisión del bloque 1), la palanca «Entran
comandas de ejemplo» (Cocina no se toca y es lo que alimenta la demo en un video), y la barra de confirmación clara
sobre el tema oscuro: es la píldora «Cerrar turno» transformada y conserva su material.

**Pautas web** (las de Vercel, vigentes): sin `transition: all`, sin `outline: none` sin reemplazo, sin `div` con
`onClick`, sin `autoFocus`, sin `user-scalable=no`; `color-scheme` y `theme-color` siguen al tema; dinero y fechas con
`Intl`; `touch-action: manipulation`. En el navegador, ningún botón sin nombre en las ocho pantallas ni en el panel;
lo único «sin etiqueta» son las entradas espejo del kit (`aria-hidden`, `tabindex="-1"`). El `<img>` del logo lleva
alto pero no ancho: los SVG aún no existen y no se sabe su proporción. Al subirlos, se le pone `width`.

**Dónde más se aplicó el patrón** (una cifra no se separa de su signo ni de su unidad): `conSigno` de Corte, el
«+$» de las sugerencias, las celdas de importe de `Renglon` (Cobrar y Corte) y del resumen de la barra de
confirmación, `pct` y `hora` (`data/restaurante.ts`), los porcentajes de Cobrar (propinas rápidas, IVA,
`pctTexto`), Día, Repartir, la leyenda de las gráficas, el mapa de calor por hora, los hexágonos, el ticket, el
panel (porcentajes y transparencia), los minutos de cada mesa (`ui/mesa.tsx`), «llevan N min» en Orden, «hace N
min» en Cobrar y las propinas de Piezas → Controles.

**Opciones del panel.** Ninguna nueva en este bloque.

### Bloque 7 · Plan para el teléfono

Está en [`PLAN-APP.md`](PLAN-APP.md). El camino que propone es la PWA primero, después pruebas en teléfonos reales,
y sólo si ellas lo piden el *wrapper* de iOS o un prototipo nativo de Cobrar y Mesas. Para escribirlo se leyó
`morphiq-pos-apps` en `37ec070`: el contrato del puente, el `LEEME` de Android y las versiones de Electron y
Capacitor. Las versiones de los paquetes nativos se leyeron de npm sin instalarlos. No se tocó el POS.

**Lecturas elegidas.**

- *«QR»* es abrir o unir una mesa escaneando el código pegado en ella. Cobrar con un QR propio no necesita cámara.
- *«NFC»* es leer etiquetas en las mesas. Cobrar con tarjeta por NFC no es una API web: queda anotado como sólo
  nativo, con el procesador de pagos.
- *«Compartir»* es el «Enviar por WhatsApp» del ticket y el PDF del corte.
- *La impresora en el teléfono del mesero* no se plantea: imprime la caja, que ya tiene el `.exe` o el `.apk`. Por
  eso la PWA alcanza para empezar.
- *La háptica* se propone como la cuarta voz de `momento()`, junto al sonido y al fondo, por peso y con su opción en
  el panel. Queda escrita, no hecha: el bloque pedía no cambiar el comportamiento del POS.

### Después de la ronda · La PWA y «Este aparato» (pasos 1 y 2 de `PLAN-APP.md`)

MorphiqPOS ya se instala: en Android con «Instalar app» (en Ajustes rápidos y en el panel) y en el iPhone con los
tres pasos de Compartir → «Agregar a inicio» que enseña el panel. Abre en `/morphiqpos/mesas`, a pantalla completa,
con atajos a Mesas, Cocina, Cobrar y Corte. Sin internet, lo que ya está abierto sigue funcionando y abrirla sin red
muestra «Sin internet» con la marca (§12.4), que vuelve sola al regresar la red. Dentro del `.exe` o del `.apk` no
se registra nada: ahí el modo sin red es de la app.

**Piezas.**

- `assets/manifest.webmanifest` y `assets/iconos/` (32, 180, 192, 512, uno *maskable* y la insignia de 96 de los
  avisos de Android), del paquete de la marca.
- `src/standalone/sw.js`: el service worker, que el build arma como un archivo suelto con la versión del build
  (`__BUILD__`: el commit en Vercel, la hora en local). `src/site/pwa.ts` lo registra, lo quita si aparece el
  puente y lleva la instalación (`useApp()`).
- `src/site/capacidades.ts`: qué sabe hacer el aparato, en un solo lugar.
- `src/sonido/tacto.ts`: la háptica, la cuarta voz de `momento()`.
- `src/site/despierta.ts`: la pantalla encendida (Wake Lock), con dueños: la suelta el último que la pidió.
- `src/site/avisos-fuera.ts`: avisos del sistema cuando el POS no está a la vista.
- `src/site/qr.ts` y `src/ui/lector-qr.tsx`: el QR de mesa y el lector.
- `src/site/compartir.ts`: el ticket como imagen para la hoja de compartir.
- `src/site/puente.ts` y `src/ui/escpos.ts`: imprimir por `window.MorphiqApp`.
- `src/site/panel/aparato.tsx`: la sección «Este aparato» (el paso 2).

**Lecturas elegidas.**

- *El documento no se guarda.* La misma regla de `/pet`: cada pantalla pasa por el servidor para que el candado
  siga decidiendo. Se guardan sólo JS, CSS, fuentes, manifiesto e íconos, y sólo si la respuesta es buena, de aquí y
  no es HTML (así la pantalla del candado nunca toma el lugar de un archivo). Los trozos con hash y las fuentes van
  primero del guardado y sobreviven a una publicación nueva (una pestaña abierta puede pedir un trozo de antes); lo
  demás va primero a la red.
- *Los archivos de la app viven en rutas de dos tramos* (`/morphiqpos/js/…`, `/morphiqpos/assets/…`), que el
  candado no toca: el service worker, el manifiesto y los íconos se bajan sin código, como los de `/pet`. El
  service worker trae `Service-Worker-Allowed: /morphiqpos` y alcanza toda la app.
- *Alcance `/morphiqpos`, sin diagonal final*, para que la portada `/morphiqpos` quede dentro.
- *La primera visita.* La página ya bajó todo antes de que el service worker la cuide: al estar listo, ella le pasa
  la lista de lo que bajó y él lo guarda. Después se precalientan los trozos de todas las pantallas (salvo con
  ahorro de datos), para que sin red se pueda ir a Cocina aunque nunca se haya abierto.
- *Sin `black-translucent`.* La barra de estado del iPhone instalado va del color del tema. El *bug* 316008 de
  WebKit (sin `black-translucent` al instalar, `100vh` sale mal) queda como riesgo de la prueba en el teléfono: el
  POS usa `dvh` y el área segura, no `100vh`.
- *El ícono es el oficial* (Uva), igual que el favicon y la insignia de los avisos (ver «Marca MorphiqPOS»).
- *La cámara sólo se abre en `/morphiqpos`.* `vercel.json` parte la `Permissions-Policy`: `camera=(self)` en el
  POS y `camera=()` en todo lo demás, con una sola regla por ruta (lo prueba `test-api.mjs`).
- *La háptica, por peso y con tres modos* (Sonido → Vibración): «No», «Con el sonido» (vibra sólo si suena; es lo de
  fábrica) y «Siempre». Control 8 ms, acción 16 ms, hito `[12, 60, 24]`; si dos golpes caen juntos gana el más
  pesado y uno ligero no corta uno pesado. Sólo en aparatos táctiles. En el iPhone no hay `vibrate`: se usa el
  truco del interruptor (`<input type="checkbox" switch>`), un toque del motor por pulso. Si el truco no basta, es
  la prueba que decide el *wrapper* (paso 3).
- *La pantalla encendida se elige*: «No», «En Cocina» (lo de fábrica) o «Todo el turno». Se vuelve a pedir al
  regresar a la pestaña y al primer toque (Safari la suelta al bloquear).
- *Los avisos de fuera son locales*, no *push*: sin servidor, avisan sólo mientras el POS siga abierto en otra
  pestaña o en segundo plano. Se encienden en el panel («Avisar en segundo plano»), que pide el permiso en el mismo
  toque. Avisan las comandas que entran a Cocina y el «Llamar al mesero» de una mesa; tocarlos abre esa pantalla (o
  esa mesa). Con los avisos encendidos, la demo de Cocina sigue metiendo comandas aunque la pestaña no se vea; si
  no, se detiene como antes.
- *El QR de mesa.* Se leen `mesa:7`, «Mesa 7», «7» y una dirección del POS con `?mesa=7` (también las viejas de
  `/aura`). La dirección abre la mesa al llegar y se limpia de la barra. El lector usa el del sistema donde lo hay
  (Android) y jsQR donde no (iPhone, escritorio): se eligió jsQR (JS puro, Apache-2.0, 130 KB en su propio trozo,
  que se baja al abrir el lector) en vez de una librería WASM; si en la prueba del teléfono tarda más de 1 s, se
  cambia por `zxing-wasm`. «Escanear» sólo aparece si hay cámara y lector.
- *Compartir el ticket.* «Enviar por WhatsApp» abre la hoja del sistema con el ticket como imagen (PNG del papel,
  hecho antes del toque porque la hoja necesita el gesto en curso), o como texto donde no se comparten archivos. Sin
  hoja (escritorio sin `share`), queda el aviso de ejemplo de antes.
- *Imprimir por el puente* (contrato 1 de `morphiq-pos-apps`). Con `window.MorphiqApp`, el ticket de Cobrar y el
  corte salen por la app, y con el ticket va su copia, que la app guarda para reimprimir sin internet. Van en
  ESC/POS: las letras como texto; el logo y el QR como imagen (§12.5). Del perfil de la impresora se toman:
  - las columnas y los puntos del cabezal;
  - la página de códigos (CP850 si no trae);
  - el tipo de corte (parcial con avance si no trae; sólo avance si no tiene cuchilla);
  - las líneas antes del corte;
  - los bloques y las pausas.

  A una impresora de Windows con controlador va HTML (§12.5). Cada trabajo lleva un id único (`mp-<sesión>-<n>`): reintentar manda el mismo id (la app no imprime dos
  veces lo mismo) y uno nuevo nunca choca con uno de antes de recargar. Si la app no tiene impresora elegida, el
  aviso lo dice («La app no tiene impresora»). Sin puente, la escena de siempre.
- *Las muestras no imprimen de verdad.* El panel → Impresora y el recibo de Componentes usan siempre la impresora
  simulada, también dentro de la app. Una prueba ahí no debe salir en el rollo ni quedar como el último ticket que
  la app reimprime. La impresora de verdad se prueba en «Este aparato», por el mismo camino que los tickets.
- *El cajón se abre al cerrar el turno*, si el corte lleva efectivo y hay puente. Si la app contesta que no pudo
  (sin perfil, desconectada, una de controlador), el resumen dice «el cajón no se abrió» y un aviso dice por qué. El
  cobro con efectivo no lo abre todavía: no estaba pedido y abrir un cajón de verdad en una demo sorprende.
- *El puente sólo existe en el dominio del cliente.* La app inyecta `MorphiqApp` en `pos-don-poncho.vercel.app`, no
  en `morphiqlab.vercel.app`: aquí todo se probó con un puente simulado (mismo contrato, mismos fallos).

**«Este aparato» (paso 2).** Una sección del panel, después de Impresora:

- *La app*: si está instalada, el botón para instalarla o los pasos del iPhone.
- *Pantalla encendida* y *Avisar en segundo plano*, las opciones de arriba.
- *Qué sabe hacer*: una fila por función con lo que hay y su «Probar»: vibrar, compartir, cámara y QR (abre el
  lector), avisos (con permiso), Bluetooth, USB, puerto serie, NFC, fijar orientación, impresora de la app y cajón
  (sólo con puente). Cada prueba dice qué pasó en su fila.
- *Informe*: «Copiar el informe» deja en el portapapeles el aparato, el navegador y cada capacidad, para pegarlo
  en la tabla de pruebas del plan.

**Dónde más se aplicó el patrón.**

- *Abrir el panel en una sección* (`abrirPanel('aparato')`) destapó que `ajustes.tsx` pasaba el evento del clic como
  sección: ahora `onClick={() => abrirPanel()}`.
- *Cada impresión de verdad manda su papel*: Cobrar y el corte pasan `papelesDeTicket` o `trabajoDelCorte`, no sólo
  la escena; así el puente imprime lo mismo que se ve.
- *Ids que no se repiten entre recargas*: `trabajoNuevo` lleva la sesión además del contador.
- *El área segura* (isla, barra de estado, indicador de inicio): instalada no hay barra del navegador que la cubra.
  Se sumó al encabezado, a los lados de la columna, al pie de la entrada, al alto de las hojas en el teléfono y al
  enlace «Saltar al contenido». La barra flotante y los avisos ya la tenían.

**Revisión.** Cuatro agentes que sólo leen revisaron el cambio, cada uno por un lado: el service worker y los
encabezados, la app, la impresión y la interfaz. Otro trató de refutar cada hallazgo leyendo el código, el contrato
y las apps (`morphiq-pos-apps`). Del service worker no salió nada. Los otros 14 hallazgos se confirmaron y se
arreglaron:

- *La app.*
  - La cámara que llegaba después de cerrar el lector se quedaba prendida: ahora se apaga al llegar.
  - Un Esc dentro del lector del panel cerraba también el panel: el panel deja el Esc a la hoja abierta.
  - «Instalar en el iPhone…» con el panel ya abierto no hacía nada: ahora salta a «Este aparato».
  - El toque que apaga la vibración vibraba: el lote se revisa otra vez al soltarse, como en el sonido.
- *La impresión.*
  - El renglón alto en HTML era el doble de ancho y el monto se salía del rollo.
  - La prueba de «Este aparato» mandaba bytes a una impresora de controlador (que sólo acepta HTML).
  - El panel imprimía de verdad dentro de la app y dejaba el ticket de muestra como el último.
  - Un cajón que no abría se daba por abierto.
  - El tipo de corte del perfil no se leía.
- *La interfaz.*
  - En un teléfono en horizontal el visor del lector no cabía y tapaba el texto: ahora también se ajusta a lo alto.
  - La hoja del lector se vaciaba al cerrarse: ahora el lector se queda armado mientras sale y la cámara se apaga al
    instante.
  - En oscuro el visor era una teja clara con las esquinas invisibles: ahora es oscuro en los dos temas, como el
    papel térmico es blanco en los dos.
  - La prueba de NFC no decía cuándo dejaba de leer.
  - «Sin internet» encogía el botón con movimiento reducido.

Dónde más se aplicó cada patrón:

- *El renglón alto se estiraba sólo hacia abajo*, también en la imagen que se comparte (el monto del TOTAL se salía del
  papel). Hoy el total crece parejo, con la letra de la marca: §12.5.
- *Lo que el perfil dice se respeta*: además del corte, la página de códigos (CP437, CP850, CP858, Windows-1252),
  las líneas antes del corte hasta 20 (antes se cortaba en 12) y los bloques y pausas en la prueba de «Este
  aparato».
- *Un recurso que llega tarde se suelta al llegar*: la pantalla encendida ya lo hacía (`despierta.ts`).
- *El Esc de una hoja es de la hoja*: los otros Esc de ventana, el de la tarjeta despegada y el del aviso abierto,
  no tienen hojas encima.
- *Una hoja no se vacía a media salida*: las demás hojas del POS tienen contenido fijo o, como la de Mesas, ya
  conservan lo último.

**Opciones nuevas del panel.** Sonido → «Vibración» (No / Con el sonido / Siempre). Este aparato → «Pantalla
encendida» (No / En Cocina / Todo el turno) y «Avisar en segundo plano». En Ajustes rápidos, «Vibración» (sólo en
táctiles) e «Instalar app».

**Pruebas.** En Chromium (no hay WebKit en este entorno):

- Instalable, con el service worker activo. La primera visita guarda 40 archivos fijos y 4 vivos.
- Sin red, Cocina abre desde Mesas. Al recargar sin red sale «Sin internet» y regresa sola a Cocina cuando vuelve la
  red.
- Con un puente simulado:
  - En Cobrar, a 58 mm, un primer intento «sin papel» muestra «Se acabó el papel», y «Reintentar» imprime con el
    mismo id. La copia guardada es la del cobro (MP-4181). Los bytes empiezan con `1B 40 1C 2E 1B 52 00 1B 74 02` y
    terminan con `1B 64 03 1D 56 42 00`, a 32 columnas.
  - Con un perfil de 80 mm en CP437 y corte «completo», la prueba de «Este aparato» y el corte empiezan con
    `… 1B 74 00` y terminan con `1D 56 00`, en bloques de 512 con pausas de 20 ms, a 48 columnas.
  - Con una impresora de controlador va HTML, y el texto llega a 288 px en un rollo de 302.
  - Con el cajón desconectado, el corte dice «el cajón no se abrió» y avisa por qué.
  - El panel → Impresora no manda nada a la app.
  - No queda ningún service worker.
- La imagen que se comparte desde Cobrar sale con el TOTAL alto y su monto dentro del papel.
- Con una cámara falsa que muestra el QR de la mesa 8, el lector abre la mesa 8 y apaga la cámara.
- El lector cabe con su texto a la vista a 844 × 390, 375 × 548, 390 × 844 y 1440 × 900. En oscuro, el visor es
  oscuro con las esquinas visibles. Al cerrar, la hoja sale entera.
- Elegir «No» en Vibración ya no vibra. «Siempre» da la prueba de 16 ms.
- Con el panel abierto, «Instalar en el iPhone…» lleva a «Este aparato» con el foco en su título. Un Esc en el
  lector cierra sólo el lector.
- `?mesa=8` abre la mesa y se limpia de la barra.
- Avisos: con la pestaña oculta, «Entra comanda · Mesa 15» llega con su insignia.
- iPhone simulado (agente de usuario y `switch`): tocar «Salón» da un toque del interruptor, el foco no se mueve y
  no deja nada en el documento.
- El Wake Lock no se puede probar sin pantalla (Chromium lo niega): queda para el teléfono.
- Las ocho pantallas a 1440, 1024 y 390, en claro y oscuro, normal y calma, sin desbordes ni errores.

## 11. Ronda 5

De «demo pulido» a «el POS completo». El avance por bloque está en `RONDA-5.md`; los hallazgos y su
prioridad, en `AUDITORIA-UX.md`. Aquí van las decisiones de diseño, dónde más se aplicó cada patrón
y las opciones nuevas del panel.

### 11.1 Bloque 1 · Investigación: @rondesignlab, lo reciente

**Cómo se revisó.** Instagram no se deja leer sin sesión y las páginas de cada shot de Dribbble
responden vacías a un cliente sin navegador; sí se leen las cinco primeras páginas del perfil
(`dribbble.com/rondesignlab`, los 120 shots más recientes al 18 de diciembre de 2026) y el archivo
original de cada uno en su CDN. De ahí elegí 14 por lo que el encargo pedía: navegación de escritorio, tableros,
estados de un pedido en camino y pantallas de entrada. Vistos a 1200 × 900.

**Lo primero que hay que decir**: en esos 120 shots de Ron Design Lab **casi no hay barras laterales
clásicas y no encontré ninguna pantalla de PIN**. Su navegación de escritorio es una fila de píldoras arriba con la
parada activa como cápsula llena, y la única columna lateral que aparece (CreditTB) no es una lista
de enlaces sino un tablero de fichas. Eso cambia cómo se traduce: nuestra barra lateral no puede ser
«un menú de administración a la izquierda»; tiene que ser la misma cápsula de vidrio, girada.

| # | Shot | Qué se toma | Cómo se traduce (sin copiar) |
|---|------|-------------|------------------------------|
| 1 | [CreditTB — Credit Score Management Dashboard](https://dribbble.com/shots/27862421-CreditTB-Credit-Score-Management-Dashboard) | **Layout**: la única barra lateral del lote. No es una lista: arriba, cuatro fichas cuadradas (la activa, oscura); luego filas; luego una mini tarjeta **con una cifra viva**; abajo, una píldora de herramientas. Todo flota sobre el gradiente | Nuestra barra lateral lleva arriba el logo, en medio las paradas agrupadas con el indicador líquido, y abajo una píldora con la persona y los ajustes. Los pendientes (comandas nuevas, mesas que llaman) son **cifras dentro de la fila**, no puntos |
| 2 | [Vexto — Traffic Management Platform Dashboard](https://dribbble.com/shots/27951342-Vexto-Traffic-Management-Platform-Dashboard) | **Material y jerarquía**: paneles de vidrio ahumado suspendidos sobre una imagen viva a sangre; la parada activa es una cápsula llena («Incidents»); el detalle entra como panel a la derecha sin tapar el mapa | La barra lateral es vidrio del kit sobre el gradiente, nunca una columna opaca: el fondo sigue pasando por detrás. La parada activa, cápsula de tinta |
| 3 | [Vexto — Incident Response Desktop App](https://dribbble.com/shots/27619812-Vexto-Incident-Response-Desktop-App) | **Jerarquía**: «24 Bus · 100 Taxi · 12 Trains» como fichas con la cifra primero; «Online 12 / Offline 4» con un ícono de estado y la cifra grande, sin píldoras de color | Los pendientes de la navegación y los estados de cocina se dicen con cifra y palabra en su tono (familia `Estado`), no con insignias |
| 4 | [Velto — Collaborative Revenue Desktop App](https://dribbble.com/shots/27808845-Velto-Collaborative-Revenue-Desktop-App) | **Layout**: una barra flotante partida en grupos (herramientas · una píldora verde con la acción y su confirmación · zoom). Las personas llevan su nombre en una etiqueta pegada a lo que hacen | La navegación se **agrupa** (servicio · caja · administración) con aire entre grupos, no con rayas. La persona que entró es una ficha con nombre y rol, pegada a la navegación |
| 5 | [Credit Karma — Credit Monitoring Desktop](https://dribbble.com/shots/27597487-Credit-Karma-Credit-Monitoring-Desktop) | **Material**: el gradiente nace del centro y atraviesa la composición; a un lado la cifra grande sola (832), al otro las fichas. Arriba a la derecha, la persona: retrato, nombre y **rol** | El saludo al entrar: la cifra o la frase del rol sola sobre el gradiente antes de que se arme la retícula. La ficha de la persona, con su rol debajo del nombre |
| 6 | [Dynamic 365 — Business Management Desktop App](https://dribbble.com/shots/27895876-Dynamic-365-Business-Management-Desktop-App) | **Jerarquía**: las tarjetas «Insights» son **una frase con la cifra dentro** («Since yesterday your sales have increased by $2,756.50») sobre un gradiente propio; debajo, filtros como fichas con «+» | La dueña aterriza en una frase («Vas 12.4 % arriba de ayer»), no en ocho tarjetas iguales (hallazgo D4). Los vacíos y la ayuda hablan en frases, no en títulos |
| 7 | [Dynamic365 — Financial Management Desktop](https://dribbble.com/shots/27771710-Dynamic365-Financial-Management-Desktop) | **Material**: la tarjeta «Alerts» es más oscura y densa que «Insights»: la urgencia se dice con el **peso del material**, no con rojo | «Lista para servir» y el PIN equivocado se dicen con material y movimiento. Confirma la regla de la casa: material antes que color |
| 8 | [Fishbowl CRM — Inventory Management Mobile App](https://dribbble.com/shots/27910942-Fishbowl-CRM-Inventory-Management-Mobile-App) | **Movimiento**: «Transfer» dibujado como un **origen (círculo) → flecha punteada → destino (píldora)**, con anillos punteados alrededor de lo que está en tránsito | El motivo de «Enviar a cocina»: la comanda sale de su sitio, viaja por un trazo punteado y la recibe la campana de vidrio. Lo punteado significa «en camino» en todo el POS (ya lo era en la mesa reservada) |
| 9 | [Fishbowl CRM — Inventory Management Desktop App](https://dribbble.com/shots/27883311-Fishbowl-CRM-Inventory-Management-Desktop-App) | **Movimiento**: nodos unidos por una línea con un marcador que avanza; órbitas punteadas que se cierran al llegar | La ida y vuelta de una comanda es **una línea con cuatro paradas** y un marcador que avanza (enviando · llegó · la vieron · lista) |
| 10 | [Helvio Logistics — Delivery Route Tracking](https://dribbble.com/shots/27732143-Helvio-Logistics-Delivery-Route-Tracking-Mobile-App-UI) | **Estados de un pedido**: la ruta es una línea verde con un nodo; abajo, una hoja con «34 m 32 s · 8 stops on the route»: el tiempo primero, el detalle después | En la comanda, el estado de la ronda lleva el tiempo primero («en cocina hace 4 min») y la línea debajo. En el mapa, la mesa lleva el mismo marcador |
| 11 | [Salesforce Opportunities — Deals in progress Dashboard](https://dribbble.com/shots/27715556-Salesforce-Opportunities-Deals-in-progress-Dashboard-UI) | **Jerarquía**: la lista de etapas, con **una sola fila activa** marcada por una píldora de tinta; las demás, en gris. Debajo, una retícula de gradientes de tamaños distintos | Los pasos de una acción (abrir caja, cancelar con autorización) muestran todos los pasos y uno solo activo. Las retículas nuevas (reportes) no son tarjetas iguales |
| 12 | [Orion — Job Search Desktop UI](https://dribbble.com/shots/27771667-Orion-Job-Search-Desktop-UI) | **Entrada**: una pregunta en tipografía grande y ligera sobre una tarjeta de gradiente («What position are you looking for?»), con un solo control debajo. Los botones redondos de vidrio con flecha | La pantalla del PIN **pregunta** («¿Quién entra?») en la misma voz ligera, con un solo control: el teclado. Sin formulario, sin casillas |
| 13 | [Kvant AI — Video Generation Dashboard](https://dribbble.com/shots/27759263-Kvant-AI-Video-Generation-Dashboard-UI) | **Vacíos que enseñan**: lo que falta se dibuja como la **silueta punteada de lo que irá ahí**, con su acción escrita dentro («Click to add music») | Los vacíos del POS (sin comandas, sin reservas, caja sin abrir) son la silueta punteada de la pieza, con la acción dentro |
| 14 | [Movara CRM — Migration SaaS Dashboard](https://dribbble.com/shots/27843390-Movara-CRM-Migration-SaaS-Dashboard) | **Material**: las fichas se distinguen por su relleno de gradiente (verde, rosa) y por la profundidad de campo, no por etiquetas | Una comanda «lista» cambia de material (se llena de luz), no recibe una etiqueta verde |

**Qué no se toma**: los fondos fotográficos (Vexto, GymSync), el desenfoque de cámara de los
mockups (es de la foto, no de la interfaz) y la tipografía en versalitas de CreditTB.

**Lo que cambió de plan por esta investigación**

- La barra lateral se diseña como **la cápsula girada** (vidrio suspendido, indicador líquido,
  grupos con aire) y no como un menú de administración. La versión plegada a íconos es la cápsula de
  siempre en vertical.
- El envío a cocina usa **trazo punteado + receptor de vidrio** (8 y 9) en vez de una comanda de
  papel que se dobla: el papel ya es de la impresora.
- La entrada **pregunta** (12) y saluda con el rol (5) en vez de mostrar un formulario.

### 11.2 Bloque 2 · Entrada con PIN, roles y revelación

**Qué hay.** `/morphiqpos` abre en una pantalla que pregunta «¿Quién entra?». Cuatro dígitos identifican
a la persona (no se elige primero «quién soy»: en piso son cuatro toques y ya). Cada quien llega a su
pantalla: Maydana, dueña, `1111` → Día · Miguel, cajero, `2222` → Cobrar · Itzel, mesera, `3333` → Mesas ·
Tomás, cocinero, `4444` → Cocina. Las fichas de abajo dicen los PIN de prueba y, al tocarlas, lo teclean
solas (se ve el mismo recorrido que a mano).

**No es seguridad.** `middleware.js` no cambió: sigue siendo el candado del laboratorio. El PIN vive en
el cliente, a la vista, y sólo decide qué persona y qué pantallas se muestran. La persona activa se
guarda en `sessionStorage`: una pestaña es un turno abierto; al cerrar la app se vuelve a pedir.

**Decisiones**

- **El teclado es el de Cobrar** (`ui/entradas.tsx`, `Teclado`), con tres props nuevas: `entero` (sin
  punto decimal), `callado` (el sonido lo pone la entrada, con un tono que sube en cada dígito: 0, 2, 4
  y 7 semitonos) y `alPulsar`. No hay un segundo teclado en el producto.
- **Cada dígito responde tres veces**: la cifra se deja ver un instante en su cuenta y se vuelve punto,
  suena la tecla y el gradiente asoma un poco más desde el teclado (3 % por dígito). El teclado físico
  también escribe.
- **PIN equivocado, sin texto rojo**: las cuentas tiemblan (440 ms), se vacían de derecha a izquierda,
  el fondo responde en tono de alerta desde el teclado y la línea de ayuda cambia de frase («Ese PIN no
  abre ningún turno. Prueba otra vez»; al segundo fallo, «Ese tampoco. Abajo están los de prueba»). El
  lector de pantalla lo oye por una región `status`.
- **La revelación es una sola animación de cerca de 1.6 s** (190 ms de suelta + 1.42 s; `PUERTA` en `tokens.ts`. Es el único lugar del POS
  donde algo pasa del segundo, porque se ve una vez por turno). En el cuadro del cuarto dígito salen el
  sonido, la vibración y la luz. Las cuatro cuentas se funden en una gota y la pregunta se vuelve
  saludo («Hola, Itzel · Mesera · Tu salón te espera»). El POS se monta debajo, sin verse, a los 190 ms
  (cuando el saludo ya se formó: si montar traba al aparato, traba sobre un cuadro terminado). Luego el
  gradiente se abre desde el centro del teclado y, con él, llega la paleta de la pantalla de destino.
  Nada desaparece: el **logo** vuela a la cabecera (§12.3), el **saludo** se encoge hasta ser la ficha de la
  persona, la **placa del teclado** suelta una hoja de vidrio que crece hasta ser la tarjeta mayor de la
  pantalla (el plano de mesas, la venta del día, la comanda) y la **gota** viaja a ser la marca de la
  parada activa en la navegación. Las tarjetas del destino entran escalonadas mientras tanto.
- **Los relevos son en el mismo cuadro**: las piezas de verdad (`data-puerta-pieza` en logo, ficha y
  marca) están en `opacity: 0` hasta que la que viene volando aterriza; ahí se cambia una por otra. Sin
  eso se veían dobles.
- **Salir es la misma familia al revés** (720 ms): el POS se funde y se desenfoca, la marca sube a ser
  gota, la hoja se encoge a la placa, la ficha se vuelve «Hasta luego, Maydana», el gradiente se cierra
  sobre el teclado y vuelve la paleta de la puerta. Después de salir, quien entra llega a **su**
  pantalla, no a la que dejó el anterior.
- **Calma y `prefers-reduced-motion`**: un fundido de 320 ms; nada vuela.
- **Con el fondo en CSS** (sin WebGL) el velo es una capa de papel con un agujero radial que crece
  (`.a-fondo-velo`, `@property --a-velo-r`).
- **Guardia de roles**: `puede(rol, ruta)` en `routes.ts`. La navegación filtra; una URL ajena o el
  botón «atrás» hacia una pantalla ajena llevan a la casa del rol (`CASA`).

**El velo del sombreador.** El domo de la ronda 4 (`revelar`, `uRev`) era una sola cosa: subir de 0 a 1
al abrir la app. Ahora es `velo(hasta, ms, { modo, x, y })`: se puede dejar a medias (el reposo de la
puerta es 0.2), subir de a poco con cada dígito, abrir del todo o cerrarse, desde un punto. Tres
uniformes nuevos (`uRevM` modo, `uRevL` canto, `uRevO` origen). Los movimientos grandes usan una curva
de vaivén cargada al arranque; los pasos chicos (un dígito), salida rápida.

- **Iris** (de fábrica): un círculo con el frente ondulado que nace del teclado.
- **Domo**: la cúpula que sube desde abajo, la de siempre.
- **Cortina**: una diagonal que barre de una esquina a la otra.
- En las tres, el **canto del frente lleva una línea de luz** (gaussiana) y la franja recién
  descubierta sale sobresaturada un instante y se asienta: el color «se enciende» al llegar.

**Referencias de revelación y qué se tomó.** De @rondesignlab (vistos en el bloque 1): la pregunta sola
en tipografía ligera con un único control (Orion) y el gradiente que nace del centro con la frase del
rol sobre él (Credit Karma). Las demás las cito de memoria, de productos públicos, sin haberlas vuelto
a abrir en esta ronda: del brillo de borde de Siri y Apple Intelligence, que la luz vive en el **canto**
de lo que avanza y no en un destello suelto; de la pantalla «hello» de Apple, que el saludo es
tipografía sola sobre el color antes de que exista la interfaz; del morph de ícono a ventana de iOS y de
la Dynamic Island, que el objeto que tocaste **es** el que se vuelve lo siguiente (por eso el teclado se
vuelve tarjeta y la gota se vuelve marca); de las mallas de Stripe, que el gradiente se descubre con una
máscara que avanza y no con un fundido parejo. No se tomó ningún destello de lente, ni partículas, ni
rebotes: la entrada es elegante porque es una sola curva.

**Dónde más se aplicó el patrón (la persona que entró)**

- Mesas → abrir mesa: «Quién atiende» ya viene con quien entró. A la mesera no se le pregunta (son sus
  mesas); caja y la dueña pueden asignarla a otro.
- Corte: lo cierra quien entró. El papel dice «Entrega {persona}»; si no es la cajera del turno, la
  cabecera añade «cierra {persona}».
- Cabecera: la ficha de la persona (iniciales, nombre y puesto; en el teléfono sólo iniciales) con su
  menú «Salir o cambiar de persona». El logo lleva a la casa del rol.
- Navegación: sólo las paradas del rol (cocina ve Cocina; la mesera, Mesas, Orden y Cobrar).
- Sonido y fondo: cuatro momentos nuevos en el grupo «Entrada y salida» (`pin`, `pinMal`, `entrar`,
  `salir`), con su receta, su vibración y su respuesta del fondo; `entrar`, `salir` y `pinMal` se oyen y
  se ven aunque se venga tecleando.

**Opciones nuevas en el panel**

- **Entrada → Revelación**: Iris · Domo · Cortina.
- **Entrada → Repetir la entrada**: sale y teclea solo el PIN de quien está dentro, sin recargar (para
  grabar la entrada o comparar variantes). Vuelve a la misma pantalla.
- **Sonido**: los cuatro momentos de «Entrada y salida» se pueden cambiar de receta como los demás.

**Lo que no se hizo aquí y dónde queda**: la ficha de la persona y los grupos por rol dentro de la
barra lateral (bloque 3); autorización de gerencia con el PIN de la dueña para cancelar o descontar
(`autoriza(pin)` ya existe en `data/personal.ts`; se usa en el bloque 5).

### 11.3 Bloque 3 · Barra lateral: la misma navegación, dos formas

**Qué hay.** La navegación es una sola (`site/navegacion.tsx`) y tiene dos formas del mismo vidrio: la
cápsula que flota abajo y la barra de lado, que es la cápsula girada. De fábrica va de lado en el
escritorio y en la tableta acostada (desde 1024 px de ancho y con la pantalla apaisada) y abajo en el
teléfono y en la tableta de pie. Quién decide la forma: `site/nav.ts` (dos `matchMedia` y dos
preferencias). Con la barra de lado la cabecera desaparece: la pantalla gana 110 px de alto y todo el
ancho que queda.

**Qué lleva la barra de lado**

- Arriba: el logo (lleva a la casa del rol), la sucursal y el botón que la pliega o la abre.
- En medio: las paradas por grupo (Servicio · Caja · Administración · Morphiq), separadas con aire y un
  rótulo, sin rayas. Cada quien ve sólo las suyas (`puede(rol, ruta)`); un grupo vacío no se pinta.
- Al pie, en un pozo del mismo vidrio: quién entró (iniciales, nombre y puesto) con su salida, el tema y
  el engrane (ajustes rápidos y de ahí el panel). Sus menús salen hacia la derecha.
- Plegada (72 px) deja sólo íconos; abierta (248 px), nombres. Se pliega sola en la tableta y para quien
  sólo tiene una pantalla (cocina: la barra es un riel y las comandas ganan una columna); el botón la
  deja fija como se ponga y se recuerda (`lateral` en las preferencias).
- La marca de la parada elegida es la misma lente líquida del kit, con `orientation="vertical"`: viaja
  de una parada a otra a lo alto. Sin lente (calma, ahorro, sin WebGL2) es la píldora de tinta, que
  ahora mide ancho y alto.

**Lo pendiente se dice con una cifra, no con un punto.** Dentro de la parada, en un pozo hundido del
mismo material: mesas que llaman (en el tono de alerta) y comandas en curso en Cocina. Cuando cambia,
la cifra nueva entra desde abajo saliendo de un desenfoque. Plegada o en la cápsula, la cifra se monta
en la esquina del ícono como una tablilla del mismo cristal. El lector de pantalla lo oye en el nombre
de la parada («Cocina, 6 comandas en curso»). En el bloque 4 la cuenta de Cocina pasa a ser «comandas
nuevas, sin ver».

**De una forma a la otra, sin corte.** Es la primera transición de vista del proyecto
(`document.startViewTransition` con `flushSync`, en `nav.ts`; las reglas, al final de
`styles/partes/nav.css`). Mientras dura, `<html>` lleva `data-nav-cambia` y cada pieza tiene nombre:

- El vidrio cambia de forma (su caja lleva el radio; adentro se ve vidrio liso, sin esquinas estiradas).
- Cada parada viaja de su sitio viejo al nuevo, a su tamaño, anclada arriba a la izquierda; la marca
  viaja con la suya. El logo y la sucursal viajan entre la barra y la cabecera.
- La pantalla se desliza a su ancho nuevo. Lo que se reacomoda adentro (tarjetas más anchas) dejaría
  doble imagen: las dos vistas se relevan a la vez pasando por un desenfoque corto (4 px, 320 ms).
- Dos clases de cambio, porque no piden lo mismo. `pliega` (nombres ↔ íconos): persona, tema y engrane
  viajan, es un paso corto dentro de la barra. `forma` (abajo ↔ de lado): esas tres cruzarían toda la
  pantalla por encima del contenido, así que se funden en su sitio con su pozo.
- El panel abierto lleva nombre propio para quedar encima de la pantalla que viaja.
- 520 ms con la curva de vaivén. En «calma», con movimiento reducido o sin la API, el cambio se aplica
  al momento. Si el navegador salta la transición (la ventana cambió de tamaño a medio camino, que es
  lo que pasa al girar la tableta), el cambio ya quedó aplicado y no hay error.

**Lo que dependía de la barra de abajo y se revisó**

- La entrada con PIN y la salida: logo, saludo y gota aterrizan en la cabeza, el pie y la parada de la
  barra de lado (las piezas `data-puerta-pieza` viven ahora en `navegacion.tsx` y `herramientas.tsx`).
- Tomar orden: la comanda fija baja hasta el margen de la pantalla (antes reservaba el alto de la
  cápsula). A 1024 px la carta queda en dos columnas cómodas y la comanda entera a la vista.
- Corte: el teclado del conteo ya no queda bajo la cápsula.
- Avisos: la pila se centra en lo que queda de la pantalla, no en la ventana.
- Tarjeta despegada: la barra de lado también se hace a un lado.
- El panel y el medidor de costo salieron de la cabecera al marco (el engrane cambia de sitio).
- En el documento la navegación va antes que la pantalla: con el teclado se recorre primero.

**Un tropiezo con el kit, resuelto sin tocarlo.** Los botones de menú del kit (persona, engrane) salían
oscuros dentro del pie. El vidrio del kit lee el color de la superficie que lo contiene para saber si
es clara u oscura (`surfaceColorOf` del padre), y el pozo era un negro casi transparente. El pozo pasó
a un pseudo-elemento (`.a-nav-pie::before`): se ve igual y el kit lee la superficie de la página.
Vale para cualquier vidrio del kit sobre un «hundido»: el hundido no puede ser el fondo de un ancestro.

**Referencias y qué se tomó**

- Apple, guías de interfaz (leídas en esta ronda: «Sidebars» y «Tab bars»). La barra «puede flotar
  sobre el contenido en la capa de Liquid Glass» y el contenido rico debe extenderse debajo de ella: el
  gradiente llega hasta la orilla y la barra flota con margen. No más de dos niveles y un rótulo corto
  por grupo. «Evita esconderla por defecto»: nunca se esconde, sólo se pliega a íconos. En iPad la
  barra de pestañas se convierte en barra lateral con un botón: aquí las dos son la misma pieza y el
  cambio se ve. Las insignias, «sólo para lo crítico»: dos cuentas, nada más. Me aparto en un punto:
  Apple pide no dejar acciones críticas al pie (en Mac la ventana puede quedar cortada); un POS corre a
  pantalla completa, y la persona con su salida al pie es lo que se espera de una barra de producto.
- Linear (su registro de cambios, leído en resumen de búsqueda; no abrí la app): la barra se pliega
  entera y recuerda lo plegado entre sesiones; las cuentas pueden ir como cifra o como punto. Aquí,
  siempre cifra.
- @rondesignlab: hoy sus páginas de shot respondieron vacías (sólo se leyeron títulos del perfil:
  Vexto, CreditTB, Credit Karma CRM, Eilo, Movara). Lo que tomo es de lo visto en el bloque 1 (§11.1):
  barra angosta de vidrio suspendida sobre el gradiente, con la parada elegida como píldora sólida.
- Arc y Things: de memoria, sin abrirlos en esta ronda. De Arc, que la barra lleva identidad y
  herramientas además de destinos; de Things, grupos separados con aire y sin rayas.

**Dónde más se aplicó**

- Íconos: «Día» y la vitrina compartían los cuatro cuadros. «Día» lleva un histograma y la vitrina,
  figuras. La parada «Piezas» ahora dice «Vitrina» (se confundía con las «18 piezas» de la comanda) y
  la pantalla «Dashboard del día» se titula «El día».
- La cápsula de abajo es el mismo componente: ganó los grupos (invisibles ahí), las cifras de lo
  pendiente y el orden del turno. `site/barra.tsx` quedó sólo con la cápsula suelta de la vitrina.
- `site/herramientas.tsx`: persona, tema y engrane son las mismas piezas en la cabecera y en el pie.

**Opciones nuevas en el panel** (sección «Navegación»)

- **Dónde va**: Automática · Abajo · Lateral.
- **Barra lateral**: Automática · Con nombres · Sólo íconos.

**Comprobado.** 1440, 1280, 1024 (apaisado), 820 (de pie) y 390 px; claro y oscuro; normal y calma;
las cuatro personas. El plegado y el cambio de forma, cuadro por cuadro a un quinto de velocidad. La
lente en vertical. Forzada de lado en el teléfono (queda el riel de íconos, sin desbordes) y forzada
abajo en el escritorio. `npm run build`, `npm run typecheck` y `npm test` pasan.

**Lo que no se vio.** Todo fue en Chromium sin cabeza: no probé la transición de vista en Safari ni en
una tableta de verdad girándola. Donde el navegador no tenga la API el cambio es inmediato (el mismo
camino que en calma).


### 11.4 Bloque 4 · Enviar a cocina con ida y vuelta

**Qué hay.** «Enviar a cocina» ya no termina cuando acaba su animación: la comanda sale, llega, alguien
la toma, se cocina y queda lista para servir, y cada paso se ve donde está el mesero. Si no llega, lo
dice y se reintenta la misma comanda. Y es un patrón: todo lo que depende de otro lado (cocina,
terminal de tarjeta, impresora, un recibo por correo, el resumen del corte, la red del aparato) habla
con la misma familia de cinco estados.

**La familia** (`site/idavuelta.ts`)

```
quieta ─mandar→ enviando ─llegó→ recibido ─lo tomaron→ encurso ─terminó→ listo
                    └──────────── falló ───────────┴→ fallo ─reintentar→ enviando (el mismo trabajo)
```

- La pantalla nunca da algo por hecho porque terminó una animación: espera la respuesta.
- «Reintentar» manda **el mismo trabajo con su mismo id**. Quien lo recibe lo reconoce: una comanda no
  se duplica y un cobro no se cobra dos veces. Se dice con esas palabras en cada reintento.
- Tiempos comunes: la ida tarda 1.2 s; sin respuesta, se rinde a los 3.2 s; sin red, falla a los 0.4 s.
- `useIdaVuelta(otroLado)` lleva un trabajo dentro de un componente (terminal, recibo, resumen). La
  comanda vive en la sesión (`site/sesion.ts`) porque se ve desde tres pantallas; su fase sale de
  `faseDeComanda` (`data/cocina.ts`).

**Cómo se dibuja** (`ui/idavuelta.tsx`, `styles/partes/idavuelta.css`). Todo es vidrio; nada de
caricatura.

- **El recorrido**: quien manda (un punto) ┄ trazo punteado ┄ receptor de vidrio (el gorro de cocina)
  ━ canal ━ final (la campana del pase). Al enviar, una cuenta de vidrio viaja por el trazo; al llegar,
  el trazo se cierra y la órbita punteada del receptor se vuelve anillo. El canal se llena con lo que
  cocina va terminando; al completarse, el pase se enciende en verde con una onda, una vez.
- La cuenta que viaja nace del botón: la gota líquida de la comanda (`ui/gota.tsx`) la lleva hasta el
  origen del recorrido y de ahí sale. Con la gota apagada sale directo del origen.
- **El sello**: lo mismo en una cuenta de vidrio, donde no cabe el recorrido (una mesa del mapa, la
  píldora de la comanda en el teléfono). Anillo punteado: va en camino. Arco: lo que ya está hecho.
  Campana en verde: lista. Ámbar con su signo: no llegó.
- **La línea de estado** (`EstadoVuelta`): lo dice con palabras de restaurante y, si no llegó, trae
  «Reintentar». Va dentro de un `role="status"`: cada cambio se lee una vez, entero.
- En «calma» y con `prefers-reduced-motion` nada viaja ni late: los estados se relevan con un fundido.

**En Tomar orden.** La comanda va por rondas: cada envío es una ronda con su recorrido y sus líneas
debajo (`routes/orden.tsx`, `ui/vuelta-cocina.tsx`).

- El botón se transforma: «Enviar a cocina · $260» → «Enviando a cocina…» → «Llegó a cocina ✓» (un
  momento) → vuelve a su reposo. Si no llegó: «Reintentar envío». No hay aviso de plantilla cuando sale
  bien: ya lo dijeron el botón y el recorrido.
- Lo que dice la ronda: «Enviando a cocina… · 2 piezas» → «Llegó a cocina · aún no la empiezan» → «En
  preparación · 2 de 4 listas · 6 min» → «Lista para servir · salió de cocina hace un momento», con su
  botón «Servida». Servir es de la ronda lista: no se puede marcar servido lo que no ha salido.
- Los fallos dicen lo que se sabe: «Cocina no contesta · no se sabe si llegó. Reintentar no la duplica»
  y «Sin conexión: no salió · se manda sola cuando vuelva la red». Si la respuesta se había perdido, al
  reintentar dice «Ya estaba en cocina · llegó desde el primer envío: no se duplicó».
- En el teléfono, la píldora de la comanda lleva el sello y lo dice en corto («En preparación», «No
  llegó a cocina»).
- La lista sólo se mueve sola para enseñar una ronda propia que falló.

**En Cocina** (`routes/cocina.tsx`). Una comanda que entra es «Nueva · sin empezar», con «Empezar»;
tachar piezas llena el canal del mesero; «Sale» la pone en el pase. Lo que se toca aquí mueve el estado
del mesero al momento, porque es la misma comanda de la sesión. El interruptor de demo que estaba en la
cabecera se fue al panel.

**En Mesas** (`ui/mesa.tsx`, `routes/mesas.tsx`). Cada mesa con algo en cocina lleva su sello en la
orilla; lista, su dato dice «lista» en verde; si no llegó, «no llegó» en ámbar. El detalle de la mesa
tiene «En cocina» con el recorrido de cada ronda pendiente y «Servida»; en el menú de más acciones
queda «Marcar como servida» para corregir a mano. El resumen del salón lista «Mesa 10 lista para
servir» y «Mesa 5: la comanda no llegó a cocina».

**En la navegación** (`site/navegacion.tsx`). La cifra de Cocina ya cuenta sólo las **comandas nuevas,
sin empezar**. La de Mesas suma, para quien entró, las mesas que llaman, sus comandas listas para
servir y las que no llegaron.

**Si estoy en otra pantalla** (`site/cocina-avisa.ts`). «Lista para servir» es un momento: suena (la
lámpara del pase), vibra y el fondo responde en cálido desde donde está el pase. Si el recorrido no
está a la vista sale un aviso «Mesa 10 · lista para servir · 4 piezas en el pase» con «Ver» (si la
comanda está abierta ahí) o «Ver mesa» (abre su detalle); con la app cerrada, el aviso del sistema
(«Este aparato»). Una comanda propia que no llegó también avisa, con «Reintentar».

**El otro lado, simulado** (`site/cocina-simulada.ts`). No hay servidor: esto hace de red, de cocina
y del resto del salón con las mismas acciones que usaría una respuesta de verdad.

- La cocina trabaja sola mientras nadie la opera desde el aparato (fuera de la pantalla de Cocina y sin
  un cocinero dentro): toma la comanda, saca sus piezas una por una y la pone en el pase.
- Dos ritmos. Demostración: la ve a los 4.5 s, una pieza cada 5.5 s, sale 2.6 s después; un pedido
  completo se ve en unos veinte segundos. Real: 20 s, dos minutos y medio por pieza, 30 s.
- Los demás meseros sirven lo suyo cuando sale y, con Cocina abierta, mandan comandas nuevas.

**Sin conexión** (`ui/sin-red.tsx`). Un aviso fijo arriba, del mismo vidrio: «Sin conexión · 1 comanda
en cola». Las comandas esperan y salen solas al volver («De vuelta en línea · mandando 1 comanda», con
el filo en verde, y se va). Sólo las comandas hacen cola: un cobro, un recibo o el resumen del corte
dicen que no salieron y dejan reintentar, porque mandarlos sin que nadie mire sería peor.

**Dónde más se aplicó el patrón**

- **Terminal de tarjeta** (`site/terminal.ts`, `routes/cobrar.tsx`): antes esperaba 1.5 s fijos y
  siempre salía bien. Ahora: «Mandando a la terminal… $3,840.10» → «Acerca la tarjeta · Terminal 2
  tiene el monto» → «Autorizando con el banco… · no retires la tarjeta» → «Pago aprobado» y la escena
  cierra. Rechazo («el banco no la autorizó y no se cobró nada»), terminal que no contesta y sin
  conexión devuelven la pantalla con el botón «Reintentar cobro»: es el mismo cobro. La tarjeta de la
  escena acompaña (sostenida mientras va, ondas mientras el banco autoriza). En calma, la misma línea
  de estado sin escena.
- **Recibo por correo y ticket por WhatsApp** (`ui/boton-envio.tsx`): un botón que manda y espera.
  Girando → «Enviado ✓» un momento → reposo; si no salió, «Reintentar envío» y un aviso que dice por
  qué (se quita solo al reintentar).
- **Resumen del corte al dueño** (`routes/corte.tsx`): «Enviando el resumen al dueño…» → «Resumen
  enviado al dueño», o «El resumen no le llegó al dueño: sin conexión» con «Reintentar». El turno queda
  cerrado de todos modos.
- **Impresora** (`ui/impresion.tsx`): ya tenía ida y vuelta desde la ronda 4; su pie usa ahora la misma
  línea de estado.
- **Mapa, navegación y resumen del salón**: el sello y las cifras, arriba.
- **Avisos de muestra de la vitrina**: ya no enseñan «Comanda enviada a cocina»; enseñan los de verdad.

**Momentos nuevos** (`momentos.ts`, `sonido/mapa.ts`, `fondo/reaccion.ts`): `llego` (un susurro: pasa en
cada envío), `listaServir` (la lámpara del pase, respuesta cálida del fondo) y `empezar` (cocina toma
una comanda). Usan recetas de Sound Lab; el bloque 6 les pone los sonidos nuevos.

**Opciones nuevas en el panel** (sección «Cocina, terminal y red»)

- **Qué contesta cocina**: Recibe · No contesta · Recibe, pero no avisa. Al reintentar siempre llega.
- **Ritmo de cocina**: Demostración · Real.
- **Otros meseros mandan comandas**: con Cocina abierta entran comandas de otras mesas.
- **Qué contesta la terminal**: Aprueba · Rechaza · No contesta. Al reintentar aprueba.
- **Sin conexión**: hace como que el aparato se quedó sin red.

En la vitrina (Componentes) hay una sección «Ida y vuelta»: una comanda de muestra que se pasa por los
cinco estados, sola o a mano, y los sellos.

**Decisiones**

- Servir se hace sobre la ronda lista; se quitó el botón «Servir» de la mesa, que dejaba marcar servido
  lo que seguía en cocina.
- Un envío que sale bien no lleva aviso. Un fallo siempre dice por qué y ofrece reintentar lo mismo.
- No hay «cancelar» mientras el banco autoriza: cancelar ahí es justo lo que provoca cobros dobles.
- El reintento de ejemplo siempre sale bien (cocina recibe, la terminal aprueba): lo que se enseña es
  el camino de vuelta, no un callejón.
- El aviso de «lista para servir» nace arriba al centro, no de la parada de Mesas: con la barra de lado
  y con la cápsula la parada está en sitios distintos; la cifra de la parada cambia a la vez.

**Comprobado.** 1440, 1024 y 390 px; claro y oscuro; normal y calma. El envío cuadro por cuadro; los
tiempos de cada estado con sondas de texto. Cocina que no contesta, respuesta perdida, sin red con cola
y vuelta, tarjeta rechazada, terminal que no contesta, recibo y resumen sin red con su reintento.
`npm run build`, `npm run typecheck` y `npm test` pasan.

**Lo que no se vio.** Todo fue en Chromium sin cabeza: ahí no se oye, así que los sonidos de los
momentos nuevos están elegidos por su receta y no escuchados; se revisan en el bloque 6. Tampoco se
probó en un teléfono de verdad (vibración, aviso del sistema con la app cerrada).

### 11.5 Bloque 5 · Todo el flujo, lo que faltaba y la ayuda

**Qué hay.** El turno completo de un restaurante, de abrir la caja a cerrarla, con lo que la auditoría
(`AUDITORIA-UX.md`) marcó como faltante: gerencia que autoriza, descuentos, cortesías y cancelaciones
con su porqué, caja que se abre y se mueve, cuentas que se parten por platillo, clientes frecuentes,
reservas, mesas que se mudan, cocina que agota platillos, y una parada nueva para la dueña
(«Negocio»). Y la ayuda: una guía corta la primera vez en cada pantalla. Sigue sin haber servidor:
todo vive en el turno en memoria (`site/sesion.ts`), la carta viva (`site/carta.ts`) y, para el equipo
y sus PIN, `localStorage` (`site/equipo.ts`).

**Lo autoriza gerencia** (`ui/autorizar.tsx`). Lo que baja la cuenta o abre el cajón no lo decide quien
atiende: pide el PIN de gerencia con el mismo gesto de la entrada (cuatro cuentas y el teclado), dice
qué se autoriza y por cuánto, y deja escrito quién lo pidió y quién lo autorizó. Se pide con
`pedirAutorizacion({ que, detalle })` desde donde haga falta; la hoja se monta una sola vez en el
marco. La dueña no se pide permiso a sí misma. Es interfaz, como el PIN de entrada: no es seguridad, y
`middleware.js` no se tocó.

- Dónde se pide: descuento arriba del tope · cortesía · cancelar una línea ya enviada · cancelar un
  ticket ya cobrado · abrir la caja si quien abre no es caja ni gerencia.
- **Motivos** (`ui/motivos.tsx`): el porqué a un toque, sin escribir. Se usa en el descuento, la
  cortesía, la cancelación de línea y de ticket, el movimiento de caja, la baja de un platillo, la
  baja de alguien del equipo y la reserva.
- **Cifra tecleada** (`ui/tecleada.tsx`): lo que se teclea se lee como va (miles con coma), sin contar
  desde cero. Se usa en el fondo de apertura, el movimiento de caja, el conteo del corte, el
  descuento por monto y el precio de un platillo.

**Caja** (`ui/caja.tsx`, `routes/corte.tsx`)

- **Abrir el turno**: con la caja cerrada, Cobrar y Corte muestran «La caja está cerrada»: se cuenta el
  fondo (con lo que dejó el último corte a un toque) y se abre. Queda quién abrió y a qué hora.
- **Entradas y salidas** de efectivo que no son venta (proveedor, retiro, cambio), con concepto: el
  «debe haber» del cajón se mueve al momento.
- **Tickets del turno**: los últimos cobros; uno mal cobrado se cancela ahí mismo, en su fila, con su
  motivo y el PIN de gerencia, y deja de contar en la venta.
- El corte cuadra contra todo eso: fondo + ventas en efectivo + entradas − salidas; un ticket cancelado
  deja de contar.

**Cobrar** (`routes/cobrar.tsx`, `ui/cuenta/`)

- **Descuento** a la cuenta, por porcentaje o por monto, con su motivo. Hasta el tope lo aplica quien
  cobra; arriba, la hoja lo dice antes de tocar el botón y pide gerencia.
- **Cliente frecuente**: se busca por nombre o teléfono, o se da de alta en diez segundos. La cuenta
  lleva su nombre, el ticket por WhatsApp ya sabe a qué número va y la visita cuenta al cobrar.
- **Cada quien lo suyo**: dividir por platillo. Se toca una persona y luego lo que pidió; lo que nadie
  toma se reparte parejo. Convive con «Partes iguales».
- En el teléfono se cobra con una mano: «Cobrar exacto» queda flotando sobre la barra.

**Tomar orden** (`routes/orden.tsx`, `ui/comanda/hoja-linea.tsx`). Una línea de la comanda se abre:
por enviar se edita (opciones y nota) o se deja para después («va después»: se queda cuando sale lo
demás); ya enviada se cancela o se vuelve cortesía, con motivo y gerencia. En el teléfono, al cerrar
la hoja de la línea la comanda vuelve a abrirse sola: no se pierde el lugar. La carta tiene búsqueda.

**Cocina** (`routes/cocina.tsx`, `ui/cocina/agotados.tsx`). Cocina marca lo que se acabó y el mesero lo
ve apagado al instante en la carta; lo cancelado llega tachado a su comanda; la alergia se dice arriba
de la ficha, no sólo dentro de la pieza; en el teléfono la cabecera ya no se come media pantalla.

**Mesas** (`routes/mesas.tsx`, `ui/mesas/reserva.tsx`)

- **Mover la cuenta** a otra mesa: el plano entra en modo mudanza (las que no alcanzan se apagan) y
  una banda dice qué pasa y trae las mesas que sí reciben como botones, para no buscarlas en el plano
  del teléfono. **Pasar la mesa** a otro mesero, con lo que tiene en cocina.
- **Reservas**: crear (a nombre de quién, hora, cuántos, mesa), cambiar de mesa, cancelar y sentar.
- **«Qué sigue»**: sin mesa elegida, la columna derecha ya no repite el Día: es la cola de lo urgente,
  en orden (la mesa que llama, la comida lista, la cuenta por cobrar o por llevar, la que espera de
  más, la que falta limpiar).
- **Deshacer** en los avisos de abrir mesa, pedir la cuenta, unir, fuera de servicio, mudar, pasar,
  reservar y cancelar reserva.
- «La mesa llama al mesero» queda bajo el rótulo «Simulación»: en el restaurante llega de fuera.

**Negocio** (`routes/negocio.tsx`, `ui/negocio/`, sólo la dueña). Cuatro vistas en una parada:
**Reportes** (semana y mes; por día, mesero, platillo y forma de pago; y lo que se dejó de cobrar:
descuentos, cortesías y cancelaciones con quién y por qué, incluido lo del turno vivo), **Carta**
(precio, agotado, alta y baja), **Equipo** (quién está en turno, su puesto, qué pantallas ve y su PIN;
altas y bajas) y **Clientes**. Lo que se cambia vale en el POS al momento: un precio nuevo ya está en
Tomar orden y un PIN nuevo ya abre la entrada.

**El día** (`routes/dashboard.tsx`). El titular es la frase de cómo va («Vas 12.4 % arriba de ayer»;
en Ayer, «Ayer cerró 7.3 % arriba del viernes pasado»); la fecha y la sucursal quedan arriba, chicas.
Inicio tiene la tarjeta de Negocio.

**Ayuda** (`ui/guia.tsx`, `data/guias.ts`, `site/guias.ts`, `styles/partes/guia.css`). La primera vez
que alguien llega a una pantalla, una tarjeta de vidrio señala dos o tres cosas, una a la vez, y un
aro viaja hasta cada una. No tapa ni bloquea: todo se puede tocar debajo. Se salta con «Saltar» o
Esc, y queda vista al terminar, al saltarla o al irse de la pantalla. Espera si hay una hoja o el
panel abiertos. En el teléfono acomoda la pantalla para que la pieza y la tarjeta quepan juntas; si
la pieza es más alta que media pantalla, la tarjeta va arriba. En calma y con movimiento reducido no
viaja: se funde. Hay guía en Mesas, Tomar orden, Cocina, Cobrar, Corte, El día y Negocio. Los textos
están en `data/guias.ts`, en palabras de restaurante; agregar un paso es agregar un renglón con el
selector de la pieza. Los estados vacíos dicen qué son y cómo se llenan («Nadie ha reservado. Con
«Nueva» se guarda una mesa…»).

**Momentos nuevos** (`momentos.ts`, `sonido/mapa.ts`, `fondo/reaccion.ts`): `autorizado`, `cancelado`,
`reserva`, `mudanza`, `agotado`, `descuento`, `turnoAbierto` y `movimiento`. Usan recetas de Sound Lab
sin escuchar; el bloque 6 les pone sonido de las familias nuevas.

**Opciones nuevas en el panel**

- **Caja y gerencia** → *La caja al empezar* (Abierta · Cerrada) · *Descuento sin pedir permiso*
  (0–50 %, de fábrica 10 %) · *Dividir la cuenta* (Partes iguales · Cada quien lo suyo).
- **Ayuda** → *Guías de primera vez* (interruptor) · *Guía de esta pantalla* · *Reponer todas*.
- El engrane (ajustes rápidos) trae «Guía de esta pantalla» cuando la pantalla tiene guía.
- La vitrina tiene «Gerencia y cuenta»: autorización, motivos, cifra tecleada y repartir.

**Decisiones**

- La guía es una pieza propia y no un aviso: los avisos viven en la capa superior del navegador, se
  van solos y quedan inertes bajo una hoja; la guía se queda hasta que la persona decide.
- Nada de recorridos largos: tres pasos como máximo, y lo que no cabe en tres pasos se resuelve en la
  pantalla (un rótulo, un vacío que enseña), no en la guía.
- La dueña autoriza con su presencia: si ella es quien cobra, no se le pide su propio PIN.
- Cancelar un ticket o una línea nunca borra: tacha, resta y queda en el reporte con su porqué.
- Dar de baja un platillo no lo borra de las cuentas abiertas que lo traen.
- La última persona de gerencia no se puede dar de baja: alguien tiene que poder autorizar.
- El reparto por platillo vive en Cobrar mientras dure el cobro; no cambia la comanda.

**Comprobado.** 1440, 1024 y 390 px; claro y oscuro; normal y calma. Cada flujo de punta a punta con
su rol desde el PIN: descuento con y sin gerencia, cliente, dividir y repartir, línea abierta en sus
cuatro salidas, agotar en cocina y verlo en la carta, mudar y deshacer, pasar de mesero, reservar,
abrir caja, movimiento, cancelar ticket, corte; Negocio en sus cuatro vistas; las siete guías en
teléfono, y Mesas, Orden y Cocina también en escritorio, tableta, oscuro y calma. `npm run build`,
`npm run typecheck` y `npm test` pasan.

**Lo que no se vio.** Sólo Chromium sin cabeza (ni Safari ni un teléfono de verdad). Los momentos
nuevos no se han oído. Queda para la pasada final: la dueña en teléfono ve nueve íconos sin nombre en
la cápsula, y el paso de Inicio a una pantalla todavía no convierte la tarjeta tocada en la pantalla.

### 11.6 Bloque 6 · Sonido nuevo: tres familias de biblioteca

**Qué hay.** Cada momento del turno suena ahora con una de tres **familias** completas, y se elige en el
panel (**Sonido → Familia**):

- **Seda** (de fábrica): el piano de SND. Suave, redonda y grave, con la cola corta.
- **Cine**: los sonidos de sistema de Android. Toques mínimos y, en los momentos grandes, frases con
  sala y cola.
- **Sound Lab**: la de las rondas 3 y 4.

Ninguno se creó ni se sintetizó aquí: los de Seda y Cine son archivos de biblioteca; lo único que se
les hace es afinarlos (sonoridad, tono, un ataque más suave, una cola más corta, un filtro que redondea
y una sala corta). Los sonidos de Apple no se usan.

**Nada se oyó.** Esta máquina no tiene bocinas: las familias se eligieron **midiendo** (duración,
nivel, ataque, cola, centro del espectro y energía por banda, de cada archivo y de cada momento ya
pasado por el motor) y mirando espectrogramas. Seda queda de fábrica porque es la que mejor da, en
papel, lo pedido: casi nada arriba de 4 kHz, cuerpo entre 300 Hz y 3 kHz y colas cortas. Si al oírla
gusta más otra, es una línea: `FAMILIA_DE_FABRICA` en `src/sonido/mapa.ts`.

**Bibliotecas revisadas**

| Biblioteca | Licencia | Cómo mide | Qué se hizo |
|---|---|---|---|
| **SND · SND02 «piano»** (snd.dev, Dentsu) | Términos de SND: uso comercial sin avisar; no redistribuir «sin procesar» ni como logotipo sonoro | Piano de cola, todo en do mayor. Toques apagados de ~190 ms, casi nada sobre 4 kHz; frases de dos notas; un acorde que crece | **Usada: Seda** (25 archivos) |
| SND · SND01 «sine» | Los mismos | Pitidos de seno de 10 ms, secos | Descartada: seca |
| SND · SND03 «industrial» | Los mismos | Clics con ruido y brillo (hasta 85 % sobre 4 kHz) | Descartada: es lo «rasposo» que se quería quitar |
| **Android (AOSP)** `frameworks/base/data/sounds` | Apache 2.0 | Teclas y tics de 40 a 170 ms, redondos; notificaciones de dos a seis notas con cola | **Usada: Cine** (28 archivos) |
| Material Design · sound resources | CC-BY 4.0 | — | No se pudo bajar: la página ya no existe y su almacén no responde desde aquí |
| Mixkit | Mixkit Sound Effects Free License | — | Descartada por licencia: prohíbe redistribuir el sonido «en una herramienta o plantilla, o con archivos fuente», y un POS que se entrega a clientes cae cerca |
| Pixabay · Kenney · Freesound · Zapsplat · Sonniss | Varias | — | No se revisaron: sus sitios rechazan esta máquina (403). Quedan por oír |
| Sound Lab · sección de video | MIT + Commons Clause | Subidas y golpes de tráiler, del mismo motor sintetizado | No se usó: es la textura que se quería dejar |
| `react-sounds` (npm) | MIT el código; el origen de los sonidos no está claro | — | Descartada: licencia dudosa |

Cada biblioteca usada lleva su archivo: `LICENCIA-SND.md` (términos literales y crédito a Ayako
Taniguchi), `LICENCIA-AOSP.md` (commit, ruta de cada archivo, aviso y Apache 2.0 completa) y
`LICENCIA-SOUND-LAB.md` (la de antes).

**Los archivos** (`assets/sonidos/<familia>/`). WAV mono de 16 bits a 32 kHz, con el silencio de los
lados recortado, el pico a −3 dBFS y 30 ms de salida. Seda: 25 archivos, 0.9 MB, 14 s en total. Cine:
28 archivos, 1 MB, 16 s. Son del mismo origen que la app (los cubre la CSP) y no pasan por el candado.

**Cómo está hecho**

- `src/sonido/muestras.ts`: baja el archivo y se lo entrega al motor de Sound Lab como una receta de
  **muestra** (el motor ya sabía tocarlas; no se editó). Así una muestra pasa por lo mismo que todo lo
  demás: el afinado, la sonoridad pareja, la precarga y las reglas del gestor.
- `src/sonido/biblioteca.ts`: 106 sonidos con el nombre de su biblioteca y una nota en español de
  lo que se oye (15 de SND, 28 de Android, 63 de Sound Lab).
- `src/sonido/familias/{seda,cine,sound-lab}.ts`: un mapa completo por familia (los 53 momentos), con
  su afinado y las otras opciones de cada momento. `mapa.ts` las junta.
- `gestor.ts`, `prefs.ts` y el panel leen la familia; el gestor precarga la que está puesta y vuelve a
  precargar al cambiarla. Lo elegido momento por momento se guarda **por familia**; lo guardado de
  antes (cuando sólo había Sound Lab) se conserva bajo Sound Lab.
- **Sin internet**: el service worker guarda los archivos en su propio guardado
  (`morphiqpos-sonidos-1`). Los de la familia puesta entran al precargar; los de las otras dos los
  manda guardar la página en ratos libres (`site/pwa.ts`). Comprobado: 53 archivos guardados y las
  dos familias suenan con la red apagada.

**El vocabulario de cada familia**

- **Seda.** Un toque apagado para lo que se toca cien veces, más agudo al abrir y más grave al cerrar o
  quitar. Dos notas que suben para lo que empieza y las mismas bajando para lo que termina. La ida y
  vuelta de la cocina es una frase: «si» al mandar (queda en el aire), «do» al llegar (resuelve) y la
  nota aguda cuando está lista. El acorde es de lo que se celebra: sale una comanda, se cobra, se
  cierra el turno; cada vez más largo.
- **Cine.** Teclas y tics para tocar, elegir y contar; Lock y Unlock para encender y apagar. Mandar a
  cocina y que llegue son las dos frases de «transferir» de Android. Cada hito tiene la suya: Elara al
  entrar, Titan cuando entra una comanda, Io cuando sale, Carme cuando está lista, Tethys al cobrar,
  Ariel al abrir la caja y Salacia al cerrarla.

**Los momentos nuevos** de los bloques 4 y 5 (`llego`, `listaServir`, `empezar`, `autorizado`,
`cancelado`, `reserva`, `mudanza`, `agotado`, `descuento`, `turnoAbierto`, `movimiento`) tienen sonido
propio en las tres familias.

**Lo que dijo la medición y qué se cambió.** Un banco aparte tocó los 159 sonidos (3 familias × 53
momentos) por el motor de verdad y los midió. Ninguno recorta ni pasa de 3 % de energía sobre 4 kHz.
Lo que salió mal y se arregló:

- Sonidos que casi no saldrían por la bocina de un teléfono (más de 60 % de su energía bajo 250 Hz):
  en Seda, «mesa fuera de servicio» y «en servicio» iban afinados abajo de do central y se subieron; en
  Cine, la tecla de borrar (un do central casi puro) va subida en cerrar, borrar y quitar, y «entrar»
  subió una cuarta.
- Colas largas: la nota de «lista para servir» pasó de 2.5 a 1.3 s; el cobro de Seda, de 2.1 a 1.75 s;
  las salas de Cine se acortaron (cobro de 2.4 a 1.7 s). Sólo pasan de 2 s el cierre del turno en Seda
  y Cine y la apertura de caja en Cine: una vez por turno.
- Momentos del mismo grupo que sonaban igual (abrir y paso, cerrar y borrar, servida y reserva): ya
  no.
- Niveles: el promedio sube con el peso del momento en las tres familias (toque −23 dB, hito −18 dB).

Queda a propósito: el toque de Cine es el tic del sistema de Android, grave y casi sin tono; en un
teléfono se siente más que se oye (la tecla está entre sus opciones). De Sound Lab sólo cambió lo
de los momentos nuevos: «reserva» y «empezar» dejaron de compartir sonido con «servida» y «llegó a
cocina» subió 2 dB.

**Opciones nuevas en el panel**

- **Sonido → Familia** (Seda · Cine · Sound Lab). Al cambiarla suena su cobro, que es donde más se
  distinguen.
- **Sonido → Momentos**: las otras opciones de cada momento son de la familia puesta, y lo elegido se
  recuerda por familia.
- **Teclado de cifras** sólo aparece en Sound Lab (en Seda y Cine la tecla es un momento más).

**Decisiones**

- Una muestra es una receta más: no hay un segundo reproductor ni otra cola. El gestor sigue
  decidiendo qué suena, cuándo y con qué volumen.
- Los tonos se repiten a propósito dentro de una familia: cada tono distinto de un sonido se prepara
  aparte, y el motor guarda 96 preparados (Seda usa 69, Cine 48, Sound Lab 46). Por eso en Seda
  «paso» suena como «cantidad» y «quitar» como «cerrar»: es el mismo gesto, y deja lugar libre.
- En Seda las notas no se afinan por debajo de do central (los toques apagados sí bajan: no tienen
  nota).
- El ruido de «swipe» del piano quedó sólo como opción: es lo más cercano a lo «rasposo».
- Los nombres de los sonidos son los de su biblioteca (en inglés); la nota de cada uno dice en español
  lo que se oye.

**Dónde más se aplicó el patrón.** «Un guardado aparte para lo que no cambia» (los sonidos) sigue la
regla de los trozos de código y las fuentes en el service worker. «Lo elegido se guarda por variante»
(por familia) es el mismo trato que ya tenían el teclado y las paletas. La familia entra en «Copiar
configuración» como cualquier otra preferencia.

**Comprobado.** La sección «Sonido» a 1440, 1024 y 390 px, claro y oscuro, normal y calma: las tres
familias cargan sin un solo archivo fallido, cada una toca su cobro al elegirla, las opciones de un
momento cambian con la familia, lo elegido se guarda por familia y vuelve al regresar, «Oír un turno»
corre y se detiene, y lo guardado de antes aparece bajo Sound Lab. Con la red apagada suenan Seda y
Cine. `npm run build`, `npm run typecheck` y `npm test` pasan.

**Lo que no se vio.** Nada se oyó (ver arriba): falta el oído de una persona, en un teléfono y en una
tableta, sobre todo para el toque, el cobro y la ida y vuelta de la cocina. Sólo Chromium sin cabeza.
Dentro de la APK no hay service worker: cómo quedan los sonidos sin internet ahí se ve en el bloque 7.

### 11.7 Bloque 7 · La app de Android (APK)

**Cómo quedó.** Todo está listo y **falta un comando**: publicar la APK firmada. La firma de Don
Poncho no vive en la máquina donde se hizo esta ronda, así que aquí sólo se construyó la APK de
depuración (que nunca se sube al canal). Mientras el canal no exista, el POS no ofrece la descarga y
«Instalar app» se ve como antes.

**El comando que falta.** En la máquina que tiene la firma de Don Poncho, desde la raíz de
`morphiq-pos-apps` (rama `main`, al día):

```bash
MORPHIQ_FIRMA="<ruta>/firma.properties" node scripts/publicar-android.mjs morphiqpos
```

En PowerShell: `$env:MORPHIQ_FIRMA="C:\<ruta>\firma.properties"; node scripts/publicar-android.mjs morphiqpos`.

Necesita lo de siempre para construir (Node 24, JDK 21, el SDK de Android y `npm ci` en `android/`) y
GitHub CLI con sesión (`gh auth login`). Con `--ensayo` al final sólo dice qué haría. El comando
construye la APK firmada, revisa que sea la buena (su huella, su versión y que no sea la de
depuración) y la sube en orden: el release `morphiqpos-v1.0.2`, el canal `canal-morphiqpos` y, al
final, `android.json`. No hay nada más que publicar: en cuanto el canal existe, el POS ofrece la
descarga solo.

**Lo que hay en `morphiq-pos-apps`** (unido a su `main`; rama `claude/cliente-morphiqpos`)

- `clientes/morphiqpos.json`, con el formato de `don-poncho.json`: app `mx.morphiq.pos.morphiqpos`,
  nombre «Morphiq POS», canal `canal-morphiqpos` y la URL `https://morphiqlab.vercel.app/morphiqpos`.
  El dominio está confirmado: es el proyecto `morphiqlab` de Vercel y la ruta responde.
- Colores: papel Lima `#f6f7f1` de fondo y tinta `#15161c` de texto y de acento. El lima no puede ser
  el acento: las pantallas propias de la app (Diagnóstico, Sin internet) ponen texto blanco encima.
- **El ícono de la APK es el viejo.** La 1.0.2 lleva la «M» sobre vidrio que hacía de ícono provisional. El
  oficial ya está en `assets/iconos/`: falta copiarlo a `clientes/morphiqpos/`, subir la versión y publicar
  (es un caso de la regla de abajo).
- `scripts/publicar-android.mjs <cliente>`: el comando de arriba. Sirve para cualquier cliente; se
  niega a publicar una versión que ya está publicada y nunca sube la APK de depuración.
- `version.json` no se tocó: la primera APK de MorphiqPOS sale como 1.0.2.

**El puente sólo vive en `/morphiqpos`.** El dominio del Lab tiene otros experimentos y el contrato
no sabía de rutas: el puente se daba a todo el dominio. Ahora la ficha puede traer `ruta` (aquí
`"/morphiqpos"`), y del dominio sólo esa ruta y lo que cuelga de ella puede usar `window.MorphiqApp`.
Se revisa en nativo en cada llamada, y además el objeto no se instala fuera de la ruta. Sin `ruta`
(Don Poncho) todo queda igual. Lo que la ruta **no** aísla, y queda como riesgo anotado aquí y en
`android/LEEME.md`: las demás páginas del Lab comparten origen con el POS (su `localStorage`, sus
cookies) y la app puede navegar a ellas. El aislamiento de verdad es darle al POS su propio
subdominio.

**«Instalar app» ofrece las dos.** En Ajustes rápidos y en «Este aparato»:

- **En Android, en el navegador:** «Descargar app (APK)» con su versión y su peso («Versión 1.0.2 ·
  3.6 MB») y, debajo y más chico, «o instalar como web app». Al tocar la descarga, un aviso dice qué
  sigue («Al terminar, ábrela desde el aviso de descargas. Android te pedirá permiso para
  instalarla»).
- **En iPhone y en la computadora:** como antes.
- **Dentro de la APK:** nada de eso. El menú cierra con «App de Android · versión 1.0.2» y «Este
  aparato» dice «Dentro de la app de Android, versión 1.0.2».

**El enlace no envejece.** El POS le pregunta a GitHub qué archivos tiene el canal
(`site/apk.ts`), toma la APK de versión más alta y enlaza a esa. Sólo pregunta en Android y fuera de
la app, una vez por visita, y recuerda la respuesta seis horas. Sólo acepta un archivo que esté en
ese canal de ese repositorio y nunca la de depuración. Si el canal no existe o no hay red, no ofrece
nada. Para poder preguntar, la CSP deja hablar con `api.github.com` **sólo desde `/morphiqpos`**
(`vercel.json`; lo vigila una prueba en `scripts/test-api.mjs`).

**Regla para las siguientes rondas: cuándo hace falta una APK nueva**

- La APK abre la web. **Cada publicación del POS en Vercel ya llega sola** a quien la tiene
  instalada: no hay que hacer nada.
- Hace falta una APK nueva **sólo cuando cambia la app misma**: el puente (`morphiq-pos-apps`), el
  ícono o el nombre, los permisos o la versión de Capacitor. Entonces, en `morphiq-pos-apps`:
  1. subir `version` y `versionCode` en `version.json`;
  2. `MORPHIQ_FIRMA="<ruta>/firma.properties" node scripts/publicar-android.mjs morphiqpos`.
  Las apps instaladas se actualizan solas por su canal, como las de Don Poncho, y el POS ofrece la
  nueva sin tocar el Lab.
- `version.json` es de todos los clientes: subirlo no publica nada de Don Poncho (cada cliente se
  publica con su comando), pero su siguiente APK saldrá con ese número.
- En esta ronda se tocó la app una vez (la `ruta` del puente). No hubo que subir versión: MorphiqPOS
  todavía no tiene ninguna publicada y para Don Poncho nada cambia.

**Dentro de la APK**

- El primer arranque abre Diagnóstico (una vez). Después, la página de acceso del Lab (la llave se
  pide una vez cada 180 días) y luego el PIN.
- No hay service worker (la app lo quita): el POS baja en ratos libres lo que le falta y queda en la
  memoria del WebView, sonidos incluidos. Sin internet al abrir, la app muestra su propia pantalla
  «Sin internet»; la web app instalada sí abre sin red.
- La app no pide cámara ni vibración: dentro de ella no se puede leer un QR ni vibrar.

**Página de descargas.** `descargas/` es un proyecto de Vercel por cliente y no construye si el
cliente no tiene ninguna versión publicada, así que la de MorphiqPOS no se creó. Después de la
primera publicación: proyecto nuevo en Vercel con el repo `morphiq-pos-apps`, *Root Directory*
`descargas` y la variable `CLIENTE=morphiqpos`. La de Don Poncho no se tocó.

**Don Poncho no cambió.** Lo que se genera para construir su app es idéntico, archivo por archivo, al
de antes del cambio (37 de 37 huellas); su APK de depuración construye; su canal tiene los mismos
archivos con las mismas fechas; su ficha, `version.json` y `descargas/` no tienen ni una línea
distinta; y Vercel ni siquiera volvió a construir su página.

**Ojo: hay otro «Morphiq POS» en camino.** La rama `par2/cliente-morphiq` de `morphiq-pos-apps`
(PR 4, abierto) agrega el POS maestro como cliente `morphiq`, también con el nombre «Morphiq POS», y
una prueba que no deja que dos fichas compartan nombre. Son apps distintas (su `appId`, su canal),
pero cuando esa rama se una habrá que cambiar el `nombre` de una (por ejemplo «Morphiq POS Lab»; el
`appId` y el canal no se tocan) y resolver tres choques chicos (`README.md`,
`electron/principal/contexto.js` y `scripts/preparar-cliente.mjs`, donde la revisión de `ruta` pasa a
`compartido/ficha.mjs`). Conviene decidir el nombre **antes** de correr el comando.

**Dónde más se aplicó el patrón**

- `BotonFuera` (`ui/controles.tsx`): un enlace hacia afuera con el vestido del botón primario. Es el
  primero; cualquier descarga o salida a otro sitio lo usa en vez de un `<a>` suelto.
- La fila de menú de dos renglones (`a-menu-fila-doble`) y la fila menor que cuelga de ella
  (`a-menu-fila-menor`): para una opción principal con su dato y su alternativa.
- El pie de menú (`a-menu-pie`): un dato que no se toca, al final del menú.
- «Lo que depende de otro lado no se promete»: igual que la impresora o la terminal, la descarga sólo
  aparece cuando el otro lado contestó.

**Opciones nuevas en el panel.** Ninguna para elegir: «Este aparato → La app» cambia sola según el
aparato (Android en navegador, dentro de la APK, iPhone o computadora).

**Comprobado**

- En el POS, con Chromium haciéndose pasar por Android y GitHub simulado: con canal, sin canal, sin
  red, dentro de la app y en computadora; a 1440, 1024 y 390 px, en claro y en oscuro, en normal y en
  calma. Las dos filas miden 44 px o más; tocar la descarga lleva a la APK del canal y muestra el
  aviso; un archivo de otro sitio, uno viejo y el de depuración se ignoran.
- El guion de verdad del puente (el de Capacitor más el de Morphiq, envuelto por ruta como lo arma la
  app) corrido en Chromium contra el POS: dentro de `/morphiqpos` el puente responde y el POS muestra
  la versión; en `/`, `/pet`, `/liquid/pos` y `/morphiqposx` no existe.
- La APK de depuración construye dos veces con la misma huella. Por dentro: paquete
  `mx.morphiq.pos.morphiqpos.debug`, versión 1.0.2, Android 6 en adelante, los permisos de siempre, y
  la URL, el dominio, la ruta y el canal correctos.
- En `morphiq-pos-apps`: 58 de 58 pruebas de Node, 141 de 141 de JUnit y 48 de 48 de la página de
  descargas. De Electron pasan 128 y fallan 2, las mismas 2 que fallan en `main` sin este cambio al
  correrlas en Linux (son de rutas de Windows).
- En el Lab: `npm run build`, `npm run typecheck` y `npm test` (60 de 60).

**Lo que no se vio**

- **La APK no se abrió en ningún aparato.** No había teléfono y el emulador de Android no corre aquí
  (pide aceleración por hardware). Falta instalarla en un Android y ver: el ícono, que abre a pantalla
  completa en el PIN y que se actualiza por su canal.
- La respuesta de verdad de GitHub (el canal todavía no existe) y la publicación completa con una APK
  firmada: el guion se probó con un GitHub de mentiras.
- Chrome de Android de verdad: cómo muestra la descarga y el permiso de «instalar apps desconocidas».

### 11.8 Bloque 8 · Pasada final

**Qué hay.** Tres auditorías sobre todo el POS (diseño «slop», pautas de interfaz y accesibilidad
WCAG 2.1 AA) y, con sus arreglos, el turno completo de cada papel desde el PIN. Lo que salió está en
`AUDITORIA-UX.md` §2.10; lo que no se resolvió, en su §5. No hay pantallas ni opciones nuevas.

**Material y contraste**
- El botón líquido apagado es un material quieto: sin lente congelada ni aro (`ui/controles.tsx`,
  `styles/partes/piezas-controles.css`). Su tinta sube al 78 %; el mínimo medido pasa de 3.86:1 a
  5.51:1 en 72 medidas, y lo hereda «Abrir caja».
- Apretado en oscuro, la luz del kit aclaraba la lente y la letra crema quedaba a 1.8–2.0:1. Ahora,
  mientras se aprieta, la letra pasa a la tinta del acento (`--a-acento-tinta`): 7.1–9.2:1 (medido en
  «Abrir mesa» y «Cobrar», con Lima, Brasa, Humo y Eléctrico). En claro y en calma no cambia.
- `Segmentado` apagado usa `aria-disabled`. Contraste ≥ 4.5:1 en la tinta sobre el acento de Brasa y
  Humo (`tokens.ts`, `acentoTinta`), la ficha sólida, el aro del PIN, la pieza tachada, la mesa apagada
  y «Agotado» (8.4:1 en oscuro, 13.4:1 en claro).
- «Calma» completa y un oyente de `prefers-reduced-motion` (`site/prefs.ts`). En calma la guía, el
  aviso del kit y el cierre del corte se funden (120, 150 ms) en vez de crecer o cortar
  (`styles/partes/guia.css`, `styles/app.css`, `routes/corte.tsx`, `styles/partes/cobro.css`).

**Blancos de 44 px.** La pieza no cambia de dibujo; el blanco crece con un pseudo-elemento. Botones
`talla="chico"`, `.a-quien-boton`, pestaña chica, botones de menú, segmentado
(`.a-segmentado button::before`), renglones de comanda (`.a-linea-abre::after`), logo
(`.a-nav-logo::after`), zonas de Mesas, pestañas del panel (`.a-panel-nav button::before`), muestras
de paleta (`.a-muestra-paleta::after`) y «Deshacer» del aviso «Llegar» (`a-aviso-accion-kit`). Las
pestañas de motivo usan la talla chica (40 px a la vista, 44 al tacto): caben dos por renglón en el
teléfono (`ui/motivos.tsx`).

**Guía de primera vez** (`ui/guia.tsx`, `styles/partes/guia.css`, `site/marco.tsx`). Un solo latido
del halo, Esc coordinado (hoja → panel → guía → mudanza) y «Atrás» con `aria-disabled`. Va **en el
flujo de la página**, dentro de `<main>`: la tarjeta es `position: sticky` y empuja el contenido en
vez de taparlo. El halo flota en un portal y se esconde bajo hojas, panel y comanda; la tarjeta se
pliega si la pantalla está en otra fase (cobrado, ticket) y se oculta con la comanda del teléfono
abierta. Llega con la página, sin desplazarla.

**Panel y gerencia**
- «Este aparato» con «Pantalla completa» como interruptor; tira de secciones con desvanecido; la
  región de «Rendimiento» ya está montada (`site/panel/panel.tsx`, `site/panel/secciones.tsx`).
- «Deshacer» en «Pegar configuración» y «La caja al empezar» (`ponerCajaDeEjemplo` devuelve cómo
  deshacerse, `site/sesion.ts`); el error al pegar dice qué hacer (`site/prefs.ts`).
  `pedirAutorizacion` separa qué se autoriza, la cifra y el motivo (`ui/autorizar.tsx`, `Asunto`).

**Cobrar y Corte.** «Cobrar» apagado dice «Faltan $X», lleva `aria-disabled` y al tocarlo manda al
teclado del monto recibido sin cobrar (`routes/cobrar.tsx`). «Cerrar turno» apagado ata la nota
«Cuenta el cajón para poder cerrar.» con `aria-describedby` y, al tocarlo, lleva el foco a la primera
tecla del conteo: `BarraAccion` gana `descripcion` y `alFaltar` (`ui/barra-accion.tsx`,
`routes/corte.tsx`). Tras imprimir, «Volver al mapa» sigue a la vista: `Impresion` acepta `tope`
(`ui/impresion.tsx`); antes quedaba a −20 px (1440), −108 (1024) y −224 (390), ahora a 41 px del borde.

**Orden y Cocina.** El platillo agotado pone «Agotado» a plena tinta donde estaba el «+»; nombre y
precio quedan atenuados pero legibles (≥ 5:1) y el botón, `aria-disabled`, dice por qué: «Agotado: no
se puede pedir hasta que cocina lo reponga» (`routes/orden.tsx`, `styles/partes/fichas.css`). La
comanda que regresa del pase vuelve de inmediato, sin hacer fila en la entrada (`routes/cocina.tsx`).
«Enviar a cocina» apagado dice lo que falta (`routes/orden.tsx`): con algo agotado en la comanda («Quita
lo agotado para enviar») o sin nada nuevo que mandar, el botón va con `aria-disabled` en vez de
`disabled`, recibe foco y, al tocarlo, lleva a la línea agotada (a su botón de quitar, traída a la
vista) o al primer platillo de la carta que se puede agregar; no envía nada. «Llegó a cocina» y el
envío en curso no cambian. En el teléfono los avisos suben por encima de la píldora de la comanda
(`ui/aviso.tsx`, `useSuelo`): antes un aviso («Mesa 10 · lista para servir») quedaba ~7 s encima de
«Ver comanda» y se llevaba el toque. Ahora el suelo de los avisos es el borde de arriba de la píldora
mientras está a la vista (12 px de separación a 390 px); sin píldora quedan donde estaban. Salió del
turno completo de la mesera en el teléfono.

**Barra lateral** (`site/navegacion.tsx`, `styles/partes/nav.css`). La lista desplaza dentro de
`.a-nav-desliza` (antes desplazaba la pista y descolocaba la marca de la parada elegida), cabe entera
a 900 px de alto y mantiene a la vista la elegida. Con el lente, el lienzo del kit añadía un tramo
vacío desplazable bajo la última parada: la pista recorta su desborde (`overflow: clip`,
`overflow-clip-margin: 5px`) y `.a-nav-desliza` lleva 5 px de aire para el anillo de foco. La marca
coincide con la parada (0 px) en los tres estilos de marca, plegada y desplegada.

**Mesas, Vitrina y sueltos**
- La mesa no repite su estado («Todavía no piden nada» salía dos veces); el rótulo «Barra» va en el eje
  de la barra, pegado a su arranque (`routes/mesas.tsx`). En el selector de mesa de la reserva, las
  que no se pueden elegir muestran sólo su número, apagado, sin sellos, datos ni trazo (`ui/mesa.tsx`).
- Vitrina: desde 1024 px el título de cada sección se queda pegado arriba mientras pasa su muestra
  (`routes/piezas/marco.tsx`). La hora de la puerta es la del turno, la misma que adentro.
- Logo sin 404: `scripts/build.mjs` (compartido por todos los experimentos) lee `site/brand/logo/` al
  construir, define `__LOGOS__` y quita del HTML las etiquetas de un vector que no existe;
  `ui/logo.tsx` pinta el nombre en letra si falta el archivo. Los vectores ya están en
  `site/brand/logo/` (ver «Marca MorphiqPOS»). Los PNG y WebP de `site/brand/` son la marca del
  laboratorio (el logo cromado en 3D) y aquí no se usan.

**Dónde más se aplicó cada patrón**
- **«El botón que dice lo que falta»** (`aria-disabled` en vez de `disabled`): además de los botones
  de acción, el botón líquido, el `Segmentado` apagado, «Atrás» de la guía, «Cerrar turno», «Cobrar»,
  «Enviar a cocina» y el platillo agotado.
- **«Deshacer» en el aviso** (`avisar({ accion })`): separar mesas, quitar una línea, quitar
  cortesía, «Sale» en cocina, la caja de ejemplo, pegar configuración y restablecer.
- **El blanco de 44 px por pseudo-elemento**: la lista de arriba. **«Más»** en la cápsula del teléfono
  para la dueña.
- **La región viva montada de antemano** (se llena después; así el lector la anuncia): mudanza,
  corte, rendimiento del panel y «Entró X» de la puerta (fuera de `<main>`); los avisos se dicen
  también dentro de la hoja abierta.
- **Calma manda**: un bloque `[data-movimiento='calma']` por cada animación nueva. **Lo que falta no
  se pide** (`__LOGOS__`): la lista se arma al construir.

**Opciones nuevas en el panel.** Ninguna; sólo «Deshacer» en dos que ya existían.

**Cómo se comprobó**
- `npm run build`, `npm run typecheck` y `npm test`. Turnos completos con Playwright (Chromium, fondo
  WebGL por software), midiendo por paso: 27 turnos desde el PIN, los cuatro papeles a 390, 1024 y
  1440 px, en claro y en oscuro (23 en normal, 4 en calma). En todos: ningún error de página ni de
  consola, ningún desborde horizontal, momento y sonido en cada paso, ninguna respuesta ≥ 400 y, en
  calma, ninguna animación de transformación. Los pasos que el guion no pudo dar eran del guion, no
  del POS: se dieron a mano.
- Pruebas de toque a ±21 px en el teléfono; contraste calculado; fotos a 1440, 1024 y 390 px en claro
  y oscuro, normal y calma. Brasa y Humo: la tinta sobre el acento pasa sin cambios (5.9–9.1:1).
- Guía: llega sin desplazar la página (12 combinaciones de persona, tamaño y tema con desplazamiento
  0); pedida desde el engrane recibe el foco y Esc lo devuelve al contenido.
- «Cerrar turno»: Tab llega al botón; Enter o un toque no cierran y llevan al conteo. Regresar una
  comanda del pase (36 px) responde en 44×44. Los menús líquidos («Más acciones», engrane, persona,
  «Más pantallas») caben enteros a 390 y 1024 px, con opciones de 44 px.

**Lo que no se pudo comprobar**
- Nada se oyó: los sonidos se eligieron y nivelaron midiendo los archivos, no de oído.
- La APK no se abrió en un Android y la versión firmada no está publicada (falta el comando de §11.7).
- Safari/iOS y un teléfono de verdad: todo se midió en Chromium. Falta ver con GPU el viaje del lente
  de la barra (~2 s sin ella) y la apertura del panel con el fondo WebGL. El pulido que queda, con
  su archivo, está en `AUDITORIA-UX.md` §5.

### 11.9 APK firmada en el Lab

La app de demostración tiene **llave propia** (no la de depuración ni la de Don Poncho). Certificado
SHA-256: `c1d8d71dc3c5c079860ff35abc9bf03c9c861be808dc7fcadabecf7bf59e8093`. Con ella se firmó `Morphiq-POS-1.0.2.apk` (versión 1.0.2, código 4, 3 504 412 bytes).

- **Dónde vive.** `assets/app/Morphiq-POS-1.0.2.apk`: la construcción la copia a `dist/morphiqpos/assets/app/`
  y se sirve tras el candado, igual que la de `/pet` (ruta exacta en el `matcher` de `middleware.js`; una versión
  nueva se agrega ahí junto con su archivo). El service worker no la guarda: no coincide con nada de lo que cachea.
- **Cómo la ofrece el POS.** En un Android fuera de la app, `src/site/apk.ts` ofrece la del Lab de inmediato y
  luego pregunta al canal de GitHub: si trae una versión **más alta**, gana la del canal; si no existe (404),
  falla o no trae ninguna, se queda la del Lab. El archivo baja con el nombre `Morphiq-POS-1.0.2.apk`.
- **Pendiente, desde la computadora de Miguel.** Crear el release y el canal `canal-morphiqpos` con
  `MORPHIQ_FIRMA` apuntando al archivo de firma de la demo (`firma-morphiqpos.properties`), como en §11.7.

## 12. Marca MorphiqPOS

La marca propia del punto de venta: un ticket blanco inclinado con una «m» de cristal delante y el nombre
«morphiqPOS» en letras dibujadas. Los archivos vienen hechos y se usan tal cual: no se redibujan, recolorean ni
simplifican, y el nombre nunca se escribe con una tipografía parecida (sólo en texto corrido, como «MorphiqPOS»).

### 12.1 Archivos y nombre

- **Logo.** Los 16 SVG en `site/brand/logo/`: `full`, `stack`, `icon` y `word` en claro y oscuro, los tres sobre
  degradado y los tres de una tinta para el ticket. `scripts/build.mjs` los encuentra solo.
- **Ícono.** El oficial es Uva en todos lados (`assets/iconos/`): 16, 32 y 48 con dibujo simplificado y
  `favicon.ico`, 180 sin transparencia para el iPhone, 192, 512, uno *maskable* y la insignia de los avisos de
  Android. Ya no hay script que los genere: si la marca cambia, se cambian los archivos.
- **Las otras paletas** están en `assets/iconos/paletas/` (256 px, WebP, unos 8 KB). Sólo se ven en «Este
  aparato», junto a «Instalar app»: ahí el ícono sigue a la paleta de la pantalla y en oscuro es el de noche. El
  que se instala es siempre Uva.
- **El nombre es «MorphiqPOS»**, junto. Cambió en todo lo que se ve o lee un lector de pantalla. No cambiaron los
  identificadores: la ruta, las claves `morphiqpos-*`, el `id` del manifiesto ni el nombre del `.apk`.
- **Sin red.** El service worker guarda también el `.ico`, las paletas y la animación de la carga.

### 12.2 El logo en la interfaz

- **Cabecera**: `full` en color a 54 px desde 640 px de ancho y a 40 px en el teléfono (cabe completo junto a los
  botones a 390, 360 y 320 px), con la sucursal al lado. A 1194 px mide lo mismo que en la referencia: 15.5 % del
  ancho.
- **Barra lateral**: abierta, `full` a 48 px; plegada, `icon` a la medida exacta que tiene el símbolo dentro del
  `full`. Al plegar, el símbolo no se mueve ni cambia de tamaño: sólo se va el nombre.
- **`alto` es el del dibujo**, no el del archivo: los SVG traen aire para su sombra y `ui/logo.tsx` lo descuenta con
  márgenes negativos. Así el logo empieza en la misma vertical que el título de la pantalla.
- **`ALTO_MINIMO_LETRAS`** va por composición (26 px en `full`, 56 en `stack`, 15 en `word`): por debajo sale el
  `icon`.
- **Pintura `sobre-color`** (todo blanco), para degradados saturados.
- **Contraste.** Se revisó en las seis paletas, claro y oscuro. En claro, el «POS» violeta queda en 2.9:1 sobre Uva y
  Eléctrico y 3.4:1 sobre Brasa: es el más bajo, pero en blanco bajaría a 1.9:1 y en lila a 1.1:1. Se queda la
  pintura normal, sin recuadro detrás.

### 12.3 La entrada (PIN) no cambió

La pantalla del PIN es la de §11.2, idéntica: mismo fondo, colores, teclas, animaciones y textos
(`partes/entrada.css` no se tocó). **Sólo cambió el logo**, en el mismo lugar y del mismo tamaño (30 px de alto). El
encargo de la marca pedía rehacerla sobre el degradado y Miguel lo corrigió: se queda como estaba.

- Comprobado contra la versión anterior a 390, 1194 y 1440 px, en claro y oscuro: 0 píxeles distintos fuera del logo.
- **El vuelo del logo** (`volarLogo` en `site/entrada.tsx`) se adaptó al nuevo: se dibuja del tamaño que tendrá al
  llegar y se achica en la entrada, así aterriza nítido y al relevo nada salta. Hacia la barra plegada viaja con su
  símbolo justo a la medida del `icon` y el nombre se funde en el camino. Al salir, lo mismo al revés.

### 12.4 La pantalla de carga y «Sin internet»

`#arranque` en `index.html`, sus estilos en `styles/app.css` (`.a-arranque`), lo que se decide antes de pintar en
`assets/head.js` y la salida en `site/carga.ts`. Los tiempos, en `CARGA` (`tokens.ts`).

- **El fondo** es el degradado de la marca en CSS: los cinco focos del ícono oficial, con sus mismas medidas, estirados
  a la ventana. Es igual en claro y oscuro y se ve desde el primer cuadro.
- **Animada, sólo la primera vez** que la pestaña abre, con la puerta cerrada y sin «calma»: al centro,
  `icono-entrada-transparente.webp` (el WebM no, porque Safari no respeta su transparencia). Se va cuando la «m» ya
  quedó formada (1.8 s desde que el ícono empieza a moverse) y la entrada tiene su letra y su logo; lo más, 3 s.
- **Se convierte en la entrada.** El símbolo del ícono y el del logo `full` son el mismo dibujo: con sus medidas
  (`ICONO_EN_FULL` en `ui/logo.tsx`) se enciman trazo sobre trazo, el recuadro se disuelve, el símbolo viaja y el
  nombre sale de él al llegar. El degradado se recoge hacia el teclado y se apaga donde está la luz de siempre. La
  entrada llega con sus propios tiempos y en reposo es idéntica: 0 píxeles distintos fuera del logo.
- **Quieta** al recargar, con el turno abierto, en «calma» o con movimiento reducido: el logo `stack` blanco y un
  fundido de 320 ms en cuanto hay algo que ver, sin espera.
- **No estorba.** Un toque o cualquier tecla la salta. Los dígitos cuentan para el PIN, también si se teclean antes de
  que llegue el JS: `head.js` los guarda (y detiene la tecla, para que no cuente dos veces) y `entregarTeclas` se los
  pasa a la entrada. Si el ícono no llegó a los 1.2 s, o falta, queda el logo quieto y no se le espera.
- **Android**: `background_color` y `theme_color` del manifiesto son el lila del centro del degradado (`#b879f2`), así la
  pantalla que pone el sistema al abrir la app pasa a la carga sin cambiar de color. La barra del sistema va con el
  degradado durante la carga y vuelve a la del tema al irse (`ponerBarra` en `prefs.ts`).
- **«Sin internet»** (`standalone/sw.js`): el mismo degradado, el logo `stack` blanco y el mensaje en una tarjeta de
  cristal clara, porque el texto chico en blanco sobre el lila no llega a 4.5:1. El logo se guarda desde la primera
  visita (`site/pwa.ts`); si no está, sale el nombre en texto.

### 12.5 El ticket

Es el de la marca: logo, sucursal, mesa y orden, fecha, platillos en tres columnas, sumas, total grande, QR y «¡Gracias
por tu visita!», entre líneas de guiones. Todo en Geist Mono y una sola tinta (`#141418`) sobre papel blanco, igual en
claro y oscuro.

- **Una sola lista** (`src/ui/papeles.ts`) dice qué lleva cada papel (ticket, corte y hoja de prueba), y de ella salen
  las cuatro versiones: la pantalla (`ui/ticket.tsx`), los bytes de la térmica y el HTML de Windows (`ui/escpos.ts`) y
  la imagen que se comparte (`site/compartir.ts`). No pueden decir cosas distintas. Antes el corte decía una persona en
  la pantalla (quien abrió la caja) y otra en la impresora (quien la cierra): ahora salen las dos en ambos.
- **Lo que no está en la muestra** sale cuando existe, con el mismo estilo: quién atendió, a nombre de quién, descuento,
  propina, pago (y en cuántas partes), cambio y COPIA. Lo que vale cero no se imprime. «Orden» es el folio del cobro.
- **Medidas**: el logo `stack` al 68 % del ancho del papel y el QR a un tercio, igual en 58 y 80 mm (`ANCHO_LOGO` y
  `ANCHO_QR` en `ui/imagenes-papel.ts`). El total, 1.7 veces la letra; en la térmica, el doble, que es lo que sabe hacer.
- **El QR** lleva a `NEGOCIO.qr` (`data/restaurante.ts`): es lo que se cambia por cliente. Lo calcula `uqr` aquí mismo,
  sin servicios de fuera.
- **En la térmica** las letras van como texto y el logo y el QR como imagen (`GS v 0`): blanco y negro puro, del ancho
  del cabezal (384 puntos en 58 mm, 576 en 80, o los del perfil, siempre en múltiplos de 8) y en franjas de 32 filas.
- **Un ticket nunca espera al logo.** Se trae al abrir la pantalla que imprime; si al imprimir no ha llegado, se le
  espera 1.2 s y, si no, sale «MorphiqPOS» en letras. El QR siempre está, porque se calcula. El logo y la letra se
  guardan desde la primera visita (`site/pwa.ts`): sin internet, el papel también sale completo.
- **El HTML de Windows** lleva dentro el logo, el QR y la letra (unos 130 KB) y va centrado en lo que imprime el cabezal
  (48 de 58 mm, 72 de 80). Antes iba pegado a la izquierda y en 58 mm se salía.
- **La letra.** `--font-mono` es Geist Mono en todo el POS, menos en la entrada, que conserva JetBrains Mono en los PIN
  de prueba para no cambiar.
- **Al cambiar de papel hay que probar** las cuatro salidas. Así se comprobó: un cobro corto, uno con todo (cliente,
  descuento, propina, cambio y copia) y uno en tres partes, a 58 y 80 mm; los bytes se decodificaron y dicen lo mismo que
  la pantalla, el HTML también, y `jsqr` lee el QR en las capturas de las cuatro. También con 24 y 42 columnas, con un
  cabezal de 570 puntos y sin el logo.

### 12.6 La portada y lo que falta

- **Portada** (`assets/cover.webp`, 1200×900: la tarjeta de la librería y la imagen del enlace compartido). Es una captura
  real de Día con la navegación «Abajo», en claro y con la paleta Uva puesta en Ajustes: los colores del ícono, no los de
  Día. Si cambia la cabecera o Día, hay que volver a sacarla (con el fondo de verdad, al doble y reducida).
- **Marca vieja**: ya no queda en nada que se vea. «Morphiq POS» con espacio sigue sólo en notas sobre la app de Android,
  que con ese nombre está en `morphiq-pos-apps`, y en un comentario de `entrada.css`, que se dejó sin tocar.

**Pendiente**

- [ ] La APK 1.0.2 lleva el ícono y el nombre viejos hasta que se compile otra (§11.7).
- [ ] Imprimir en una térmica de verdad, de 58 y de 80 mm: que el logo y el QR salgan completos, que el QR se lea en el
      papel y que nada se salga por los lados. Aquí sólo se decodificaron los bytes.
- [ ] El mismo papel por las apps de Windows y Android: con las imágenes pesa unos 40 KB a 80 mm y 20 KB a 58 (antes, 1 KB).
- [ ] La pantalla de carga en un iPhone y un iPad, y el ícono nuevo: la app ya instalada conserva el viejo hasta que se
      quita y se vuelve a agregar.
- [ ] Todo con tarjeta gráfica: aquí el fondo y el vidrio se dibujan sin ella y las animaciones se vieron lentas.

import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Una lista de píldoras de vidrio que se abren, cada una, en una tarjeta: la píldora crece a lo ancho y a lo alto hasta ser una tarjeta con su contenido mientras las demás le hacen espacio, y unos botones de subir y bajar pasan de tarjeta en tarjeta. Su otra forma es un bloque de mosaicos que se separan.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una lista corta de cosas para ver una a la vez, cada una con unas cuantas líneas que decir: los cinco pilares del islam, las características de un producto en una página de presentación, los pasos de un recorrido junto a una imagen.",
        "Preguntas y respuestas, las secciones de una página de configuración, los detalles de un pedido: usa los mosaicos (`variant=\"tiles\"`)."
      ],
      "avoid": [
        "Cambiar entre vistas de una misma cosa, cuando siempre se muestra una: usa Tabs.",
        "Acciones, o un valor para elegir: usa Menu, Dropdown Menu o Select.",
        "Contenido que todos necesitan leer: no lo escondas detrás de algo que haya que presionar."
      ]
    },
    {
      "type": "install",
      "item": "accordion"
    },
    {
      "type": "note",
      "text": "El comportamiento (qué elementos están abiertos, el teclado, los encabezados, ARIA, la búsqueda en la página) viene de UI SDK, así que Accordion necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import {\n  GlassAccordion,\n  GlassAccordionClose,\n  GlassAccordionContent,\n  GlassAccordionItem,\n  GlassAccordionList,\n  GlassAccordionNext,\n  GlassAccordionPrevious,\n  GlassAccordionTrigger,\n} from '@/components/liquid-glass/glass-accordion'\n\n<GlassAccordion>\n  <GlassAccordionPrevious />\n  <GlassAccordionNext />\n\n  <GlassAccordionList>\n    <GlassAccordionItem value=\"salah\">\n      <GlassAccordionTrigger>Salah</GlassAccordionTrigger>\n      <GlassAccordionContent>Cinco oraciones al día, de cara a la Kaaba.</GlassAccordionContent>\n    </GlassAccordionItem>\n    <GlassAccordionItem value=\"sawm\">\n      <GlassAccordionTrigger>Sawm</GlassAccordionTrigger>\n      <GlassAccordionContent>El ayuno de Ramadán, del alba a la puesta del sol.</GlassAccordionContent>\n    </GlassAccordionItem>\n  </GlassAccordionList>\n\n  <GlassAccordionClose />\n</GlassAccordion>"
    },
    {
      "type": "p",
      "text": "Cerrado, cada elemento es una píldora tan ancha como su etiqueta. Presiona una y crece hasta ser una tarjeta en 0.45 s (0.3 s con `tempo=\"quick\"`, y se encoge de regreso en 0.25 s), a lo ancho y a lo alto a la vez, mientras las píldoras de arriba y de abajo le hacen espacio. Su etiqueta se va de inmediato; el contenido llega, subiendo un poco, en cuanto la tarjeta tiene espacio para él. Presiona otra píldora y las dos cambian de lugar. El movimiento es el del Apple Accordion de Chánh Đại (MIT), escrito sobre el cuadro del motor para que el vidrio de cada píldora se dibuje con el tamaño que la píldora tiene en ese cuadro."
    },
    {
      "type": "p",
      "text": "Una tarjeta se cierra con Esc, con `GlassAccordionClose` o al abrir otra: su propia etiqueta desaparece mientras está abierta. `GlassAccordionPrevious` y `GlassAccordionNext` abren el elemento de arriba o de abajo sin cerrar la tarjeta, y se saltan los elementos deshabilitados. Los tres botones sólo se muestran mientras hay una tarjeta abierta, y tú los colocas con clases; omítelos si no los necesitas. Los elementos van dentro de `GlassAccordionList`, y una tarjeta mide como máximo 400 px de ancho y nunca más que el acordeón menos 80 px. `value` y `onValueChange` dicen qué tarjeta está abierta (una lista, como la guarda UI SDK), para mostrar junto a la lista algo que le corresponda."
    },
    {
      "type": "p",
      "text": "Las píldoras llevan el vidrio de todo lo que se abre sobre la página, incluido el panel de Dialog: un tinte del 60% (blanco, o negro en una página oscura), un esmerilado de 10 px y un borde que dobla la página cerca de la orilla. Así que pon el acordeón sobre algo: una imagen, una sección de color, una página de texto. Con `tint`, `blur` y `optics` en `GlassAccordion` pones los tuyos, y el texto sigue el tono del vidrio."
    },
    {
      "type": "h",
      "text": "Mosaicos"
    },
    {
      "type": "demo",
      "id": "glass-accordion-tiles",
      "title": "Un bloque de mosaicos que se separan (variant=\"tiles\")"
    },
    {
      "type": "p",
      "text": "`variant=\"tiles\"` es el acordeón para preguntas y respuestas. Sus elementos son hijos directos del acordeón, sin lista y sin botones. Cerrados, los mosaicos quedan pegados unos a otros como un solo bloque: sólo las esquinas exteriores del bloque son redondas. Presiona una pregunta y su mosaico se separa 10 px de sus vecinos, sus cuatro esquinas se redondean y las esquinas que dan hacia él se redondean también. Su altura se abre con un resorte que se pasa cerca de una décima de su tamaño y se asienta; al cerrarse, se hunde lo mismo por debajo de su altura en reposo y regresa. La respuesta se aclara desde un desenfoque de 2 px mientras aparece. Presionar el mosaico abierto lo cierra, y `bounce={false}` deja que la altura se asiente sin pasarse de su tamaño."
    },
    {
      "type": "code",
      "title": "faq.tsx",
      "code": "<GlassAccordion variant=\"tiles\" defaultValue={['hours']}>\n  <GlassAccordionItem value=\"hours\">\n    <GlassAccordionTrigger>¿Cuándo empieza y termina el ayuno?</GlassAccordionTrigger>\n    <GlassAccordionContent>Del alba a la puesta del sol.</GlassAccordionContent>\n  </GlassAccordionItem>\n  <GlassAccordionItem value=\"fitr\">\n    <GlassAccordionTrigger>¿Qué es el zakat al-fitr?</GlassAccordionTrigger>\n    <GlassAccordionContent>Una caridad que se da antes de la oración del Eid.</GlassAccordionContent>\n  </GlassAccordionItem>\n</GlassAccordion>"
    },
    {
      "type": "h",
      "text": "Más de uno abierto"
    },
    {
      "type": "p",
      "text": "Sólo hay un elemento abierto a la vez. `multiple` permite que varios se queden abiertos: cada píldora es su propia tarjeta, y cada mosaico abierto se separa por su cuenta. `collapsible={false}` mantiene un elemento abierto en todo momento. `value` y `onValueChange` lo controlan; el valor siempre es una lista de los elementos abiertos."
    },
    {
      "type": "code",
      "title": "settings.tsx",
      "code": "const [open, setOpen] = useState(['profile'])\n\n<GlassAccordion variant=\"tiles\" multiple value={open} onValueChange={setOpen}>\n  <GlassAccordionItem value=\"profile\">…</GlassAccordionItem>\n  <GlassAccordionItem value=\"billing\">…</GlassAccordionItem>\n  <GlassAccordionItem value=\"team\" disabled>…</GlassAccordionItem>\n</GlassAccordion>"
    },
    {
      "type": "h",
      "text": "Contenido que la página puede encontrar"
    },
    {
      "type": "p",
      "text": "El contenido cerrado sale de la página. `keepMounted` lo mantiene en el HTML, oculto, para que un rastreador que no ejecuta scripts lo siga leyendo; `hiddenUntilFound` además deja que la búsqueda en la página del navegador encuentre su texto, y el elemento se abre cuando eso pasa. Pon cualquiera de los dos en `GlassAccordion`, para todos los elementos, o en un solo `GlassAccordionContent`."
    },
    {
      "type": "note",
      "text": "Velocidad: la vista previa de arriba tiene un interruptor Normal / Rápido. Rápido usa los tiempos de Emil Kowalski; Normal es la velocidad con la que se hizo el vidrio. Ponla en un solo componente con `tempo`, o para toda la página de una vez con `setGlassTempo('quick')`; la prop manda sobre la página. No hay nada extra que instalar."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "tempo",
          "type": "'default' | 'quick'",
          "default": "'default'",
          "description": "En `GlassAccordion`, con `quick` una tarjeta se abre en 0.3 s y se cierra en 0.25 en lugar de 0.45, y los mosaicos se mueven con un resorte más firme (los tiempos de Emil Kowalski). Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "variant",
          "type": "'pills' | 'tiles'",
          "default": "'pills'",
          "description": "Píldoras que se abren, cada una, en una tarjeta, o un bloque de mosaicos que se separan para que uno se abra."
        },
        {
          "name": "value / defaultValue / onValueChange",
          "type": "string[] / string[] / (value: string[], details) => void",
          "description": "En `GlassAccordion`: los valores de los elementos abiertos. Contrólalos tú o deja que el acordeón maneje su propio estado."
        },
        {
          "name": "multiple",
          "type": "boolean",
          "default": "false",
          "description": "Si varios elementos pueden estar abiertos a la vez."
        },
        {
          "name": "collapsible",
          "type": "boolean",
          "default": "true",
          "description": "Si el elemento abierto se puede cerrar. `false` mantiene uno abierto."
        },
        {
          "name": "disabled",
          "type": "boolean",
          "default": "false",
          "description": "Impide que cualquier elemento se abra o se cierre. En `GlassAccordionItem`: sólo ese elemento."
        },
        {
          "name": "bounce",
          "type": "boolean",
          "default": "true",
          "description": "Mosaicos: si la altura se pasa un poco de su tamaño antes de asentarse."
        },
        {
          "name": "tint / blur / optics",
          "type": "number / number / GlassOptics",
          "default": "0.6 / 10.25",
          "description": "El vidrio, como en Card: cuánto tinte cubre la página, cuánto se esmerila (px) y el ajuste fino."
        },
        {
          "name": "keepMounted / hiddenUntilFound",
          "type": "boolean",
          "default": "false",
          "description": "Mantienen el contenido cerrado en la página, oculto; dejan que la búsqueda en la página lo abra. También en `GlassAccordionContent`, para un solo elemento."
        },
        {
          "name": "controller",
          "type": "AccordionController",
          "description": "De `createAccordionController()`: abre, cierra y alterna elementos desde cualquier parte (`open(value)`, `closeAll()`)."
        },
        {
          "name": "GlassAccordionList className",
          "type": "string",
          "description": "Píldoras: la columna en la que van los elementos (`flex flex-col items-start gap-3`)."
        },
        {
          "name": "GlassAccordionItem value",
          "type": "string",
          "description": "Nombra el elemento en el `value` del acordeón; los botones de subir y bajar sólo pasan a elementos que lo tienen. `onOpenChange` se ejecuta antes de que se abra o se cierre."
        },
        {
          "name": "GlassAccordionItem className",
          "type": "string",
          "description": "Clases para la píldora (sus esquinas son de 28 px; su tamaño lo define el movimiento) o para el mosaico (`px-6` por defecto; sus esquinas de 18 px y los 10 px alrededor de un mosaico abierto los define el movimiento)."
        },
        {
          "name": "GlassAccordionTrigger / GlassAccordionContent className",
          "type": "string",
          "description": "Clases para la etiqueta (la de una píldora: `h-14 ps-3.5 pe-8 text-base font-medium`) y para el contenido (el de una tarjeta: `p-7 text-base`)."
        },
        {
          "name": "GlassAccordionPrevious / Next / Close",
          "type": "props de GlassButton",
          "description": "Píldoras: el propio `GlassButton` del kit, como discos de 36 px. `className` los coloca, `aria-label` los nombra en tu idioma (por defecto `Previous`, `Next`, `Close`) y `children` reemplaza el ícono."
        }
      ]
    },
    {
      "type": "h",
      "text": "Accesibilidad"
    },
    {
      "type": "list",
      "items": [
        "Cada etiqueta es un `<button>` dentro de un encabezado (`h3`), con `aria-expanded` y `aria-controls`; su contenido es una `region` nombrada por la etiqueta.",
        "Píldoras: el foco entra a la tarjeta cuando se abre, y Esc o `GlassAccordionClose` lo devuelven a la píldora. Los botones de subir y bajar conservan el foco, así que presionar uno otra vez sigue avanzando; en un extremo quedan `aria-disabled`, no se quitan.",
        "Mosaicos: Tab pasa de pregunta en pregunta; Enter y Espacio abren y cierran.",
        "El contenido cerrado está fuera de la página, u oculto con `keepMounted`, así que nunca se lee ni recibe el foco mientras está cerrado.",
        "Con movimiento reducido, una tarjeta o un mosaico toma su tamaño de inmediato y el contenido sólo se desvanece. Sin WebGL2, las píldoras y los mosaicos son paneles esmerilados simples."
      ]
    }
  ]
}

export default page

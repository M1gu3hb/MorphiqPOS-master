import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un selector cuya lista brota de su botón como un solo cuerpo de vidrio, se sostiene de un cuello que se estira y se rompe, y se cierra con el mismo movimiento al revés.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Elegir una opción de una lista corta que no debe estorbar hasta que se pida.",
        "Un campo de formulario: el valor se envía bajo el nombre que indique `name`."
      ],
      "avoid": [
        "De dos a cinco opciones que caben en una línea: usa Tabs.",
        "Un ajuste de encendido y apagado: usa Switch.",
        "Varios en una misma pantalla: una lista que se estira es un momento; un formulario lleno de ellas es ruido."
      ]
    },
    {
      "type": "install",
      "item": "select"
    },
    {
      "type": "note",
      "text": "El comportamiento (teclado, búsqueda al escribir, foco, posición, ARIA) viene de UI SDK, así que Select necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassSelect } from '@/components/liquid-glass/glass-select'\n\nconst [speed, setSpeed] = useState<string | null>(null)\n\n<GlassSelect\n  label=\"Entrega\"\n  placeholder=\"Elige una velocidad\"\n  value={speed}\n  onValueChange={setSpeed}\n  options={[\n    { value: 'standard', label: 'Estándar' },\n    { value: 'express', label: 'Exprés' },\n    { value: 'pickup', label: 'En tienda', disabled: true },\n  ]}\n/>"
    },
    {
      "type": "p",
      "text": "Al abrirse, la lista brota de todo el botón, el cuello entre ambos se estira y se rompe, las dos mitades reciben la sacudida y las opciones llegan una tras otra. El cierre es la apertura al revés, cuadro por cuadro; si lo vuelves a abrir a medio camino, sigue desde ahí. El botón lleva el vidrio de Button, con su luz y su sombra. En cuanto el cuello se suelta, la lista se asienta en el esmerilado de Card, sin luz propia: una línea delgada dibuja su borde y una sombra suave la despega de la página. El vidrio es transparente, así que necesita algo detrás que doblar."
    },
    {
      "type": "h",
      "text": "Un elemento emergente propio"
    },
    {
      "type": "p",
      "text": "El estiramiento no está atado a un selector. `GlassPopup`, que viene con él, le da el mismo movimiento a cualquier control y a la superficie que abre (un menú, un Popover):"
    },
    {
      "type": "code",
      "title": "menu.tsx",
      "code": "import { GlassPopupAnchor, GlassPopupSurface, useGlassPopup } from '@/components/liquid-glass'\n\nconst popup = useGlassPopup()\n\n<MenuTrigger data-glass-host className=\"rounded-full px-5 h-12 bg-white/60 dark:bg-white/10\">\n  <GlassPopupAnchor popup={popup} />\n  Opciones\n</MenuTrigger>\n<MenuContent data-glass-popup data-glass-skip sideOffset={12} className=\"rounded-3xl p-1.5\">\n  <GlassPopupSurface popup={popup} />\n  <div role=\"menu\">\n    <MenuItem style={{ '--glass-i': 0 }}>Cambiar nombre</MenuItem>\n    <MenuItem style={{ '--glass-i': 1 }}>Duplicar</MenuItem>\n  </div>\n</MenuContent>"
    },
    {
      "type": "list",
      "items": [
        "`GlassPopupAnchor` es el primer hijo del control (marcado con `data-glass-host`); `GlassPopupSurface` es el primer hijo del contenido (marcado con `data-glass-popup`).",
        "El contenido lleva `data-open` mientras está abierto y `data-ending-style` mientras se cierra, y sigue montado hasta que terminan sus animaciones: así lo hacen los elementos emergentes de UI SDK.",
        "Los elementos son `role=\"option\"`, `role=\"menuitem\"` o `data-glass-item`; `--glass-i` es el lugar de cada uno en la fila.",
        "La superficie toma sus esquinas de la propia clase `rounded-*` del contenido; deja unos 12 px entre ella y el control para el cuello."
      ]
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
          "description": "En `GlassSelect`, con `quick` se abre en 250 ms y se cierra en 200 (los tiempos de Emil Kowalski): el mismo movimiento, más rápido. Si se omite: el tempo de la página (`setGlassTempo`) o, si no hay, `default`, la velocidad con la que se hizo."
        },
        {
          "name": "label",
          "type": "ReactNode",
          "description": "La etiqueta del campo, ligada al botón."
        },
        {
          "name": "options",
          "type": "{ value: string; label: ReactNode; disabled?: boolean }[]",
          "description": "Las opciones, en orden."
        },
        {
          "name": "value",
          "type": "string | null",
          "description": "El valor seleccionado (controlado). `null` = nada seleccionado."
        },
        {
          "name": "defaultValue",
          "type": "string | null",
          "description": "El valor inicial cuando el selector maneja su propio estado."
        },
        {
          "name": "onValueChange",
          "type": "(value: string | null) => void",
          "description": "Se llama con el valor nuevo."
        },
        {
          "name": "placeholder",
          "type": "string",
          "description": "Se muestra en el botón mientras no hay nada seleccionado."
        },
        {
          "name": "name",
          "type": "string",
          "description": "Envía el valor con un formulario bajo este nombre."
        },
        {
          "name": "disabled",
          "type": "boolean",
          "default": "false",
          "description": "Atenuado y sin interacción."
        },
        {
          "name": "className",
          "type": "string",
          "description": "Clases para el campo (etiqueta y botón); por defecto mide 16rem de ancho."
        },
        {
          "name": "useGlassPopup({ matchWidth })",
          "type": "boolean",
          "default": "false",
          "description": "Elemento emergente propio: mantiene la superficie exactamente igual de ancha que su control."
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
        "Un botón `combobox` que abre un `listbox` (el patrón select de WAI-ARIA), etiquetado por `label`.",
        "Las flechas, Inicio y Fin recorren las opciones, escribir una letra salta a una coincidencia, Enter selecciona, y Esc cierra y devuelve el foco al botón. Las opciones deshabilitadas se saltan.",
        "Con movimiento reducido, la lista se abre y se cierra al instante, sin estirarse ni sacudirse.",
        "Sin WebGL2 es una lista esmerilada simple."
      ]
    }
  ]
}

export default page

import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Una casilla de verificación bajo una tapa de vidrio transparente: la casilla y su marca siempre se ven a través de la lente.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Elegir cualquier número de elementos en una lista o un formulario.",
        "Aceptar algo que se envía después."
      ],
      "avoid": [
        "Un ajuste que surte efecto de inmediato: usa Switch.",
        "Una sola opción entre varias: usa Tabs."
      ]
    },
    {
      "type": "install",
      "item": "checkbox"
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { Checkbox } from '@/components/liquid-glass/controls/Checkbox'\n\nconst [remember, setRemember] = useState(true)\n\n<Checkbox label=\"Recordar este dispositivo\" checked={remember} onChange={setRemember} />"
    },
    {
      "type": "p",
      "text": "La tapa de vidrio está ahí también en reposo, no sólo al presionarla. Necesita UI SDK, como Slider."
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "checkbox-colors",
      "title": "Colores"
    },
    {
      "type": "p",
      "text": "`color` es la casilla mientras está marcada; sin él, la casilla usa el azul del kit. La marca se queda blanca."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "checked",
          "type": "boolean",
          "default": "true",
          "description": "Marcada o no."
        },
        {
          "name": "onChange",
          "type": "(checked: boolean) => void",
          "description": "Se llama con el estado nuevo."
        },
        {
          "name": "label",
          "type": "string",
          "default": "'Remember this device'",
          "description": "Texto junto a la casilla; con una cadena vacía, la casilla queda sola."
        },
        {
          "name": "description",
          "type": "string",
          "description": "Una segunda línea, más discreta, bajo la etiqueta."
        },
        {
          "name": "name",
          "type": "string",
          "description": "Se envía con este nombre junto con el formulario que lo contiene."
        },
        {
          "name": "shape",
          "type": "'rounded' | 'circle'",
          "default": "'rounded'",
          "description": "Un cuadrado redondeado o un círculo."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg'",
          "default": "'md'",
          "description": "Tamaño de la casilla: 18, 22 o 28 px."
        },
        {
          "name": "color",
          "type": "string",
          "default": "'#3291FF'",
          "description": "La casilla mientras está marcada: un color hex, `rgb()` o con nombre, no una variable de CSS."
        },
        {
          "name": "theme",
          "type": "'light' | 'dark'",
          "description": "Sustituye el tema de la página para esta casilla."
        },
        {
          "name": "disabled",
          "type": "boolean",
          "default": "false",
          "description": "Atenuada y sin interacción."
        },
        {
          "name": "swell",
          "type": "number",
          "default": "1.18",
          "description": "Cuánto crece la tapa mientras se presiona."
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
        "Un `<button role=\"checkbox\">` con `aria-checked`: Espacio la marca y la desmarca.",
        "`label` es un `<label>` de verdad, ligado al botón.",
        "Con movimiento reducido, la marca y la tapa cambian sin resortes."
      ]
    }
  ]
}

export default page

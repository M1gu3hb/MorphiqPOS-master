import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un interruptor de encendido y apagado cuya perilla se hincha en una lente transparente mientras cruza el riel.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Un ajuste que surte efecto de inmediato: Wi-Fi, notificaciones, modo oscuro."
      ],
      "avoid": [
        "Una opción que se guarda después con un formulario: usa Checkbox.",
        "Más de dos estados: usa Tabs."
      ]
    },
    {
      "type": "install",
      "item": "switch"
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { Switch } from '@/components/liquid-glass/controls/Switch'\n\nconst [on, setOn] = useState(false)\n\n<Switch label=\"Notificaciones\" description=\"Alertas y sonidos\" checked={on} onChange={setOn} />"
    },
    {
      "type": "p",
      "text": "Tócalo para cambiarlo, o mantén presionada la perilla y arrástrala al otro lado. Necesita UI SDK, como Slider."
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "switch-colors",
      "title": "Colores"
    },
    {
      "type": "p",
      "text": "`color` es el riel mientras está encendido; sin él, el interruptor usa el azul del kit. La perilla se queda blanca. Sin `onChange`, un interruptor guarda su propio estado, a partir de `checked`."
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
          "default": "false",
          "description": "Encendido o apagado."
        },
        {
          "name": "onChange",
          "type": "(checked: boolean) => void",
          "description": "Se llama con el estado nuevo."
        },
        {
          "name": "label",
          "type": "string",
          "default": "'Notifications'",
          "description": "Texto junto al interruptor; con una cadena vacía, el interruptor queda solo."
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
          "name": "labelSide",
          "type": "'left' | 'right'",
          "default": "'right'",
          "description": "De qué lado va la etiqueta."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg'",
          "default": "'md'",
          "description": "Altura del riel: 22, 28 o 36 px."
        },
        {
          "name": "color",
          "type": "string",
          "default": "'#3291FF'",
          "description": "El riel mientras está encendido: un color hex, `rgb()` o con nombre, no una variable de CSS."
        },
        {
          "name": "theme",
          "type": "'light' | 'dark'",
          "description": "Sustituye el tema de la página para este interruptor."
        },
        {
          "name": "disabled",
          "type": "boolean",
          "default": "false",
          "description": "Atenuado y sin interacción."
        },
        {
          "name": "lensScale",
          "type": "number",
          "default": "1.55",
          "description": "Tamaño de la lente en movimiento respecto de la perilla en reposo."
        },
        {
          "name": "refraction / knobBounce",
          "type": "number",
          "default": "26 / 0.3",
          "description": "Cuánto dobla la lente el riel; cuánto se pasa la perilla antes de asentarse."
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
        "Un `<button role=\"switch\">` con `aria-checked`: Espacio y Enter lo cambian.",
        "`label` es un `<label>` de verdad, ligado al botón.",
        "Con movimiento reducido, la perilla simplemente salta."
      ]
    }
  ]
}

export default page

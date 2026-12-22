import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un control deslizante con perilla de vidrio: una píldora pequeña en reposo que se abre en una lente ancha mientras la sostienes.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Elegir un valor en un rango continuo: volumen, brillo, opacidad."
      ],
      "avoid": [
        "Números exactos que el usuario debe escribir: usa un campo numérico.",
        "Confirmar una acción: para eso está Slide to Confirm."
      ]
    },
    {
      "type": "install",
      "item": "slider"
    },
    {
      "type": "note",
      "text": "Slider, Switch y Checkbox los dibuja su propio renderizador, en WebGL2 puro, sin librería de gráficos, y toman su comportamiento (el teclado, la etiqueta, el campo que lee un formulario) de UI SDK: `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación agrega ambos; UI SDK está en beta, así que se agrega en la versión exacta con la que se construyó."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'\n\nconst [volume, setVolume] = useState(60)\n\n<RangeSlider label=\"Volumen\" value={volume} onChange={setVolume} />"
    },
    {
      "type": "p",
      "text": "Arrastra el vidrio, o presiona el riel para llevarlo ahí. Mientras lo sostienes, la píldora se hincha en una lente transparente que dobla el riel y el relleno que tiene debajo, y se aplasta y se estira según su velocidad; al soltarlo, regresa como un resorte a la píldora pequeña."
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "range-slider-colors",
      "title": "Colores"
    },
    {
      "type": "p",
      "text": "`color` es la parte llena del riel; sin él, el control usa el azul del kit. La perilla se queda blanca en reposo y es vidrio transparente mientras la sostienes."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "value",
          "type": "number",
          "default": "50",
          "description": "El valor actual."
        },
        {
          "name": "onChange",
          "type": "(value: number) => void",
          "description": "Se llama con el valor nuevo."
        },
        {
          "name": "min / max / step",
          "type": "number",
          "default": "0 / 100 / 1",
          "description": "El rango y su paso."
        },
        {
          "name": "label",
          "type": "string",
          "default": "'Volume'",
          "description": "Etiqueta sobre el riel; una cadena vacía la oculta."
        },
        {
          "name": "name",
          "type": "string",
          "description": "Envía el valor con este nombre junto con el formulario que lo contiene."
        },
        {
          "name": "showValue",
          "type": "boolean",
          "default": "true",
          "description": "Muestra el valor junto a la etiqueta."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg' | 'xl'",
          "default": "'md'",
          "description": "Altura del riel: 8, 12, 18 o 26 px; el vidrio escala con ella."
        },
        {
          "name": "startIcon / endIcon",
          "type": "IconName | 'none'",
          "default": "'none'",
          "description": "Íconos en cada extremo del riel."
        },
        {
          "name": "color",
          "type": "string",
          "default": "'#3291FF'",
          "description": "La parte llena del riel: un color hex, `rgb()` o con nombre, no una variable de CSS."
        },
        {
          "name": "theme",
          "type": "'light' | 'dark'",
          "description": "Sustituye el tema de la página para este control."
        },
        {
          "name": "restFrost",
          "type": "number",
          "default": "1",
          "description": "La perilla en reposo: 1 = una píldora blanca, 0 = vidrio transparente. Sostenida, siempre es vidrio transparente."
        },
        {
          "name": "lensScale",
          "type": "number",
          "default": "1",
          "description": "El tamaño de la lente mientras sostienes la perilla: 1 es la lente completa; baja hasta 0.57, donde no es más alta que la perilla en reposo. Su óptica se encoge con ella."
        },
        {
          "name": "refraction",
          "type": "number",
          "default": "37",
          "description": "Cuánto dobla la lente lo que tiene debajo."
        },
        {
          "name": "dispersion / rimIntensity / magnification",
          "type": "number",
          "default": "0.12 / 0.55 / 0",
          "description": "Las franjas de color, la luz del borde y el aumento de la lente."
        },
        {
          "name": "motionStretch / motionSmoothing",
          "type": "number",
          "default": "3 / 30",
          "description": "Cuánto se aplasta y se estira con la velocidad; qué tan de cerca sigue el vidrio."
        },
        {
          "name": "pressSpeed / pressBounce",
          "type": "number",
          "default": "16 / 0.4",
          "description": "El resorte que abre y cierra la lente."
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
        "Un control de rango nativo hace el trabajo: funcionan las flechas, Inicio, Fin, Re Pág y Av Pág, y los lectores de pantalla anuncian el valor.",
        "`label` le da nombre al control.",
        "Con movimiento reducido, el vidrio se mueve sin resortes."
      ]
    }
  ]
}

export default page

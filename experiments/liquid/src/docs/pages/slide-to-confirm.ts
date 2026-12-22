import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un riel para deslizar y confirmar. Arrastra su perilla de vidrio hasta el final para ejecutar una acción deliberada; si la sueltas antes, regresa como un resorte.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una acción de rutina que un toque accidental no debe disparar: enviar dinero, pagar, desbloquear, iniciar un turno.",
        "Interfaces pensadas primero para el celular, donde un gesto horizontal deliberado sustituye a un diálogo de confirmación."
      ],
      "avoid": [
        "Acciones que se deshacen fácilmente: usa GlassButton.",
        "Una acción asíncrona que puede empezar con una sola presión: usa GlassActionButton.",
        "Consecuencias que hay que leer antes: usa un diálogo."
      ]
    },
    {
      "type": "install",
      "item": "slide-to-confirm"
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassSlideToConfirm } from '@/components/liquid-glass'\n\n<GlassSlideToConfirm\n  pendingLabel=\"Enviando\"\n  successLabel=\"Enviado\"\n  errorLabel=\"No se envió, desliza para reintentar\"\n  onConfirm={send} // devuelve la promesa\n>\n  Desliza para enviar $1,500\n</GlassSlideToConfirm>"
    },
    {
      "type": "h",
      "text": "El flujo"
    },
    {
      "type": "list",
      "items": [
        "**En reposo.** La perilla descansa al inicio como vidrio blanco esmerilado; la instrucción está escrita en el riel, tenue, y una banda de luz la cruza una y otra vez (`shimmer`).",
        "**Arrastre.** La perilla se vuelve vidrio transparente y dobla el relleno y la etiqueta por donde pasa; su flecha se queda en su lugar, en el color de texto del relleno. Se mantiene redonda mientras la sostienes, y la velocidad la estira en la dirección de su recorrido. El relleno la sigue un instante atrás, unido a la perilla por un puente que se adelgaza conforme se separan, y el riel y el relleno se hinchan alrededor de la perilla como una membrana. Si la empujas contra el inicio, la pared cede un poco, y ahí la perilla se mantiene redonda.",
        "**Soltar antes de tiempo.** Por debajo de `threshold`, la perilla regresa como un resorte; la cola del relleno la sigue y se absorbe tras ella.",
        "**El final.** Una perilla llevada hasta el final confirma ahí mismo, sin esperar a que se levante el dedo.",
        "**En curso.** Pasado el umbral, la perilla llega al final, el riel se recoge en un anillo a su alrededor y `pendingLabel` aparece a su lado mientras un indicador de carga ocupa el lugar de la flecha, hasta que termina la promesa de `onConfirm`.",
        "**Éxito.** El vidrio blanco toma el color del relleno y el trazo de la flecha se dobla en una palomita, junto a `successLabel`; la perilla se hincha y se asienta mientras aparece la palomita. Se queda confirmado, a menos que definas `resetAfter`: entonces primero se abre el riel, con `successLabel` yéndose junto con su borde, y la perilla vuela de regreso tras él, aplastándose un poco al llegar contra el inicio.",
        "**Error.** Si `onConfirm` falla, el riel se vuelve a abrir, la perilla regresa y `errorLabel` sustituye la instrucción hasta el siguiente deslizamiento."
      ]
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-slide-to-confirm-compact",
      "title": "Un relleno, y una acción que tarda un momento"
    },
    {
      "type": "p",
      "text": "`fill={false}` deja el riel desnudo: la perilla no arrastra ningún relleno y sólo dobla la etiqueta, con su ícono oscuro en una página clara y blanco en una oscura; entonces `fillClassName` sólo colorea el éxito. `mirror` hace que el borde de la perilla sostenida refleje la página alrededor del riel, así que un vecino colorido (el botón naranja de la vista previa al inicio de esta página) ilumina el borde que tiene enfrente, y el ícono de adentro brilla. Ambos están apagados a menos que los pidas: la perilla sólo refleja mientras es transparente, nunca en reposo."
    },
    {
      "type": "p",
      "text": "Colorea el relleno con `fillClassName`: su `bg-*` es el relleno, y su `text-*` es la etiqueta escrita encima y el ícono de la perilla mientras el vidrio es transparente. En reposo, la perilla siempre es vidrio blanco esmerilado con un ícono oscuro (un disco blanco plano sin WebGL2). El control ocupa todo el ancho de su contenedor, así que define el ancho en un elemento padre o con `className`."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "children",
          "type": "string",
          "description": "La instrucción del riel y el nombre accesible del control deslizante."
        },
        {
          "name": "onConfirm",
          "type": "() => unknown",
          "description": "Obligatoria. Se ejecuta cuando la perilla llega al final; devuelve una promesa para seguir en curso hasta que termine."
        },
        {
          "name": "onConfirmError",
          "type": "(error) => void",
          "description": "Se llama cuando `onConfirm` falla; la perilla regresa como un resorte."
        },
        {
          "name": "pendingLabel",
          "type": "string",
          "description": "Se escribe junto al indicador de carga mientras corre `onConfirm`."
        },
        {
          "name": "successLabel",
          "type": "string",
          "description": "Se escribe junto a la palomita tras el éxito."
        },
        {
          "name": "errorLabel",
          "type": "string",
          "description": "Sustituye la instrucción tras un fallo, hasta el siguiente deslizamiento."
        },
        {
          "name": "threshold",
          "type": "number",
          "default": "0.9",
          "description": "Fracción del riel que la perilla debe pasar para que al soltarla se confirme. Llegar al final confirma sin necesidad de soltar."
        },
        {
          "name": "resetAfter",
          "type": "number",
          "default": "0",
          "description": "Milisegundos tras un éxito antes de que el riel se vuelva a abrir. Con `0` se queda confirmado."
        },
        {
          "name": "hint",
          "type": "boolean",
          "default": "true",
          "description": "Le da un empujoncito a la perilla cada pocos segundos hasta que alguien la toca. Se apaga con movimiento reducido."
        },
        {
          "name": "shimmer",
          "type": "boolean",
          "default": "true",
          "description": "La etiqueta se ve tenue y una banda de luz la cruza, en reposo y mientras se arrastra la perilla. `false` deja la etiqueta simple. Se apaga con movimiento reducido."
        },
        {
          "name": "icon",
          "type": "ReactNode",
          "default": "chevron",
          "description": "El ícono de la perilla en reposo."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg' | 'xl'",
          "default": "'md'",
          "description": "Altura del riel de 40, 48, 56 o 96 px."
        },
        {
          "name": "fillClassName",
          "type": "string",
          "default": "'bg-[#3291FF] text-white'",
          "description": "Clases del relleno: su color y el color del texto encima de él."
        },
        {
          "name": "fill",
          "type": "boolean",
          "default": "true",
          "description": "`false` deja el riel desnudo: sin relleno detrás de la perilla; `fillClassName` sólo colorea el éxito."
        },
        {
          "name": "mirror",
          "type": "boolean",
          "default": "false",
          "description": "El borde de la perilla sostenida refleja la página alrededor del riel: un vecino colorido ilumina el borde que tiene enfrente, y el ícono brilla."
        },
        {
          "name": "disabled",
          "type": "boolean",
          "default": "false",
          "description": "Atenúa el control e ignora el puntero y el teclado."
        },
        {
          "name": "className",
          "type": "string",
          "description": "Ancho y posición del riel."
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
        "Un `role=\"slider\"` real, nombrado por su etiqueta, con `aria-valuenow` siempre al paso de la perilla.",
        "Las flechas del teclado mueven la perilla en décimos, Re Pág y Av Pág en cuartos, Inicio la regresa y Fin confirma. Mantener presionado Espacio o Enter la desliza hasta el final; soltar la tecla antes de tiempo la regresa como un resorte.",
        "Una región con `role=\"status\"` anuncia las etiquetas de en curso, de éxito y de error. Mientras está en curso o confirmado, el control es `aria-disabled`.",
        "El éxito nunca es sólo color: la flecha se convierte en palomita y la etiqueta se escribe a su lado.",
        "En pantallas táctiles, el desplazamiento vertical de la página sigue funcionando sobre el control. Con movimiento reducido, cada estado aparece de inmediato."
      ]
    }
  ]
}

export default page

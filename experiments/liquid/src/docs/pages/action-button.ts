import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un botón para una sola acción asíncrona. Su flecha flota aparte como una gota de vidrio; al presionarlo, la gota se funde con el cuerpo y ahí se queda.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Una sola acción asíncrona y definitiva cuyo resultado va en el propio botón: Desplegar, Publicar, Agregar al carrito, Suscribirse.",
        "Acciones que se quedan hechas: el «Desplegado ✓» ya fundido es el nuevo estado de la página."
      ],
      "avoid": [
        "Enlaces simples y acciones instantáneas: usa GlassButton.",
        "Ir y venir entre dos estados: usa GlassTabs.",
        "Más de uno por pantalla: la gota es el único efecto viscoso del kit; resérvala para algo especial."
      ]
    },
    {
      "type": "install",
      "item": "action-button"
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassActionButton } from '@/components/liquid-glass'\n\n<GlassActionButton\n  material=\"tinted\"\n  className=\"bg-neutral-900 text-white\"\n  pendingLabel=\"Desplegando\"\n  successLabel=\"Desplegado\"\n  onAction={deploy} // devuelve la promesa\n>\n  Desplegar\n</GlassActionButton>"
    },
    {
      "type": "h",
      "text": "El flujo"
    },
    {
      "type": "list",
      "items": [
        "**En reposo.** La flecha flota separada del cuerpo, como una gota de vidrio aparte.",
        "**Al presionar.** La gota se estira de regreso sobre un puente viscoso y se funde con el cuerpo.",
        "**En curso.** Un solo cuerpo: la etiqueta se transforma en `pendingLabel` y un indicador de carga gira donde estaba la flecha, hasta que termina la promesa de `onAction`.",
        "**Éxito.** Sigue siendo un solo cuerpo: `successLabel` y una palomita que se dibuja sola. Al llegar, el vidrio se hincha como si tuviera el puntero encima y estuviera presionado a la vez, se ilumina desde el centro igual que al presionarlo y estira consigo la etiqueta y la palomita; las suelta un momento después de que entra la etiqueta. Se queda fundido, a menos que definas `resetAfter`.",
        "**Error.** Si `onAction` falla, la gota se vuelve a separar, `errorLabel` ocupa el lugar de la etiqueta hasta la siguiente vez que lo presiones y `onActionError` recibe el error.",
        "**Empezar de nuevo.** Cambia `resetKey` y la gota se vuelve a separar desde cualquier estado. No vuelvas a montar el botón con `key`: eso lo regresa en seco."
      ]
    },
    {
      "type": "h",
      "text": "Ejemplos"
    },
    {
      "type": "demo",
      "id": "glass-action-button-reset",
      "title": "Reinicio tras el éxito, y una acción que falla"
    },
    {
      "type": "p",
      "text": "Con `resetAfter={2400}` la gota se vuelve a separar 2.4 segundos después de un éxito, lista para que lo presiones otra vez. Con `icon`, cualquier ícono puede ser la gota; el indicador de carga y la palomita ya vienen incluidos."
    },
    {
      "type": "h",
      "text": "Una acción que hace girar la página"
    },
    {
      "type": "p",
      "text": "Algunas acciones cambian todo lo que hay en pantalla: Publicar, Pagar, Iniciar sesión. Dale `sweep` a ese único botón. Mientras corre la acción, la página se inclina hacia donde vendrá la ola (la parte superior de la pantalla, salvo que `from` diga otra cosa) y el botón muestra su `pendingLabel` y su indicador de carga; cuando la acción tiene éxito, un golpe inclina la página aún más, una ola de color cruza la pantalla y, detrás de ella, el éxito ya llegó y la página es la siguiente. El botón al inicio de esta página lo tiene, como un anillo que se abre desde debajo del botón (`from: 'center'`) en cuatro azules propios (`colors`): presiona «Desplegar en producción»."
    },
    {
      "type": "code",
      "title": "publish.tsx",
      "code": "<GlassActionButton\n  pendingLabel=\"Publicando\"\n  successLabel=\"Publicado\"\n  onAction={publish}                                   // lo que espera la página\n  sweep={{\n    change: () => router.push('/published'),           // lo que hace girar la página\n    from: 'top',                                       // o bottom, left, right, center\n    colors: ['#cb30e0', '#ff2d55', '#ff8d28', '#ffcc00'],\n  }}\n>\n  Publicar\n</GlassActionButton>"
    },
    {
      "type": "p",
      "text": "Es Sweep (`sweepPage` de `glass-sweep.ts`) llamado desde el botón: `onAction` es el trabajo que espera la página, y `sweep.change` es lo que la hace girar, una navegación o una actualización de estado (el botón la aplica al instante por ti). `from` y `colors` son los de Sweep, y por defecto toman los de `SWEEP`; `sweep` solo, sin `change`, hace cruzar la banda sobre la página tal como está. La página tiene un segundo y medio para inclinarse por pronto que termine la acción, así que reserva `sweep` para una acción que valga esa espera. Una acción que falla suelta la página sin hacerla girar. Donde no se puede reproducir ningún giro (movimiento reducido, sin WebGL, sin transiciones de vista), el botón se comporta como sin `sweep`, y `change` se llama de todos modos. Es el mismo movimiento que la demo de publicación de glimm (glimm.dev, MIT), de la que se portó Sweep."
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
          "type": "ReactNode",
          "description": "La etiqueta en reposo y el nombre accesible del botón."
        },
        {
          "name": "onAction",
          "type": "() => unknown",
          "description": "Obligatoria. Se ejecuta al presionar; devuelve una promesa para seguir en curso hasta que termine."
        },
        {
          "name": "onActionError",
          "type": "(error) => void",
          "description": "Se llama cuando `onAction` falla; el botón vuelve al reposo."
        },
        {
          "name": "pendingLabel",
          "type": "ReactNode",
          "default": "children",
          "description": "La etiqueta mientras corre `onAction`."
        },
        {
          "name": "successLabel",
          "type": "ReactNode",
          "default": "children",
          "description": "La etiqueta después del éxito."
        },
        {
          "name": "errorLabel",
          "type": "ReactNode",
          "default": "children",
          "description": "Sustituye la etiqueta en reposo tras un fallo, hasta la siguiente vez que se presione. Di qué salió mal y que al presionar se vuelve a intentar."
        },
        {
          "name": "resetAfter",
          "type": "number",
          "default": "0",
          "description": "Milisegundos antes de volver a separarse tras un éxito. Con `0` se queda fundido."
        },
        {
          "name": "resetKey",
          "type": "unknown",
          "description": "Cámbiala para volver al reposo: la gota se vuelve a separar. El resultado de una acción en curso se descarta."
        },
        {
          "name": "icon",
          "type": "ReactNode",
          "default": "arrow",
          "description": "El ícono de la gota en reposo."
        },
        {
          "name": "sweep",
          "type": "boolean | { change?: () => unknown; from?: SweepFrom; colors?: string[] | null; tune?: Partial<typeof SWEEP> }",
          "default": "false",
          "description": "Hace girar la página tras un éxito: mientras corre la acción, la página se inclina hacia donde vendrá la ola; luego una ola de color cruza la pantalla con el éxito, y detrás lo que hizo `change`. `from`, `colors` y `tune` (valores de `SWEEP` sólo para este giro) funcionan como en Sweep."
        },
        {
          "name": "material",
          "type": "'clear' | 'tinted'",
          "default": "'clear'",
          "description": "Como en GlassButton."
        },
        {
          "name": "size",
          "type": "'sm' | 'md' | 'lg'",
          "default": "'md'",
          "description": "Altura de 32, 40 o 48 px."
        },
        {
          "name": "…rest",
          "type": "atributos de <button>",
          "description": "Se pasan al `<button>` (menos `onClick`: usa `onAction`)."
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
        "Un `<button>` real: Enter y Espacio ejecutan la acción.",
        "En curso pone `aria-busy`, y en curso o terminado pone `aria-disabled` en lugar de `disabled`, para que el foco se quede en el botón.",
        "Una región con `role=\"status\"` anuncia las etiquetas de en curso y de éxito.",
        "Con movimiento reducido, la gota y las etiquetas cambian sin animación, y `sweep` no reproduce nada: la página simplemente cambia."
      ]
    }
  ]
}

export default page

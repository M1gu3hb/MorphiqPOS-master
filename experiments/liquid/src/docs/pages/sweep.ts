import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Una página que gira tras una ola de color: mientras corre el trabajo, la página se inclina hacia donde vendrá la ola y, al terminar, un golpe la inclina aún más; una ola cruza la pantalla, doblando y desenfocando la página a su paso y dejando su color en los bordes, y detrás ya está la página siguiente. Tú eliges de dónde viene y de qué color es.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "El paso que cambia todo lo que hay en pantalla: iniciar sesión, pagar, abrir el producto desde su página de presentación.",
        "Una página que primero tiene que esperar algo (una ruta que carga, una petición): la inclinación es la espera, y la ola sale cuando termina.",
        "El final de un Slide to Confirm: la página empieza a inclinarse mientras la perilla todavía se arrastra (`pullPage`)."
      ],
      "avoid": [
        "Cada enlace y cada pestaña: ocupa toda la pantalla durante dos segundos. La navegación normal simplemente navega.",
        "Algo que cambia sólo una parte de la página: un Dialog, un Popover o un Accordion se abren donde están.",
        "Noticias que nadie pidió: eso es Toast. Su página se inclina de la misma manera, y sigue siendo la misma página."
      ]
    },
    {
      "type": "install",
      "item": "sweep"
    },
    {
      "type": "note",
      "text": "Sweep no necesita ningún paquete y no es un componente de React: es una función que llamas. El giro es una transición de vista (la API View Transitions), y la ola y la inclinación se dibujan con WebGL. Donde falta alguna de las dos, o con el movimiento reducido activado, `sweepPage` no reproduce nada y devuelve `false`: cambia tú la página, como hacen los ejemplos. Trae su propio CSS, que se agrega a la página en el primer giro."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "open.tsx",
      "code": "import { GlassButton } from '@/components/liquid-glass'\nimport { sweepFrom, sweepPage } from '@/components/liquid-glass/glass-sweep'\n\nfunction open(button: Element) {\n  const work = router.preloadRoute({ to: '/app' })      // lo que espera la página\n  const change = () => router.navigate({ to: '/app' })  // lo que la hace girar\n  // false: aquí no se reproduce nada (movimiento reducido, sin WebGL, sin transiciones de vista).\n  if (!sweepPage({ ...sweepFrom(button), work, change })) work.then(change)\n}\n\n<GlassButton onClick={(event) => open(event.currentTarget)}>Abrir la app</GlassButton>"
    },
    {
      "type": "p",
      "text": "`sweepFrom(control)` le da al giro lo que necesita del control que se presionó: el punto hacia el que se inclina la página, que es de donde vendrá la ola (el lugar de ese lado de la pantalla alineado con el control, o el control mismo para un anillo), y el propio control, que se queda tal cual mientras la página se inclina. `work` es una promesa que la página espera. La página se inclina mientras ésta tarde, un segundo y medio como mínimo, y un golpe la inclina aún más cuando termina. Luego corre `change`, dentro de una transición de vista: haga lo que haga (una navegación, una actualización de estado aplicada con `flushSync`), la página nueva tiene que estar ahí cuando `change` regrese o su promesa se resuelva. La ola cruza, con la página vieja todavía delante y la nueva detrás, y una onda sale del control a través de la página vieja. La página nueva ya se puede presionar en cuanto el frente de la ola sale de la pantalla, y una presión, un desplazamiento o una tecla terminan el giro al instante. Se reproduce un giro a la vez, y lo que se presionó no acepta una segunda presión hasta que termina el giro (queda `inert` mientras tanto). Un `work` que falla suelta la página sin hacerla girar."
    },
    {
      "type": "h",
      "text": "De dónde viene y sus colores"
    },
    {
      "type": "p",
      "text": "`from` es de dónde viene la ola: `top` (el valor por defecto), `bottom`, `left` o `right` mandan un frente a través de la pantalla desde ese lado; `center`, en cambio, abre un anillo desde debajo del control: la ola rodea el control, nunca pasa por encima, y el control se queda al frente hasta que el anillo lo deja atrás. La página se inclina hacia el mismo lugar de donde viene la ola, así que el doblez y la luz son una misma cosa. `colors` son cuatro colores tuyos, en hexadecimal; `null` es la paleta propia del kit (cian, azul, índigo, morado). La ola recorre los cuatro, leídos de su parte trasera a su frente: profundo, vivo, claro, pálido. El pálido va por delante del frente, y el profundo lo sigue detrás. Dáselos a una sola llamada, o defínelos una vez para toda la app en `SWEEP`, el objeto del que cada giro lee sus valores por defecto. Elige abajo y reprodúcelo: un juego llena los cuatro colores, y cada uno de los cuatro se puede cambiar. Lo que ves es lo que te da la llamada que aparece debajo del botón."
    },
    {
      "type": "demo",
      "id": "glass-sweep-options",
      "title": "Elige un lado y cuatro colores, y luego reprodúcelo"
    },
    {
      "type": "code",
      "title": "sweep.ts",
      "code": "import { SWEEP, sweepFrom, sweepPage } from '@/components/liquid-glass/glass-sweep'\n\n// De la parte trasera de la estela a su frente: profundo, vivo, claro, pálido.\nconst GREEN = ['#0d4d1e', '#3fae2a', '#86d44a', '#e4f5dc']\n\n// Para una sola llamada:\nsweepPage({ ...sweepFrom(button, 'left'), colors: GREEN, work, change })\n\n// O una vez, para todos los giros de la app:\nSWEEP.from = 'left'\nSWEEP.colors = GREEN"
    },
    {
      "type": "h",
      "text": "Después de deslizar"
    },
    {
      "type": "p",
      "text": "Un Slide to Confirm se arrastra antes de confirmarse, y la página puede inclinarse con el arrastre: `pullPage(slider)` recoge un poco la página mientras avanza la perilla, y la devuelve junto con la perilla si la sueltas antes de tiempo. El `sweepPage` que llama el `onConfirm` del control continúa desde donde éste dejó la página. Dale el propio control, el elemento con `role=\"slider\"`. Si una caja alrededor del control está marcada con `data-sweep-keep`, la página se inclina alrededor de esa caja en lugar de sólo alrededor del riel: la sombra de la perilla sostenida cae fuera del riel, y la foto de la página la cortaría ahí. Lo que esté arriba del control y se mueva solo (una marquesina) se marca con `data-sweep-above`, y la inclinación se detiene antes de llegar ahí."
    },
    {
      "type": "code",
      "title": "hero.tsx",
      "code": "import { useEffect, useRef } from 'react'\n\nimport { GlassSlideToConfirm } from '@/components/liquid-glass'\nimport { pullPage, sweepFrom, sweepPage } from '@/components/liquid-glass/glass-sweep'\n\nconst slide = useRef<HTMLDivElement>(null)\nconst slider = () => slide.current?.querySelector('[role=\"slider\"]')\n\n// La página se inclina mientras se arrastra la perilla. Lo que devuelve la detiene.\nuseEffect(() => {\n  const control = slider()\n  if (control) return pullPage(control)\n}, [])\n\nconst open = () => {\n  const work = router.preloadRoute({ to: '/app' })\n  const change = () => router.navigate({ to: '/app' })\n  const control = slider()\n  if (!control || !sweepPage({ ...sweepFrom(control), work, change })) work.then(change)\n  return work  // el control muestra su indicador de carga hasta entonces\n}\n\n// Espacio para la sombra de la perilla: la página se inclina alrededor de esta caja.\n<div ref={slide} data-sweep-keep=\"\" className=\"rounded-[80px] px-8 pt-3 pb-16\">\n  <GlassSlideToConfirm onConfirm={open}>Desliza para abrir</GlassSlideToConfirm>\n</div>"
    },
    {
      "type": "h",
      "text": "Los valores"
    },
    {
      "type": "p",
      "text": "Lo que cruza la pantalla es una ola (`SWEEP.look`, `'wave'`): dobla y desenfoca la página a lo largo de su frente, lanza partículas por delante y deja su color en los bordes de la pantalla, y la página nueva es la propia página justo detrás. Es Distortion Waves de Jakub Antalik (libraries.dev/waves, MIT), con sus dos archivos incorporados completos al kit (`glass-wave-model.ts`, `glass-wave-renderer.ts`); sus propios valores van en `SWEEP.wave`, encima de los valores por defecto de su tipo, y `SWEEP.letGo` es lo que tarda la página en soltarse mientras la ola se va. Donde no hay WebGL2, en su lugar se reproduce la banda que la precedió. Todo lo demás del giro es un número en `SWEEP`, que se lee al empezar cada giro: cuánto tiempo se inclina la página (`gather`), qué tan inclinada espera y hasta dónde la lleva el golpe (`hold`, `strike`), la onda que sale del control (`ripple`, `rippleRun`), lo que tardan la página en soltarse y la banda en cruzar (`release`, `run`), qué tan angosta y qué tan curva es la banda (`tight`, `curve`), su luminosidad en una página clara y en una oscura (`brightness`, `dim`), la estela que deja una banda con colores propios, la línea de su frente y las motas de luz que lleva (`wake`, `line`, `dots`; con `wake` en 0, esa banda es una cresta como la de la paleta, con sus cuatro colores fundidos entre sí), y cuánto recoge la página un Slide to Confirm (`drag`). Cada uno está descrito en `glass-sweep.ts`. Están afinados en conjunto: cambia uno a la vez, y no los toques si el giro ya se ve bien. El movimiento está portado de glimm (glimm.dev, MIT); lo que se tomó de ahí y lo que cambia está escrito al principio del archivo."
    },
    {
      "type": "h",
      "text": "Un giro propio"
    },
    {
      "type": "p",
      "text": "Un giro de una app puede ser distinto de los demás sin tocar `SWEEP`: `tune` acepta cualquiera de sus valores sólo para esa llamada. El cambio de tema de este sitio es un giro así. Es la demo de cambio de tema de glimm (glimm.dev/demos/theme, MIT), con los valores de esa demo: la página se inclina por completo en 620 ms sin nada que esperar, el tema cambia y una banda más angosta tarda 2.7 s en bajar, con el tema nuevo detrás. Un `hold` que no sea menor que `strike` no deja lugar para el golpe: entonces la página se suaviza y la banda alcanza toda su fuerza con la propia inclinación. Hay dos valores para un giro como éste, y vienen apagados por defecto. `soft` deja que la página vieja se funda con la nueva bajo la banda (en medios anchos de la banda, a cada lado de su cresta; 0 corta la página vieja a lo largo de la cresta), algo que necesita un giro entre una página clara y una oscura: ahí un corte se ve como una línea. `dusk` oscurece un poco el resto de la página mientras se inclina. `palette` es la paleta de cosenos que lee la banda cuando `colors` es `null`."
    },
    {
      "type": "code",
      "title": "theme.ts",
      "code": "import { sweepFrom, sweepPage } from '@/components/liquid-glass/glass-sweep'\n\n// La demo de tema de glimm: una inclinación rápida sin golpe, una banda angosta, un borde suave.\nconst TURN = { gather: 620, hold: 1, strike: 1, snap: 440, release: 220, run: 2700, tight: 28, curve: 0.12, alpha: 1.1, brightness: 1.15, dim: 1.15, swell: 0.15, tones: 0, soft: 1.2, dusk: 0.09 }\n\nfunction turnTheme(next: 'light' | 'dark', button: Element) {\n  const change = () => document.documentElement.setAttribute('data-theme', next)\n  if (!sweepPage({ ...sweepFrom(button, 'top'), tune: TURN, work: Promise.resolve(), change })) change()\n}"
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "sweepPage(options)",
          "type": "(options) => boolean",
          "description": "Hace girar la página tras una ola. Devuelve `false` cuando no se reproduce nada (movimiento reducido, sin WebGL, sin transiciones de vista, una página oculta o un giro que ya está en pantalla): en ese caso `change` no se llama."
        },
        {
          "name": "work",
          "type": "Promise<unknown>",
          "description": "Lo que espera la página. Se inclina mientras esto tarde (`SWEEP.gather` ms como mínimo), y la ola sale cuando termina. Si se rechaza, la página se suelta y no gira nada."
        },
        {
          "name": "change",
          "type": "() => unknown",
          "description": "Hace girar la página. Corre dentro de la transición de vista, así que se espera lo que devuelva, 200 ms como máximo: una página que tarda más no se retiene bajo una imagen fija, y la ola pasa sobre ella en cuanto está ahí."
        },
        {
          "name": "from",
          "type": "'top' | 'bottom' | 'left' | 'right' | 'center'",
          "default": "SWEEP.from (top)",
          "description": "De dónde viene la ola: un lado de la pantalla, o `center`, un anillo que se abre desde `at`, debajo del control."
        },
        {
          "name": "colors",
          "type": "string[] | null",
          "default": "SWEEP.colors (null)",
          "description": "Cuatro colores tuyos (en hexadecimal), leídos de la parte trasera de la ola a su frente: profundo, vivo, claro, pálido. `null` es la paleta del kit."
        },
        {
          "name": "at",
          "type": "{ x: number; y: number }",
          "description": "El punto del área visible hacia el que se inclina la página, en px de CSS. `sweepFrom` da el punto de donde viene la ola: el lugar de ese lado de la pantalla alineado con el control, o el centro del control con `center`."
        },
        {
          "name": "keep",
          "type": "Element",
          "description": "El elemento que se presionó: se queda tal cual, vivo, mientras la página se inclina a su alrededor, y no acepta presiones hasta que termina el giro. `sweepFrom` da el control, o la caja a su alrededor marcada con `data-sweep-keep`."
        },
        {
          "name": "under",
          "type": "Element | null",
          "default": "keep",
          "description": "El elemento debajo del cual sale un anillo (`center`): la ola lo rodea, y se queda al frente hasta que el anillo lo deja atrás. `sweepFrom` da el control mismo. `null`: no se aparta nada, y el anillo también cruza lo que se presionó (para vidrio transparente, que de otro modo sería un hueco en la ola)."
        },
        {
          "name": "span",
          "type": "number",
          "description": "Hasta dónde llega la inclinación, en px de CSS. Por defecto: el lado más corto de la pantalla. `sweepFrom` la detiene antes de cualquier cosa arriba del control marcada con `data-sweep-above`."
        },
        {
          "name": "above",
          "type": "number",
          "description": "Una línea del área visible por encima de la cual no llega la inclinación, en px de CSS desde su borde superior: lo que corre solo ahí arriba (una marquesina) no se toca. `sweepFrom` da la parte inferior de cualquier cosa arriba del control marcada con `data-sweep-above`."
        },
        {
          "name": "tune",
          "type": "Partial<typeof SWEEP>",
          "description": "Valores de `SWEEP` sólo para este giro (ver «Un giro propio»). `from` y `colors` tienen prioridad sobre él."
        },
        {
          "name": "sweepFrom(control, from?)",
          "type": "(Element, from?) => { at, keep, under, span, above, from }",
          "description": "Lo que recibe un giro que sale de un control, listo para pasarlo con `...` a `sweepPage`. El punto es de donde viene la ola: en un lado, el lugar de ese lado alineado con el control; con `center`, el centro del control o, en un Slide to Confirm, el extremo de su riel, donde terminó el deslizamiento."
        },
        {
          "name": "pullPage(slider, from?)",
          "type": "(Element, from?) => () => void",
          "description": "La página se inclina mientras se arrastra un Slide to Confirm, antes de su giro; `slider` es el elemento con `role=\"slider\"`. Devuelve lo que la detiene."
        },
        {
          "name": "warmSweep(control?, from?)",
          "type": "(Element?, from?) => () => void",
          "description": "Prepara por adelantado lo que necesita el primer giro, mientras la página está inactiva: la foto de la página para la inclinación y los sombreadores de la inclinación y de la ola. Si se preparan cuando hacen falta por primera vez, se preparan a mitad del gesto, y el primer giro pierde cuadros que una repetición no pierde. `pullPage` la llama por su cuenta, `SWEEP.warm` ms después de que se llama a `pullPage` (0: nunca); llámala tú para un giro que empieza desde un botón. Devuelve lo que la detiene."
        },
        {
          "name": "SWEEP",
          "type": "object",
          "description": "Los valores por defecto que lee cada giro al empezar: `from`, `colors` y los números del giro (ver arriba)."
        }
      ]
    }
  ]
}

export default page

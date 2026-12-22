import type { Use } from '../parts'

// Morphiq Originals · Patrones de app: los datos de cada receta (el problema, los pasos, cuándo no
// usarla y qué hace sin movimiento). El texto admite `código` y **negritas** (se pinta con <Inline>).

/** Qué tanto de la pantalla mueve una receta. */
export type Level = 'Pantalla' | 'Regional' | 'Local'

export type PatternMeta = {
  /** Ancla de la sección: #guardar. */
  id: string
  /** Número en monoespaciada: «01». */
  index: string
  title: string
  /** Una línea para el índice. */
  short: string
  /** Lo que usa, en monoespaciada. */
  api: string
  level: Level
  uses: Use[]
  /** El problema que resuelve. */
  problem: string
  /** La receta, en pasos cortos. */
  steps: string[]
  /** Qué pasa con movimiento reducido o sin WebGL2. */
  still: string
  /** Cuándo no usarla. */
  avoid: string
}

export const PATTERNS = {
  guardar: {
    id: 'guardar',
    index: '01',
    title: 'Guardar con peso',
    short: 'El guardado que cierra un trabajo largo, con un giro al confirmarse.',
    api: 'GlassActionButton · sweep',
    level: 'Pantalla',
    uses: ['CRM', 'POS', 'App'],
    problem:
      'Un «Guardar» que no responde con claridad deja la duda: ¿se guardó o no? La persona vuelve a presionar, recarga la página o sale con miedo de perder lo que hizo.',
    steps: [
      'Pasa la petición a `onAction`: mientras el servidor responde, la página se inclina hacia el botón y el botón dice **Guardando**.',
      'En `sweep.change` aplica lo que cambia en pantalla (el estado «Todo guardado», la hora). Corre dentro del giro, detrás de la ola.',
      'Si falla, `errorLabel` dice qué pasó y que tocar otra vez reintenta; `deny` marca el botón.',
      'Cambia `resetKey` en cuanto se vuelva a editar: el botón regresa a su estado inicial.',
    ],
    still: 'Sin movimiento, el botón pasa por Guardando y Guardado y el estado de la página cambia al instante.',
    avoid: 'En guardados automáticos o campo por campo: ahí basta un «Guardado» discreto (receta 11).',
  },
  deshacer: {
    id: 'deshacer',
    index: '02',
    title: 'Deshacer',
    short: 'Archivar sin preguntar y ofrecer la vuelta atrás durante seis segundos.',
    api: 'GlassToaster · fly',
    level: 'Regional',
    uses: ['App', 'CRM', 'POS'],
    problem:
      'Pedir confirmación para cada acción reversible cansa, y la gente termina aceptando sin leer. Es mejor hacerla al momento y ofrecer **Deshacer**: más rápido para quien acertó y un salvavidas para quien se equivocó.',
    steps: [
      'Quita el elemento en cuanto se toca **Archivar** y guarda su posición.',
      'Muestra un aviso con `action: { label: \'Deshacer\' }` y una duración generosa (6 s).',
      'Al deshacer, regresa el elemento invisible a su lugar y lanza `fly` desde el botón del aviso; hazlo visible en `onLand`.',
      'Confirma en el servidor cuando el aviso se cierre por tiempo, no antes.',
    ],
    still: 'Sin movimiento no viaja ninguna gota: el pedido reaparece en su lugar al tocar Deshacer.',
    avoid: 'En lo que no se puede revertir (un cobro, un correo enviado): ahí va una confirmación explícita (receta 03).',
  },
  eliminar: {
    id: 'eliminar',
    index: '03',
    title: 'Eliminar manteniendo presionado',
    short: 'Una confirmación física para lo que no tiene vuelta atrás.',
    api: 'useHold',
    level: 'Regional',
    uses: ['CRM', 'POS'],
    problem:
      'Un «¿Estás seguro?» se acepta por reflejo. Borrar un cliente con su historial pide una intención sostenida: mantener presionado 1.4 s no pasa por accidente, y soltar a tiempo cancela.',
    steps: [
      'Conecta el botón con `useHold`, que devuelve la `ref`. No le pongas `onClick`.',
      'Dibuja el avance dentro del botón con `onProgress` (de 0 a 1): el botón queda vivo mientras la página se recoge.',
      'En `onDone` borra; en `onCancel` aclara que no pasó nada.',
      'Avisa que también sirve con teclado: Espacio o Intro sostenidos confirman igual.',
    ],
    still: 'Sin movimiento la página no se recoge, pero el avance se dibuja igual y `onDone` llega al completarse.',
    avoid: 'En lo frecuente o reversible: sostener cada vez se vuelve un castigo.',
  },
  formulario: {
    id: 'formulario',
    index: '04',
    title: 'Formulario con validación',
    short: 'Al enviar con errores, un «no» hacia el primer campo inválido.',
    api: 'deny',
    level: 'Regional',
    uses: ['CRM', 'App'],
    problem:
      'Un formulario que falla en silencio, o que pinta todo de rojo a la vez, deja a la persona buscando qué corregir. El error tiene que llevar la mirada al primer campo y decir, junto a él, cómo arreglarlo.',
    steps: [
      'Valida al enviar y ordena los errores en el orden de los campos.',
      'Llama `deny(primerCampo, { change })`: los mensajes se aplican en `change`, antes de que la página se recoja.',
      'Enfoca ese campo y une cada mensaje con `aria-describedby` y `aria-invalid`.',
      'Después del primer envío, revalida al escribir: cada error se va en cuanto se corrige.',
    ],
    still: 'Sin movimiento aparece un borde rojo en la orilla de la pantalla (sólo opacidad); los mensajes y el foco son los mismos.',
    avoid: 'Mientras se escribe: no niegues un campo a medio llenar.',
  },
  conexion: {
    id: 'conexion',
    index: '05',
    title: 'Sin conexión / Conectado',
    short: 'Una banda ámbar al perder la señal y una verde al recuperarla.',
    api: 'scan',
    level: 'Pantalla',
    uses: ['POS', 'App'],
    problem:
      'Cuando la señal se va, la app parece normal hasta que algo falla. Quien vende en ruta necesita saber al instante que trabaja sin conexión, que nada se pierde y cuándo se envió todo.',
    steps: [
      'Escucha `offline` y `online` de la ventana (o el estado de tu cliente HTTP).',
      'Al perderla: `scan(\'top\', { tone: \'aviso\', change })` y una franja fija que dice qué pasa con lo que se registre.',
      'Al volver: `scan(\'top\', { tone: \'exito\', work: sincronizar() })`: la página espera inclinada mientras se envía la cola.',
      'Confirma con números («3 pedidos enviados») y quita la franja verde a los pocos segundos.',
    ],
    still: 'Sin movimiento no cruza ninguna banda: las franjas aparecen al instante, con el mismo texto.',
    avoid: 'En cortes de un segundo: espera 2 o 3 s antes de declarar «Sin conexión».',
  },
  onboarding: {
    id: 'onboarding',
    index: '06',
    title: 'Onboarding en tres pasos',
    short: 'Cada «Siguiente» cambia de vista dentro de un giro corto.',
    api: 'turn · sweepPage',
    level: 'Pantalla',
    uses: ['App', 'POS'],
    problem:
      'Un onboarding que sólo cambia el texto se siente como un formulario. Cada paso es una escena nueva: el cambio tiene que notarse, ir en la dirección correcta y durar poco, porque se ve una sola vez.',
    steps: [
      'Cambia de paso dentro de `change`: la vista nueva aparece detrás de la ola.',
      'Da dirección: **Siguiente** gira desde la derecha y **Atrás** desde la izquierda.',
      'Acorta el giro con `tune` (`gather: 380` y una ola de 1.6 s): nadie espera.',
      'Cierra con el resultado: el último paso gira en verde desde el botón.',
    ],
    still: 'Sin movimiento la vista cambia al momento; los puntos siguen diciendo en qué paso vas.',
    avoid: 'En pestañas o en los pasos de un formulario largo: ahí el cambio es local.',
  },
  pin: {
    id: 'pin',
    index: '07',
    title: 'Inicio de sesión con PIN',
    short: 'Un «no» seco al fallar y un giro al entrar.',
    api: 'deny · turn',
    level: 'Pantalla',
    uses: ['POS'],
    problem:
      'En una caja, el PIN se escribe rápido y sin mirar. Si falla, el error tiene que sentirse sin leerlo; si entra, el cambio de pantalla tiene que confirmar que el turno quedó abierto.',
    steps: [
      'Cuenta los dígitos; con el cuarto, verifica.',
      'Si falla: `deny(puntos, { change })` vacía el PIN y dice cuántos intentos quedan.',
      'Si entra: `turn(puntos, { work: verificar(), change })`: la página espera inclinada y gira hacia el inicio.',
      'Acepta el teclado físico (dígitos y Retroceso): en mostrador muchos lo usan.',
    ],
    still: 'Sin movimiento: el borde rojo al fallar y el cambio directo al entrar.',
    avoid: 'En el desbloqueo frecuente de la misma persona en el mismo turno: ahí basta el cambio directo.',
  },
  actualizar: {
    id: 'actualizar',
    index: '08',
    title: 'Actualizar arrastrando',
    short: 'La página cede al jalarla y lo nuevo llega con una onda.',
    api: 'leanPage',
    level: 'Regional',
    uses: ['App', 'POS'],
    problem:
      'Jalar para actualizar es un gesto a ciegas: si la pantalla no responde al dedo, nadie sabe cuánto falta ni si soltó a tiempo. La página tiene que ceder con el jalón, avisar cuando basta y esperar mientras llegan los datos.',
    steps: [
      'Con el primer movimiento abre `leanPage` en el indicador (`keep`): la foto de la página se toma una sola vez.',
      'Sube `lean()` con el jalón, con resistencia; al llegar al umbral, el indicador dice **Suelta para actualizar**.',
      'Al soltar, sostén la inclinación mientras llegan los datos.',
      'Con los datos en pantalla abre una inclinación nueva (foto nueva) y suéltala con `ripple`: lo nuevo llega con la onda.',
    ],
    still: 'Sin movimiento el indicador sigue al dedo y la lista se actualiza igual; también con el botón **Actualizar**.',
    avoid: 'En listas que ya se actualizan solas en tiempo real: ahí el gesto sobra.',
  },
  cargar: {
    id: 'cargar',
    index: '09',
    title: 'Cargar → mostrar',
    short: 'Un esqueleto quieto que se revela con una banda cuando llegan los datos.',
    api: 'scan',
    level: 'Pantalla',
    uses: ['CRM', 'POS'],
    problem:
      'Los esqueletos que brillan en bucle cansan y no dicen nada. Mejor un esqueleto quieto, una página que se inclina mientras espera y un solo momento de llegada: la banda cruza y los datos aparecen detrás.',
    steps: [
      'Dibuja el esqueleto con la forma real del panel, sin brillo ni pulso.',
      'Llama `scan(\'top\', { work: cargar(), change })`: la página se inclina hacia arriba mientras responde.',
      'En `change` pon los datos: aparecen detrás de la banda, todos a la vez.',
      'Lo que cambia después (el periodo, un filtro) es local: los números ruedan y la pantalla no se mueve.',
    ],
    still: 'Sin movimiento los datos reemplazan al esqueleto en cuanto llegan.',
    avoid: 'En cargas de menos de 300 ms: muestra los datos directo, sin esqueleto.',
  },
  noche: {
    id: 'noche',
    index: '10',
    title: 'Modo noche',
    short: 'El tema cambia con un giro que sale del control que lo pidió.',
    api: 'turnTheme · sweepPage',
    level: 'Pantalla',
    uses: ['POS', 'App'],
    problem:
      'Cambiar de tema de golpe es un fogonazo, sobre todo de noche frente a un mostrador oscuro. El cambio tiene que salir del control que se tocó y recorrer la pantalla, para que se entienda qué pasó.',
    steps: [
      'Aplica el tema en `change`: una sola función que cambia `data-theme` y guarda la preferencia.',
      'Haz que salga del control: `sweepFrom(control, \'center\')`, con la banda bajando desde arriba.',
      'Precalienta al acercarse (`onPointerEnter`, `onFocus`).',
      'Si no hubo giro (`false`), aplica el tema directo.',
    ],
    still: 'Sin movimiento el tema cambia al instante, sin destello.',
    avoid: 'En el cambio automático por horario: si nadie lo pidió, cambia sin giro.',
  },
  ajustes: {
    id: 'ajustes',
    index: '11',
    title: 'Ajustes que se guardan solos',
    short: 'Switch, slider y GlassSelect con un «Guardado» discreto, sin efectos de pantalla.',
    api: 'Switch · RangeSlider · GlassSelect',
    level: 'Local',
    uses: ['POS', 'App'],
    problem:
      'Un botón «Guardar» al final de los ajustes obliga a recordar qué cambió. Cada control guarda al momento y muestra su efecto en vivo; la confirmación es un texto discreto, porque cambiar un ajuste es frecuente y no merece mover la pantalla.',
    steps: [
      'Usa los controles del kit: `Switch`, `RangeSlider` y `GlassSelect` siguen el tema de la página solos.',
      'Guarda cada cambio al momento (el slider, al soltarlo o tras una pausa corta).',
      'Muestra el resultado en vivo: el ticket de ejemplo cambia con la propina.',
      'Confirma con «Guardado · 13:24» junto al título, sin aviso ni giro.',
    ],
    still: 'Igual con y sin movimiento. Sin WebGL2, `Switch` y `RangeSlider` no se dibujan (su vidrio es todo el control): la demo cambia a controles planos nativos.',
    avoid: 'En ajustes con consecuencias (cambiar el régimen fiscal, borrar datos): esos llevan confirmación.',
  },
} satisfies Record<string, PatternMeta>

export type PatternId = keyof typeof PATTERNS

/** En el orden de la página. */
export const ORDER: PatternId[] = ['guardar', 'deshacer', 'eliminar', 'formulario', 'conexion', 'onboarding', 'pin', 'actualizar', 'cargar', 'noche', 'ajustes']

import type { Use } from '@/originals/parts'

// Morphiq Originals · Efectos de pantalla: la ficha de cada efecto. La usan el índice de arriba y el
// encabezado de cada sección, así que los dos dicen siempre lo mismo.

/**
 * Qué tanto de la pantalla mueve un efecto (la escalera de intensidad):
 * - Pantalla: el momento del negocio; la página entera gira, se hunde o la cruza una banda.
 * - Regional: un evento con peso que no cambia de pantalla; la página se recoge hacia un punto.
 * - Local: una herramienta o una reacción chica, sin mover la página.
 */
export type Level = 'Pantalla' | 'Regional' | 'Local'

export type EffectMeta = {
  /** El ancla de la sección: /liquid/efectos#cobrar. */
  id: string
  /** Número en el índice: «01». */
  index: string
  /** El verbo: lo que hace la persona (o el sistema) en ese momento. */
  verb: string
  /** El nombre del efecto. */
  name: string
  /** La llamada, tal como se escribe. */
  call: string
  level: Level
  uses: readonly Use[]
  /** Una línea para el índice. */
  summary: string
  /** Lo que pasa en la pantalla. */
  description: string
  /** Momentos de negocio concretos. */
  moments: readonly string[]
}

export const EFFECTS = [
  {
    id: 'cobrar',
    index: '01',
    verb: 'Cobrar',
    name: 'Giro de éxito',
    call: "turn({ tone: 'exito' })",
    level: 'Pantalla',
    uses: ['POS', 'App'],
    summary: 'El banco aprueba y la pantalla entera lo confirma en verde.',
    description:
      'La página se inclina hacia el botón mientras el banco responde, recibe un golpe al aprobarse y un anillo verde cruza toda la pantalla con el recibo ya detrás. Si el banco rechaza, no hay giro: la página se suelta y el «no» lo dice en el mismo ticket.',
    moments: ['Pago con tarjeta aprobado en la terminal', 'Transferencia SPEI confirmada', 'Pedido pagado desde la app'],
  },
  {
    id: 'rechazar',
    index: '02',
    verb: 'Rechazar',
    name: 'Giro de error',
    call: "turn({ tone: 'error' })",
    level: 'Pantalla',
    uses: ['App', 'POS'],
    summary: 'Un rechazo que cambia de pantalla: corto, seco y en rojo.',
    description:
      'El mismo giro con otra forma: la inclinación espera más, el golpe llega seco y la ola roja es breve y casi sin partículas. Úsalo sólo cuando el rechazo lleva a otra pantalla; si te quedas en la misma, es un «no».',
    moments: ['Tarjeta rechazada en el checkout de la app', 'Pago fallido que lleva a otra forma de pago', 'Sesión vencida que regresa al inicio'],
  },
  {
    id: 'negar',
    index: '03',
    verb: 'Negar',
    name: 'El «no»',
    call: 'deny()',
    level: 'Regional',
    uses: ['POS', 'CRM', 'App'],
    summary: 'PIN incorrecto: tirón, sacudida y borde rojo, sin salir de la pantalla.',
    description:
      'La página da un tirón seco hacia el campo y tiembla de lado a lado; el campo tiembla un poco más y un borde rojo se enciende en la orilla de la pantalla. Medio segundo y listo. Para validar al vuelo, sólo el campo.',
    moments: ['PIN de supervisor incorrecto', 'Tarjeta rechazada en el mismo ticket', 'RFC o correo inválido (sólo el campo)'],
  },
  {
    id: 'recibir',
    index: '04',
    verb: 'Recibir',
    name: 'Latido',
    call: 'pulse()',
    level: 'Regional',
    uses: ['POS', 'CRM', 'App'],
    summary: 'Entra un pedido: la página late hacia donde llegó.',
    description:
      'La página se recoge un instante hacia el contador, se suelta y una onda corre desde ahí. El número ya subió cuando la página late: el cambio va antes de la foto.',
    moments: ['Pedido nuevo en la pantalla de cocina', 'Prospecto nuevo en la bandeja del CRM', 'Abono registrado en la cuenta de un cliente'],
  },
  {
    id: 'agregar',
    index: '05',
    verb: 'Agregar',
    name: 'Gota que viaja',
    call: 'fly()',
    level: 'Regional',
    uses: ['POS', 'CRM', 'App'],
    summary: 'Una gota de vidrio lleva el producto hasta el carrito.',
    description:
      'Una gota de vidrio real sale del producto, viaja en arco estirándose con la velocidad y se funde con el botón del carrito, que se enciende y late. El total cambia al aterrizar.',
    moments: ['Agregar un producto al carrito', 'Mover un trato a Ganado', 'Archivar un ticket o un correo'],
  },
  {
    id: 'cancelar',
    index: '06',
    verb: 'Cancelar',
    name: 'Mantén para confirmar',
    call: 'useHold()',
    level: 'Regional',
    uses: ['POS', 'CRM'],
    summary: 'Lo que no tiene vuelta atrás se sostiene; la página se recoge hacia tu dedo.',
    description:
      'Mientras sostienes, la página se recoge hacia el botón, cada vez más rápido. Si sueltas antes, regresa con un resorte; si completas, recibe el golpe. Funciona con el dedo, el mouse o Espacio sostenido.',
    moments: ['Cancelar una venta ya registrada', 'Cerrar la caja del día', 'Eliminar un cliente del CRM'],
  },
  {
    id: 'escanear',
    index: '07',
    verb: 'Escanear',
    name: 'Banda que cruza',
    call: 'scan()',
    level: 'Pantalla',
    uses: ['POS', 'CRM'],
    summary: 'Una banda de luz cruza la pantalla mientras los datos se ponen al día.',
    description:
      'Una banda angosta y rápida cruza la pantalla desde la orilla que elijas, sin cambiar de página: las existencias se actualizan cuando pasa. Para lotes y sincronizaciones, no para cada lectura.',
    moments: ['Sincronizar inventario entre sucursales', 'Recibir un lote completo con el lector', 'Importar contactos de un CSV'],
  },
  {
    id: 'notificar',
    index: '08',
    verb: 'Notificar',
    name: 'Aviso que inclina',
    call: '<GlassToaster />',
    level: 'Regional',
    uses: ['POS', 'CRM', 'App'],
    summary: 'El aviso llega a su esquina y la página se inclina hacia ella.',
    description:
      'La página se hunde hacia la esquina donde va a aparecer el aviso, el aviso sube de ahí y una onda recorre la pantalla cuando la página se suelta. La esquina dice de dónde viene la noticia.',
    moments: ['Transferencia SPEI recibida', 'Pedido en línea nuevo', 'Existencia baja en un producto'],
  },
  {
    id: 'celebrar',
    index: '09',
    verb: 'Celebrar',
    name: 'Giro de oro',
    call: "turn({ tone: 'oro' })",
    level: 'Pantalla',
    uses: ['CRM', 'POS'],
    summary: 'Meta alcanzada: más partículas, más grandes y más lejos.',
    description:
      'El giro de celebración: golpe completo y una ola dorada con el doble de partículas, más grandes y más lejos. Para lo que pasa pocas veces al mes; si se celebra todo, nada se celebra.',
    moments: ['El trato que cruza la meta del trimestre', 'Récord de ventas del día', 'Primer pedido de un cliente grande'],
  },
  {
    id: 'turno',
    index: '10',
    verb: 'Cambiar de turno',
    name: 'Anochecer y amanecer',
    call: "turn({ tone: 'noche' })",
    level: 'Pantalla',
    uses: ['POS', 'App'],
    summary: 'El tema cambia con el turno: anochece desde arriba, amanece desde abajo.',
    description:
      'Una ola índigo baja desde arriba y deja el tema oscuro detrás; al amanecer, la misma forma pausada sube desde abajo en oro. Cambia el tema de todo el sitio, como lo haría la caja al empezar la noche.',
    moments: ['Iniciar el turno de noche en la caja', 'Cerrar el día con el corte', 'Modo nocturno de una app de reparto'],
  },
  {
    id: 'bloquear',
    index: '11',
    verb: 'Bloquear',
    name: 'Candado de vidrio',
    call: '<GlassLock />',
    level: 'Pantalla',
    uses: ['POS', 'App'],
    summary: 'La página se hunde tras un velo y un panel de vidrio pide el PIN.',
    description:
      'La página se hunde hacia el centro mientras un velo esmerilado la cubre; al frente, un panel de vidrio pide el PIN. El resto queda inerte y el foco entra al panel; al desbloquear, la página sube otra vez.',
    moments: ['Bloquear la caja al alejarse', 'Cambio de cajero a media jornada', 'Tableta inactiva en el piso de ventas'],
  },
  {
    id: 'revisar',
    index: '12',
    verb: 'Revisar',
    name: 'Lupa de vidrio',
    call: '<Loupe />',
    level: 'Local',
    uses: ['POS', 'CRM', 'App'],
    summary: 'Una lupa de vidrio real sobre el ticket o la factura.',
    description:
      'Una lente de vidrio que aumenta lo que tiene debajo sin abrir otra pantalla. Arrástrala o muévela con las flechas; con Mayús avanza más rápido.',
    moments: ['Revisar un ticket antes de reimprimir', 'Leer el folio fiscal de un CFDI', 'Ampliar una tabla densa en la tableta'],
  },
] as const satisfies readonly EffectMeta[]

export type EffectId = (typeof EFFECTS)[number]['id']

/** La ficha de un efecto por su ancla. */
export const effect = (id: EffectId): EffectMeta => EFFECTS.find((e) => e.id === id)!

import type { RutaId } from '~/site/routes'

// Las guías de primera vez: dos o tres pasos por pantalla, con palabras de restaurante, cada uno señalando la
// pieza de la que habla. `ancla` son selectores en orden de preferencia: gana el primero que esté a la vista
// (en el teléfono la comanda es una píldora; de lado, una columna).

export type PasoGuia = { ancla: readonly string[]; titulo: string; texto: string }
export type GuiaPantalla = { nombre: string; pasos: readonly PasoGuia[] }

export const GUIAS: Partial<Record<RutaId, GuiaPantalla>> = {
  mesas: {
    nombre: 'Mesas',
    pasos: [
      { ancla: ['.g-plano'], titulo: 'Toca una mesa', texto: 'Cada una dice en qué va con su color y su sello. Tócala y verás qué necesita y qué sigue con ella.' },
      { ancla: ['.g-sigue'], titulo: 'Qué sigue', texto: 'Lo urgente, en orden: la mesa que llama, la comida que ya está lista, la cuenta por llevar o por cobrar.' },
      { ancla: ['.g-estados'], titulo: 'Qué significa cada estado', texto: 'Aquí está lo que quiere decir cada color y cada sello, y cuántas mesas hay así ahora.' },
    ],
  },
  orden: {
    nombre: 'Tomar orden',
    pasos: [
      { ancla: ['.a-platillo'], titulo: 'El + lo pone en la comanda', texto: '¿Término, sin cebolla o una nota para cocina? El botón de al lado abre sus opciones antes de agregarlo.' },
      { ancla: ['.a-comanda', '.a-carrito-pildora'], titulo: 'La comanda', texto: 'Aquí se junta lo que van pidiendo. Toca un platillo de la lista para cambiarlo, dejarlo para después o cancelarlo.' },
      { ancla: ['[data-guia="enviar"]', '.a-carrito-pildora'], titulo: 'Nada sale hasta que lo envías', texto: 'Al enviar se ve el camino completo: llegó a cocina, en preparación y listo para servir.' },
    ],
  },
  cocina: {
    nombre: 'Cocina',
    pasos: [
      { ancla: ['[data-comanda]'], titulo: 'Cada tarjeta es una comanda', texto: 'La que más lleva esperando va primero. Toca un platillo cuando esté listo; el reloj cambia de color si la mesa ya esperó de más.' },
      { ancla: ['[data-comanda] .g-sale', '[data-comanda]'], titulo: 'Con todo listo, «Sale»', texto: 'La comanda pasa a la barra y a quien atiende la mesa le llega el aviso al momento.' },
      { ancla: ['.g-agotados'], titulo: 'Si algo se acaba', texto: 'Márcalo aquí y deja de poder pedirse en todo el salón, hasta que vuelva a haber.' },
    ],
  },
  cobrar: {
    nombre: 'Cobrar',
    pasos: [
      { ancla: ['.a-cobro-total'], titulo: 'El total, siempre a la vista', texto: 'Propina, descuento y división se reflejan aquí al momento, antes de cobrar.' },
      { ancla: ['.a-cobro-ajustes'], titulo: 'Propina, dividir y descuento', texto: 'Divide en partes iguales o cada quien lo suyo. Un descuento arriba del tope lo autoriza gerencia con su PIN.' },
      { ancla: ['.a-cobro-pago'], titulo: 'Cómo paga', texto: 'Elige la forma de pago y teclea lo que recibes: el cambio sale solo. Con tarjeta, la terminal contesta aquí mismo.' },
    ],
  },
  corte: {
    nombre: 'Corte de caja',
    pasos: [
      { ancla: ['.g-cajon'], titulo: 'Lo que debe haber', texto: 'El fondo, las ventas y las propinas en efectivo, y lo que entró o salió del cajón. Aquí se anota un retiro o un pago a proveedor.' },
      { ancla: ['.g-conteo'], titulo: 'Cuenta el efectivo', texto: 'Teclea el total o cuenta por billetes y monedas. Si no cuadra, dice cuánto sobra o falta.' },
      { ancla: ['.a-corte-cierre'], titulo: 'Cerrar el turno', texto: 'Decide qué se imprime y a quién se manda el resumen. Al cerrar, la caja queda lista para mañana.' },
    ],
  },
  ticket: {
    nombre: 'Ticket y folios',
    pasos: [
      { ancla: ['.tk-hoja'], titulo: 'Toca un renglón', texto: 'Sale del papel. Así va a salir también de la impresora, en el PDF y en lo que se comparte.' },
      { ancla: ['.tk-tiras', '.tk-hoja'], titulo: 'Regrésalo cuando quieras', texto: 'Lo que quitas queda aquí en una tira. Tócala y vuelve a su lugar.' },
    ],
  },
  dashboard: {
    nombre: 'El día',
    pasos: [
      { ancla: ['.g-venta'], titulo: 'Cómo va el día', texto: 'La venta de hoy contra ayer a la misma hora, y hora por hora. Cambia a «Ayer» para ver el día completo.' },
      { ancla: ['.g-venta .a-despega'], titulo: 'Una tarjeta, sola', texto: 'Con esta flecha la tarjeta se despega y flota sobre lo demás: para verla con calma o enseñarla.' },
    ],
  },
  negocio: {
    nombre: 'Negocio',
    pasos: [
      { ancla: ['.g-vistas'], titulo: 'Cuatro vistas en una parada', texto: 'Los reportes de la semana y el mes, la carta, el equipo y los clientes frecuentes.' },
      { ancla: ['.g-contenido'], titulo: 'Lo que cambias vale al momento', texto: 'Un precio nuevo, un platillo agotado o un PIN distinto ya están en todo el POS, sin guardar nada más.' },
    ],
  },
}

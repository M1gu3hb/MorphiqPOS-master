import { PAPEL_TIENE, PAPELES_ID, RENGLONES, type PapelId, type RenglonPapel } from '~/data/papel'

import { MOTOR } from './datos/encendido'
import type { Lugar } from './lugar'
import { ivaDelNegocio } from './venta-guardada'

// EL BUSCADOR DE LA CONFIGURACIÓN: «quitar teléfono del ticket» encuentra ese interruptor sin entrar a ninguna sección.
// Cada ajuste dice cómo se llama, en qué sección vive y con qué otras palabras lo pide la gente. Sólo va lo que existe.

export type Ajuste = {
  id: string
  nombre: string
  /** La sección donde vive (el `id` de site/configuracion.ts). */
  seccion: string
  /** Otras formas de pedirlo. */
  palabras?: string
  /** Se prende y se apaga en el mismo resultado. */
  prende?: { papel: PapelId; renglon: RenglonPapel } | 'noche'
  /** El papel con el que abre «Ticket y folios». */
  papel?: PapelId
  /** La parte de su pantalla en la que abre. */
  lugar?: Lugar
  /** La sección del panel de personalización en la que abre. */
  panel?: string
}

const EN: Record<PapelId, string> = { ticket: 'en el ticket', precuenta: 'en la precuenta', comanda: 'en la comanda', corte: 'en el corte' }
const DE: Record<PapelId, string> = { ticket: 'del ticket', precuenta: 'de la precuenta', comanda: 'de la comanda', corte: 'del corte' }

const TAMBIEN: Partial<Record<RenglonPapel, string>> = {
  logo: 'marca imagen',
  sucursal: 'nombre local',
  direccion: 'ubicación domicilio calle',
  telefono: 'número celular whatsapp',
  correo: 'email arroba',
  rfc: 'factura fiscal',
  atendio: 'mesero nombre',
  cliente: 'nombre',
  desglose: 'impuestos',
  pago: 'tarjeta efectivo',
  qr: 'cuadrito',
  mensaje: 'gracias despedida frase texto',
  entrega: 'firma cajera',
}

/** Con el motor no se cambian en su sección: los pone el servidor, o todavía no los sabe. */
const LOS_PONE_EL_MOTOR: readonly string[] = ['cambio-dia', 'folio', 'folio-corte', 'aviso-acaba', 'agotado']

const TODOS: readonly Ajuste[] = [
  { id: 'nombre', nombre: 'Nombre del negocio', seccion: 'negocio', palabras: 'restaurante marca letrero local' },
  { id: 'logo', nombre: 'Logo del negocio', seccion: 'negocio', palabras: 'marca imagen letrero dibujo' },
  { id: 'domicilio', nombre: 'Dirección del negocio', seccion: 'negocio', palabras: 'ubicación domicilio calle colonia sucursal' },
  { id: 'telefono', nombre: 'Teléfono del negocio', seccion: 'negocio', palabras: 'número celular whatsapp' },
  { id: 'correo', nombre: 'Correo del negocio', seccion: 'negocio', palabras: 'email arroba contacto' },
  { id: 'horario', nombre: 'Horario del negocio', seccion: 'negocio', palabras: 'abre cierra horas puerta letrero' },
  { id: 'rfc', nombre: 'RFC del negocio', seccion: 'negocio', palabras: 'factura fiscal' },
  { id: 'meta', nombre: 'Meta del día', seccion: 'negocio', palabras: 'venta objetivo cuánto vender' },
  { id: 'cambio-dia', nombre: 'Hora en que cambia el día', seccion: 'negocio', palabras: 'madrugada medianoche corte cierre' },
  { id: 'mesas', nombre: 'Añadir o quitar mesas', seccion: 'salon', palabras: 'nueva otra borrar banco silla personas forma tamaño mover acomodar número nombre mesero atiende', lugar: 'mesas' },
  { id: 'pisos', nombre: 'Pisos', seccion: 'salon', palabras: 'nuevo otro segundo planta alta baja nivel arriba abajo pestaña', lugar: 'pisos' },
  { id: 'secciones', nombre: 'Secciones', seccion: 'salon', palabras: 'nueva otra terraza barra salón balcón patio jardín área zona adentro afuera abrir cerrar', lugar: 'secciones' },
  { id: 'caja-monto', nombre: 'Monto para abrir la caja', seccion: 'cajas', palabras: 'fondo fijo inicial morralla feria cambio cuánto dinero efectivo empezar', lugar: 'monto' },
  { id: 'caja-nueva', nombre: 'Añadir o quitar cajas', seccion: 'cajas', palabras: 'nueva otra segunda dos varias borrar eliminar cajón registradora', lugar: 'cajas' },
  { id: 'caja-color', nombre: 'Nombre y color de cada caja', seccion: 'cajas', palabras: 'pintar llamar renombrar cajón', lugar: 'colores' },
  { id: 'retiros', nombre: 'Retiros de caja con PIN', seccion: 'cajas', palabras: 'retirar dinero efectivo salida permiso autorizar clave límite desde cuánto', lugar: 'retiros' },
  { id: 'proveedores', nombre: 'Quién le paga a proveedores', seccion: 'cajas', palabras: 'pagar gastos compras dinero efectivo gerencia', lugar: 'pagan' },
  { id: 'cancelar', nombre: 'Quién cancela lo ya enviado', seccion: 'cajas', palabras: 'cancelación borrar platillo comanda cocina PIN permiso gerencia', lugar: 'cancela' },
  { id: 'propina-cocina', nombre: 'Propina para cocina', seccion: 'cajas', palabras: 'repartir reparto parte porcentaje cocineros', lugar: 'cocina' },
  { id: 'comision', nombre: 'Comisión de la terminal', seccion: 'cajas', palabras: 'tarjeta banco porcentaje por ciento cobra', lugar: 'comision' },
  { id: 'corte-sin-ver', nombre: 'Contar sin ver cuánto debe haber', seccion: 'cajas', palabras: 'corte ciegas esperado cajón conteo', lugar: 'aCiegas' },
  { id: 'corte-sale', nombre: 'Papel o PDF del corte', seccion: 'cajas', palabras: 'imprimir impreso hoja sale archivo', lugar: 'sale' },
  { id: 'propina', nombre: 'Propina que sale puesta', seccion: 'cobro', palabras: 'porcentaje por ciento automática sugerida servicio cobrar cuenta', lugar: 'propina' },
  { id: 'propinas', nombre: 'Propinas que se ofrecen', seccion: 'cobro', palabras: 'porcentajes por ciento sugeridas opciones', lugar: 'ofrecidas' },
  { id: 'propina-elige', nombre: 'Quién elige la propina', seccion: 'cobro', palabras: 'cliente mesero caja decide', lugar: 'elige' },
  { id: 'descuento', nombre: 'Descuento sin PIN', seccion: 'cobro', palabras: 'descuentos rebaja tope límite máximo permiso autorizar gerencia mesero caja hasta cuánto porcentaje', lugar: 'descuento' },
  { id: 'cobran', nombre: 'Quién cobra', seccion: 'cobro', palabras: 'mesero caja cajera cobrar permiso', lugar: 'cobran' },
  { id: 'formas', nombre: 'Formas de pago', seccion: 'cobro', palabras: 'efectivo tarjeta transferencia spei terminal pagar métodos aceptar cobrar', lugar: 'formas' },
  { id: 'billetes', nombre: 'Anotar billetes al cobrar', seccion: 'cobro', palabras: 'billetes monedas cambio efectivo recibido denominación feria suelto', lugar: 'billetes' },
  ...(typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? [{ id: 'terminal', nombre: 'Cobro con terminal', seccion: 'cobro', palabras: 'tarjeta banco aparte ya pasó no pasó aprobada rechazada', lugar: 'terminal' } as const] : []),
  { id: 'dividir', nombre: 'Cómo se divide la cuenta', seccion: 'cobro', palabras: 'dividir partir separar separadas partes iguales cada quien', lugar: 'dividir' },
  { id: 'iva', nombre: 'IVA', seccion: 'cobro', palabras: 'impuesto impuestos 16 8 frontera incluido desglose fiscal', lugar: 'iva' },
  { id: 'frecuente', nombre: 'Tarjeta de cliente frecuente', seccion: 'frecuentes', palabras: 'lealtad fidelidad sellos diseño wallet cartera teléfono clientes', lugar: 'frecuente-cara' },
  { id: 'frecuente-reglas', nombre: 'Visitas o puntos', seccion: 'frecuentes', palabras: 'premios regalo lealtad fidelidad canjear caducidad cuánto junta', lugar: 'frecuente-reglas' },
  { id: 'frecuente-cobrar', nombre: 'Sumar la tarjeta al cobrar', seccion: 'frecuentes', palabras: 'cliente frecuente visita puntos caja', lugar: 'frecuente-cobrar' },
  { id: 'frecuente-va', nombre: 'Cuántos clientes vuelven', seccion: 'frecuentes', palabras: 'frecuentes regresan lealtad registro', lugar: 'frecuente-va' },
  { id: 'estaciones', nombre: 'Estaciones de cocina', seccion: 'cocina', palabras: 'nueva otra añadir borrar brasa línea barra parrilla quién prepara qué platillos color carril', lugar: 'estaciones' },
  { id: 'minutos-cocina', nombre: 'Cuándo se atrasa una comanda', seccion: 'cocina', palabras: 'minutos tiempo tarda rojo ámbar amarillo alerta retraso meta cocina', lugar: 'tiempos' },
  { id: 'voz-cocina', nombre: 'Leer las comandas en voz alta', seccion: 'cocina', palabras: 'voz sonido habla anuncia dice escuchar oír aviso cocina', lugar: 'voz' },
  { id: 'vista-cocina', nombre: 'Vista por estación', seccion: 'cocina', palabras: 'papel comandas riel pase tarjetas pantalla cocina', lugar: 'vista' },
  { id: 'compra-trae', nombre: 'Cuánto trae lo que compras', seccion: 'insumos', palabras: 'medidas unidades kilos gramos litros piezas costal bulto garrafa conversión convertir ingrediente empaque pesa', lugar: 'compra' },
  { id: 'motivos-merma', nombre: 'Motivos de merma', seccion: 'insumos', palabras: 'tirar tiró desperdicio echó perder razones', lugar: 'merma' },
  { id: 'motivos-cancelar', nombre: 'Motivos para cancelar', seccion: 'insumos', palabras: 'cancelación razones por qué', lugar: 'cancelar' },
  { id: 'motivos-rebaja', nombre: 'Motivos de descuento y cortesía', seccion: 'insumos', palabras: 'rebaja invitar gratis razones', lugar: 'rebaja' },
  { id: 'aviso-acaba', nombre: 'Avisar que algo se acaba', seccion: 'insumos', palabras: 'mínimo existencia alerta falta queda poco inventario días', lugar: 'aviso' },
  { id: 'agotado', nombre: 'Lo agotado sale de la carta', seccion: 'insumos', palabras: 'acaba apagar platillo existencia', lugar: 'agotado' },
  { id: 'reservas-publicar', nombre: 'Publicar tu página de reservas', seccion: 'reservas', palabras: 'reservación apartar internet web enlace link Instagram pausar abrir' },
  { id: 'reservas-anticipo', nombre: 'Anticipo para reservar', seccion: 'reservas', palabras: 'reservación depósito garantía confirmar apartado faltan plantan' },
  { id: 'reservas-horario', nombre: 'Horario de reservas', seccion: 'reservas', palabras: 'reservación días cerrados festivos abre cierra horas' },
  { id: 'persona-nueva', nombre: 'Añadir persona', seccion: 'personas', palabras: 'nuevo nueva empleado mesero cajera cocinero contratar alta equipo trabajador', lugar: 'persona-nueva' },
  { id: 'persona-pin', nombre: 'Cambiar o ver un PIN', seccion: 'personas', palabras: 'olvidó su contraseña clave acceso entrar código', lugar: 'pin' },
  { id: 'persona-puesto', nombre: 'Puesto y permisos de cada quien', seccion: 'personas', palabras: 'rol gerente administrador puede abre pantallas dar de baja despedir', lugar: 'puesto' },
  { id: 'folio', nombre: 'Siguiente folio', seccion: 'ticket', palabras: 'número consecutivo ticket', papel: 'ticket' },
  { id: 'folio-corte', nombre: 'Siguiente corte', seccion: 'ticket', palabras: 'número folio consecutivo caja', papel: 'corte' },
  { id: 'mensaje', nombre: 'Mensaje al final', seccion: 'ticket', palabras: 'gracias despedida frase texto', papel: 'ticket' },
  { id: 'rollo', nombre: 'Ancho del rollo', seccion: 'ticket', palabras: 'papel impresora milímetros 58 80', papel: 'ticket' },
  ...PAPELES_ID.map((p) => ({ id: `copias-${p}`, nombre: `Copias ${DE[p]}`, seccion: 'ticket', palabras: 'cuántas veces imprimir', papel: p })),
  ...PAPELES_ID.flatMap((p) => PAPEL_TIENE[p].map((r) => ({ id: `${p}-${r}`, nombre: `${RENGLONES[r]} ${EN[p]}`, seccion: 'ticket', palabras: TAMBIEN[r], prende: { papel: p, renglon: r } }))),
  { id: 'noche', nombre: 'Modo noche', seccion: 'apariencia', palabras: 'oscuro claro día tema negro', prende: 'noche' },
  { id: 'paleta', nombre: 'Colores del negocio', seccion: 'apariencia', palabras: 'paleta tema pintura maqueta', lugar: 'paleta' },
  { id: 'fondo', nombre: 'Fondo', seccion: 'apariencia', palabras: 'color malla intensidad', lugar: 'fondo' },
  { id: 'movimiento', nombre: 'Movimiento', seccion: 'apariencia', palabras: 'animaciones calma', lugar: 'movimiento' },
  { id: 'cifras', nombre: 'Estilo de las cifras', seccion: 'apariencia', palabras: 'letra tipografía números', lugar: 'numeros' },
  { id: 'tarjetas', nombre: 'Tarjetas y vidrio', seccion: 'apariencia', palabras: 'transparencia cristal', lugar: 'tarjetas' },
  { id: 'impresora', nombre: 'Probar la impresora', seccion: 'aparatos', palabras: 'imprimir papel ticket no sale conectar cable' },
  { id: 'cajon', nombre: 'Abrir el cajón', seccion: 'aparatos', palabras: 'dinero probar impresora' },
  { id: 'sesion-lejos', nombre: 'Cerrar la sesión de un aparato', seccion: 'aparatos', palabras: 'perdido robado teléfono tableta salir a distancia' },
  { id: 'navegacion', nombre: 'Barra de navegación', seccion: 'apariencia', palabras: 'menú lateral abajo', panel: 'navegacion' },
  { id: 'sonido', nombre: 'Sonido', seccion: 'avisos', palabras: 'volumen ruido silencio campana callar fuerte familia seda cine sound lab lanzamiento video', lugar: 'como-suena' },
  { id: 'cada-sonido', nombre: 'Elegir cada sonido', seccion: 'avisos', palabras: 'asignar cambiar personalizar momentos efectos biblioteca tonos timbre toque tecla cobro comanda video lanzamiento', lugar: 'cada-sonido' },
  { id: 'mis-sonidos', nombre: 'Copiar o pegar mis sonidos', seccion: 'avisos', palabras: 'mandar pasar compartir efectos a mano', lugar: 'mis-sonidos' },
  { id: 'sonido-cliente', nombre: 'Sonido en el celular del cliente', seccion: 'avisos', palabras: 'portal QR suena callar', lugar: 'sonido-del-cliente' },
  { id: 'vibracion', nombre: 'Vibración', seccion: 'apariencia', palabras: 'vibrar', panel: 'sonido' },
  { id: 'aviso-mesa', nombre: 'A quién le avisa una mesa que llama', seccion: 'avisos', palabras: 'mesero llamar cuenta portal QR notificación', lugar: 'mesa-llama' },
  { id: 'aviso-listo', nombre: 'A quién le avisa un platillo listo', seccion: 'avisos', palabras: 'cocina mesero comanda servir notificación', lugar: 'platillo-listo' },
  { id: 'aviso-insumo', nombre: 'A quién le avisa lo que se acaba', seccion: 'avisos', palabras: 'insumo inventario gerencia notificación', lugar: 'insumo-acaba' },
  { id: 'aviso-corte', nombre: 'A quién le avisa un corte con faltante', seccion: 'avisos', palabras: 'falta dinero caja dueña notificación', lugar: 'corte-falta' },
  { id: 'exportar', nombre: 'Descargar la carta, los clientes o las ventas', seccion: 'datos', palabras: 'exportar excel sacar bajar csv', lugar: 'exportar' },
  { id: 'importar', nombre: 'Traer la carta de Excel', seccion: 'datos', palabras: 'importar subir menú platillos precios archivo csv', lugar: 'importar' },
  { id: 'respaldo', nombre: 'Respaldo', seccion: 'datos', palabras: 'copia seguridad guardar todo', lugar: 'respaldo' },
  { id: 'ceros', nombre: 'Dejar en ceros', seccion: 'datos', palabras: 'borrar ventas reiniciar limpiar pruebas empezar folios', lugar: 'ceros' },
]
export const AJUSTES: readonly Ajuste[] = MOTOR ? TODOS.filter((a) => !LOS_PONE_EL_MOTOR.includes(a.id)) : TODOS

/** Sin acentos ni mayúsculas, en palabras. */
export const enPalabras = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    // «R.F.C.» es una palabra.
    .replace(/(?<=\p{L})\.(?=\p{L})/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** Lo que se dice al pedir algo y no ayuda a encontrarlo. */
const DE_MAS = new Set('a activar agregar al anadir apagar bajar como con cambiar cambia cambio de del desactivar donde el en encender la las lo los me mi mis mostrar no ocultar para poner pon por prender que quiero quita quitar sacar se sin subir un una ver y'.split(' '))

const coincide = (pedida: string, palabra: string) => palabra.startsWith(pedida) || (palabra.length > 3 && pedida.startsWith(palabra))

/** «Subtotal e IVA» sólo está en los papeles si el negocio lo tiene encendido. */
const esDelIva = ({ prende }: Ajuste) => typeof prende === 'object' && prende.renglon === 'desglose'

const NOMBRE = 3
const OTRAS = 1

/** Lo que mejor contesta `pedido`: tienen que aparecer todas sus palabras, y pesa más que estén en el nombre. */
export function buscarAjustes(pedido: string, secciones: readonly { id: string; nombre: string }[], ajustes: readonly Ajuste[] = AJUSTES): Ajuste[] {
  const todas = enPalabras(pedido)
  const utiles = todas.filter((p) => !DE_MAS.has(p))
  // «no» o «lo» a medio escribir pueden ser «noche» o «logo».
  const pedidas = utiles.length ? utiles : todas
  if (!pedidas.length) return []
  const nombres = new Map(secciones.map((s) => [s.id, s.nombre]))
  const puntos = ajustes.flatMap((ajuste) => {
    const seccion = nombres.get(ajuste.seccion)
    if (seccion === undefined || (esDelIva(ajuste) && !ivaDelNegocio().puntosBase)) return []
    const suyas = enPalabras(ajuste.nombre)
    const otras = enPalabras(`${ajuste.palabras ?? ''} ${seccion}`)
    let suma = 0
    for (const p of pedidas) {
      const vale = suyas.some((s) => coincide(p, s)) ? NOMBRE : otras.some((o) => coincide(p, o)) ? OTRAS : 0
      if (!vale) return []
      suma += vale
    }
    return [{ ajuste, suma }]
  })
  const mejor = Math.max(0, ...puntos.map((x) => x.suma))
  return puntos.filter((x) => x.suma === mejor).map((x) => x.ajuste)
}

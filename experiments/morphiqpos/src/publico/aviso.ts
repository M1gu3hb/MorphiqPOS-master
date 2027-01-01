// EL AVISO DE PRIVACIDAD de las páginas públicas: cinco párrafos cortos, los mismos para la tarjeta y para reservar. Lo firma
// el negocio, que es quien guarda los datos. Es un texto de arranque: cada negocio debe revisarlo con quien lleve lo legal.

export type Aviso = Readonly<{
  negocio: string
  domicilio?: string
  /** Un teléfono o correo del negocio. */
  contacto: string
  /** `enlace`: la tarjeta que se abre con el enlace del negocio. Ahí nadie comprobó un teléfono ni se puede borrar nada. */
  para: 'tarjeta' | 'enlace' | 'reserva'
  /** Cuántos días se guardan los datos: lo elige cada negocio. */
  dias: number
  /** El teléfono va escrito, sin código: tampoco hay quien mande un aviso. */
  sinCodigo?: boolean
}>
export type Parrafo = Readonly<{ titulo: string; texto: string }>

const USOS: Record<Aviso['para'], { que: string; para: string; no: string; desde: string; borrar: string }> = {
  tarjeta: {
    que: 'Tu nombre, tu teléfono y tus visitas: cuándo viniste, cuánto sumó cada una y qué canjeaste.',
    para: 'Para llevar tu tarjeta de cliente frecuente y avisarte de tus premios.',
    no: 'No se usan para mandarte publicidad si no lo pediste.',
    desde: 'desde tu última visita',
    borrar: 'Puedes borrar tu tarjeta y tus datos desde esta misma página.',
  },
  enlace: {
    que: 'Tu nombre, tu teléfono y tus visitas: cuándo viniste, cuánto sumó cada una y qué canjeaste.',
    para: 'Para llevar tu tarjeta de cliente frecuente.',
    no: 'No se usan para mandarte publicidad.',
    desde: '',
    borrar: 'Puedes pedir que se borren cuando quieras.',
  },
  reserva: {
    que: 'Tu nombre, tu teléfono y lo que contestes al reservar.',
    para: 'Para guardar tu mesa y avisarte si algo cambia.',
    no: 'No se usan para mandarte publicidad.',
    desde: 'después de tu visita',
    borrar: 'Puedes pedir que se borren antes.',
  },
}

export function avisoDe({ negocio, domicilio, contacto, para, dias, sinCodigo = false }: Aviso): readonly Parrafo[] {
  const u = USOS[para]
  const porEnlace = para === 'enlace'
  return [
    { titulo: 'Quién los guarda', texto: `${negocio}${domicilio ? `, ${domicilio}` : ''}.` },
    { titulo: 'Qué se guarda', texto: porEnlace ? `${u.que} Quien tenga este enlace ve tu nombre de pila y lo que llevas, no tu teléfono.` : sinCodigo ? u.que : `${u.que} Tu teléfono se comprueba con un código, para que nadie más use el tuyo.` },
    { titulo: 'Para qué', texto: `${sinCodigo ? 'Para guardar tu mesa y llamarte si algo cambia.' : u.para} ${u.no} No se venden ni se comparten con otros negocios.` },
    { titulo: 'Cuánto tiempo', texto: porEnlace ? 'Hasta que pidas que se borren.' : `${dias} ${dias === 1 ? 'día' : 'días'} ${u.desde}. Después se borran solos.` },
    { titulo: 'Verlos, corregirlos o borrarlos', texto: porEnlace ? `${u.borrar} Pídelo a ${negocio}: ${contacto}.` : `${u.borrar} También puedes pedirlo a ${negocio}: ${contacto}.` },
  ]
}

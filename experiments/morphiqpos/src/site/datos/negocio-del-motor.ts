import type { AnchoDePapel, CambiosDelNegocio, LogoDelNegocio, NegocioEnPantalla } from '@morphiqpos/contracts'

import { avisar } from '~/ui/aviso'
import { alCambiarPapel } from '~/ui/impresora'

import { alGuardarNegocio, type AlGuardar } from '../negocio-vivo'
import { alCambiarMensaje } from '../papel-negocio'
import { personaActual } from '../persona'
import { vozDe } from '../se-guarda'
import { aparienciaDelMotor } from './apariencia-viva'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo } from './gesto'
import { alOlvidar, enPantalla, limpio, llegoDelNegocio, loDelServidor, olvidarLoTocado, pintarLugar, quedoDelNegocio, tocados, type DatoDelNegocio } from './lugar'
import { logoPorSubir, prepararLogo, subirLogo } from './logo-del-motor'
import { pedir, SIN_RESPUESTA } from './motor'

// «EL NEGOCIO» Y «TICKET Y FOLIOS», GUARDADOS EN EL MOTOR: el nombre, la dirección, el teléfono, la meta del día, el mensaje del
// ticket y el ancho del rollo son del negocio, y se ven en todos sus aparatos. La pantalla cambia lo suyo al instante; aquí se manda sólo lo que se
// tocó y quedó distinto, de uno en uno y en orden. El logo (datos/logo-del-motor.ts) y cómo se ven las fotos también, donde el servidor guarda
// imágenes; lo demás se queda en el aparato (site/negocio-vivo.ts).

/** El mensaje se escribe letra por letra, y el rollo se puede ir y venir: va cuando se deja de tocar (ms). */
const JUNTA = 600

let pedidas = 0
let puestas = 0
async function pedirlo(sola = false): Promise<void> {
  const de = personaActual()?.id
  const turno = ++pedidas
  const { datos } = await pedir<NegocioEnPantalla>('negocio', {}, { sola, seRepite: sola })
  // Ya es de otra persona, se cerró la sesión, o llegó después de una más nueva.
  if (!de || personaActual()?.id !== de || turno < puestas) return
  puestas = turno
  llegoDelNegocio(datos)
}

type Van = Partial<Record<DatoDelNegocio, string>>
type DeLosDatos = Omit<Van, 'fotos'>
const guardarNegocio = /* @__PURE__ */ comando('guardarNegocio', {
  ruta: 'guardar-negocio',
  nombre: 'negocio.guardar',
  arma: ({ nombre, domicilio, telefono, mensaje, ancho, metaDia, logo }: DeLosDatos) => {
    const papel = { ...(mensaje !== undefined && { mensaje }), ...(ancho !== undefined && { anchoMm: Number(ancho) as AnchoDePapel }) }
    const cuerpo: CambiosDelNegocio = {
      ...(nombre !== undefined && { nombre }),
      ...(domicilio !== undefined && { direccion: domicilio }),
      ...(telefono !== undefined && { telefono }),
      ...(metaDia !== undefined && { metaDiaCentavos: Number(metaDia) || null }),
      ...(Object.keys(papel).length > 0 && { papel }),
      ...(logo !== undefined && { logo: logo ? (JSON.parse(logo) as LogoDelNegocio) : null }),
    }
    return { sobre: 'negocio', cuerpo, si: 'Los datos del negocio se guardaron', no: 'Los datos del negocio no se guardaron' }
  },
  luego: () => pedirlo(),
})
/** Es de la carta, y la cambia también quien no toca lo demás. */
const guardarFotos = /* @__PURE__ */ comando('guardarFotos', {
  ruta: 'fijar-fotos-de-la-carta',
  nombre: 'carta.fijar_fotos',
  arma: (fotos: string) => ({ sobre: 'negocio', cuerpo: { fotos }, si: 'Las fotos de la carta se guardaron', no: 'Las fotos de la carta no se guardaron' }),
  luego: () => pedirlo(),
})

async function mandar(): Promise<void> {
  const de = personaActual()?.id
  // Un nombre a medio borrar espera a que haya otro: la pantalla no lo deja vacío.
  // Y el logo nuevo, a que se suba.
  const listos = [...tocados].filter((d) => (d === 'nombre' ? limpio(enPantalla(d)) : d !== 'logo' || !logoPorSubir()))
  const van: Van = Object.fromEntries(listos.map((d) => [d, limpio(enPantalla(d))]).filter(([d, v]) => v !== loDelServidor()[d as DatoDelNegocio]))
  if (!de) return
  if (Object.keys(van).length) {
    const llego = puestas
    const { fotos, ...datos } = van
    if (fotos !== undefined) await guardarFotos(fotos)
    if (Object.keys(datos).length) await guardarNegocio(datos)
    if (personaActual()?.id !== de) return
    // Lo que contestó manda: un mensaje vacío vuelve al de fábrica. Si no alcanzó a llegar, es lo que se mandó.
    if (puestas === llego) quedoDelNegocio(van)
  }
  // Lo que se siguió cambiando mientras iba sale en el que sigue.
  for (const d of listos) if (limpio(enPantalla(d)) === (van[d] ?? loDelServidor()[d])) tocados.delete(d)
  pintarLugar()
}

/** Uno a la vez: dos cambios del mismo dato no se cruzan en el camino. */
let cola: Promise<void> = Promise.resolve()
/** Sin red se queda como se dejó, y sale solo cuando vuelve: esto es a quién hay que decírselo. */
let espera: Readonly<{ listo?: AlGuardar }> | null = null
/** Lo de «Ticket y folios». «El negocio» lo dice junto a cada dato. */
const voz = /* @__PURE__ */ vozDe('negocio')

async function guardar(listo?: AlGuardar): Promise<void> {
  const de = personaActual()
  const soloElLogo = [...tocados].every((d) => d === 'logo')
  if (subirLogo((alFinal) => void guardar(alFinal), listo, soloElLogo)) {
    if (soloElLogo) return
    // De lo demás sólo se dice si no quedó: lo que falta es el logo.
    const alFinal = listo
    listo = alFinal && ((bien) => void (bien || alFinal(bien)))
  }
  const va = cola.then(mandar)
  cola = va.catch(() => undefined)
  try {
    await va
  } catch (e) {
    if (!esDeGesto(e)) throw e
    // Contestó cuando ya está otra persona: ni se le dice, ni se borra lo que ella está cambiando.
    if (personaActual() !== de) return
    if (e instanceof NoSePudo && e.codigo === SIN_RESPUESTA) {
      espera = { listo }
      return listo ? listo(false) : voz.espera()
    }
    // Dijo que no, o no se sabe: se ve lo que de verdad hay, y se dice por qué.
    olvidarLoTocado(logoPorSubir() ? ['logo'] : [])
    if (listo) {
      avisar({ titulo: e.titulo, detalle: e.detalle, tono: 'alerta' })
      listo(null)
    } else voz.no(e)
    return pedirlo().catch(() => undefined)
  }
  if (personaActual() !== de) return
  espera = null
  if (listo) listo(true)
  else if (![...tocados].some((d) => d !== 'nombre' && d !== 'logo')) voz.si()
}

export const hayDelNegocio = () => espera !== null
/** Lo que el negocio dice de sí mismo, como está ahora. Si algo se quedó sin salir, primero eso. */
export async function traerNegocio(sola = false): Promise<void> {
  if (espera) await guardar(espera.listo)
  if (!espera) await pedirlo(sola)
}

let reloj = 0
function toco(d: DatoDelNegocio) {
  tocados.add(d)
  window.clearTimeout(reloj)
  reloj = window.setTimeout(() => void guardar(), JUNTA)
}

/** Una vez, al abrir la página: esas dos pantallas guardan aquí lo que es del negocio. */
export function prepararNegocio() {
  aparienciaDelMotor?.preparar()
  prepararLogo()
  alGuardarNegocio({ toco: (d) => void tocados.add(d), guardar: (listo) => void guardar(listo) })
  alOlvidar(() => {
    window.clearTimeout(reloj)
    espera = null
  })
  alCambiarMensaje(() => toco('mensaje'))
  alCambiarPapel(() => toco('ancho'))
}

// QUIEN CONTESTA EN LA DEMOSTRACIÓN. No sale ningún mensaje: el código se enseña en la pantalla (`ejemplo`). Revisa lo mismo y
// en el mismo orden que el servidor: intento repetido → reto → número → topes → se mata el anterior → se manda. Vive en
// memoria: se va al cerrar la página. Los topes por red y por negocio sólo los puede llevar el servidor.

import { TOPES_CODIGO as T, type Envio, type PuertaTelefono, type R } from './pasos'
import { sirveTelefono } from './telefono'

const HORA = 3_600_000
const DIA = 24 * HORA
type Guardado = { readonly telefono: string; readonly codigo: string; readonly vence: number; readonly fallos: number; readonly vivo: boolean }

export type Ajuste = { ahora?: () => number; azar?: () => string; /** Lo que tarda en contestar. */ espera?: () => Promise<void> }

const azarDeVerdad = () => {
  // Sin favorecer ningún número: se tira lo que sobra del último millón completo.
  const v = new Uint32Array(1)
  do crypto.getRandomValues(v)
  while (v[0] >= 4_294_000_000)
  return String(v[0] % 1_000_000).padStart(T.cifras, '0')
}
const tardanza = () => new Promise<void>((s) => setTimeout(s, 420))

export function puertaDeEjemplo({ ahora = Date.now, azar = azarDeVerdad, espera = tardanza }: Ajuste = {}): PuertaTelefono & { registro: () => readonly unknown[] } {
  const envios = new Map<string, Guardado>()
  const repetidos = new Map<string, R<Envio>>()
  /** Cuándo se mandó cada uno y a quién. */
  let mandados: readonly { a: string; cuando: number }[] = []
  let registro: readonly unknown[] = []
  let n = 0
  const anota = (que: string, envio: string) => (registro = [...registro, { que, envio, cuando: ahora() }])

  /** Segundos que faltan para poder mandar otro, o 0. */
  function falta(telefono: string) {
    const t = ahora()
    const suyos = mandados.filter((m) => m.a === telefono)
    const hasta = (de: readonly { cuando: number }[], tope: number, ventana: number) => {
      const dentro = de.filter((m) => t - m.cuando < ventana)
      return dentro.length >= tope ? dentro[dentro.length - tope].cuando + ventana : 0
    }
    const libre = Math.max(hasta(suyos, 1, T.otroEn), hasta(suyos, T.porTelefonoHora, HORA), hasta(suyos, T.porTelefonoDia, DIA), hasta(mandados, T.porAparatoDia, DIA))
    return Math.max(0, Math.ceil((libre - t) / 1000))
  }

  return {
    async codigo({ telefono, reto, intento }) {
      await espera()
      // Primero el repetido: el reto sirve una vez, y quien perdió la respuesta no debe quedarse sin poder escribir el código que sí le llegó.
      const ya = repetidos.get(intento)
      if (ya) return ya
      if (!reto) return { ok: false, porque: 'robot' }
      if (!sirveTelefono(telefono)) return { ok: false, porque: 'telefono' }
      const segundos = falta(telefono)
      if (segundos) return { ok: false, porque: 'espera', espera: segundos }
      for (const [k, g] of envios) if (g.telefono === telefono) envios.set(k, { ...g, vivo: false })
      const t = ahora()
      const codigo = azar()
      const envio = `envio-${++n}-${Math.random().toString(36).slice(2)}`
      envios.set(envio, { telefono, codigo, vence: t + T.dura, fallos: 0, vivo: true })
      mandados = [...mandados, { a: telefono, cuando: t }]
      anota('se mandó', envio)
      const contesta: R<Envio> = { ok: true, envio, a: telefono.slice(-2), vence: t + T.dura, otroEn: t + T.otroEn, ejemplo: codigo }
      repetidos.set(intento, contesta)
      return contesta
    },
    async comprobar(envio, codigo) {
      await espera()
      const g = envios.get(envio)
      if (!g?.vivo || ahora() >= g.vence) return { ok: false, porque: 'codigo-vencido' }
      if (codigo !== g.codigo) {
        const fallos = g.fallos + 1
        const vivo = fallos < T.intentos
        envios.set(envio, { ...g, fallos, vivo })
        anota('no era', envio)
        return vivo ? { ok: false, porque: 'codigo-malo', quedan: T.intentos - fallos } : { ok: false, porque: 'codigo-vencido' }
      }
      envios.set(envio, { ...g, telefono: '', codigo: '', vivo: false })
      anota('comprobado', envio)
      return { ok: true, a: g.telefono.slice(-2) }
    },
    registro: () => registro,
  }
}

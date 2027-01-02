import type { ImagenGuardada, SubirImagen } from '@morphiqpos/contracts'

import { alCambiarConexion, enLinea, idDeTrabajo } from '../idavuelta'
import { personaActual } from '../persona'
import { alSoltarFila, vaEnCamino } from './fila'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'

// SUBIR UNA IMAGEN. Va por su lado: pesa, y con internet lento lo que se cambie mientras tanto no la espera. Si no llega se repite sola con
// la misma clave, así que nunca quedan dos, hasta que se guarde, se suelte o cambie quien está en el aparato. Dónde va esa imagen se
// guarda después, con la dirección que contesta (site/fotos-carta.ts y datos/logo-del-motor.ts).

/** Lo que se le espera a cada intento (ms): con el internet de un celular, medio mega tarda. */
const AGUANTA = 45_000
/** Cuánto se deja pasar antes de repetirla (ms); después, lo último. Si vuelve la conexión, sale ya. */
const OTRA = [2000, 8000, 30_000] as const
/** Las veces que puede fallar el servidor antes de decir que no se guardó. */
const FALLAS = 4
/** Lo que se repite: nadie contestó, o la de antes todavía no termina. */
const SE_REPITE: readonly string[] = [SIN_RESPUESTA, SERVIDOR, 'COMANDO_EN_CURSO']

export type Piezas = Readonly<Record<string, Blob>>
export type Subida = Readonly<{
  /** Su dirección. Nulo: se soltó, o ya está otra persona. Si el servidor no la quiso, falla con el porqué. */
  listo: Promise<string | null>
  /** Ya no hace falta. */
  suelta: () => void
  /** Si estaba esperando para repetirse, ya. */
  insiste: () => void
}>

const van = new Set<() => void>()
/** Una vez, al abrir la página: entró o salió alguien, y lo que subía era de quien estaba. */
export const prepararImagenes = () => alSoltarFila(() => van.forEach((suelta) => suelta()))

async function enTexto(pieza: Blob): Promise<string> {
  const bytes = new Uint8Array(await pieza.arrayBuffer())
  let texto = ''
  for (let i = 0; i < bytes.length; i += 32_768) texto += String.fromCharCode(...bytes.subarray(i, i + 32_768))
  return btoa(texto)
}

/** `que`: cómo se le llama, por si alguien cierra o sale antes de que termine. `alEsperar`: no llegó, y se va a repetir. */
export function subirImagen(uso: SubirImagen['uso'], piezas: Piezas, { que, alEsperar }: { que: string; alEsperar: () => void }): Subida {
  const de = personaActual()?.id
  // Sin https el navegador no da `randomUUID`.
  const clave = crypto.randomUUID?.() ?? idDeTrabajo('imagen')
  const termino = vaEnCamino(que)
  let suelta = false
  let despierta = () => {}
  const sigue = () => !suelta && personaActual()?.id === de

  async function manda(): Promise<string | null> {
    const cuerpo: SubirImagen = { uso, piezas: Object.fromEntries(await Promise.all(Object.entries(piezas).map(async ([cual, pieza]) => [cual, await enTexto(pieza)] as const))) }
    let fallas = 0
    for (let van = 0; sigue(); van++) {
      try {
        const { datos } = await pedir<ImagenGuardada>('subir-imagen', cuerpo, { clave, espera: AGUANTA })
        return sigue() ? datos.direccion : null
      } catch (e) {
        if (!(e instanceof FalloMotor)) throw e
        if (!sigue()) return null
        if (e.codigo === SERVIDOR) fallas++
        if (!SE_REPITE.includes(e.codigo) || fallas >= FALLAS) throw e
        alEsperar()
      }
      await espera(OTRA[Math.min(van, OTRA.length - 1)])
    }
    return null
  }
  const espera = (ms: number) =>
    new Promise<void>((ya) => {
      let habia = enLinea()
      const calla = alCambiarConexion(() => {
        const hay = enLinea()
        if (hay && !habia) despierta()
        habia = hay
      })
      const reloj = window.setTimeout(() => despierta(), ms)
      despierta = () => {
        window.clearTimeout(reloj)
        calla()
        ya()
      }
    })
  const soltar = () => {
    suelta = true
    despierta()
  }
  van.add(soltar)
  const acaba = () => {
    van.delete(soltar)
    termino()
  }
  return { listo: manda().finally(acaba), suelta: soltar, insiste: () => despierta() }
}

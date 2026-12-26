import type { ComensalEnPiso, CuentaEnPantalla, LlamadaDeMesa } from '@morphiqpos/contracts'

import { cartaViva } from '~/data/menu'
import type { Mesa } from '~/data/salon'
import { inicialDe } from '~/portal/datos/esquema'
import { colorDe } from '~/portal/datos/gente'
import type { PersonaGuardada } from '~/portal/datos/tipos'
import type { Pedido, Renglon } from '~/portal/pedido'
import { sinAlergia } from '~/portal/pos/comanda'

import { cocinaYa } from './cocina-viva'
import { comando } from './comandos/comando'
import { nombreDeMesa } from './estado'
import { esDeGesto, NoSePudo } from './gesto'
import { huella } from './huella'
import { mesaDelMotor, traerMesas } from './mesas-vivas'
import { pedir } from './motor'
import { quienPidioCada } from './ordenes-vivas'
import { opcionesEnPalabras } from './traducir-orden'

// LO QUE PIDIÓ LA MESA DESDE SUS TELÉFONOS, CON EL MOTOR. Llega dentro de cada mesa, en su llamada: quién está, qué pidió cada quien
// y qué se acabó. Aquí se pone como lo lee la ficha de la mesa (ui/mesas/pide-la-mesa.tsx), y se manda.

export const personaDelPiso = ({ id, numero, nombre, silla, alergia }: ComensalEnPiso): PersonaGuardada => ({ id, nombre, inicial: inicialDe(nombre), cat: colorDe(numero), silla, toco: 0, ...(alergia && { alergia }) })

type Pidieron = LlamadaDeMesa & { mesaId: string; cuenta: string | null }
function loQuePidieron(n: number): Pidieron | null {
  const m = mesaDelMotor(n)
  return m?.llamada?.renglones.length ? { ...m.llamada, mesaId: m.id, cuenta: m.cuenta } : null
}
/** ¿Hay algo por confirmar? */
export const pidieronDelMotor = (n: number) => loQuePidieron(n) !== null

export function pedidoDelMotor({ n }: Pick<Mesa, 'n'>): Pedido | null {
  const p = loQuePidieron(n)
  if (!p) return null
  const gente = p.comensales.map(personaDelPiso)
  const renglones = p.renglones.map((r): Renglon => {
    const quien = gente.find((g) => g.id === r.de)
    const suyo = cartaViva().find((x) => x.nombre === r.nombre)
    const nota = sinAlergia(r.nota ?? '', [quien?.alergia ?? ''])
    return {
      linea: { id: r.renglonId, platillo: suyo?.id ?? '', cantidad: r.cantidad, opciones: {}, enviada: false, dice: opcionesEnPalabras(r.opciones, nota) },
      es: { nombre: r.nombre, categoria: suyo?.categoria ?? 'entradas' },
      de: quien ? [{ quien, cantidad: r.cantidad }] : [],
      ...(r.agotado && { falto: true as const }),
    }
  })
  // Lo de cada quien va junto, aunque haya pedido en dos veces.
  const orden = (r: Renglon) => (r.de[0] ? gente.indexOf(r.de[0].quien) : gente.length)
  return {
    n,
    gente: gente.filter((g) => p.renglones.some((r) => r.de === g.id)),
    renglones: [...renglones].sort((a, b) => orden(a) - orden(b)),
    sinAbrir: p.sinAbrir,
    alergias: gente.filter((g) => g.alergia),
  }
}

/** De quién es cada renglón de la comanda que todavía no sale. */
export const deQuienesDelMotor = (n: number): ReadonlyMap<string, readonly PersonaGuardada[]> => new Map([...quienPidioCada(n)].map(([id, quien]) => [id, [personaDelPiso(quien)]]))

// ─── Mandarlo ───────────────────────────────────────────────────────────────

/** El gesto de esta vuelta: el pedido que sigue trae otros renglones y lleva otra clave. */
export const sobreDelPedido = (n: number) => `${n} ${huella((loQuePidieron(n)?.renglones ?? []).map((r) => r.renglonId).sort().join())}`

const yaNo = (n: number) => new NoSePudo(`El pedido de ${nombreDeMesa(n)} no se mandó`, 'Cambió mientras lo veías. Revísalo otra vez.', 'YA_NO_ESTA')

type Van = Readonly<{ ids: readonly string[]; personas: number; alMandarse: (cuenta: CuentaEnPantalla) => void }>
const mandarlo = /* @__PURE__ */ comando('confirmarPedido', {
  ruta: 'mandar-lo-que-pidieron',
  nombre: 'portal.mandar',
  arma: (n: number, { ids, personas, alMandarse }: Van) => {
    const p = loQuePidieron(n)
    const van = p?.renglones.filter((r) => ids.includes(r.renglonId)) ?? []
    if (!p || van.length !== ids.length) throw yaNo(n)
    return {
      sobre: sobreDelPedido(n),
      cuerpo: { mesaId: p.mesaId, renglones: van.map(({ renglonId, cantidad }) => ({ renglonId, cantidad })), ...(p.sinAbrir && { abrirPara: Math.max(1, personas) }) },
      si: `Lo que pidió ${nombreDeMesa(n)} llegó a cocina`,
      no: `El pedido de ${nombreDeMesa(n)} no se mandó`,
      contesta: (datos) => alMandarse((datos as { cuenta: CuentaEnPantalla }).cuenta),
    }
  },
  luego: () => {
    void cocinaYa()
    return traerMesas()
  },
})
/** Los que no salen: se quedan para después en su comanda, o se quitan porque se acabaron. */
const acomodar = /* @__PURE__ */ comando('acomodarPedido', {
  ruta: 'guardar-renglones',
  nombre: 'orden.guardar',
  arma: (n: number, cuentaId: string, cambios: { cambiar: readonly object[]; quitar: readonly string[] }) => ({
    sobre: `${cuentaId} ${huella(JSON.stringify(cambios))}`,
    cuerpo: { cuentaId, agregar: [], ...cambios },
    si: `La orden de ${nombreDeMesa(n)} quedó al día`,
    no: `La orden de ${nombreDeMesa(n)} no cambió`,
  }),
  luego: () => traerMesas(),
})
/** Ya se vio: deja de llamar. Con lo que se vio, no con lo que haya ahora: si mientras tanto pidieron algo, sigue llamando. */
const calmar = /* @__PURE__ */ comando('atenderPedido', {
  ruta: 'atender-mesa',
  nombre: 'mesa.atender',
  arma: (n: number, mesaId: string, hasta: string) => ({ sobre: `${n} ${hasta}`, cuerpo: { mesaId, hasta }, si: `${nombreDeMesa(n)} quedó atendida`, no: `${nombreDeMesa(n)} sigue llamando` }),
  luego: () => traerMesas(),
})

const susRenglones = (cuenta: CuentaEnPantalla | null, ids: readonly string[]) => (cuenta?.renglones ?? []).filter((r) => !r.enviado && !r.cancelado && r.portal && ids.includes(r.portal.renglonId))

/**
 * Salen esos renglones; con la mesa sin abrir, primero se abre: las dos cosas o ninguna. Los demás se quedan en su orden, para
 * después. Termina cuando el servidor lo tiene.
 */
export async function confirmaEnElMotor(n: number, ids: readonly string[], personas: number): Promise<void> {
  const p = loQuePidieron(n)
  if (!p) throw yaNo(n)
  let cuenta: CuentaEnPantalla | null = null
  try {
    await mandarlo(n, { ids, personas, alMandarse: (c) => void (cuenta = c) })
  } catch (e) {
    if (esDeGesto(e)) void traerMesas().catch(() => undefined)
    throw e
  }
  const seQuedan = p.renglones.filter((r) => !ids.includes(r.renglonId))
  const despues = susRenglones(cuenta, seQuedan.filter((r) => !r.agotado).map((r) => r.renglonId))
  if (!despues.length) return
  // Lo mandado ya salió: si esto no llega, la mesa sólo sigue llamando por lo que falta.
  await acomodar(n, cuenta!.id, { cambiar: despues.map((r) => ({ lineaId: r.id, vaDespues: true })), quitar: [] })
  if (!seQuedan.some((r) => r.agotado || r.aparte)) await calmar(n, p.mesaId, p.hasta)
}

/** «Ya les avisé»: todo se acabó. Se quita de su comanda y la mesa deja de llamar. */
export async function yaLesAvise(n: number): Promise<void> {
  const p = loQuePidieron(n)
  if (!p?.cuenta) throw yaNo(n)
  const { datos } = await pedir<CuentaEnPantalla>('cuenta', { cuentaId: p.cuenta })
  const quitar = susRenglones(datos, p.renglones.filter((r) => r.agotado).map((r) => r.renglonId)).map((r) => r.id)
  if (quitar.length) await acomodar(n, p.cuenta, { cambiar: [], quitar })
  await calmar(n, p.mesaId, p.hasta)
}

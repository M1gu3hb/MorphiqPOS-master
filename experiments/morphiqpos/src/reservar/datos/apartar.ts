import { limpio, PREGUNTAS } from './ajustes'
import { acabaA, aparatoDe, codigoNuevo, cierra, conReserva, cuantos, deLaCasa, deLlave, deTelefono, dineroDe, empieza, enCuanto, esId, folioNuevo, golpea, huella, laMia, llaveNueva, no, ocupado, plazo, telefonoDe, viva, type Base, type Ctx, type Queda, type Quien, type Reserva } from './base'
import { esDia } from './fechas'
import { limpiaViejos } from './libro'
import { cabe, lugaresQueQuedan, mesaPara, parecidasA, porqueNoEsHora, quePide, seEncima } from './reglas'
import { DIA_ENTERO, TOPES } from './topes'
import type { Envio, Lugar, MesaDelPlano, Mia, No, Pedido, R, Respuestas } from './tipos'

// APARTAR, con todo lo que se revisa antes. El orden no es casual: lo barato y lo que frena a un robot va primero, y la mesa se
// busca al final, con lo de ese instante. Nada de lo que ya se había enseñado se da por bueno.

const HORA = 3_600_000

// ─── El teléfono ────────────────────────────────────────────────────────────

export function mandaCodigo(b: Base, c: Ctx, q: Quien, p: { telefono: string; reto: string; intento: string }): Queda<R<Envio>> {
  const sale = (x: No): Queda<R<Envio>> => ({ base: b, sale: x })
  if (cierra(c)) return sale(no('cerrada'))
  const telefono = telefonoDe(p?.telefono)
  if (!telefono) return sale(no('telefono'))
  const t = TOPES.codigo
  if (!esId(p.intento)) return sale(no('datos'))
  // Se perdió la respuesta y la página lo repite: es el mismo código. Va antes del reto, que sólo sirve una vez.
  const ya = b.codigos.find((x) => x.intento === p.intento && x.telefono === telefono && x.vence > c.ahora)
  if (ya) return { base: b, sale: { ok: true, envio: ya.envio, a: telefono.slice(-2), vence: ya.vence, otroEn: ya.creado + t.otroEn, ejemplo: ya.codigo } }
  const [deTel, deRed, deApa] = [`tel:${huella(telefono)}:codigo`, `red:${q.red}:codigo`, `apa:${q.aparato ?? q.red}:codigo`]
  const espera = b.golpes.filter((g) => g.de === deTel).reduce((m, g) => Math.max(m, g.cuando + t.otroEn - c.ahora), 0)
  if (espera > 0) return sale(no('espera', { espera: Math.ceil(espera / 1000) }))
  for (const [de, tope, rato] of [[deTel, t.porTelefonoHora, HORA], [deRed, t.porRedHora, HORA], ['negocio:codigo', t.porNegocioHora, HORA], ['negocio:codigo', t.porNegocioDia, DIA_ENTERO]] as const)
    if (cuantos(b, de, c.ahora, rato) >= tope) return sale(no('espera', { espera: enCuanto(b, de, c.ahora, rato) }))
  if (cuantos(b, deTel, c.ahora, DIA_ENTERO) >= t.porTelefonoDia || (q.aparato && cuantos(b, deApa, c.ahora, DIA_ENTERO) >= t.porAparatoDia)) return sale(no('llama'))
  if (typeof p.reto !== 'string' || !c.reto(p.reto)) return sale(no('robot'))
  const uno = { envio: llaveNueva(c), telefono, codigo: codigoNuevo(c), intentos: 0, vence: c.ahora + t.dura, usado: false, creado: c.ahora, intento: p.intento }
  // Uno nuevo mata los anteriores de ese teléfono.
  const base = golpea({ ...b, codigos: [...b.codigos.filter((x) => x.telefono !== telefono && x.vence > c.ahora), uno] }, c.ahora, deTel, deRed, deApa, 'negocio:codigo')
  return { base, sale: { ok: true, envio: uno.envio, a: telefono.slice(-2), vence: uno.vence, otroEn: c.ahora + t.otroEn, ejemplo: uno.codigo } }
}

export function compruebaCodigo(b: Base, c: Ctx, _: Quien, p: { envio: string; codigo: string }): Queda<R<{ a: string; aparato: string }>> {
  const x = b.codigos.find((y) => y.envio === p?.envio)
  if (!x || x.usado || x.vence <= c.ahora || x.intentos >= TOPES.codigo.intentos) return { base: b, sale: no('codigo-vencido') }
  if (x.codigo !== p.codigo) {
    const intentos = x.intentos + 1
    const quedan = TOPES.codigo.intentos - intentos
    return { base: { ...b, codigos: b.codigos.map((y) => (y === x ? { ...y, intentos } : y)) }, sale: quedan ? no('codigo-malo', { quedan }) : no('codigo-vencido') }
  }
  const aparato = llaveNueva(c)
  const base = { ...b, codigos: b.codigos.filter((y) => y !== x), aparatos: [...b.aparatos.filter((a) => a.vence > c.ahora), { llave: huella(aparato), telefono: x.telefono, nombre: '', vence: c.ahora + TOPES.aparato }] }
  return { base, sale: { ok: true, a: x.telefono.slice(-2), aparato } }
}

// ─── Lo que mandan ──────────────────────────────────────────────────────────

type Limpio = Omit<Pedido, 'respuestas' | 'lugar'> & { respuestas: Respuestas; lugar: Lugar }
const entero = (x: unknown, a: number, z: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= a && x <= z

/** Sólo lo que se espera, limpio. Lo demás se tira; lo que no se entiende, no pasa. */
export function lee(x: unknown, c: Ctx): Limpio | null {
  if (!x || typeof x !== 'object') return null
  const p = x as Partial<Pedido>
  const nombre = limpio(p.nombre, TOPES.nombre).trim()
  if (!esId(p.intento) || !entero(p.personas, 1, TOPES.personas) || !esDia(p.dia) || !entero(p.min, 0, 2 * 1440) || !nombre) return null
  const l = p.lugar ?? null
  const lugar: Lugar | undefined = l === null ? null : typeof l !== 'object' ? undefined : 'mesa' in l && esId(l.mesa) ? { mesa: l.mesa } : 'zona' in l && esId(l.zona) ? { zona: l.zona } : undefined
  if (lugar === undefined) return null
  const r = (p.respuestas && typeof p.respuestas === 'object' ? p.respuestas : {}) as Record<string, unknown>
  const respuestas = Object.fromEntries(PREGUNTAS.filter((k) => c.ajustes.preguntas.includes(k)).map((k) => [k, limpio(r[k], TOPES.respuesta).trim()] as const).filter(([, v]) => v))
  return { intento: p.intento, personas: p.personas, dia: p.dia, min: p.min, nombre, lugar, respuestas }
}

// ─── Encontrar lugar ────────────────────────────────────────────────────────

type Sitio = Readonly<{ mesa: MesaDelPlano; laEligio: boolean }>
/** La mesa que le toca, con lo de este instante. Si no hay, por qué, y lo más parecido. */
function sitioPara(b: Base, c: Ctx, p: Limpio, faltas: number, mueve?: Reserva): Sitio | No {
  const a = c.ajustes
  if (p.personas > a.maxPersonas) return no('no-cabe')
  const hora = porqueNoEsHora(a, { ahora: c.pared, zona: c.zona }, p.dia, p.min)
  if (hora) return no(hora)
  const { elige } = a
  if ((elige === 'mapa') !== (p.lugar !== null && 'mesa' in p.lugar) || (elige === 'zona') !== (p.lugar !== null && 'zona' in p.lugar)) return no('datos')
  const casa = deLaCasa(c)
  const pedida = p.lugar && 'mesa' in p.lugar ? casa.mesas.find((m) => m.id === (p.lugar as { mesa: string }).mesa) : undefined
  if (elige === 'mapa' && !pedida) return no('datos')
  if (elige === 'zona' && !casa.zonas.some((z) => z.id === (p.lugar as { zona: string }).zona)) return no('datos')
  if (pedida && !cabe(pedida, p.personas)) return no('no-cabe')
  if (!casa.mesas.some((m) => cabe(m, p.personas))) return no('no-cabe')
  const cita = { ajustes: a, plano: c.plano, ocupa: ocupado(b, c, mueve?.id), dia: p.dia, min: p.min, personas: p.personas }
  const quedan = lugaresQueQuedan(cita) >= p.personas
  // Con una mesa escogida se busca sólo ésa; si no, la más justa.
  const mesa = !quedan ? null : pedida ? mesaPara({ ...cita, seccion: pedida.zona, plano: { ...c.plano, mesas: [pedida] } }) : mesaPara({ ...cita, seccion: p.lugar && 'zona' in p.lugar ? p.lugar.zona : undefined })
  if (mesa) return { mesa, laEligio: elige === 'mapa' }
  return no(pedida && quedan ? 'ganada' : 'lleno', { parecidas: parecidasA({ ...cita, ahora: c.pared, zona: c.zona, faltas, lugar: p.lugar }) })
}

/** ¿Ya tiene otra a esa hora? */
const seCruza = (r: Reserva, p: Limpio, c: Ctx) => seEncima({ dia: r.dia, desde: r.min, hasta: r.hasta }, { dia: p.dia, desde: p.min, hasta: acabaA(c, p.min, p.personas) })

export function aparta(b: Base, c: Ctx, q: Quien, crudo: unknown): Queda<R<{ mia: Mia }>> {
  const nada = (x: No): Queda<R<{ mia: Mia }>> => ({ base: b, sale: x })
  if (cierra(c)) return nada(no('cerrada'))
  const p = lee(crudo, c)
  if (!p) return nada(no('datos'))
  const yo = aparatoDe(b, q, c.ahora)
  if (!yo) return nada(no('sin-comprobar'))
  const historia = deTelefono(b, yo.telefono)
  if (historia.bloqueado !== null) return nada(no('llama'))
  const clave = `${yo.llave}:${p.intento}`
  const antes = b.reservas.find((r) => r.id === b.intentos[clave])
  if (antes) return { base: b, sale: { ok: true, mia: laMia(b, antes, c) } }
  const mias = b.reservas.filter((r) => r.telefono === yo.telefono && viva(r, c.ahora) && empieza({ dia: r.dia, min: r.hasta }, c.zona) > c.ahora)
  if (mias.some((r) => seCruza(r, p, c))) return nada(no('ya-tienes'))
  const [deRed, deTel] = [`red:${q.red}:nueva`, `tel:${huella(yo.telefono)}:nueva`]
  if (mias.length >= TOPES.vivasPorTelefono || cuantos(b, deRed, c.ahora, HORA) >= TOPES.nuevasPorRedHora || cuantos(b, deTel, c.ahora, DIA_ENTERO) >= TOPES.nuevasPorTelefonoDia) return nada(no('llama'))
  const s = sitioPara(b, c, p, historia.faltas)
  if ('ok' in s) return nada(s)
  // Si de pronto llegan muchas, las que siguen las ve una persona.
  const oleada = cuantos(b, 'negocio:nueva', c.ahora, 600_000) >= TOPES.nuevasPorNegocioDiezMin
  const queda = quePide(c.ajustes, { ...p, faltas: historia.faltas })
  const pide = oleada ? { ...queda, revisa: true } : queda
  const r: Reserva = {
    id: llaveNueva(c).slice(0, 22), llave: llaveNueva(c), folio: folioNuevo(c, b.reservas.map((x) => x.folio)),
    dia: p.dia, min: p.min, hasta: acabaA(c, p.min, p.personas), personas: p.personas, zona: s.mesa.zona, mesa: s.mesa.id, laEligio: s.laEligio,
    nombre: p.nombre, telefono: yo.telefono, respuestas: p.respuestas, pide, cancela: c.ajustes.cancela, cambios: 0, creada: c.ahora,
    ...(pide.revisa ? { estado: 'por-contestar', vence: plazo(p, c, TOPES.contestar) } : pide.cobro !== 'nada' ? { estado: 'por-pagar', vence: c.ahora + TOPES.apartado } : { estado: 'confirmada', vence: null }),
  }
  const entro = golpea({ ...conReserva(b, r), intentos: { ...b.intentos, [clave]: r.id }, aparatos: b.aparatos.map((a) => (a.llave === yo.llave ? { ...a, nombre: p.nombre } : a)) }, c.ahora, deRed, deTel, 'negocio:nueva')
  // Con cada una que entra se borran los datos que ya cumplieron su plazo.
  const { base } = limpiaViejos(entro, c)
  return { base, sale: { ok: true, mia: laMia(base, r, c) } }
}

/** Cambiar día, hora, personas o lugar. Lo que pida más dinero, o vaya de prisa, se arregla hablando. */
export function cambia(b: Base, c: Ctx, _: Quien, crudo: unknown): Queda<R<{ mia: Mia }>> {
  const nada = (x: No): Queda<R<{ mia: Mia }>> => ({ base: b, sale: x })
  if (cierra(c)) return nada(no('cerrada'))
  const r = deLlave(b, (crudo as { llave?: unknown } | null)?.llave)
  if (!r) return nada(no('no-encontrada'))
  const p = lee({ ...(crudo as Pedido), nombre: r.nombre }, c)
  if (!p) return nada(no('datos'))
  const clave = `${r.id}:${p.intento}`
  if (b.intentos[clave]) return { base: b, sale: { ok: true, mia: laMia(b, r, c) } }
  if (!laMia(b, r, c).puede.cambiar) return nada(no('ya-no-se-puede'))
  if (b.reservas.some((x) => x.id !== r.id && x.telefono === r.telefono && viva(x, c.ahora) && seCruza(x, p, c))) return nada(no('ya-tienes'))
  const faltas = deTelefono(b, r.telefono).faltas
  const s = sitioPara(b, c, p, faltas, r)
  if ('ok' in s) return nada(s)
  const nuevo = quePide(c.ajustes, { ...p, faltas })
  const { neto, garantizada } = dineroDe(b, r)
  const cubre = nuevo.cobro === 'nada' || neto >= nuevo.total || (nuevo.cobro === 'garantia' && garantizada && nuevo.total <= r.pide.total)
  // Ya puso dinero: no se queda en el aire esperando que alguien conteste.
  if (!cubre || (nuevo.revisa && (neto > 0 || garantizada))) return nada(no('llama'))
  const otra: Reserva = {
    ...r, dia: p.dia, min: p.min, hasta: acabaA(c, p.min, p.personas), personas: p.personas, zona: s.mesa.zona, mesa: s.mesa.id, laEligio: s.laEligio, cambios: r.cambios + 1,
    // Lo que se le pidió se queda como estaba; si toca revisarla, la vuelven a ver.
    pide: { ...r.pide, revisa: nuevo.revisa }, ...(nuevo.revisa ? { estado: 'por-contestar', vence: plazo(p, c, TOPES.contestar) } : { estado: 'confirmada', vence: null }),
  }
  return { base: { ...conReserva(b, otra), intentos: { ...b.intentos, [clave]: r.id } }, sale: { ok: true, mia: laMia(b, otra, c) } }
}

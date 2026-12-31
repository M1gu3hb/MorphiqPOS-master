import type { CajaEnPantalla, CorteCompleto, DiaEnPantalla, FormaDePago, MovimientoEnPantalla, PistaDelConteo, PropinasEnPantalla, TarjetaPorAclarar } from '@morphiqpos/contracts'

import type { Anotado } from '~/data/billetes'
import { porMetodo, type Metodo } from '~/data/caja'
import { diaDe, otroDia } from '~/data/cajas'
import { COCINA, propinaDevueltaDe, SIN_NADIE, sumaDe, type Baja, type Bajas, type PropinaDe } from '~/data/cierre'
import { cuentaDe } from '~/data/llevar'
import { nombreLimpio } from '~/data/personal'
import type { DatosCorte } from '~/ui/papeles'

import { enCentavos, enPesos } from './traducir'
import type { anticiposDelTurno, NoPaso, PorAclarar } from './estado'

// EL CORTE DEL MOTOR, COMO LO CONOCE LA PANTALLA: en pesos y con sus nombres. No se vuelve a sumar nada que el servidor ya haya
// sumado: la venta, las propinas y lo que debe haber son las suyas, y por eso la pantalla, el corte y el día dicen lo mismo.
//
// A quien cuenta a ciegas el servidor no le dice lo que debe haber; lo que sí manda y deja adivinarlo se suelta aquí
// (`sinLoQueSeCuenta`), antes de guardarlo en ningún lado.

/** Todo lo de una caja que se pide junto para su corte. */
export type DeLaCaja = Readonly<{ cajaId: string; caja: CajaEnPantalla; completo: CorteCompleto; propinas: PropinasEnPantalla; /** Las cuentas que cobró, sin las canceladas. */ tickets: number }>

/** Un renglón del cajón. Sin `hora`: es la suma de varios. */
export type DelCajonEnPantalla = Readonly<{ id: string; hora?: string; concepto: string; monto: number; para?: string; quien?: string; autorizo?: string; deshace?: string }>
/** Lo que falta aclarar de la terminal. `id`: con qué se dice que ya se arregló (sólo con el motor). */
export type PorAclararAqui = PorAclarar & Readonly<{ id?: string }>
/** La que alguien dijo que no pasó. `dia`: si no fue hoy, «ayer» o «el viernes». */
export type NoPasoAqui = NoPaso & Readonly<{ dia?: string }>
/** La que se mandó a la terminal y nadie ha dicho si pasó. `quien` la mandó; con lo demás se firma que no pasó. */
export type SinSaberse = NoPasoAqui & Readonly<{ cuentaId: string; referencia: string; centavos: number }>
/** Una cuenta que sigue abierta. `detiene`: con ella no se cierra la última caja. */
export type SigueAbierta = Readonly<{ id: string; mesa: number; monto: number; detiene: boolean }>

/** Lo que enseña el corte, venga de la memoria del navegador o del servidor. */
export type LoDelCorte = Readonly<{
  /** `false`: todavía no llega. */
  listo: boolean
  /** Lo que debe haber. `null`: quien cuenta no lo ve hasta terminar. */
  esperado: number | null
  /** `null`: no se le dice. */
  fondo: number | null
  /** Las propinas del equipo que ya estaban al abrir. */
  deAntes: number
  /** Lo que entró en efectivo por ventas y por propinas, antes de lo que se devolvió. */
  ventasEfectivo: number
  propinasEfectivo: number
  propinasTarjeta: number
  /** Lo que pasó por la terminal, con su propina. */
  enTerminal: number
  venta: number
  propina: number
  porMetodo: Readonly<Record<Metodo, number>>
  tickets: number
  movimientos: readonly DelCajonEnPantalla[]
  /** Lo que entró y salió además de los cobros, junto. */
  movido: number
  personas: readonly PropinaDe[]
  /** Del cajón, lo que es del equipo. */
  delEquipo: number
  /** Lo que se le debe al equipo, de aquí o de otra caja, y lo que se propone darle sin tocar el fondo. */
  debe: number
  porProponer: number
  bajas: Bajas
  lasBajas: readonly Readonly<{ nombre: string; monto: number }>[]
  anticipos: ReturnType<typeof anticiposDelTurno>
  porAclarar: readonly PorAclararAqui[]
  noPasaron: readonly NoPasoAqui[]
  /** Sólo con el motor: las de cualquier aparato que nadie ha aclarado. No detienen el cierre. */
  sinSaberse?: readonly SinSaberse[]
  anotado: Anotado | null
  /** El cajón, renglón por renglón, para el papel. */
  cuenta: NonNullable<DatosCorte['cajon']>
  /** Las cuentas (mesas y bolsas) que no dejan cerrar la última caja. */
  sinCobrar: readonly number[]
  /** Sólo con el motor: lo primero que dijo quien contó a ciegas, y lo que iba movido entonces. */
  dicho?: Readonly<{ contado: number; movido: number }>
  /** Sólo con el motor: las que siguen abiertas, con lo que deben. */
  abiertas?: readonly SigueAbierta[]
}>

const dos = (n: number) => String(n).padStart(2, '0')
/** «13:05», con el reloj de este aparato. */
export const horaEnCorto = (cuando: string) => {
  const d = new Date(cuando)
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}
/** «25/12/2026 14:08», como va en los papeles. */
const enElPapelEsDel = (cuando: string) => {
  const d = new Date(cuando)
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${horaEnCorto(cuando)}`
}
const corto = (nombre: string | null | undefined, si = '') => nombreLimpio(nombre ?? '') || si
const lista = <T>(x: T | null | undefined): x is T => x != null

/**
 * Lo que se guarda en memoria. Cada cuenta que cobró esta caja no se queda nunca: sumadas dan lo que debe haber. Y mientras se cuenta a
 * ciegas, tampoco lo devuelto ni lo que hay que apartar de propinas.
 */
export function sinLoQueSeCuenta(caja: CajaEnPantalla): Readonly<{ caja: CajaEnPantalla; tickets: number }> {
  const tickets = caja.cuentas.filter((c) => !c.cancelada).length
  const suya = { ...caja, cuentas: [] }
  return { tickets, caja: caja.corte ? suya : { ...suya, devueltos: [], propinaPorApartarCentavos: 0 } }
}

// ─── Lo que no se cobró ─────────────────────────────────────────────────────

const lugarDe = (mesa: number | null) => (mesa === null ? { mesa: 0, lugar: 'Para llevar' } : { mesa })
const porcentaje = (puntos: number) => `${(puntos / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })} %`

/** `hasta`: cuándo se firmó el corte, o ahora. */
const traducirTarjeta = (hasta: Date) => (t: TarjetaPorAclarar): SinSaberse => {
  const dia = diaDe(new Date(t.hora))
  return {
    id: t.referencia,
    ...lugarDe(t.mesa),
    monto: enPesos(t.centavos),
    quien: corto(t.quien, 'Alguien'),
    hora: horaEnCorto(t.hora),
    ...(dia !== diaDe(hasta) && { dia: otroDia(dia, hasta).corto }),
    cuentaId: t.cuentaId,
    referencia: t.referencia,
    centavos: t.centavos,
  }
}

function lasBajasDe({ caja, completo }: DeLaCaja): Bajas {
  return {
    descuentos: completo.descuentos.map((d, i): Baja => ({
      id: `d${i}-${d.cuentaId}`,
      venta: d.cuentaId,
      ...lugarDe(d.mesa),
      hora: horaEnCorto(d.hora),
      dice: d.como === 'cortesia' ? `Cortesía${d.platillo ? ` · ${d.platillo}` : ''}` : d.como === 'porcentaje' && d.puntosBase !== null ? porcentaje(d.puntosBase) : 'Descuento',
      motivo: [d.folio, d.motivo].filter(lista).join(' · '),
      quien: corto(d.autorizo ?? d.pidio) || undefined,
      monto: enPesos(d.centavos),
    })),
    cancelado: completo.cancelado.map((x, i): Baja => ({
      id: `c${i}-${x.cuentaId}`,
      venta: x.cuentaId,
      ...lugarDe(x.mesa),
      hora: horaEnCorto(x.hora),
      dice: x.cantidad > 1 ? `${x.cantidad} ${x.platillo}` : x.platillo,
      motivo: x.motivo ?? '',
      quien: corto(x.cancelo ?? x.autorizo) || undefined,
      monto: enPesos(x.centavos),
      hecho: x.perdidaCentavos > 0,
    })),
    devuelto: caja.devueltos.map((x, i): Baja => ({
      id: `v${i}-${x.cuentaId}`,
      venta: x.cuentaId,
      ...lugarDe(x.mesa),
      hora: horaEnCorto(x.hora),
      dice: `Ticket ${x.folio}`,
      // Por la terminal o el banco, cuando no había caja: sale en el primer corte que se firme después.
      motivo: x.sinCaja ? 'Sin caja abierta' : '',
      monto: enPesos(x.montoCentavos),
      ...(x.propinaCentavos > 0 && { propina: enPesos(x.propinaCentavos) }),
      ...(!x.cobradoEn?.esEste && { deOtro: 'de otro turno' as const }),
    })),
  }
}

export const lasQueBajaron = (b: Bajas) =>
  [
    { nombre: 'Descuentos', monto: sumaDe(b.descuentos) },
    { nombre: 'Cancelado', monto: sumaDe(b.cancelado) },
    { nombre: 'Devuelto', monto: sumaDe(b.devuelto) },
    { nombre: 'Propina devuelta', monto: propinaDevueltaDe(b.devuelto) },
  ].filter((x) => x.monto > 0)

// ─── Las propinas ───────────────────────────────────────────────────────────

/** `id`: a quién se le entrega. La que no es de nadie no lo tiene: primero hay que decir de quién es. */
export const traducirPropinas = ({ propinas }: PropinasEnPantalla): PropinaDe[] =>
  propinas.map(({ para, persona, cuentas, tocaCentavos, entregadoCentavos, faltaCentavos, ultimaEntregaId }) => ({
    ...(para === 'cocina' ? { id: 'cocina', nombre: COCINA } : persona ? { id: persona.id, nombre: corto(persona.nombre, 'Alguien') } : { nombre: SIN_NADIE }),
    cuentas: para === 'cocina' ? 0 : cuentas,
    toca: enPesos(tocaCentavos),
    entregada: enPesos(entregadoCentavos),
    // En negativo: se le dio y luego se devolvió. No se le cobra a nadie.
    falta: enPesos(Math.max(0, faltaCentavos)),
    ...(ultimaEntregaId !== null && { ultima: ultimaEntregaId }),
  }))

// ─── El cajón ───────────────────────────────────────────────────────────────

const traducirMovimiento = (m: MovimientoEnPantalla): DelCajonEnPantalla => ({
  id: m.id,
  hora: horaEnCorto(m.hora),
  concepto: m.motivo,
  monto: enPesos(m.montoCentavos),
  ...(m.quien !== null && { quien: corto(m.quien) }),
  ...(m.autorizo !== null && { autorizo: corto(m.autorizo) }),
  ...(m.deshaceId !== null && { deshace: m.deshaceId }),
})

/** Los billetes que se anotaron al cobrar. Sin el ajuste, no vienen y no se enseña nada. */
function loAnotadoDe({ corte }: CajaEnPantalla): Anotado | null {
  const b = corte?.billetes
  if (!b) return null
  const de = (cuales: 'deberiaHaber' | 'entraron' | 'salieron') => Object.fromEntries(b.piezas.filter((p) => p[cuales] !== 0).map((p) => [enPesos(p.denominacionCentavos), p[cuales]]))
  return {
    piezas: de('deberiaHaber'),
    movidas: { entraron: de('entraron'), salieron: de('salieron') },
    vale: enPesos(b.anotadoCentavos),
    cobros: b.cobrosAnotados,
    mal: [],
  }
}

/** Todo, menos la mezcla con lo de este aparato. */
export function traducirCorte(d: DeLaCaja): LoDelCorte {
  const { caja, completo } = d
  const { corte, conteo } = caja
  const forma = (m: Metodo | 'anticipo') => corte?.formasDePago.find((f) => f.metodo === m)
  /** De qué está hecho lo que debe haber. */
  const del = (concepto: string) => corte?.cajon.find((x) => x.concepto === concepto)?.montoCentavos ?? 0
  const tarjeta = forma('tarjeta')
  const anticipo = forma('anticipo')?.ventaCentavos ?? 0
  const devuelto = del('devoluciones')
  const movimientos = [...caja.movimientos.map(traducirMovimiento), ...(devuelto !== 0 ? [{ id: 'devoluciones', concepto: 'Devoluciones', monto: enPesos(devuelto) }] : [])]
  const bajas = lasBajasDe(d)
  const seQuedan = completo.seQuedan.map((x) => ({ quien: corto(x.nombre, `la reserva ${x.folio}`), monto: enPesos(x.centavos), porque: x.porque }))
  const abiertas = completo.pendientes.flatMap((p): SigueAbierta[] => {
    if (p.que === 'mesa') return [{ id: p.cuentaId, mesa: Math.min(...p.mesas), monto: enPesos(p.faltaCentavos), detiene: p.detiene }]
    if (p.que === 'para_llevar' && p.falta === 'cobrar') return [{ id: p.cuentaId, mesa: cuentaDe({ numero: p.numero }), monto: enPesos(p.faltaCentavos), detiene: p.detiene }]
    return []
  })
  const fondo = corte ? enPesos(del('fondo')) : null
  const deAntes = enPesos(del('propina_guardada'))
  const [ventasEfectivo, propinasEfectivo] = [enPesos(del('ventas')), enPesos(del('propinas'))]
  const esperado = corte ? enPesos(corte.esperadoCentavos) : null
  const tarjetaAqui = traducirTarjeta(caja.cierre ? new Date(caja.cierre.cerradaEn) : new Date())
  return {
    listo: true,
    esperado,
    fondo,
    deAntes,
    ventasEfectivo,
    propinasEfectivo,
    propinasTarjeta: enPesos(tarjeta?.propinaCentavos ?? 0),
    enTerminal: enPesos((tarjeta?.totalCentavos ?? 0) + (tarjeta?.devueltoCentavos ?? 0)),
    // Lo que ya se había pagado al reservar se dice aparte: no entró a esta caja.
    venta: enPesos((corte?.ventaCentavos ?? 0) - anticipo),
    propina: enPesos(corte?.propinaCentavos ?? 0),
    porMetodo: porMetodo((m) => enPesos(forma(m)?.ventaCentavos ?? 0)),
    tickets: d.tickets,
    movimientos,
    movido: enPesos(devuelto + caja.movimientos.reduce((t, m) => t + m.montoCentavos, 0)),
    personas: traducirPropinas(d.propinas),
    delEquipo: enPesos(caja.propinaPorApartarCentavos),
    debe: enPesos(caja.propinaPorEntregarCentavos),
    porProponer: corte ? Math.max(0, enPesos(Math.min(caja.propinaPorApartarCentavos, corte.esperadoCentavos - enCentavos(fondo ?? 0)))) : 0,
    bajas,
    lasBajas: lasQueBajaron(bajas),
    anticipos: { usado: enPesos(anticipo), sobran: [], ...(seQuedan.length > 0 && { seQuedan }) },
    porAclarar: completo.pendientes.flatMap((p) => (p.que === 'terminal' ? [{ id: p.intentoId, ...lugarDe(p.mesa), monto: enPesos(p.centavos), hora: horaEnCorto(p.desde) }] : [])),
    noPasaron: completo.noPasaron.map(tarjetaAqui),
    sinSaberse: completo.enLaTerminal.map(tarjetaAqui),
    anotado: loAnotadoDe(caja),
    cuenta: { fondo: fondo ?? 0, deAntes, ventas: ventasEfectivo, propinas: propinasEfectivo, movimientos: movimientos.map(({ concepto, monto }) => ({ concepto, monto })), debeHaber: esperado ?? 0 },
    sinCobrar: abiertas.filter((x) => x.detiene).map((x) => x.mesa),
    abiertas,
    ...(conteo && { dicho: { contado: enPesos(conteo.contadoCentavos), movido: enPesos(devuelto + caja.movimientos.reduce((t, m) => (m.hora > conteo.hora ? t : t + m.montoCentavos), 0)) } }),
  }
}

// ─── Lo firmado ─────────────────────────────────────────────────────────────

const porAclararEnPapel = (x: PorAclarar) => ({ concepto: x.lugar ?? `Mesa ${x.mesa}`, monto: x.monto })
/** «Mesa 4, Rocío 13:05», y con su día si fue otro. */
export const noPasoEnPapel = (x: NoPasoAqui) => ({ concepto: `${x.lugar ?? `Mesa ${x.mesa}`}, ${[x.quien, x.dia, x.hora].filter(Boolean).join(' ')}`, monto: x.monto })

/** El corte como quedó escrito en el servidor. Lo que se eligió al firmar (imprimir, el cajón) lo pone la pantalla. */
export function traducirCierre(d: DeLaCaja) {
  const { caja } = d
  const { cierre, conteo } = caja
  if (!cierre) return null
  const c = traducirCorte(d)
  const contado = enPesos(cierre.contadoCentavos)
  const abrioEn = new Date(caja.abiertaEn)
  const dia = diaDe(abrioEn)
  return {
    turno: caja.id,
    quien: corto(caja.abrio, 'Alguien'),
    abrio: dia === diaDe(new Date(cierre.cerradaEn)) ? horaEnCorto(caja.abiertaEn) : `${otroDia(dia, new Date(cierre.cerradaEn)).corto} ${horaEnCorto(caja.abiertaEn)}`,
    caja: caja.nombre,
    otroDia: caja.esDeOtroDia,
    hasta: horaEnCorto(cierre.cerradaEn),
    fecha: enElPapelEsDel(cierre.cerradaEn),
    cerro: corto(cierre.cerro) || undefined,
    tickets: c.tickets,
    folio: cierre.folio,
    venta: c.venta,
    contado,
    cuenta: { ...c.cuenta, debeHaber: enPesos(cierre.esperadoCentavos) },
    diferencia: enPesos(cierre.diferenciaCentavos),
    ...(cierre.motivo && { motivo: cierre.motivo }),
    ...(conteo && enPesos(conteo.contadoCentavos) !== contado && { primero: enPesos(conteo.contadoCentavos) }),
    bajas: c.lasBajas,
    propinas: c.personas,
    debe: enPesos(caja.propinaPorEntregarCentavos),
    alEquipo: enPesos(cierre.delEquipoCentavos),
    deposito: enPesos(cierre.retiradoCentavos),
    fondo: enPesos(cierre.fondoDeMananaCentavos),
    porAclarar: c.porAclarar.map(porAclararEnPapel),
    noPasaron: c.noPasaron.map(noPasoEnPapel),
    anticipos: c.anticipos,
  }
}

/** El día, como lo suma el servidor. `faltan`: las que siguen abiertas. La venta, como en cada corte: sin lo que se pagó al reservar. */
export function traducirDia(dia: DiaEnPantalla) {
  const anticipo = dia.formasDePago.find((f) => f.metodo === 'anticipo')?.ventaCentavos ?? 0
  return {
    cerrado: dia.cerrado,
    faltan: dia.cajas.filter((c) => c.cerradaEn === null).map((c) => c.nombre),
    venta: enPesos(dia.ventaCentavos - anticipo),
    /** Aparte de la venta, lo que ya se había pagado al reservar. */
    anticipo: enPesos(anticipo),
    propina: enPesos(dia.propinaCentavos),
    tickets: dia.cuentasCobradas - dia.cuentasCanceladas,
    /** Lo que cobró cada quien, de mayor a menor. Aquí sí va lo que ya se había pagado al reservar: lo cobró quien cerró la cuenta. */
    personas: dia.personas.map((p) => ({ nombre: corto(p.nombre, 'Alguien'), cuentas: p.cuentas, venta: enPesos(p.ventaCentavos), propina: enPesos(p.propinaCobradaCentavos) })),
    cajas: dia.cajas.flatMap((c) =>
      c.cerradaEn === null
        ? []
        : [{ id: c.cajaId, caja: c.nombre, folio: c.folio ?? '', hora: horaEnCorto(c.cerradaEn), venta: enPesos((c.ventaCentavos ?? 0) - (c.anticipoCentavos ?? 0)), propina: enPesos(c.propinaCentavos ?? 0), diferencia: enPesos(c.diferenciaCentavos ?? 0) }],
    ),
  }
}

// ─── Por qué no cuadra ──────────────────────────────────────────────────────

/** Las pistas del servidor. Las busca él: tiene todos los cobros, y la pantalla no. */
export type PistaDelMotor = Readonly<{ id: string } & ({ que: 'propina'; nombre: string; de: string } | { que: 'forma'; cuentaId: string; folio: string; metodo: FormaDePago; monto: number } | { que: 'movimiento'; motivo: string; dosVeces: boolean } | { que: 'fondo'; fondo: number; dejado: number })>
export function traducirPista(p: PistaDelConteo): PistaDelMotor {
  if (p.tipo === 'propina') return { id: `propina-${p.persona?.id ?? 'cocina'}`, que: 'propina', nombre: p.persona ? corto(p.persona.nombre, 'Alguien') : COCINA, de: p.persona?.id ?? 'cocina' }
  if (p.tipo === 'forma') return { id: `forma-${p.cuentaId}`, que: 'forma', cuentaId: p.cuentaId, folio: p.folio, metodo: p.metodo, monto: enPesos(p.centavos) }
  if (p.tipo === 'movimiento') return { id: `movimiento-${p.movimientoId}`, que: 'movimiento', motivo: p.motivo, dosVeces: p.dosVeces }
  return { id: 'fondo', que: 'fondo', fondo: enPesos(p.fondoCentavos), dejado: enPesos(p.dejadoCentavos) }
}

// Las reglas de la tarjeta de cliente frecuente (src/fidelidad/datos/): qué suma, qué se gana, qué se regresa y qué no se
// puede. El saldo sale de los movimientos y nada se borra.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { CAJA, COCINA, DIA, DUENA, HOY, MESERA, MINUTO, trae } from './fidelidad-ayuda.mjs'

let m, S, P, L
before(async () => {
  m = await trae({ S: '~/fidelidad/datos/servidor', P: '~/fidelidad/datos/programa', L: '~/fidelidad/datos/libro' })
  ;({ S, P, L } = m)
})
after(() => m.fin())

/** Un negocio con dos tarjetas y las cuentas que se pidan. */
function negocio(cambia = {}, reloj = { ahora: HOY }) {
  const base = P.DE_FABRICA
  const programa = { ...base, encendido: true, ...cambia, visitas: { ...base.visitas, ...cambia.visitas }, puntos: { ...base.puntos, ...cambia.puntos }, topes: { ...base.topes, ...cambia.topes } }
  let estado = { ...S.VACIO, programa, tarjetas: ['ana', 'beto'].map((id, i) => ({ id, llave: `llave-${id}`, secreto: 'x', nombre: id, telefono: `551000000${i}`, alta: HOY - 90 * DIA })) }
  let n = 0
  const ctx = (quien = CAJA, autoriza = null) => ({ ahora: reloj.ahora, quien, autoriza, id: () => `m${++n}` })
  const haz = (que) => (p, quien, autoriza) => {
    const r = S[que](estado, { intento: `i${++n}`, ...p }, ctx(quien, autoriza))
    estado = r.estado
    return r.r
  }
  const cuenta = (folio, consumo = 20_000, mas = {}) => {
    estado = S.anotaCuenta(estado, { folio, mesa: 'Mesa 5', cuando: reloj.ahora, consumo, rebaja: 0, llevar: false, por: { brasa: consumo }, pase: `pase-${folio}`, ...mas })
    return folio
  }
  return {
    reloj,
    cuenta,
    ve: () => estado,
    pon: (f) => (estado = f(estado)),
    foto: (t = 'ana') => L.foto(estado, t, reloj.ahora),
    sumar: haz('sumar'),
    aMano: haz('aMano'),
    canjear: haz('canjear'),
    deshacer: haz('deshacer'),
    devolver: haz('devolver'),
    conTicket: haz('sumarConTicket'),
    /** Una visita por día, con su cuenta. */
    visita(t = 'ana', consumo) {
      reloj.ahora += DIA
      const folio = cuenta(`F${++n}`, consumo)
      return { folio, r: haz('sumar')({ tarjeta: t, cuenta: folio, como: 'codigo' }) }
    },
    vio: (t = 'ana') => ({ saldo: L.foto(estado, t, reloj.ahora).saldo, en: 0 }),
    lee(t = 'ana', fijo = false, quien = CAJA) {
      const id = `lec${++n}`
      estado = { ...estado, lecturas: [...estado.lecturas, { id, tarjeta: t, quien: quien.id, hasta: reloj.ahora + 3 * MINUTO, fijo }] }
      return id
    },
  }
}
const porque = (r) => (r.ok ? 'sí' : r.porque)

test('de fábrica está apagado y no suma nada', () => {
  assert.equal(P.DE_FABRICA.encendido, false)
  const q = negocio()
  q.pon((e) => ({ ...e, programa: P.DE_FABRICA }))
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1'), como: 'codigo' })), 'apagado')
})

// ─── Visitas ────────────────────────────────────────────────────────────────
test('visitas: junta, gana a medio camino, llena y vuelve a empezar', () => {
  const q = negocio()
  const { cuantas, premios } = q.ve().programa.visitas
  const medio = premios[0]
  for (let i = 1; i <= cuantas; i++) {
    const { r } = q.visita()
    assert.ok(r.ok)
    assert.equal(r.gano.length, i === medio.en || i === cuantas ? 1 : 0, `visita ${i}`)
  }
  assert.equal(q.foto().saldo, 0)
  assert.deepEqual(q.foto().ganados.map((g) => g.premio.id), premios.map((p) => p.id))
  assert.equal(q.foto().visitas, cuantas)
})
test('una cuenta pagada suma una sola vez, a una sola tarjeta', () => {
  const q = negocio({ topes: { porDia: 5 } })
  const c = q.cuenta('A1')
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' }).ok)
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })), 'cuenta-usada')
  assert.equal(porque(q.sumar({ tarjeta: 'beto', cuenta: c, como: 'codigo' })), 'cuenta-usada')
  assert.equal(q.foto('beto').saldo, 0)
})
test('el doble toque contesta lo mismo y no suma dos veces', () => {
  const q = negocio({ topes: { porDia: 5 } })
  const p = { tarjeta: 'ana', cuenta: q.cuenta('A1'), como: 'codigo', intento: 'doble' }
  const a = q.sumar(p)
  const b = q.sumar(p)
  assert.deepEqual(a, b)
  assert.equal(q.foto().saldo, 1)
})
test('tope por día: la segunda visita del mismo día no cuenta, la de mañana sí', () => {
  const q = negocio()
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1'), como: 'codigo' }).ok)
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A2'), como: 'codigo' })), 'tope-dia')
  q.reloj.ahora += DIA
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A3'), como: 'codigo' }).ok)
})
test('una cuenta que no existe, cancelada, vieja o chica no suma', () => {
  const q = negocio({ visitas: { minimo: 10_000 } })
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: 'nada', como: 'codigo' })), 'sin-cuenta')
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1', 9_999), como: 'codigo' })), 'no-llega')
  const c = q.cuenta('A2')
  q.devolver({ cuenta: c, queda: 0 })
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })), 'sin-cuenta')
  const vieja = q.cuenta('A3')
  q.reloj.ahora += 3 * DIA + 1
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: vieja, como: 'codigo' })), 'cuenta-vieja')
})
test('cambiar cuántas visitas son no le quita lo que lleva: gana en la siguiente y empieza otra con la de ese día, como en el servidor', () => {
  const q = negocio()
  q.pon((e) => ({ ...e, programa: P.conCuantas(e.programa, 12) }))
  for (let i = 0; i < 8; i++) q.visita()
  q.pon((e) => ({ ...e, programa: P.conCuantas(e.programa, 6) }))
  assert.equal(q.foto().saldo, 8)
  const { r } = q.visita()
  assert.equal(r.gano.at(-1).nombre, q.ve().programa.visitas.premios.at(-1).nombre)
  assert.equal(q.foto().saldo, 1)
})

// ─── Puntos ─────────────────────────────────────────────────────────────────
test('puntos: enteros, por cada tanto completo, y se restan al canjear', () => {
  const q = negocio({ como: 'puntos', puntos: { porCada: 10_000, da: 10 }, topes: { porDia: 9 } })
  for (const [i, [centavos, puntos]] of [[9_999, 0], [10_000, 10], [19_999, 10], [84_350, 80]].entries()) assert.equal(L.loQueSuma(q.ve().programa, { consumo: centavos, rebaja: 0, llevar: false, por: { brasa: centavos } }).cuanto, puntos, String(i))
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1', 84_350), como: 'codigo' }).ok)
  const cafe = q.ve().programa.puntos.premios[0]
  assert.equal(cafe.en, 80)
  assert.ok(q.canjear({ tarjeta: 'ana', premio: cafe.id, lectura: q.lee(), vio: { saldo: 80, en: 80 } }).ok)
  assert.equal(q.foto().saldo, 0)
  assert.equal(porque(q.canjear({ tarjeta: 'ana', premio: cafe.id, lectura: q.lee(), vio: { saldo: 0, en: 80 } })), 'no-alcanza')
})
test('lo que el negocio dejó fuera no cuenta, y el descuento se reparte', () => {
  const q = negocio({ como: 'puntos' })
  const p = { ...q.ve().programa, fuera: ['bebidas'] }
  const c = { consumo: 30_000, rebaja: 0, llevar: false, por: { brasa: 20_000, bebidas: 10_000 } }
  assert.equal(L.loQueCuenta(p, c), 20_000)
  assert.equal(L.loQueCuenta(p, { ...c, consumo: 24_000, rebaja: 6_000 }), 16_000)
  assert.equal(L.loQueCuenta({ ...p, conDescuento: false }, { ...c, consumo: 24_000, rebaja: 6_000 }), 0)
  assert.equal(L.loQueCuenta({ ...p, paraLlevar: false }, { ...c, llevar: true }), 0)
  assert.equal(L.loQueCuenta(p, { consumo: 5_000, rebaja: 0, llevar: false, por: {} }), 5_000, 'sin desglose, cuenta completa')
})

// ─── Canjear ────────────────────────────────────────────────────────────────
const conPremio = (q) => {
  for (let i = 0; i < q.ve().programa.visitas.premios[0].en; i++) q.visita()
  return q.foto().ganados[0].id
}
test('el mismo premio no se canjea dos veces, ni con doble toque ni desde dos aparatos', () => {
  const q = negocio()
  const g = conPremio(q)
  const p = { tarjeta: 'ana', premio: g, lectura: q.lee(), vio: q.vio(), intento: 'uno' }
  const a = q.canjear(p)
  assert.ok(a.ok)
  assert.deepEqual(q.canjear(p), a, 'doble toque')
  assert.equal(porque(q.canjear({ ...p, lectura: q.lee(), intento: 'dos' }, MESERA, DUENA)), 'ya-canjeado', 'el otro aparato')
  assert.equal(q.ve().movimientos.filter((x) => x.que === 'canje').length, 1)
})
test('con puntos, dos aparatos que vieron el mismo saldo: el segundo se entera', () => {
  const q = negocio({ como: 'puntos', topes: { porDia: 9 } })
  q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1', 250_000), como: 'codigo' })
  const [cafe] = q.ve().programa.puntos.premios
  const vio = { saldo: q.foto().saldo, en: cafe.en }
  const [una, otra] = [q.lee(), q.lee()]
  assert.ok(q.canjear({ tarjeta: 'ana', premio: cafe.id, lectura: una, vio }).ok)
  assert.equal(porque(q.canjear({ tarjeta: 'ana', premio: cafe.id, lectura: otra, vio })), 'cambio')
})
test('canjear pide el código que cambia o el permiso de gerencia', () => {
  const q = negocio()
  const g = conPremio(q)
  const p = () => ({ tarjeta: 'ana', premio: g, vio: q.vio() })
  assert.equal(porque(q.canjear(p())), 'pide-permiso', 'sólo con su teléfono')
  assert.equal(porque(q.canjear({ ...p(), lectura: q.lee('ana', true) })), 'pide-permiso', 'código fijo, de la cartera de Apple')
  assert.equal(porque(q.canjear({ ...p(), lectura: q.lee('beto') })), 'pide-permiso', 'el código de otro')
  const l = q.lee()
  q.reloj.ahora += 3 * MINUTO
  assert.equal(porque(q.canjear({ ...p(), lectura: l })), 'pide-permiso', 'ya pasó el rato')
  assert.equal(porque(q.canjear(p(), MESERA, CAJA)), 'pide-permiso', 'la caja no es gerencia')
  const r = q.canjear(p(), CAJA, DUENA)
  assert.ok(r.ok)
  assert.equal(q.ve().movimientos.at(-1).autorizo, DUENA.id)
})
test('la lectura es de quien la hizo y se gasta con el primer canje', () => {
  const q = negocio({ como: 'puntos', topes: { porDia: 9 } })
  q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1', 900_000), como: 'codigo' })
  const p = (lectura) => ({ tarjeta: 'ana', premio: 'cafe', lectura, vio: { saldo: q.foto().saldo, en: 80 } })
  const l = q.lee()
  assert.equal(porque(q.canjear(p(l), MESERA)), 'pide-permiso', 'la leyó la caja')
  assert.ok(q.canjear(p(l), CAJA).ok)
  assert.equal(porque(q.canjear(p(l), CAJA)), 'pide-permiso', 'ya se gastó')
  assert.ok(q.canjear(p(q.lee()), CAJA).ok)
})
test('si el premio cambió de precio con la pantalla abierta, se avisa y no se cobra', () => {
  const q = negocio({ como: 'puntos' })
  q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1', 900_000), como: 'codigo' })
  const vio = { saldo: q.foto().saldo, en: 80 }
  q.pon((e) => ({ ...e, programa: P.conPremio(e.programa, { ...e.programa.puntos.premios[0], en: 200 }) }))
  const l = q.lee()
  assert.deepEqual(q.canjear({ tarjeta: 'ana', premio: 'cafe', lectura: l, vio }), { ok: false, porque: 'otro-precio', dato: 200 })
  assert.equal(q.foto().saldo, vio.saldo)
  assert.ok(q.canjear({ tarjeta: 'ana', premio: 'cafe', lectura: l, vio: { ...vio, en: 200 } }).ok, 'lo que no se canjeó no gasta la lectura')
})
test('se cancela el cobro y se vuelve a cobrar: esa cuenta suma otra vez, y una sola', () => {
  const q = negocio()
  const c = q.cuenta('A1')
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  q.devolver({ cuenta: c, queda: 0 })
  q.cuenta('A1')
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' }).ok)
  assert.equal(q.foto().saldo, 1)
  assert.equal(porque(q.sumar({ tarjeta: 'beto', cuenta: c, como: 'codigo' })), 'cuenta-usada')
})
test('una devolución que se corrige regresa los puntos que sí eran', () => {
  const q = negocio({ como: 'puntos' })
  const c = q.cuenta('A1', 50_000)
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  q.devolver({ cuenta: c, queda: 20_000 })
  assert.equal(q.foto().saldo, 20)
  q.devolver({ cuenta: c, queda: 40_000 })
  assert.equal(q.foto().saldo, 40)
})
test('si se deshace una devolución completa, la visita vuelve a su tarjeta con su premio, y una sola vez', () => {
  const q = negocio()
  const { cuantas } = q.ve().programa.visitas
  for (let i = 1; i < cuantas; i++) q.visita()
  const { folio } = q.visita(), { consumo } = q.ve().cuentas.find((c) => c.folio === folio)
  const llena = q.foto()
  for (let i = 0; i < 2; i++) {
    q.devolver({ cuenta: folio, queda: 0 })
    assert.equal(q.foto().saldo, cuantas - 1)
    q.devolver({ cuenta: folio, queda: consumo })
    q.devolver({ cuenta: folio, queda: consumo })
    assert.deepEqual([q.foto().saldo, q.foto().ganados.length], [llena.saldo, llena.ganados.length])
  }
})
test('no vuelve sola la que quitó el personal, ni la de una cuenta que se cobró de nuevo y nadie ha sumado', () => {
  const q = negocio()
  const c = q.cuenta('A1', 50_000)
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  q.devolver({ cuenta: c, queda: 0 })
  q.cuenta('A1', 50_000)
  q.devolver({ cuenta: c, queda: 40_000 })
  assert.equal(q.foto().saldo, 0, 'se cobró de nuevo: la suma quien la escanee')
  const otra = q.cuenta('A2', 50_000)
  const { movimiento } = q.sumar({ tarjeta: 'ana', cuenta: otra, como: 'codigo' })
  assert.ok(q.deshacer({ movimiento }).ok)
  q.devolver({ cuenta: otra, queda: 0 })
  q.devolver({ cuenta: otra, queda: 50_000 })
  assert.equal(q.foto().saldo, 0)
})
test('cancelar una venta nunca se detiene por la tarjeta', () => {
  const q = negocio()
  const c = q.cuenta('A1')
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  q.pon((e) => S.borrar({ ...e, programa: P.DE_FABRICA }, { tarjeta: 'ana' }, { ahora: HOY }).estado)
  assert.ok(q.devolver({ cuenta: c, queda: 0 }).ok)
  assert.ok(q.devolver({ cuenta: 'no-existe', queda: 0 }).ok)
})
test('quién puede canjear lo dice el negocio', () => {
  const q = negocio({ canjea: 'caja' })
  const g = conPremio(q)
  const p = (quien = CAJA) => ({ tarjeta: 'ana', premio: g, lectura: q.lee('ana', false, quien), vio: q.vio() })
  assert.equal(porque(q.canjear(p(MESERA), MESERA)), 'pide-permiso')
  assert.equal(porque(q.canjear(p(), COCINA)), 'sin-permiso')
  assert.ok(q.canjear(p(), CAJA).ok)
})
test('nadie canjea ni ve el premio de otra tarjeta', () => {
  const q = negocio()
  const g = conPremio(q)
  assert.equal(porque(q.canjear({ tarjeta: 'beto', premio: g, lectura: q.lee('beto'), vio: { saldo: 0, en: 4 } })), 'sin-premio')
})

// ─── Regresar y deshacer ────────────────────────────────────────────────────
test('la cuenta que se cancela regresa su visita y el premio que ganó', () => {
  const q = negocio()
  const { cuantas } = q.ve().programa.visitas
  for (let i = 1; i < cuantas; i++) q.visita()
  const { folio } = q.visita()
  assert.equal(q.foto().saldo, 0)
  const antes = q.ve().movimientos.length
  assert.ok(q.devolver({ cuenta: folio, queda: 0 }).ok)
  assert.equal(q.foto().saldo, cuantas - 1)
  assert.equal(q.foto().ganados.length, 1, 'queda sólo el de medio camino')
  assert.ok(q.ve().movimientos.length > antes, 'se agrega, no se borra')
  const otra = q.ve().movimientos.length
  q.devolver({ cuenta: folio, queda: 0 })
  assert.equal(q.ve().movimientos.length, otra, 'dos veces no regresa dos')
})
test('si el premio ya se canjeó, la visita regresada se debe', () => {
  const q = negocio()
  const { cuantas } = q.ve().programa.visitas
  let folio
  for (let i = 1; i <= cuantas; i++) ({ folio } = q.visita())
  const g = q.foto().ganados.at(-1).id
  assert.ok(q.canjear({ tarjeta: 'ana', premio: g, lectura: q.lee(), vio: q.vio() }).ok)
  q.devolver({ cuenta: folio, queda: 0 })
  assert.equal(q.foto().saldo, -1)
  q.visita()
  assert.equal(q.foto().saldo, 0)
})
test('una devolución de parte quita sólo los puntos de esa parte', () => {
  const q = negocio({ como: 'puntos' })
  const c = q.cuenta('A1', 50_000)
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  assert.equal(q.foto().saldo, 50)
  q.devolver({ cuenta: c, queda: 30_500 })
  assert.equal(q.foto().saldo, 30)
  q.devolver({ cuenta: c, queda: 30_500 })
  assert.equal(q.foto().saldo, 30)
  q.devolver({ cuenta: c, queda: 0 })
  assert.equal(q.foto().saldo, 0)
})
test('deshacer: quien lo hizo, en sus cinco minutos; después, gerencia; y una sola vez', () => {
  const q = negocio()
  const c = q.cuenta('A1')
  const { movimiento } = q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  assert.equal(porque(q.deshacer({ movimiento }, MESERA)), 'pide-permiso', 'no fue ella')
  q.reloj.ahora += 5 * MINUTO
  assert.equal(porque(q.deshacer({ movimiento }, CAJA)), 'pide-permiso', 'ya pasó')
  assert.ok(q.deshacer({ movimiento }, CAJA, DUENA).ok)
  assert.equal(porque(q.deshacer({ movimiento }, DUENA)), 'ya-deshecho')
  assert.equal(q.foto().saldo, 0)
  assert.ok(q.sumar({ tarjeta: 'beto', cuenta: c, como: 'codigo' }).ok, 'la cuenta queda libre para quien sí era')
})
test('deshacer un canje devuelve el premio; no se deshace una visita cuyo premio ya se usó', () => {
  const q = negocio()
  const g = conPremio(q)
  const ultima = q.ve().movimientos.filter((x) => x.que === 'visita').at(-1).id
  const { movimiento } = q.canjear({ tarjeta: 'ana', premio: g, lectura: q.lee(), vio: q.vio() })
  assert.equal(q.foto().ganados.length, 0)
  assert.equal(porque(q.deshacer({ movimiento: ultima }, DUENA)), 'premio-usado')
  assert.equal(porque(q.deshacer({ movimiento }, CAJA)), 'pide-permiso', 'aunque lo haya hecho ella y hace un segundo: el café ya se fue')
  assert.ok(q.deshacer({ movimiento }, CAJA, DUENA).ok)
  assert.equal(q.foto().ganados[0].id, g)
})

// ─── A mano ─────────────────────────────────────────────────────────────────
test('a mano: con motivo, con tope y con nombre', () => {
  const q = negocio()
  const p = { tarjeta: 'ana', cuanto: 1, motivo: 'Se le olvidó decirlo al pagar' }
  assert.equal(porque(q.aMano({ ...p, motivo: ' ' })), 'falta-motivo')
  assert.equal(porque(q.aMano({ ...p, cuanto: 0 })), 'datos')
  assert.equal(porque(q.aMano({ ...p, cuanto: 1.5 })), 'datos')
  assert.equal(porque(q.aMano({ ...p, cuanto: -1 })), 'datos')
  assert.equal(porque(q.aMano(p, MESERA)), 'pide-permiso')
  assert.equal(porque(q.aMano({ ...p, cuanto: 2 })), 'pide-permiso', 'más de lo que puede solo')
  assert.ok(q.aMano(p).ok)
  const x = q.ve().movimientos.at(-1)
  assert.deepEqual([x.que, x.quien, x.motivo], ['mano', CAJA.id, p.motivo])
  assert.equal(porque(q.aMano(p)), 'pide-permiso', 'una al día por tarjeta')
  assert.ok(q.aMano(p, CAJA, DUENA).ok)
  assert.equal(porque(q.aMano({ ...p, cuanto: 99 }, DUENA)), 'tope-mano', 'ni gerencia sin límite')
})
test('nadie se suma a su propia tarjeta', () => {
  const q = negocio()
  q.pon((e) => ({ ...e, tarjetas: e.tarjetas.map((t) => (t.id === 'ana' ? { ...t, empleado: CAJA.id } : t)) }))
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1'), como: 'codigo' })), 'es-tuya')
  assert.equal(porque(q.aMano({ tarjeta: 'ana', cuanto: 1, motivo: 'x y z' })), 'es-tuya')
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: 'A1', como: 'codigo' }, MESERA).ok)
})
test('la cocina no toca las tarjetas', () => assert.equal(porque(negocio().sumar({ tarjeta: 'ana', cuenta: 'x', como: 'codigo' }, COCINA)), 'sin-permiso'))

// ─── Con el ticket, caducidad y borrado ─────────────────────────────────────
test('el código del ticket suma su cuenta una vez, y uno inventado no dice por qué', () => {
  const q = negocio()
  q.cuenta('A1')
  assert.ok(q.conTicket({ tarjeta: 'ana', pase: 'pase-A1' }).ok)
  assert.equal(porque(q.conTicket({ tarjeta: 'beto', pase: 'pase-A1' })), 'ticket')
  assert.equal(porque(q.conTicket({ tarjeta: 'beto', pase: 'inventado' })), 'ticket')
})
test('caduca si no viene, y si viene un día antes no', () => {
  const q = negocio({ caduca: 6 })
  q.visita()
  q.visita()
  const vence = q.foto().vence
  q.reloj.ahora = vence - 1
  assert.equal(q.foto().saldo, 2)
  q.reloj.ahora = vence
  assert.deepEqual([q.foto().saldo, q.foto().ganados.length], [0, 0])
  q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A9'), como: 'codigo' })
  assert.equal(q.foto().saldo, 1, 'empieza de nuevo')
  assert.ok(q.ve().movimientos.some((x) => x.que === 'caduca' && x.cuanto === -2), 'y queda escrito')
})
test('con «nunca», lo juntado no se va', () => {
  const q = negocio({ caduca: null })
  q.visita()
  q.reloj.ahora += 5000 * DIA
  assert.equal(q.foto().saldo, 1)
  assert.equal(q.foto().vence, null)
})
test('borrar la tarjeta quita el nombre y el teléfono, y deja los números', () => {
  const q = negocio()
  q.visita()
  q.pon((e) => S.borrar(e, { tarjeta: 'ana' }, { ahora: q.reloj.ahora }).estado)
  const texto = JSON.stringify(q.ve())
  assert.ok(!texto.includes('5510000000') && !texto.includes('"nombre":"ana"') && !texto.includes('llave-ana'))
  assert.equal(q.ve().movimientos.length, 1)
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('Z'), como: 'codigo' })), 'sin-tarjeta')
})
test('el saldo es la suma de los movimientos, pase lo que pase', () => {
  let semilla = 7
  const azar = (n) => (semilla = (semilla * 48271) % 2147483647) % n
  for (const como of ['visitas', 'puntos']) {
    const q = negocio({ como, caduca: 3, topes: { porDia: 3 } })
    const folios = []
    for (let i = 0; i < 400; i++) {
      q.reloj.ahora += azar(3) * DIA
      const t = azar(2) ? 'ana' : 'beto'
      const que = azar(6)
      if (que < 3) (folios.push(q.cuenta(`A${i}`, azar(90_000))), q.sumar({ tarjeta: t, cuenta: folios.at(-1), como: 'codigo' }))
      else if (que === 3 && folios.length) q.devolver({ cuenta: folios[azar(folios.length)], queda: azar(2) * 5_000 })
      else if (que === 4) q.canjear({ tarjeta: t, premio: q.foto(t).ganados[0]?.id ?? 'cafe', lectura: q.lee(t), vio: { saldo: q.foto(t).saldo, en: 80 } })
      else if (q.ve().movimientos.length) q.deshacer({ movimiento: q.ve().movimientos[azar(q.ve().movimientos.length)].id }, DUENA)
      for (const x of ['ana', 'beto']) {
        const f = q.foto(x)
        assert.ok(Number.isInteger(f.saldo))
        const usados = q.ve().movimientos.filter((y) => y.que === 'canje').map((y) => y.sobre).filter(Boolean)
        const vivos = usados.filter((id) => !q.ve().movimientos.some((y) => y.que === 'deshace' && q.ve().movimientos.find((z) => z.id === y.sobre)?.sobre === id))
        assert.equal(new Set(vivos).size, vivos.length, 'un premio, un canje')
      }
    }
    assert.ok(q.ve().movimientos.every((x) => Number.isInteger(x.cuanto)))
  }
})

// ─── Igual que el servidor ──────────────────────────────────────────────────
test('si el negocio baja las visitas, quien llevaba más gana una y empieza de nuevo, y mientras se le dice que gana en la siguiente', async () => {
  const { V, fin } = await trae({ V: '~/fidelidad/datos/vista' })
  try {
    const q = negocio({ topes: { porDia: 5 } })
    for (let i = 0; i < 7; i++) q.visita()
    q.pon((e) => ({ ...e, programa: P.conCuantas(e.programa, 3) }))
    assert.equal(V.avanceDe(q.ve().programa, q.foto()).sigue.falta, 1)
    q.visita()
    assert.equal(q.foto().saldo, 1, 'pasa sólo la de hoy, no las cinco que sobraban')
    q.visita()
    assert.equal(q.foto().saldo, 2)
  } finally {
    await fin()
  }
})
test('una devolución de parte que dejó la cuenta sin sumar, si se deshace, regresa lo suyo una sola vez', () => {
  const q = negocio({ como: 'puntos' })
  const c = q.cuenta('A1', 15_000)
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  q.devolver({ cuenta: c, queda: 9_000 })
  assert.equal(q.foto().saldo, 0)
  for (let i = 0; i < 2; i++) q.devolver({ cuenta: c, queda: 15_000 })
  assert.equal(q.foto().saldo, 10)
})
test('si la cuenta se cobró de nuevo y nadie la ha sumado, corregir su devolución no le suma a nadie', () => {
  const q = negocio()
  const c = q.cuenta('A1', 50_000)
  q.sumar({ tarjeta: 'ana', cuenta: c, como: 'codigo' })
  q.devolver({ cuenta: c, queda: 0 })
  q.cuenta('A1', 50_000)
  for (const queda of [40_000, 50_000, 0, 50_000]) q.devolver({ cuenta: c, queda })
  assert.equal(q.foto().saldo, 0)
})
test('la una de la mañana todavía es la noche de ayer', () => {
  const reloj = { ahora: new Date(2026, 5, 10, 23, 50).getTime() }
  const q = negocio({ topes: { porDia: 1 } }, reloj)
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A1'), como: 'codigo' }).ok)
  reloj.ahora += 60 * MINUTO
  assert.equal(porque(q.sumar({ tarjeta: 'ana', cuenta: q.cuenta('A2'), como: 'codigo' })), 'tope-dia')
  reloj.ahora += 8 * 60 * MINUTO
  assert.ok(q.sumar({ tarjeta: 'ana', cuenta: 'A2', como: 'codigo' }).ok)
})
test('nadie canjea ni autoriza en su propia tarjeta; la dueña, si es la única, con su PIN', () => {
  const de = (empleado, unica = false) => {
    const q = negocio()
    for (let i = 0; i < 4; i++) q.visita()
    q.pon((e) => ({ ...e, tarjetas: e.tarjetas.map((t) => (t.id === 'ana' ? { ...t, empleado } : t)) }))
    const premio = q.foto().ganados[0].id
    return (quien, autoriza = null, lectura = q.lee('ana', false, quien)) => porque(S.canjear(q.ve(), { tarjeta: 'ana', premio, lectura, vio: q.vio(), intento: 'c' }, { ahora: q.reloj.ahora, quien, autoriza, unica, id: () => 'c1' }).r)
  }
  assert.equal(de(CAJA.id)(CAJA), 'es-tuya')
  assert.equal(de(CAJA.id)(CAJA, DUENA), 'es-tuya')
  assert.equal(de(DUENA.id)(CAJA, DUENA), 'es-tuya', 'ni la autoriza su dueño')
  assert.equal(de(CAJA.id)(MESERA), 'pide-permiso', 'la de un compañero, con gerencia')
  assert.equal(de(CAJA.id)(MESERA, DUENA), 'sí')
  assert.equal(de(DUENA.id, true)(DUENA), 'pide-permiso')
  assert.equal(de(DUENA.id, true)(DUENA, DUENA), 'sí')
  assert.equal(de()(CAJA), 'sí')
})

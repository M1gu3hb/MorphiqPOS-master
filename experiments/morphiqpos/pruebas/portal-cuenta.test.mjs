// El teléfono se amarra a la CUENTA, no al número de la mesa: la sigue si la mudan, si juntan mesas o si cambia el número, y
// nunca dice que alguien ya sabe algo que el punto de venta no ha recibido. Corre con `npm test`.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { abrePOS, enCaja, entra, guardada, libre, m, manda, mesa, pasa, pide, prepara, sentados, suelta, suma, t, telefono, totalDe } from './portal-aparato.mjs'

prepara()

const libres = () => m.sesion().mesas.filter((x) => x.estado === 'libre').map((x) => x.n)
const lineasDe = (n) => m.lineasDe(m.sesion(), n)
const nombres = (p) => p.foto().gente.map((g) => g.nombre)
/** Cambia el mapa como lo hace Mesas al guardar. */
const remapea = async (cambia) => {
  const antes = m.sesion().mapa
  m.ponerMapa(antes, { ...antes, mesas: cambia(antes.mesas) })
  await pasa()
}
const minutos = async (k) => {
  t.hora += k * 60_000
  await m.unRato()
  await pasa()
}

// ─── Mesas unidas ───────────────────────────────────────────────────────────

test('con dos mesas unidas, lo pedido con cualquiera de los dos códigos entra a la cuenta que se cobra', async () => {
  const { n, p } = await sentados()
  await pide(p, 'cerveza')
  const otra = libres()[0]
  m.unirMesas(n, otra)
  await pasa()
  const q = await telefono(otra)
  await pide(q, 'guacamole')
  assert.deepEqual(lineasDe(n).map((l) => l.platillo), ['cerveza', 'guacamole'])
  assert.equal(lineasDe(otra).length, 0)
  assert.equal(totalDe(q), enCaja(n))
  assert.equal(q.foto().mesa.nombre, p.foto().mesa.nombre)
})

test('quien ya estaba juntando en la mesa que se suma conserva su nombre y lo suyo', async () => {
  const { n, p } = await sentados()
  await pide(p, 'cerveza')
  const otra = libres()[0]
  const q = await telefono(otra)
  await q.hacer({ que: 'nombre', nombre: 'Rocío' })
  await q.hacer({ que: 'alergia', texto: 'nuez' })
  await suma(q, 'guacamole')
  m.unirMesas(n, otra)
  await pasa()
  assert.deepEqual(nombres(p), ['Teléfono 1', 'Rocío'])
  assert.deepEqual([q.foto().miAlergia, q.foto().gente.find((g) => g.id === q.foto().yo).nombre], ['nuez', 'Rocío'])
  assert.equal(q.foto().dice.que, 'juntas')
  await q.hacer({ que: 'pedir' })
  await pasa()
  assert.match(lineasDe(n)[1].nota, /nuez/)
})

test('la llamada de cualquiera de las dos mesas unidas la contesta quien lleva la cuenta', async () => {
  const { n } = await sentados()
  const otra = libres()[0]
  m.unirMesas(n, otra)
  await pasa()
  const q = await telefono(otra)
  await q.hacer({ que: 'llamar', si: true })
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  assert.equal(q.foto().visto.llama, true)
})

test('al separarlas, el código de la que se había sumado vuelve a ser de su mesa', async () => {
  const { n, p } = await sentados()
  await pide(p, 'cerveza')
  const otra = libres()[0]
  m.unirMesas(n, otra)
  await pasa()
  const q = await telefono(otra)
  m.separarMesas(n)
  await pasa()
  const nuevo = await telefono(otra)
  assert.deepEqual([nuevo.foto().lineas.length, nuevo.foto().gente.length, nuevo.foto().mesa.abierta], [0, 1, false])
  assert.equal(q.foto().lineas.length, 1, 'quien ya estaba sigue en su cuenta')
})

/** Une dos mesas sin nada pedido; la que lleva la cuenta es la del número más alto. Llaman desde la otra y la atienden. */
async function unidasSinPedir() {
  await entra()
  const [suma, lleva] = [libres()[0], libres().at(-1)]
  assert.ok(suma < lleva)
  m.abrirMesa(lleva, 2, 0)
  await pasa()
  const p = await telefono(lleva)
  m.unirMesas(lleva, suma)
  await pasa()
  m.llamar(suma)
  await pasa()
  m.atender(suma)
  await pasa()
  return { suma, lleva, p }
}

test('unidas sin nada pedido: después de llamar y atender, lo que sigue entra a la que se cobra', async () => {
  const { suma: otra, lleva, p } = await unidasSinPedir()
  const q = await telefono(otra)
  await pide(q, 'guacamole')
  assert.deepEqual([lineasDe(lleva).map((l) => l.platillo), lineasDe(otra).length], [['guacamole'], 0])
  assert.equal(totalDe(q), enCaja(lleva))
  assert.deepEqual([p.foto().mesa.nombre, q.foto().mesa.nombre], [`Mesa ${lleva}`, `Mesa ${lleva}`])
})

test('y también si entretanto se recargó el punto de venta', async () => {
  const { suma: otra, lleva } = await unidasSinPedir()
  suelta()
  await entra()
  await pide(await telefono(otra), 'guacamole')
  assert.deepEqual([lineasDe(lleva).map((l) => l.platillo), lineasDe(otra).length], [['guacamole'], 0])
})

test('unidas y liberadas sin pedir: su cuenta se cierra, y los siguientes no la heredan', async () => {
  const { lleva, p } = await unidasSinPedir()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  m.separarMesas(lleva)
  m.liberarMesa(lleva)
  await pasa()
  assert.equal(p.foto().parada, 'cerrada')
  assert.deepEqual(nombres(await telefono(lleva)), ['Teléfono 1'])
})

test('unidas y cada una con su cuenta: pagar una no le dice «pagada» a la otra, ni le cierra la suya', async () => {
  const { n, p } = await sentados()
  await pide(p, 'cerveza')
  const otra = libres()[0]
  m.unirMesas(n, otra)
  await pasa()
  // En el punto de venta le pidieron a la otra por su lado.
  m.agregar(otra, 'guacamole', {})
  await pasa()
  m.cobrarMesa(n)
  await pasa()
  assert.equal(p.foto().toca, 'calificar', 'la que pagó ya acabó')
  const q = await telefono(otra)
  assert.deepEqual([q.foto().parada, q.foto().mesa.nombre, totalDe(q)], [null, `Mesa ${otra}`, enCaja(otra)])
  assert.equal(lineasDe(otra).length, 1)
  assert.equal((await telefono(n)).foto().parada, 'pagada', 'quien lee la que ya pagó no entra a la cuenta de la otra')
  m.cobrarMesa(otra)
  await pasa()
  assert.equal(q.foto().toca, 'calificar')
  assert.deepEqual([mesa(n).estado, mesa(otra).estado], ['limpiar', 'limpiar'])
})

// ─── Mesa libre ─────────────────────────────────────────────────────────────

test('una mesa libre también llama: se marca igual y, al atenderla, vuelve a estar libre', async () => {
  await entra()
  const n = libre()
  const p = await telefono(n)
  assert.equal(await p.hacer({ que: 'llamar', si: true }), null)
  await pasa()
  assert.equal(mesa(n).estado, 'llamando')
  assert.deepEqual([p.foto().llama, p.foto().visto.llama, p.foto().mesa.abierta], [true, true, false])
  m.atender(n)
  await pasa()
  assert.deepEqual([mesa(n).estado, p.foto().llama], ['libre', false])
})

test('una mesa libre que llama se puede abrir, y su pedido entra', async () => {
  await entra()
  const n = libre()
  const p = await telefono(n)
  await pide(p, 'guacamole')
  assert.equal(mesa(n).estado, 'llamando', 'alguien tiene que ir a abrirla')
  m.abrirMesa(n, 2, 0)
  await pasa()
  assert.deepEqual(lineasDe(n).map((l) => l.platillo), ['guacamole'])
})

test('la cuenta sólo se pide si hay algo que pagar', async () => {
  await entra()
  const p = await telefono(libre())
  assert.equal(await p.hacer({ que: 'cuenta', propina: null }), 'vacio')
  await pide(p, 'guacamole')
  assert.equal(await p.hacer({ que: 'cuenta', propina: null }), 'vacio', 'lo que nadie ha confirmado no se debe')
  assert.equal(m.cuentaDelPortal(p.foto(), p.foto().yo, null, p.foto().carta).renglones.length, 0)
})

test('en una mesa libre, si sale directo a la cocina, la mesa se abre sola y quien atiende sigue donde estaba', async () => {
  t.guardado.set(m.CLAVE_CONFIG, JSON.stringify({ puede: { confirma: 'mesa' } }))
  await entra()
  const n = libre()
  const veia = m.sesion().mesa
  const p = await telefono(n)
  await pide(p, 'guacamole')
  await pasa()
  assert.deepEqual(lineasDe(n).map((l) => l.enviada), [true])
  assert.notEqual(mesa(n).estado, 'llamando')
  assert.deepEqual([mesa(n).comensales, m.sesion().mesa], [1, veia])
  await pide(p, 'jamaica')
  assert.deepEqual(lineasDe(n).map((l) => l.enviada), [true, true])
})

test('lo que nadie confirma en quince minutos en una mesa libre se borra, y se dice', async () => {
  await entra()
  const n = libre()
  const p = await telefono(n)
  await pide(p, 'guacamole')
  await minutos(14)
  assert.equal(p.foto().lineas.length, 1)
  // Sigue ahí, tocando su teléfono: a quien ya no toca se le va también el lugar (portal-asiento).
  assert.equal(await p.hacer({ que: 'aqui' }), null)
  await minutos(2)
  assert.deepEqual([p.foto().lineas.length, p.foto().rondas.length, p.foto().dice.que], [0, 0, 'sin-confirmar'])
  m.abrirMesa(n, 2, 0)
  await pasa()
  assert.equal(lineasDe(n).length, 0)
})

// ─── El código ──────────────────────────────────────────────────────────────

test('el código de una mesa que no existe no deja pedir', async () => {
  await entra()
  const p = await telefono(500)
  assert.equal(p.foto().parada, 'codigo-viejo')
  assert.equal(await suma(p, 'guacamole'), 'no-se-puede')
})

test('sin el punto de venta, valen los números del restaurante de muestra', async () => {
  assert.equal(m.MESAS_DE_MUESTRA, m.SALON_INICIAL.length)
  assert.equal((await telefono(88)).foto().parada, 'codigo-viejo')
  assert.equal((await telefono(7)).foto().parada, null)
})

test('si cambian el número con gente sentada, su teléfono sigue en su cuenta y el código viejo ya no abre', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Vale' })
  await pide(p, 'ribeye')
  await remapea((mesas) => mesas.map((x) => (x.n === n ? { ...x, n: 77 } : x)))
  assert.deepEqual([p.foto().parada, p.foto().mesa.nombre, nombres(p)], [null, 'Mesa 77', ['Vale']])
  await pide(p, 'cerveza')
  assert.deepEqual(lineasDe(77).map((l) => l.platillo), ['ribeye', 'cerveza'])
  assert.equal((await telefono(77)).foto().lineas.length, 2)
  assert.equal((await telefono(n)).foto().parada, 'codigo-viejo')
})

test('dos mesas que se cambian el número se quedan cada una con su cuenta', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye')
  const otra = libres()[0]
  m.abrirMesa(otra, 2, 0)
  await pasa()
  const q = await telefono(otra)
  await pide(q, 'flan')
  await remapea((mesas) => mesas.map((x) => (x.n === n ? { ...x, n: otra } : x.n === otra ? { ...x, n } : x)))
  assert.deepEqual([p.foto().lineas[0].platillo, p.foto().mesa.nombre], ['ribeye', `Mesa ${otra}`])
  assert.deepEqual([q.foto().lineas[0].platillo, q.foto().mesa.nombre], ['flan', `Mesa ${n}`])
  await pide(p, 'jamaica')
  assert.deepEqual(lineasDe(otra).map((l) => l.platillo), ['ribeye', 'jamaica'])
})

// ─── La cuenta se muda ──────────────────────────────────────────────────────

test('si el mesero muda la cuenta, los teléfonos la siguen con sus nombres', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  await pide(p, 'ribeye')
  await manda(n)
  const a = libres()[0]
  assert.equal(m.moverCuenta(n, a), true)
  await pasa()
  const f = p.foto()
  assert.deepEqual([f.toca, f.parada, f.mesa.nombre, f.dice.que, nombres(p)], [null, null, `Mesa ${a}`, 'mudada', ['Santi']])
  assert.match(m.loQuePasa(f), new RegExp(`Ahora están en la mesa ${a}`))
  await pide(p, 'cerveza')
  assert.deepEqual(lineasDe(a).map((l) => l.platillo), ['ribeye', 'cerveza'])
  assert.equal(totalDe(p), enCaja(a))
  const nuevo = await telefono(n)
  assert.deepEqual([nuevo.foto().lineas.length, nuevo.foto().toca], [0, null], 'la mesa que dejaron es de otros')
})

test('dos mudanzas seguidas, sin dar tiempo, llevan la cuenta hasta la última', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye')
  const [a, b] = libres()
  m.moverCuenta(n, a)
  m.moverCuenta(a, b)
  await pasa()
  assert.deepEqual([p.foto().mesa.nombre, p.foto().lineas.length], [`Mesa ${b}`, 1])
})

test('si alguien ya leyó el código de la mesa nueva cuando mudan la cuenta, quedan todos en la misma', async () => {
  for (const alReves of [false, true]) {
    const orden = libres().slice(0, 2)
    const [n, a] = alReves ? orden.reverse() : orden
    m.abrirMesa(n, 2, 0)
    await entra()
    const p = await telefono(n)
    await p.hacer({ que: 'nombre', nombre: 'Santi' })
    await pide(p, 'ribeye')
    const q = await telefono(a)
    await q.hacer({ que: 'nombre', nombre: 'Rocío' })
    await suma(q, 'flan')
    assert.equal(m.moverCuenta(n, a), true)
    await pasa()
    for (const x of [p, q]) assert.deepEqual([nombres(x).sort(), x.foto().lineas.map((l) => l.platillo).sort(), x.foto().mesa.nombre, x.foto().mesa.abierta], [['Rocío', 'Santi'], ['flan', 'ribeye'], `Mesa ${a}`, true])
    await q.hacer({ que: 'pedir' })
    await pasa()
    assert.deepEqual(lineasDe(a).map((l) => l.platillo), ['ribeye', 'flan'])
  }
})

test('volver a leer el código de la mesa nueva te regresa a tu lugar', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  await pide(p, 'ribeye')
  const a = libres()[0]
  m.moverCuenta(n, a)
  await pasa()
  p.cierra()
  t.abiertos.clear()
  const otraVez = await telefono(a)
  assert.deepEqual(nombres(otraVez), ['Santi'])
})

test('«¿Cómo estuvo?» sale sólo cuando de verdad se pagó', async () => {
  const { n, p } = await sentados()
  await suma(p, 'guacamole')
  m.liberarMesa(n)
  await pasa()
  assert.deepEqual([p.foto().toca, p.foto().parada], [null, 'cerrada'])
  const b = await sentados()
  await pide(b.p, 'guacamole')
  m.cobrarMesa(b.n)
  m.limpiarMesa(b.n)
  m.abrirMesa(b.n, 3, 1)
  await pasa()
  assert.equal(b.p.foto().toca, 'calificar', 'aunque limpien y abran de corrido')
  assert.equal((await telefono(b.n)).foto().gente.length, 1)
})

test('lo que contestan de cómo estuvo se guarda aparte de la mesa', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  m.cobrarMesa(n)
  await pasa()
  assert.equal(await p.hacer({ que: 'calificar', nota: 2, comentario: 'Tardó' }), null)
  assert.deepEqual(m.leeOpiniones(t.entorno()).map((o) => [o.nota, o.comentario, o.mesa]), [[2, 'Tardó', `Mesa ${n}`]])
})

// ─── Lo que ya se recibió ───────────────────────────────────────────────────

test('sin el punto de venta contestando, el teléfono nunca dice que ya lo tienen', async () => {
  const { p } = await sentados()
  suelta()
  await pide(p, 'guacamole')
  await p.hacer({ que: 'llamar', si: true })
  const dice = () => m.enQueVa(p.foto(), 1, 0, false).join(' ')
  assert.deepEqual([p.foto().recibido, p.foto().visto.llama, p.foto().tarda], [false, false, false])
  assert.doesNotMatch(dice(), /ya tiene/)
  t.hora += 20_000
  await p.late()
  assert.equal(p.foto().tarda, true)
  assert.match(dice(), /Hazle una seña/)
  await entra()
  assert.deepEqual([p.foto().recibido, p.foto().visto.llama, p.foto().tarda], [true, true, false])
  assert.match(dice(), /ya tiene su pedido/)
})

// ─── La cuenta es la del punto de venta ─────────────────────────────────────

test('si el mesero corrige un platillo, el teléfono enseña cómo quedó y lo que cuesta', async () => {
  const { n, p } = await sentados()
  await pide(p, ['ribeye', { opciones: { termino: ['tres'] } }])
  const l = lineasDe(n)[0]
  m.editarLinea(n, l.id, { ...l.opciones, termino: ['medio'], extras: ['aguacate'] }, l.nota)
  await pasa()
  const f = p.foto()
  assert.deepEqual([f.lineas[0].opciones.termino, f.lineas[0].opciones.extras], [['medio'], ['aguacate']])
  assert.equal(f.dice.que, 'cambio')
  assert.equal(totalDe(p), enCaja(n))
})

test('la alergia que el mesero ve en la nota no se le enseña a los demás teléfonos', async () => {
  const { n, p } = await sentados()
  const q = await telefono(n)
  await p.hacer({ que: 'alergia', texto: 'cacahuate' })
  await pide(p, ['guacamole', { nota: 'sin prisa' }])
  const l = lineasDe(n)[0]
  m.editarLinea(n, l.id, l.opciones, `${l.nota}. Para compartir`)
  await pasa()
  assert.doesNotMatch(JSON.stringify(q.foto()), /cacahuate/i)
  assert.match(q.foto().lineas[0].resumen, /Para compartir/)
})

test('un precio que cambia se ve antes de pedir, y se cobra el que se vio', async () => {
  const { n, p } = await sentados()
  await suma(p, 'ribeye')
  const antes = p.foto().lineas[0].precio
  m.carta.ponerPrecio('ribeye', antes / 100 + 50)
  await m.unRato()
  await pasa()
  assert.deepEqual([p.foto().lineas[0].precio, p.foto().lineas[0].antes], [antes + 5000, antes])
  await p.hacer({ que: 'pedir' })
  await pasa()
  assert.deepEqual([totalDe(p), p.foto().lineas[0].antes], [enCaja(n), undefined])
})

test('si algo se acaba antes de pedirlo, se dice y se queda a la vista; lo demás sale', async () => {
  const { n, p } = await sentados()
  await suma(p, 'flan')
  await suma(p, 'guacamole')
  m.carta.agotar('flan', true)
  await m.unRato()
  await pasa()
  assert.deepEqual(p.foto().lineas.map((l) => !!l.acabo), [true, false])
  assert.equal(await p.hacer({ que: 'pedir' }), null)
  await pasa()
  assert.deepEqual(lineasDe(n).map((l) => l.platillo), ['guacamole'])
  assert.deepEqual(p.foto().lineas.map((l) => [l.platillo, !!l.ronda]), [['flan', false], ['guacamole', true]])
  assert.equal(await p.hacer({ que: 'pedir' }), 'agotado')
})

test('si se acaba justo cuando va en camino, el teléfono dice qué fue', async () => {
  const { n, p } = await sentados()
  suelta()
  await pide(p, 'flan', 'guacamole')
  m.carta.agotar('flan', true)
  await entra()
  assert.deepEqual(lineasDe(n).map((l) => l.platillo), ['guacamole'])
  assert.deepEqual([p.foto().dice.que, p.foto().dice.platillos.length], ['acabo', 1])
  assert.match(m.loQuePasa(p.foto()), /Ya no hay /)
})

test('con una parte ya pagada, el teléfono dice cuánto va y cuánto falta', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye', 'cerveza')
  await manda(n)
  const c = m.cobroDe(m.sesion(), n, { propina: { modo: 'pct', valor: 0 }, partes: 2, modo: 'iguales', reparto: {} })
  m.cobrarParte(n, c, 'efectivo')
  await pasa()
  const f = p.foto()
  const v = m.cuentaDelPortal(f, f.yo, null, f.carta)
  assert.ok(v.pagado > 0)
  assert.deepEqual([v.pagado + v.falta, v.falta], [enCaja(n), Math.round(m.consumoDe(m.sesion(), n) * 100)])
})

test('lo que dejaron al reservar ya sale pagado en el teléfono: antes de cobrar y con una parte cobrada', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye', 'cerveza')
  await manda(n)
  assert.ok(m.ponerAnticipo(n, { monto: 12345, folio: 'R-1' }))
  await pasa()
  const cuadra = (pagado) => {
    const f = p.foto()
    const v = m.cuentaDelPortal(f, f.yo, null, f.carta)
    assert.deepEqual([v.pagado, v.pagado + v.falta, v.falta], [pagado, enCaja(n), Math.round(m.consumoDe(m.sesion(), n) * 100)])
  }
  cuadra(12345)
  const c = m.cobroDe(m.sesion(), n, { propina: { modo: 'pct', valor: 0 }, partes: 2, modo: 'iguales', reparto: {} })
  m.cobrarParte(n, c, 'efectivo')
  await pasa()
  cuadra(12345 + Math.round(c.aPagar * 100))
})

test('con partes ya pagadas, al teléfono le falta lo mismo que a la caja: también de la propina', async () => {
  const aCentavos = (pesos) => Math.round(pesos * 100)
  for (const [propina, iva] of [
    [{ modo: 'monto', valor: 100 }, { puntosBase: 0, incluido: true }],
    [{ modo: 'monto', valor: 33.33 }, { puntosBase: 1600, incluido: false }],
    [{ modo: 'pct', valor: 12.5 }, { puntosBase: 1600, incluido: false }],
    [{ modo: 'pct', valor: 15 }, { puntosBase: 0, incluido: true }],
    [{ modo: 'pct', valor: 0 }, { puntosBase: 0, incluido: true }],
  ]) {
    m.guardarVenta({ ...m.ventaGuardada(), iva })
    const { n, p } = await sentados()
    await pide(p, 'ribeye', 'cerveza')
    await manda(n)
    // La mesa la pide desde su teléfono con esa propina, y la caja cobra en tres.
    await p.hacer({ que: 'cuenta', propina: propina.modo === 'pct' ? propina : { ...propina, valor: aCentavos(propina.valor) } })
    await pasa()
    const enCobrar = () => m.cobroDe(m.sesion(), n, { propina, partes: 3, modo: 'iguales', reparto: {} })
    const cuadra = (donde) => {
      const f = p.foto()
      const v = m.cuentaDelPortal(f, f.yo, f.cuenta?.propina ?? null, f.carta)
      const c = enCobrar()
      assert.equal(v.total, aCentavos(c.falta), `${JSON.stringify([propina, iva])}: ${donde}`)
      assert.deepEqual([v.consumo, v.consumo - v.pagado + v.propina], [enCaja(n), v.total], `${donde}: los renglones suman lo que falta`)
      assert.ok(v.pagado >= 0 && v.propina >= 0 && v.total >= 0, donde)
      return v
    }
    assert.equal(cuadra('nadie ha pagado').propina, aCentavos(enCobrar().montoPropina))
    const cobra = () => m.cobrarParte(n, enCobrar(), 'efectivo')
    cobra()
    await pasa()
    const queda = cuadra('una parte')
    assert.ok(propina.valor ? queda.propina > 0 && queda.propina < aCentavos(enCobrar().montoPropina) : queda.propina === 0, 'sólo lo que falta de la propina')
    await pide(p, 'guacamole')
    await manda(n)
    cuadra('una parte, y pidieron algo más')
    m.ponerDescuento(n, { tipo: 'pct', valor: 20, motivo: 'Tardó', autorizo: 'Gerencia' })
    await pasa()
    cuadra('con descuento')
    cobra()
    await pasa()
    cuadra('dos partes')
    m.ponerDescuento(n, { tipo: 'pct', valor: 90, motivo: 'Tardó', autorizo: 'Gerencia' })
    await pasa()
    assert.equal(cuadra('ya pagaron de más').total, 0)
    m.cobrarMesa(n)
    m.limpiarMesa(n)
    await pasa()
  }
})

test('con el IVA aparte, el teléfono lo suma igual que la caja y dice cuánto es', async () => {
  m.guardarVenta({ ...m.ventaGuardada(), iva: { puntosBase: 1600, incluido: false } })
  const { n, p } = await sentados()
  const ve = () => { const f = p.foto(); return m.cuentaDelPortal(f, f.yo, null, f.carta) }
  await pide(p, 'guacamole')
  await manda(n)
  const base = Math.round(m.brutoDe(m.sesion(), n) * 100)
  assert.deepEqual([ve().rebaja, ve().iva, ve().total], [0, Math.round((base * 16) / 100), enCaja(n)])
  m.ponerDescuento(n, { tipo: 'pct', valor: 10, motivo: 'Cumpleaños', autorizo: 'Gerencia' })
  await pasa()
  assert.equal(ve().rebaja, Math.round(base / 10), 'el descuento no se come el IVA')
  assert.equal(ve().total, enCaja(n))
  m.cobrarParte(n, m.cobroDe(m.sesion(), n, { propina: { modo: 'pct', valor: 10 }, partes: 2, modo: 'iguales', reparto: {} }), 'efectivo')
  await pasa()
  assert.deepEqual([ve().consumo, ve().falta], [enCaja(n), Math.round(m.consumoDe(m.sesion(), n) * 100)], 'lo pagado ya traía su IVA')
  m.guardarVenta({ ...m.ventaGuardada(), iva: { puntosBase: 0, incluido: true } })
  await pasa()
  assert.equal(ve().consumo, enCaja(n), 'la cuenta sigue con el que se abrió')
})

test('el teléfono ofrece la propina como está en Ventas y cobro, y cambia sin volver a entrar', async () => {
  const { p } = await sentados()
  const ofrece = () => [p.foto().puede.propina, ...p.foto().puede.porcentajes]
  const pone = async (propina) => {
    t.entorno().disco.setItem(m.CLAVE_DE_VENTAS, JSON.stringify({ ...m.VENTA_DE_FABRICA, propina: { ...m.VENTA_DE_FABRICA.propina, ...propina } }))
    await pasa()
  }
  assert.deepEqual(ofrece(), [true, 10, 15, 20])
  await pone({ sugeridas: [12, 18, 25], puesta: 18 })
  assert.deepEqual(ofrece(), [true, 12, 18, 25])
  await pone({ elige: 'caja' })
  assert.equal(ofrece()[0], false, 'sólo la caja la elige')
  await pone({ elige: 'todos' })
  assert.equal(ofrece()[0], true)
  await pone({ activa: false })
  assert.equal(ofrece()[0], false, 'apagada')
})

test('con la propina apagada, un teléfono que se quedó atrás no la mete', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye')
  await manda(n)
  t.entorno().disco.setItem(m.CLAVE_DE_VENTAS, JSON.stringify({ ...m.VENTA_DE_FABRICA, propina: { ...m.VENTA_DE_FABRICA.propina, activa: false } }))
  await pasa()
  await p.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 20 } })
  await pasa()
  assert.equal(m.propinaDelPortal(n, t.entorno()), null)
})

test('la propina que eligieron le llega a la caja', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye')
  await manda(n)
  await p.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 20 } })
  await pasa()
  assert.deepEqual(m.propinaDelPortal(n, t.entorno()), { modo: 'pct', valor: 20 })
  await p.hacer({ que: 'cuenta', propina: { modo: 'monto', valor: 8550 } })
  await pasa()
  assert.deepEqual(m.propinaDelPortal(n, t.entorno()), { modo: 'monto', valor: 85.5 }, 'en pesos, como la escribe la caja')
  assert.equal(m.propinaDelPortal(libre(), t.entorno()), null)
})

test('a Cobrar le avisan en cuanto eligen la propina en el teléfono, aunque ya esté abierto', async () => {
  const oyen = new Set()
  const antes = globalThis.window
  globalThis.window = { addEventListener: (_, f) => oyen.add(f), removeEventListener: (_, f) => oyen.delete(f) }
  try {
    let veces = 0
    const deja = m.oyePropinas(() => veces++)
    oyen.forEach((f) => f({ key: 'morphiqpos-tema' }))
    assert.equal(veces, 0, 'lo que no es de una cuenta no le importa')
    oyen.forEach((f) => f({ key: m.claveDeCuenta('v-1') }))
    oyen.forEach((f) => f({ key: m.CLAVE_CODIGOS }))
    oyen.forEach((f) => f({ key: null }))
    assert.equal(veces, 3)
    deja()
    assert.equal(oyen.size, 0)
  } finally {
    globalThis.window = antes
  }
  // Y cuando esta misma ventana mueve las cuentas, que no avisa por `storage`.
  const { n } = await sentados()
  let veces = 0
  const deja = m.oyePropinas(() => veces++)
  m.moverCuenta(n, libres()[0])
  await pasa()
  deja()
  assert.ok(veces > 0)
})

// ─── El tiempo ──────────────────────────────────────────────────────────────

test('una cuenta abierta no se vence aunque nadie toque el teléfono en horas', async () => {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Rocío' })
  await pide(p, 'ribeye')
  await manda(n)
  await minutos(200)
  await pide(p, 'flan')
  assert.deepEqual(lineasDe(n).map((l) => l.platillo), ['ribeye', 'flan'])
  await minutos(200)
  const otro = await telefono(n)
  assert.deepEqual([nombres(otro), otro.foto().lineas.length], [['Rocío', 'Teléfono 2'], 2])
})

test('lo guardado de cuentas que ya acabaron se limpia solo', async () => {
  const { n, p } = await sentados()
  await pide(p, 'ribeye')
  m.cobrarMesa(n)
  await pasa()
  const clave = m.claveDeCuenta(m.cuentaDelCodigo(m.leeCodigos(t.entorno()), n))
  m.limpiarMesa(n)
  await minutos(1)
  assert.ok(t.guardado.has(clave), 'mientras pueden estar diciendo cómo estuvo')
  await minutos(200)
  m.abrirMesa(n, 2, 0)
  await pasa()
  assert.equal(t.guardado.has(clave), false)
})

// ─── Lo de otros clientes ───────────────────────────────────────────────────

/** Todo lo que le llega a un teléfono, menos la carta, que es de todos. */
const leLlega = (p) => JSON.stringify({ ...p.foto(), carta: [] })
/** Santi, con alergia, una nota y su propina, ya con algo en la cocina y algo juntándose. */
async function deSanti() {
  const { n, p } = await sentados()
  await p.hacer({ que: 'nombre', nombre: 'Santi' })
  await p.hacer({ que: 'alergia', texto: 'cacahuate' })
  await pide(p, ['ribeye', { nota: 'muy tostado' }])
  await manda(n)
  m.agregar(n, 'mezcal', {})
  await p.hacer({ que: 'cuenta', propina: { modo: 'pct', valor: 13 } })
  await suma(p, 'flan')
  await pasa()
  return { n, p }
}
const NADA_DE_SANTI = /Santi|cacahuate|tostado|ribeye|mezcal|flan|"valor":13|"fase":"(?!null)/i

test('quien lee el código de la mesa que dejaron no recibe nada de los que se mudaron', async () => {
  const { n, p } = await deSanti()
  m.moverCuenta(n, libres()[0])
  await pasa()
  assert.match(leLlega(p), /Santi/)
  const nuevo = await telefono(n)
  assert.doesNotMatch(leLlega(nuevo), NADA_DE_SANTI)
  m.limpiarMesa(n)
  m.abrirMesa(n, 2, 0)
  await pasa()
  assert.doesNotMatch(leLlega(nuevo), NADA_DE_SANTI)
  assert.doesNotMatch(leLlega(await telefono(n)), NADA_DE_SANTI)
})

test('quien lee el código de una mesa que ya pagó sólo sabe que ya pagó', async () => {
  const { n } = await deSanti()
  m.cobrarMesa(n)
  await pasa()
  const nuevo = await telefono(n)
  assert.equal(nuevo.foto().parada, 'pagada')
  assert.doesNotMatch(leLlega(nuevo), NADA_DE_SANTI)
  m.limpiarMesa(n)
  await pasa()
  assert.equal(nuevo.foto().parada, 'cerrada', 'ya limpia, hay que leer el código otra vez')
  assert.doesNotMatch(leLlega(nuevo), NADA_DE_SANTI)
  assert.deepEqual(nombres(await telefono(n)), ['Teléfono 1'])
})

test('pagar una mesa y abrir otra en el mismo cambio no es una mudanza', async () => {
  for (const gente of [2, 5]) {
    await entra()
    const { n } = await sentados()
    const a = libres()[0]
    const antes = m.sesion()
    m.cobrarMesa(n)
    m.abrirMesa(a, gente, 0)
    const p = m.pasoDe(antes, m.sesion())
    assert.deepEqual([[...p.van], [...p.acaban]], [[], [[n, 'pagada']]])
    m.limpiarMesa(n)
    m.cobrarMesa(a)
    m.limpiarMesa(a)
    await pasa()
  }
})

test('mudar una y abrir otra en el mismo cambio lleva a cada quien a la suya', async () => {
  await entra()
  const { n } = await sentados()
  const [a, b] = libres()
  const antes = m.sesion()
  m.abrirMesa(a, 7, 0)
  m.moverCuenta(n, b)
  assert.deepEqual([...m.pasoDe(antes, m.sesion()).van], [[n, b]])
})

test('si dos mesas podrían ser la nueva, no se lleva a nadie a la de otros', async () => {
  await entra()
  const { n } = await sentados()
  const [a, b] = libres()
  const antes = m.sesion()
  const { comensales, mesero } = mesa(n)
  m.abrirMesa(a, comensales, mesero)
  m.moverCuenta(n, b)
  assert.deepEqual([...m.pasoDe(antes, m.sesion()).van], [])
})

test('sin navegador, la propina del portal no truena: no hay ninguna', () => {
  const guardado = globalThis.localStorage
  try {
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
    assert.equal(m.propinaDelPortal(1), null)
  } finally {
    globalThis.localStorage = guardado
  }
})

// ─── La alergia ─────────────────────────────────────────────────────────────

test('la alergia queda guardada en cuanto se escribe, aun si la página se cierra ahí mismo o no hay internet', async () => {
  const { n, p } = await sentados()
  void p.hacer({ que: 'alergia', texto: 'nue' })
  void p.hacer({ que: 'alergia', texto: 'nuez' })
  assert.equal(p.foto().miAlergia, 'nuez', 'sin esperar a nadie')
  assert.ok([...t.guardado.values()].some((v) => v.includes('nuez')), 'ya está en el aparato')
  p.cierra()
  t.abiertos.clear()
  const otraVez = await telefono(n)
  assert.equal(otraVez.foto().miAlergia, 'nuez')
  t.red = false
  await otraVez.hacer({ que: 'alergia', texto: 'nuez y mariscos' })
  assert.equal(otraVez.foto().miAlergia, 'nuez y mariscos')
  t.red = true
  await pide(otraVez, 'guacamole')
  assert.match(lineasDe(n)[0].nota, /nuez y mariscos/)
})

test('la alergia escrita después de pedir alcanza lo que el mesero no ha mandado; de lo demás, avisa', async () => {
  const { n, p } = await sentados()
  await pide(p, 'aguachile')
  assert.equal(p.foto().sinAlergia, false)
  await p.hacer({ que: 'alergia', texto: 'camarón' })
  await pasa()
  assert.match(lineasDe(n)[0].nota ?? '', /camarón/)
  await manda(n)
  await p.hacer({ que: 'alergia', texto: 'camarón y nuez' })
  await pasa()
  assert.equal(p.foto().sinAlergia, true, 'lo que ya salió no la lleva: hay que decirlo')
  assert.equal(mesa(n).estado, 'llamando', 'y alguien tiene que ir')
})

test('al recargar el punto de venta con las mesas unidas o mudadas nada se duplica', async () => {
  const { n, p } = await sentados()
  await pide(p, 'guacamole')
  const a = libres()[0]
  m.moverCuenta(n, a)
  await pasa()
  suelta()
  await abrePOS()
  m.abrirMesa(a, 2, 0)
  await entra()
  assert.deepEqual([lineasDe(a).length, lineasDe(n).length, guardada(a).lineas.length], [1, 0, 1])
})

test('en una mesa sin abrir se dice la verdad: si el pedido sale directo, nadie tiene que abrirla', () => {
  const foto = (confirma, mas = {}) => ({ sinRed: false, tarda: false, puede: { pide: true, confirma }, mesa: { abierta: false }, rondas: [], ...mas })
  assert.equal(m.loQuePasa(foto('mesa')), 'Vayan eligiendo. Lo que pidan sale directo a la cocina.')
  assert.equal(m.loQuePasa(foto('mesero')), 'Vayan eligiendo. Sale en cuanto les abran la mesa.')
  assert.equal(m.loQuePasa(foto('mesa', { mesa: { abierta: true } })), null)
})

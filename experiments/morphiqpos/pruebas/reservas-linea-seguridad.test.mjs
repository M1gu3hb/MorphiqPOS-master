// QUE NADIE JUEGUE CON LAS RESERVACIONES (src/reservar/datos/servidor.ts). Cada prueba es algo que alguien con mala intención
// intentaría. Las mismas van en el servidor. La lista completa, en SEGURIDAD.md.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { JUEVES, negocio, PLANO, tel, trae } from './reservas-linea-comun.mjs'

let m, tira
before(async () => ({ m, tira } = await trae(['reservar/datos/fechas', 'reservar/datos/reglas', 'reservar/datos/ajustes', 'reservar/datos/servidor', 'reservar/datos/firmas'])))
after(() => tira())

const MIN = 60_000
const anticipo = (centavos = 10_000) => ({ siempre: { revisa: false, cobro: 'anticipo', monto: { por: 'persona', centavos } } })
/** Paga lo que falta, con el aviso del proveedor. */
const paga = (n, mia, mas = {}) => {
  const p = n.haz('preparaPago', n.quien(), { llave: mia.llave, con: 'tarjeta', intento: 'p-1' })
  n.haz('anotaSuyo', n.quien(), { referencia: p.referencia, suyo: 'suyo-1' })
  return { p, aviso: { evento: 'e-1', referencia: p.referencia, suyo: 'suyo-1', que: 'pagado', monto: p.monto, ...mas } }
}
const ver = (n, llave) => n.lee('mia', { llave })

// ─── El teléfono ───
test('sin teléfono comprobado no se aparta nada, ni un segundo', () => {
  const n = negocio(m)
  assert.deepEqual(n.aparta(n.quien()), { ok: false, porque: 'sin-comprobar' })
  assert.equal(n.aparta(n.quien('red-1', 'inventado')).porque, 'sin-comprobar')
  assert.equal(n.base.reservas.length, 0)
})
test('el código se acaba a los cinco intentos, a los diez minutos y al usarse', () => {
  const n = negocio(m)
  const manda = () => n.haz('mandaCodigo', n.quien(), { telefono: tel(1), reto: 'bien', intento: `c${n.ahora}` })
  const e = manda()
  assert.equal(e.a, '01')
  const otro = e.ejemplo === '000000' ? '111111' : '000000'
  const prueba = (envio, codigo) => n.haz('compruebaCodigo', n.quien(), { envio, codigo })
  assert.deepEqual([4, 3, 2, 1].map(() => prueba(e.envio, otro).quedan), [4, 3, 2, 1])
  assert.equal(prueba(e.envio, otro).porque, 'codigo-vencido')
  assert.equal(prueba(e.envio, e.ejemplo).porque, 'codigo-vencido')
  n.ahora += 31_000
  const dos = manda()
  n.ahora += 10 * MIN + 1
  assert.equal(prueba(dos.envio, dos.ejemplo).porque, 'codigo-vencido')
  const tres = manda()
  assert.equal(prueba(tres.envio, tres.ejemplo).ok, true)
  assert.equal(prueba(tres.envio, tres.ejemplo).ok, false)
})
test('pedir otro código mata el anterior, y hay que esperar entre uno y otro', () => {
  const n = negocio(m)
  const uno = n.haz('mandaCodigo', n.quien(), { telefono: tel(1), reto: 'bien', intento: 'a' })
  const pronto = n.haz('mandaCodigo', n.quien(), { telefono: tel(1), reto: 'bien', intento: 'b' })
  assert.equal(pronto.porque, 'espera')
  assert.ok(pronto.espera > 0 && pronto.espera <= 30)
  n.ahora += 31_000
  n.haz('mandaCodigo', n.quien(), { telefono: tel(1), reto: 'bien', intento: 'c' })
  assert.equal(n.haz('compruebaCodigo', n.quien(), { envio: uno.envio, codigo: uno.ejemplo }).porque, 'codigo-vencido')
})
test('no se puede llenar de mensajes el teléfono de otro, ni gastar los mensajes del negocio', () => {
  const n = negocio(m)
  const manda = (t, red) => (n.ahora += 31_000, n.haz('mandaCodigo', n.quien(red), { telefono: t, reto: 'bien', intento: `x${n.ahora}` }))
  // Un mismo teléfono desde redes distintas: tres por hora.
  assert.deepEqual([1, 2, 3, 4].map((i) => manda(tel(1), `r${i}`).ok), [true, true, true, false])
  // Una misma red con teléfonos distintos: veinte por hora.
  const de = Array.from({ length: 22 }, (_, i) => manda(tel(10 + i), 'una').ok)
  assert.equal(de.filter(Boolean).length, 20)
})
test('sólo teléfonos de diez cifras de México', () => {
  const n = negocio(m)
  const manda = (t) => n.haz('mandaCodigo', n.quien(`r${t}`), { telefono: t, reto: 'bien', intento: 'a' }).porque
  for (const t of ['', '555', '+1 555 010 0199', '+882 16 555 01099', '0000000000', '5555501001x', "' or 1=1 --"]) assert.equal(manda(t), 'telefono', t)
  assert.equal(n.haz('mandaCodigo', n.quien('ok'), { telefono: '+52 55 5550 0101', reto: 'bien', intento: 'a' }).ok, true)
})
test('un robot no pasa el reto y no se le manda nada', () => {
  const n = negocio(m)
  assert.equal(n.haz('mandaCodigo', n.quien(), { telefono: tel(1), reto: 'robot', intento: 'a' }).porque, 'robot')
  assert.equal(n.base.codigos.length, 0)
})
test('pedir el código contesta igual para un teléfono nuevo, uno conocido y uno bloqueado', () => {
  const n = negocio(m)
  const ana = n.comprobado(tel(1))
  const { mia } = n.aparta(ana)
  n.haz('bloquea', null, { id: n.lee('libro', { dia: mia.dia })[0].id })
  n.ahora += 2 * 60 * MIN
  const forma = (t) => Object.keys(n.haz('mandaCodigo', n.quien(`q${t}`), { telefono: t, reto: 'bien', intento: `z${t}` })).sort()
  assert.deepEqual(forma(tel(1)), forma(tel(2)))
  // El bloqueo sale al final, y sólo a quien ya comprobó que ese número es suyo. La que ya tenía sólo la puede cancelar.
  assert.equal(n.aparta(ana, { dia: '2026-12-27' }).porque, 'llama')
  assert.deepEqual([ver(n, mia.llave).puede.cambiar, ver(n, mia.llave).puede.cancelar], [false, true])
  assert.equal(n.haz('cambia', ana, { ...n.pedido({ min: 1170 }), llave: mia.llave }).ok, false)
})
test('si se pierde la respuesta del código y se repite el intento, es el mismo código y no otro mensaje', () => {
  const n = negocio(m)
  const manda = (reto = 'bien') => n.haz('mandaCodigo', n.quien(), { telefono: tel(1), reto, intento: 'mismo' })
  const uno = manda()
  // El reto ya se usó: con el mismo intento no se vuelve a pedir.
  assert.deepEqual(manda('robot'), uno)
  assert.equal(n.base.codigos.length, 1)
  assert.equal(n.haz('mandaCodigo', n.quien('otra'), { telefono: tel(2), reto: 'robot', intento: 'mismo' }).ok, false)
})

// ─── Los topes ───
test('una persona no se queda con el salón: dos vivas, y nunca dos que se encimen', () => {
  const n = negocio(m)
  const ana = n.comprobado(tel(1))
  assert.equal(n.aparta(ana, { min: 1200 }).ok, true)
  assert.equal(n.aparta(ana, { min: 1230 }).porque, 'ya-tienes')
  assert.equal(n.aparta(ana, { min: 1200, dia: '2026-12-27' }).ok, true)
  assert.equal(n.aparta(ana, { min: 1200, dia: '2026-12-28' }).porque, 'llama')
})
test('con muchos teléfonos comprobados desde la misma red se topa a las treinta por hora', () => {
  const n = negocio(m, { enLinea: 2000 })
  // El tope de códigos por red ya los frenaba antes: aquí cada quien comprobó el suyo en su casa.
  const gente = Array.from({ length: 32 }, (_, i) => ({ ...n.comprobado(tel(i)), red: 'una-red' }))
  const hechas = gente.map((g, i) => n.aparta(g, { dia: `2027-01-${String(1 + (i % 8)).padStart(2, '0')}`, min: 780 + (i % 5) * 120 }))
  assert.equal(hechas.filter((x) => x.ok).length, 30)
  assert.equal(hechas.at(-1).porque, 'llama')
})
test('si de pronto llegan demasiadas, las que siguen las contesta el restaurante', () => {
  const n = negocio(m, { enLinea: 2000 })
  n.base = { ...n.base, golpes: Array.from({ length: m.TOPES.nuevasPorNegocioDiezMin }, () => ({ de: 'negocio:nueva', cuando: n.ahora - MIN })) }
  const r = n.aparta(n.comprobado(tel(1)))
  assert.equal(r.mia.estado, 'por-contestar')
})
test('el mismo intento dos veces es una sola reserva', () => {
  const n = negocio(m)
  const ana = n.comprobado(tel(1))
  const p = n.pedido()
  const [uno, dos] = [n.haz('aparta', ana, p), n.haz('aparta', ana, p)]
  assert.equal(uno.mia.folio, dos.mia.folio)
  assert.equal(n.base.reservas.length, 1)
  // Con el intento de otra persona no se ve su reserva.
  assert.notEqual(n.haz('aparta', n.comprobado(tel(2)), p).mia?.folio, uno.mia.folio)
})

// ─── La misma mesa ───
test('dos piden la misma mesa a la misma hora y sólo una gana; a la otra se le propone algo parecido', () => {
  const n = negocio(m, { elige: 'mapa' })
  const [ana, beto] = [n.comprobado(tel(1)), n.comprobado(tel(2))]
  const quiere = { lugar: { mesa: 'm2' }, personas: 4, min: 1200 }
  assert.equal(n.aparta(ana, quiere).ok, true)
  const r = n.aparta(beto, quiere)
  assert.equal(r.porque, 'ganada')
  assert.ok(r.parecidas.length > 0 && r.parecidas.every((p) => JSON.stringify(p.lugar) !== JSON.stringify({ mesa: 'm2' })))
  assert.equal(n.base.reservas.length, 1)
})
test('la mesa que ya tiene gente o que apartó la casa por teléfono tampoco se da', () => {
  const n = negocio(m, { elige: 'mapa' })
  n.piso = [{ mesa: 'm2', dia: '2026-12-26', desde: 1170, hasta: 1290, personas: 4, enLinea: false }]
  assert.equal(n.aparta(n.comprobado(tel(1)), { lugar: { mesa: 'm2' }, personas: 4, min: 1200 }).porque, 'ganada')
})
test('no sirve pedir una mesa que no existe, que no se da en línea o donde no caben', () => {
  const n = negocio(m, { elige: 'mapa', mesasFuera: ['m3'] })
  const ana = n.comprobado(tel(1))
  for (const [lugar, personas] of [[{ mesa: 'x' }, 2], [{ mesa: 'm3' }, 4], [{ mesa: 'm1' }, 6], [{ mesa: 'm4' }, 2], [{ zona: 'salon' }, 2], [null, 2]]) {
    const r = n.aparta(ana, { lugar, personas })
    assert.equal(r.ok, false, JSON.stringify(lugar))
  }
  assert.equal(n.base.reservas.length, 0)
})
test('no se aparta en día cerrado, en el pasado, demasiado lejos ni a una hora inventada', () => {
  const n = negocio(m, { cerrados: ['2026-12-25'] })
  const ana = n.comprobado(tel(1))
  const no = (mas) => n.aparta(ana, mas).porque
  assert.equal(no({ dia: '2026-12-25' }), 'dia-cerrado')
  assert.equal(no({ dia: '2026-12-24', min: 780 - 60 }), 'dia-cerrado')
  assert.equal(no({ dia: '2026-12-23' }), 'muy-pronto')
  assert.equal(no({ dia: '2027-06-01' }), 'muy-lejos')
  assert.equal(no({ min: 1207 }), 'dia-cerrado')
  assert.equal(no({ dia: '2026-02-30' }), 'datos')
})
test('basura en el pedido no entra: tipos cambiados, textos enormes, letras que no se ven', () => {
  const n = negocio(m, { preguntas: ['nota'] })
  const ana = n.comprobado(tel(1))
  for (const mas of [{ personas: '2' }, { personas: 2.5 }, { personas: -1 }, { personas: 1e9 }, { min: '20:30' }, { nombre: '' }, { nombre: ' \u200b ' }, { intento: '' }, { intento: 'x'.repeat(200) }, { lugar: 'm1' }]) assert.equal(n.aparta(ana, mas).porque, 'datos', JSON.stringify(mas))
  assert.equal(n.haz('aparta', ana, null).porque, 'datos')
  const r = n.aparta(ana, { nombre: 'Ana\u202e<b>\u0000Ejemplo', respuestas: { nota: 'x'.repeat(5000), alergias: 'nuez', otra: 'no' }, monto: 1, estado: 'sentada' })
  const g = n.base.reservas[0]
  assert.equal(r.ok, true)
  assert.equal(g.nombre, 'Ana <b> Ejemplo')
  assert.deepEqual(Object.keys(g.respuestas), ['nota'])
  assert.equal(g.respuestas.nota.length, m.TOPES.respuesta)
  assert.equal(g.estado, 'confirmada')
})

// ─── El apartado y el dinero ───
test('mientras paga se aparta diez minutos; si no paga, la mesa se suelta sola', () => {
  const n = negocio(m, { ...anticipo(), elige: 'mapa' })
  const { mia } = n.aparta(n.comprobado(tel(1)), { lugar: { mesa: 'm2' }, personas: 4, min: 1200 })
  assert.equal(mia.estado, 'por-pagar')
  assert.equal(mia.hasta, n.ahora + 10 * MIN)
  const libre = () => n.lee('lugares', { personas: 4, dia: mia.dia, min: 1200 }).mesas.find((x) => x.id === 'm2').libre
  assert.equal(libre(), false)
  n.ahora += 10 * MIN
  assert.equal(libre(), true)
  assert.equal(ver(n, mia.llave).estado, 'vencida')
})
test('el monto lo pone el servidor, y un pago por menos no confirma', () => {
  const n = negocio(m, anticipo(15_000))
  const { mia } = n.aparta(n.comprobado(tel(1)), { personas: 4, monto: 1, pide: { total: 1 } })
  assert.equal(mia.pide.total, 60_000)
  const { p, aviso } = paga(n, mia, { monto: 100 })
  assert.equal(p.monto, 60_000)
  n.haz('avisaPago', null, aviso)
  assert.deepEqual([ver(n, mia.llave).estado, ver(n, mia.llave).pagado, ver(n, mia.llave).dinero], ['por-pagar', 0, 'por-revisar'])
})
test('regresar de la página de pago sin el aviso no confirma nada', () => {
  const n = negocio(m, anticipo())
  const { mia } = n.aparta(n.comprobado(tel(1)))
  paga(n, mia)
  assert.equal(ver(n, mia.llave).estado, 'por-pagar')
})
test('el mismo aviso de pago dos veces se aplica una; uno de otro pago, ninguna', () => {
  const n = negocio(m, anticipo())
  const { mia } = n.aparta(n.comprobado(tel(1)))
  const { aviso } = paga(n, mia)
  n.haz('avisaPago', null, { ...aviso, evento: 'e-0', referencia: 'de-otra', suyo: 'de-otro' })
  assert.equal(ver(n, mia.llave).estado, 'por-pagar')
  n.haz('avisaPago', null, aviso)
  n.haz('avisaPago', null, aviso)
  n.haz('avisaPago', null, { ...aviso, evento: 'e-2' })
  assert.deepEqual([ver(n, mia.llave).estado, ver(n, mia.llave).pagado], ['confirmada', 20_000])
})
test('un pago que llega tarde confirma si la mesa sigue libre; si ya es de otro, se devuelve completo', () => {
  for (const ganada of [false, true]) {
    const n = negocio(m, { ...anticipo(), elige: 'mapa' })
    const quiere = { lugar: { mesa: 'm2' }, personas: 4, min: 1200 }
    const { mia } = n.aparta(n.comprobado(tel(1)), quiere)
    const { aviso } = paga(n, mia)
    n.ahora += 11 * MIN
    if (ganada) assert.equal(n.aparta(n.comprobado(tel(2)), quiere).ok, true)
    const r = n.haz('avisaPago', null, aviso)
    assert.deepEqual(r.mueve ?? [], ganada ? [{ que: 'devolver', referencia: aviso.referencia, suyo: 'suyo-1', monto: 40_000 }] : [])
    const queda = ver(n, mia.llave)
    assert.deepEqual([queda.estado, queda.devuelto, queda.dinero], ganada ? ['vencida', 0, 'en-camino'] : ['confirmada', 0, 'bien'])
    // Se dice devuelto hasta que el proveedor contesta que sí.
    if (ganada) n.haz('anotaDinero', null, { referencia: aviso.referencia, salio: true })
    if (ganada) assert.deepEqual([ver(n, mia.llave).devuelto, ver(n, mia.llave).dinero], [40_000, 'bien'])
  }
})
test('si paga dos veces se le devuelve el segundo, por lo que entró por ahí, y su mesa no se mueve', () => {
  const n = negocio(m, anticipo())
  const { mia } = n.aparta(n.comprobado(tel(1)))
  const abre = (con) => n.haz('preparaPago', n.quien(), { llave: mia.llave, con, intento: con })
  const [a, b] = [abre('tarjeta'), abre('transferencia')]
  // Al abrir el segundo se cierra el primero con el proveedor; si aun así llegó a pagarlo, cuenta.
  assert.deepEqual(b.cierra, [a.referencia])
  const avisa = (evento, p) => n.haz('avisaPago', null, { evento, referencia: p.referencia, suyo: `s-${evento}`, que: 'pagado', monto: p.monto })
  assert.equal(avisa('uno', a).mueve, undefined)
  assert.deepEqual(avisa('dos', b).mueve, [{ que: 'devolver', referencia: b.referencia, suyo: 's-dos', monto: 20_000 }])
  n.haz('anotaDinero', null, { referencia: b.referencia, salio: true })
  const v = ver(n, mia.llave)
  assert.deepEqual([v.estado, v.pagado, v.devuelto, v.dinero], ['confirmada', 40_000, 20_000, 'bien'])
  // Si luego cancela, regresa sólo el que quedaba.
  assert.deepEqual(n.haz('cancela', n.quien(), { llave: mia.llave, intento: 'c' }).mueve, [{ que: 'devolver', referencia: a.referencia, suyo: 's-uno', monto: 20_000 }])
})
test('un aviso que llega antes de saber de quién es se guarda, y se casa después', () => {
  const n = negocio(m, anticipo())
  const { mia } = n.aparta(n.comprobado(tel(1)))
  const p = n.haz('preparaPago', n.quien(), { llave: mia.llave, con: 'tarjeta', intento: 'p' })
  // El proveedor no mandó nuestra referencia y todavía no sabíamos cómo le puso él.
  const aviso = { evento: 'e-1', suyo: 'suyo-1', que: 'pagado', monto: p.monto }
  n.haz('avisaPago', null, aviso)
  n.haz('avisaPago', null, aviso)
  assert.equal(ver(n, mia.llave).estado, 'por-pagar')
  n.haz('anotaSuyo', null, { referencia: p.referencia, suyo: 'suyo-1' })
  assert.deepEqual([ver(n, mia.llave).estado, ver(n, mia.llave).pagado], ['confirmada', 20_000])
  n.haz('avisaPago', null, aviso)
  assert.equal(ver(n, mia.llave).pagado, 20_000)
})
test('si el proveedor no pudo devolver, queda por revisar y nadie dice que ya se devolvió', () => {
  const n = negocio(m, anticipo())
  const { mia } = n.aparta(n.comprobado(tel(1)))
  const { p, aviso } = paga(n, mia)
  n.haz('avisaPago', null, aviso)
  n.haz('cancela', n.quien(), { llave: mia.llave, intento: 'c' })
  n.haz('anotaDinero', null, { referencia: p.referencia, salio: false })
  assert.deepEqual([ver(n, mia.llave).devuelto, ver(n, mia.llave).dinero], [0, 'por-revisar'])
  // Se vuelve a intentar, y ahora sí.
  const id = n.base.reservas[0].id
  assert.equal(n.haz('reintentaDinero', null, { id }).mueve.length, 1)
  n.haz('anotaDinero', null, { referencia: p.referencia, salio: true })
  assert.deepEqual([ver(n, mia.llave).devuelto, ver(n, mia.llave).dinero], [20_000, 'bien'])
  assert.equal(n.haz('reintentaDinero', null, { id }).ok, false)
})
test('un aviso sin firma, con otra firma, cambiado o viejo no pasa', async () => {
  const cuerpo = JSON.stringify({ evento: 'e', suyo: 's', que: 'pagado', monto: 100 })
  const f = await m.firma(cuerpo, 'secreto-de-prueba', JUEVES)
  assert.equal(await m.firmaSirve(cuerpo, f, 'secreto-de-prueba', JUEVES + MIN), true)
  assert.equal(await m.firmaSirve(cuerpo, f, 'otro', JUEVES), false)
  assert.equal(await m.firmaSirve(cuerpo.replace('100', '900'), f, 'secreto-de-prueba', JUEVES), false)
  assert.equal(await m.firmaSirve(cuerpo, f, 'secreto-de-prueba', JUEVES + 6 * MIN), false)
  for (const mala of ['', 't=1', 'v1=00', null, `t=${JUEVES},v1=zz`]) assert.equal(await m.firmaSirve(cuerpo, mala, 'secreto-de-prueba', JUEVES), false)
})

// ─── Lo de otros ───
test('el folio no abre nada, y la llave no se adivina', () => {
  const n = negocio(m)
  const { mia } = n.aparta(n.comprobado(tel(1)))
  assert.match(mia.folio, /^[2-9A-HJKMNP-Z]{7}$/)
  assert.ok(mia.llave.length >= 43)
  for (const llave of [mia.folio, mia.llave.slice(0, -1), `${mia.llave}x`, '', null, {}, n.base.reservas[0].id]) assert.equal(ver(n, llave), null)
  assert.equal(n.haz('cancela', n.quien(), { llave: mia.folio, intento: 'a' }).porque, 'no-encontrada')
})
test('quien ve su reserva no recibe el teléfono completo ni nada de otros', () => {
  const n = negocio(m)
  const { mia } = n.aparta(n.comprobado(tel(1)))
  n.aparta(n.comprobado(tel(2)), { nombre: 'Beto Ejemplo' })
  const texto = JSON.stringify(ver(n, mia.llave))
  assert.ok(!texto.includes(tel(1)) && !texto.includes('Beto'))
  const ana = n.base.aparatos[0]
  assert.equal(JSON.stringify(n.haz('mias', { red: 'x', aparato: 'inventado' }, {})), '[]')
  assert.ok(ana.llave !== undefined)
})
test('un enlace que nunca se publicó contesta igual que uno que no existe; en pausa sólo dice cómo se llama y su teléfono', () => {
  const de = { negocio: { nombre: 'Tizne', domicilio: 'Orizaba 118', telefono: '55 5550 0142', horario: '13:00 a 23:00' }, cara: { diseno: 'color', cambios: {} } }
  const como = (publicada) => m.casa(negocio(m, {}, { publicada }).ctx(), de)
  assert.equal(como('publicada').estado, 'abierta')
  assert.deepEqual([como('apagada').estado, JSON.stringify(como('apagada')).includes('Tizne')], ['no-existe', false])
  const pausa = como('pausada')
  assert.deepEqual([pausa.estado, pausa.negocio.nombre, pausa.negocio.telefono, pausa.negocio.domicilio, pausa.plano], ['cerrada', 'Tizne', '55 5550 0142', '', null])
})
test('apagada o en pausa no contesta nada', () => {
  const n = negocio(m)
  const ana = n.comprobado(tel(1))
  const { mia } = n.aparta(ana)
  for (const como of ['apagada', 'pausada']) {
    n.publicada = como
    assert.equal(n.aparta(ana, { dia: '2026-12-29' }).porque, 'cerrada')
    assert.equal(n.haz('mandaCodigo', n.quien(), { telefono: tel(9), reto: 'bien', intento: 'a' }).porque, 'cerrada')
    assert.deepEqual([n.lee('dias', { personas: 2 }), n.lee('horas', { personas: 2, dia: '2026-12-26' }), n.lee('lugares', { personas: 2, dia: '2026-12-26', min: 1200 }).mesas], [[], [], []])
    // Quien ya tenía mesa la sigue viendo y la puede cancelar: pausar no deja a nadie en la calle.
    assert.equal(ver(n, mia.llave).estado, 'confirmada')
  }
})

// ─── Quien ya faltó ───
test('quien faltó pasa a anticipo; cancelar, aunque sea tarde, no cuenta como falta', () => {
  const n = negocio(m, { siFalto: { desde: 1, pide: 'anticipo', monto: { por: 'persona', centavos: 10_000 } }, antes: { minimo: 0, maximoDias: 30 } })
  const ana = n.comprobado(tel(1))
  const { mia } = n.aparta(ana, { dia: '2026-12-24', min: 780 })
  const id = n.lee('libro', { dia: '2026-12-24' })[0].id
  assert.equal(n.haz('noLlego', null, { id }).ok, false, 'todavía no es la hora')
  n.ahora += 80 * MIN
  assert.equal(n.haz('noLlego', null, { id }).ok, true)
  assert.equal(ver(n, mia.llave).estado, 'no-llego')
  const otra = n.aparta(ana, { dia: '2026-12-27' })
  assert.deepEqual([otra.mia.estado, otra.mia.pide.porque, otra.mia.pide.total], ['por-pagar', 'falto', 20_000])
  const beto = n.comprobado(tel(2))
  const suya = n.aparta(beto, { dia: '2026-12-24', min: 900 }).mia
  assert.equal(n.haz('cancela', beto, { llave: suya.llave, intento: 'a' }).ok, true)
  assert.equal(n.aparta(beto, { dia: '2026-12-27' }).mia.estado, 'confirmada')
})
test('las alergias vienen apagadas y se borran al día siguiente de la visita, no con lo demás', () => {
  assert.ok(!m.ajustesDeFabrica('llegan').preguntas.includes('alergias'))
  const n = negocio(m, { preguntas: ['nota', 'alergias'] })
  n.aparta(n.comprobado(tel(1)), { respuestas: { nota: 'Junto a la ventana', alergias: 'Nuez' } })
  n.ahora += 4 * 24 * 60 * MIN
  n.haz('limpiaViejos', null, null)
  assert.deepEqual(n.base.reservas[0].respuestas, { nota: 'Junto a la ventana' })
})
test('quien atiende el piso ve los últimos cuatro del teléfono; completo, sólo quien puede', () => {
  const n = negocio(m)
  n.aparta(n.comprobado(tel(1)))
  const de = (completo) => n.lee('libro', { dia: '2026-12-26', completo })[0].telefono
  assert.deepEqual([de(true), de(false), de(undefined)], [tel(1), '•••• 0101', '•••• 0101'])
  // Ni el libro ni lo que espera respuesta lo dejan escapar por otro lado.
  assert.ok(!JSON.stringify(n.lee('libro', { dia: '2026-12-26' })).includes(tel(1)))
})
test('los datos de la persona se borran con fecha; las cuentas quedan sin decir de quién eran', () => {
  const n = negocio(m, { guardaDias: 30 })
  n.aparta(n.comprobado(tel(1)), { nombre: 'Ana Ejemplo' })
  n.ahora += 33 * 24 * 60 * MIN
  n.haz('limpiaViejos', null, null)
  const texto = JSON.stringify(n.base)
  assert.ok(!texto.includes('Ana Ejemplo') && !texto.includes(tel(1)))
  assert.equal(n.base.reservas[0].personas, 2)
})
test('cien robots a la vez no se llevan más de lo que se da en línea', () => {
  const n = negocio(m, { enLinea: 10 }, { plano: { ...PLANO, mesas: Array.from({ length: 60 }, (_, i) => ({ ...PLANO.mesas[1], id: `n${i}` })) } })
  for (let i = 0; i < 100; i++) n.aparta(n.comprobado(tel(i), `red-${i}`), { personas: 4, min: 1200 })
  assert.equal(n.base.reservas.reduce((s, r) => s + r.personas, 0), 8)
})

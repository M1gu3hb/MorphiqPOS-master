// La cara de la tarjeta (src/fidelidad/cara/): que ningún color la deje ilegible, que lo guardado siempre se pueda dibujar y que los
// sellos quepan sin encimarse en cualquier diseño.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import { trae } from './fidelidad-ayuda.mjs'

let m, E, K, S, C, W, F, Q, A, V, R
before(async () => {
  m = await trae({ E: '~/fidelidad/cara/estilos', K: '~/fidelidad/cara/colores', S: '~/fidelidad/cara/sitios', C: '~/portal/colores', W: '~/fidelidad/cara/palabras', F: '~/fidelidad/cara/formas', Q: '~/fidelidad/cara/secuencia', A: '~/fidelidad/cara/arte', V: '~/fidelidad/cara/franja', R: 'react-dom/server', J: 'react' })
  ;({ E, K, S, C, W, F, Q, A, V, R } = m)
})
after(() => m.fin())
const hex = (...c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`

test('con cualquier color, en cualquier material, todo se lee', () => {
  const peor = {}
  const baja = (k, v) => (peor[k] = Math.min(peor[k] ?? 99, v))
  for (const material of Object.keys(E.MATERIALES))
    for (let r = 0; r <= 255; r += 51)
      for (let g = 0; g <= 255; g += 51)
        for (let b = 0; b <= 255; b += 51)
          for (const sello of [hex(r, g, b), hex(b, r, g), '#ffffff', '#000000']) {
            const c = K.coloresDeCara(material, hex(r, g, b), sello)
            for (const f of c.fondos) (baja(`${material} tinta`, C.contraste(c.tinta, f)), baja(`${material} suave`, C.contraste(c.suave, f)))
            // El tinte (`tenue`) va en las orillas, nunca debajo de los sellos.
            for (const f of [c.alto, c.base, c.bajo]) baja(`${material} sello`, C.contraste(c.sello, f))
            for (const foto of ['#ffffff', '#000000', '#7f7f7f', '#ffef00']) if (material === 'foto') baja('foto con velo', C.contraste(c.suave, K.mezcla(foto, c.base, c.velo)))
            baja(`${material} sobre el sello`, C.contraste(c.sobreSello, c.sello))
          }
  for (const [k, v] of Object.entries(peor)) assert.ok(v >= (k.endsWith(' sello') && !k.includes('sobre') ? 3 : 4.5), JSON.stringify(peor))
})
test('el color que ya se lee se queda como lo pidieron', () => {
  for (const [material, color, sello] of [['papel', '#f6efe2', '#b3261e'], ['metal', '#2c2f35', '#e0a83a'], ['vidrio', '#14213d', '#ff8a5b']]) assert.equal(K.coloresDeCara(material, color, sello).base, color)
})
test('cada diseño de arranque es de verdad otro: material, letra, acomodo o avance', () => {
  const vistos = Object.values(E.DISENOS).map((d) => [d.estilo.acomodo, d.estilo.material, d.estilo.letra, d.estilo.avance, d.estilo.alSellar].join())
  assert.equal(new Set(vistos).size, vistos.length)
  assert.equal(new Set(Object.values(E.DISENOS).map((d) => d.estilo.acomodo)).size, vistos.length)
  assert.equal(new Set(Object.values(E.DISENOS).map((d) => d.estilo.material)).size, 4, 'salen los cuatro materiales')
})
test('lo guardado que no se entiende se ignora, y siempre se puede dibujar', () => {
  for (const mal of [null, 7, 'x', [], { diseno: 'nada', cambios: 5 }, { cambios: { color: 'rojo', material: 'oro', frase: 9, foto: 'javascript:alert(1)', logo: 'data:text/html;base64,AA', sello: '<svg>' } }]) {
    const g = E.leerCara(mal)
    assert.deepEqual(g, { diseno: E.DISENO_DE_FABRICA, cambios: {} }, JSON.stringify(mal))
    assert.ok(E.estiloDe(g).color)
  }
  const buena = { diseno: 'placa', cambios: { color: '#102030', frase: 'x'.repeat(200) } }
  assert.equal(E.leerCara(buena).cambios.color, '#102030')
  assert.equal(E.leerCara(buena).cambios.frase.length, E.LARGO.frase)
})
test('cambiar algo y regresarlo no deja nada guardado; cambiar de diseño conserva lo del negocio', () => {
  const de = E.leerCara({ diseno: 'cristal' })
  const x = E.cambiar(de, { frase: 'Otra' })
  assert.deepEqual(E.cambiar(x, { frase: E.DISENOS.cristal.estilo.frase }), de)
  const con = E.cambiar(E.cambiar(de, { logo: '/x.png', frase: 'Hola' }), { color: '#123456' })
  const otro = E.conDiseno(con, 'cartulina')
  assert.deepEqual(otro, { diseno: 'cartulina', cambios: { logo: '/x.png', frase: 'Hola' } }, 'el logo y la frase sí; el color es del diseño')
})
test('un acabado o una forma de sellar que no van con el material se cambian por los suyos', () => {
  for (const material of Object.keys(E.MATERIALES)) {
    const e = E.estiloDe(E.cambiar(E.leerCara({ diseno: 'cristal' }), { material }))
    assert.ok(E.MATERIALES[material].acabados.some((a) => a.id === e.acabado), material)
  }
})
test('el nombre del negocio, corto o largo, cabe en su espacio', () => {
  for (const nombre of ['Mu', 'MorphiqPOS', 'La Cocina de Doña Esperanza', 'Restaurante Familiar El Rincón de los Abuelos de Coyoacán'])
    for (const letra of ['limpia', 'clasica', 'revista', 'rotulo', 'cercana']) {
      const { renglones, talla } = W.tallaDe(nombre, letra, 60, 20, 12)
      assert.equal(renglones.join(' '), nombre)
      assert.ok(renglones.length <= 3 && talla <= 12 && talla >= 3, `${nombre} ${letra}: ${talla}`)
    }
})
test('un nombre largo en un hueco angosto se parte en tres y se lee; uno corto se queda como estaba', () => {
  const largo = W.tallaDe('Restaurante Los Arcos de San Miguel', 'clasica', 28, 17, 8)
  assert.equal(largo.renglones.length, 3)
  assert.ok(largo.talla >= 4.2, String(largo.talla))
  assert.equal(W.tallaDe('Casa Maguey', 'clasica', 28, 17, 8).renglones.length, 2)
  assert.equal(W.tallaDe('Mu', 'limpia', 60, 20, 12).renglones.length, 1)
})
test('lo que falta se dice como se habla', () => {
  const cafe = { id: 'c', nombre: 'Café de olla', en: 4 }
  const a = (x) => ({ como: 'visitas', saldo: 3, cuantas: 8, premios: [cafe], ganados: [], sigue: { premio: cafe, falta: 1 }, ...x })
  assert.equal(W.loQueSigue(a({})), 'Falta 1 para un café de olla')
  assert.equal(W.loQueSigue(a({ sigue: { premio: cafe, falta: 3 } })), 'Faltan 3 para un café de olla')
  assert.equal(W.loQueSigue(a({ como: 'puntos', sigue: { premio: cafe, falta: 1200 } })), 'Faltan 1,200 puntos para un café de olla')
  assert.equal(W.loQueSigue(a({ ganados: [{ id: 'g', premio: cafe }] })), 'Ya ganaste un café de olla')
  assert.equal(W.enFrase('BBQ para dos'), 'BBQ para dos')
  assert.equal(W.comoVaEnPalabras(a({})), '3 de 8 visitas. Falta 1 para un café de olla.')
})
test('se lee bien con cualquier platillo: uno, varios, de él o de ella', () => {
  const con = (nombre, x) => ({ como: 'visitas', saldo: 7, cuantas: 8, premios: [{ id: 'p', nombre }], ganados: [], sigue: { premio: { id: 'p', nombre }, falta: 1 }, ...x })
  const casos = {
    'Churros con chocolate de metate': 'churros con chocolate de metate',
    'Esquites con mayonesa de chicatana': 'esquites con mayonesa de chicatana',
    'Hot cakes con miel': 'hot cakes con miel',
    'Papas a la francesa': 'papas a la francesa',
    'Tres leches': 'tres leches',
    'Dos tacos de cabeza': 'dos tacos de cabeza',
    '2 cervezas': '2 cervezas',
    'Medio pollo al carbón': 'medio pollo al carbón',
    'Media orden de alitas': 'media orden de alitas',
    'Mezcal espadín': 'un mezcal espadín',
    'Rib eye a la leña, 400 g': 'un rib eye a la leña, 400 g',
    'Aguachile negro de camarón': 'un aguachile negro de camarón',
    'Agua de jamaica con hierbabuena': 'un agua de jamaica con hierbabuena',
    'Flan de cajeta ahumada': 'un flan de cajeta ahumada',
    'Tostada de atún': 'una tostada de atún',
    'Orden de tacos': 'una orden de tacos',
    'Coliflor rostizada': 'una coliflor rostizada',
    'BBQ para dos': 'un BBQ para dos',
  }
  for (const [nombre, dicho] of Object.entries(casos)) {
    assert.equal(W.loQueSigue(con(nombre)), `Falta 1 para ${dicho}`)
    assert.equal(W.loQueSigue(con(nombre, { ganados: [{ id: 'g', premio: { id: 'p', nombre } }] })), `Ya ganaste ${dicho}`)
    for (let n = 14; n < 60; n++) {
      const t = W.loQueSigueEn(con(nombre), n)
      assert.ok(t.length <= n, t)
      assert.doesNotMatch(t, / (tu|tuyo|un|una|de|con|a|al|para|la)(…|$)/, `a ${n}: ${t}`)
    }
  }
})
test('si no cabe entero, el premio se acorta por palabras', () => {
  const con = (nombre) => ({ como: 'visitas', saldo: 7, cuantas: 8, premios: [{ id: 'p', nombre }], ganados: [], sigue: { premio: { id: 'p', nombre }, falta: 1 } })
  assert.equal(W.loQueSigueEn(con('Churros con chocolate de metate'), 37), 'Falta 1 para churros con chocolate…')
  assert.equal(W.loQueSigueEn(con('Churros con chocolate de metate'), 28), 'Falta 1 para churros…')
  assert.equal(W.loQueSigueEn(con('Tostada de atún'), 28), 'Falta 1 para una tostada…')
  assert.equal(W.loQueSigueEn(con('Churros con chocolate de metate'), 17), 'Falta 1: churros…')
})
test('por largo que sea el premio, el renglón de lo que sigue cabe', () => {
  const largo = { id: 'c', nombre: 'Orden de tacos de arrachera para compartir', en: 4 }
  for (const extra of [{ sigue: { premio: largo, falta: 3 } }, { como: 'puntos', sigue: { premio: largo, falta: 1200 } }, { ganados: [{ id: 'g', premio: largo }] }]) {
    const t = W.loQueSigueEn({ como: 'visitas', saldo: 3, cuantas: 8, premios: [largo], ganados: [], sigue: null, ...extra }, 28)
    assert.ok(t.length <= 28 && t.length > 12, t)
  }
})
test('un premio ganado se dice entero o sólo con su nombre: nunca a medias', () => {
  const premio = { id: 'p', nombre: 'Postre de la casa', en: 8 }
  const a = { como: 'visitas', saldo: 8, cuantas: 8, premios: [premio], ganados: [{ id: 'g', premio }], sigue: null }
  assert.equal(W.loQueSigueEn(a, 40), 'Ya ganaste un postre de la casa')
  assert.equal(W.loQueSigueEn(a, 24), 'Postre de la casa')
  assert.equal(W.loQueSigueEn(a, 16), 'Postre…')
})
test('lo que falta cabe en los renglones que tiene, aunque el premio se llame largo', () => {
  const premio = { id: 'p', nombre: 'Cena para dos personas con vino', en: 12 }
  const a = { como: 'visitas', saldo: 7, cuantas: 12, premios: [premio], ganados: [], sigue: { premio, falta: 5 } }
  for (const por of [15, 17, 20, 30]) {
    const t = W.loQueSigueEnRenglones(a, 46, por, 2)
    assert.ok(W.enCuantos(t, por) <= 2, `${por}: ${t}`)
    assert.match(t, /5/)
  }
  assert.equal(W.loQueSigueEnRenglones(a, 60, 40, 2), 'Faltan 5 para una cena para dos personas con vino')
})
test('al llenarse: caen, se celebra llena, y hasta entonces se vacía y entrega el premio', () => {
  const premio = { id: 'p', nombre: 'Postre', en: 8 }
  const a = (saldo, ganados = []) => ({ como: 'visitas', saldo, cuantas: 8, premios: [premio], ganados, sigue: null })
  const g = [{ id: 'g1', premio }]
  const ver = (x, y) => Q.pasosDe(x, y).map((p) => [p.escena.momento, p.escena.avance.saldo, p.escena.nuevos.join(), p.escena.avance.ganados.length].join(' '))
  assert.deepEqual(ver(a(7), a(0, g)), ['cae 8 7 0', 'llena 8  0', 'gana 0  1', 'quieta 0  1'])
  assert.deepEqual(ver(a(3), a(4)), ['cae 4 3 0', 'quieta 4  0'])
  assert.deepEqual(ver(a(3), a(4, g)), ['cae 4 3 0', 'gana 4  1', 'quieta 4  1'], 'un premio a medio camino no la vacía')
  assert.deepEqual(ver(a(7), a(1, g)), ['cae 8 7 0', 'llena 8  0', 'gana 1  1', 'quieta 1  1'], 'sobró una visita')
  assert.deepEqual(ver(a(4, g), a(4)), ['quieta 4  0'], 'canjear no hace caer nada')
  assert.deepEqual(ver(a(4), a(3)), ['quieta 3  0'], 'deshacer tampoco')
  const aMedias = [{ id: 'g2', premio: { id: 'm', nombre: 'Café', en: 2 } }]
  assert.deepEqual(ver(a(2), a(2, aMedias)), ['gana 2  1', 'quieta 2  1'], 'le regresan uno de medio camino: no se llenó')
  assert.deepEqual(ver(a(2), a(2, [...aMedias, ...g])), ['cae 8 2,3,4,5,6,7 0', 'llena 8  0', 'gana 2  2', 'quieta 2  2'], 'una vuelta entera sí la llena')
})
test('cada forma de sello se puede mover a su lugar sin deformarse', () => {
  for (const [id, d] of Object.entries(F.FORMA)) {
    const ns = F.enSitio(d, { x: 20, y: 30, r: 5 }).match(/-?[\d.]+/g).map(Number)
    for (let i = 0; i < ns.length; i += 2) assert.ok(ns[i] >= 14.4 && ns[i] <= 25.6 && ns[i + 1] >= 24.4 && ns[i + 1] <= 35.6, `${id}: ${ns[i]} ${ns[i + 1]}`)
  }
  assert.equal(F.mascara([]), 'none')
  assert.match(F.mascara([F.FORMA.circulo]), /evenodd/)
})
test('de 3 a 20 sellos caben, sin encimarse ni salirse, en todos los diseños', () => {
  for (const acomodo of Object.keys(E.DISENOS))
    for (let n = 3; n <= 20; n++) {
      const xs = E.esEscena(acomodo) ? S.enZona(A.ARTES[acomodo].zona, n) : S.sitios(acomodo, n)
      assert.equal(xs.length, n)
      for (const [i, a] of xs.entries()) {
        assert.ok(a.x - a.r >= 2.5 && a.x + a.r <= 97.5 && a.y - a.r >= 2 && a.y + a.r <= S.ALTO - 2, `${acomodo} ${n}: el ${i + 1} se sale`)
        assert.ok(a.r >= 1.5, `${acomodo} ${n}: muy chico`)
        for (const b of xs.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r + 0.3, `${acomodo} ${n}: se enciman`)
      }
    }
})
test('el catálogo: veinte diseños en cinco familias, y las catorce escenas con su dibujo', () => {
  const porFamilia = Object.values(E.DISENOS).reduce((x, d) => ({ ...x, [d.familia]: (x[d.familia] ?? 0) + 1 }), {})
  assert.deepEqual(porFamilia, { luz: 4, mexico: 4, cocina: 4, papel: 4, estilo: 4 })
  assert.deepEqual(Object.keys(A.ARTES).sort(), Object.keys(E.DISENOS).filter(E.esEscena).sort())
})
test('en cada escena, los letreros quedan dentro de la tarjeta y se leen con los colores que sean', () => {
  const PARES = [null, ['#2a1230', '#ff8a4c'], ['#f5ecdb', '#a3261c'], ['#ffc53d', '#c2261c'], ['#1d3f8f', '#ffd9c2'], ['#ffffff', '#ffffff'], ['#000000', '#000000'], ['#7f7f7f', '#8a8a8a'], ['#00ff66', '#ff00aa']]
  for (const [id, { letreros }] of Object.entries(A.ARTES))
    for (const [cual, l] of Object.entries(letreros).filter(([, l]) => l)) {
      assert.ok(l.x >= 4 && l.x + l.w <= 98 && l.y >= 4 && l.y + (l.h ?? (l.numero ?? l.talla ?? 4) * (l.renglones ?? 1)) <= S.ALTO - 1.5, `${id} ${cual} se sale`)
      for (const par of PARES) {
        const { material, color, sello2 } = E.DISENOS[id].estilo
        const c = K.coloresDeCara(material, par?.[0] ?? color, par?.[1] ?? sello2)
        for (const f of l.sobre?.(c) ?? [c.base]) assert.ok(C.contraste(l.tinta?.(c) ?? c.tinta, f) >= 4.5, `${id} ${cual} con ${par ?? 'los suyos'}: ${C.contraste(l.tinta?.(c) ?? c.tinta, f).toFixed(2)}`)
      }
    }
})
test('cada diseño se dibuja en la tarjeta y a la medida de cada cartera, con 3 a 20 visitas o con puntos', () => {
  const { createElement: h } = m.J
  for (const id of Object.keys(E.DISENOS)) {
    const e = E.DISENOS[id].estilo
    for (const [medida, { w, h: alto }] of Object.entries(V.MEDIDAS))
      for (const avance of [...[3, 8, 20].flatMap((cuantas) => [0, 2, cuantas].map((saldo) => ({ como: 'visitas', saldo, cuantas, premios: [{ id: 'a', nombre: 'Café', en: cuantas }], ganados: [], sigue: null }))), { como: 'puntos', saldo: 73, cuantas: 8, premios: [{ id: 'a', nombre: 'Café', en: 80 }, { id: 'b', nombre: 'Cena', en: 400 }], ganados: [], sigue: null }]) {
        const svg = R.renderToStaticMarkup(h(V.Franja, { e, avance, medida }))
        assert.match(svg, /^<svg /, id)
        assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${id} ${medida} ${avance.como} ${avance.saldo} de ${avance.cuantas}`)
        // Sin hojas de estilo ni letras: el servidor la vuelve imagen tal cual.
        assert.doesNotMatch(svg, /var\(--|<text/, id)
      }
  }
})

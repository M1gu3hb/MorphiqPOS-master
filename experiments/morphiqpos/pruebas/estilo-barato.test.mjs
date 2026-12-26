// ESTILOS QUE NO CUESTAN: una regla como «body:has(.algo) .otra-cosa» hace que el navegador vuelva a calcular el estilo de TODA la página
// cada vez que algo entra o sale de ella, en cualquier pantalla. Lo que cuelga de la página se dice con una marca en quien cambia.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const CARPETAS = [path.join(AQUI, '..', 'src'), path.join(AQUI, '..', '..', 'liquid', 'src', 'components', 'liquid-glass')]
const hojas = CARPETAS.flatMap((c) => readdirSync(c, { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => path.join(c, f)))
/** La raíz con un `:has()` propio y, después, algo de adentro. */
const CARA = /(?:^|[\s,}>])(?:html|body|:root)(?:\[[^\]]*\]|[.#][\w-]+|:(?!has)[\w-]+(?:\([^()]*\))?)*:has\((?:[^()]|\([^()]*\))*\)[^\s,{]*\s*[\s>+~]\s*[^\s,{][^,{]*/g

test('ninguna regla vuelve a calcular la página entera cuando algo entra o sale', () => {
  assert.ok(hojas.length > 40)
  const caras = hojas.flatMap((f) => [...readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(CARA)].map((m) => `${path.basename(f)}: ${m[0].trim()}`))
  assert.deepEqual(caras, [])
})

test('la revisión sí las encuentra, y deja pasar las que sólo se miran a sí mismas', () => {
  const halla = (s) => [...s.matchAll(CARA)].length
  assert.equal(halla('body:has(.sl) .a-barra-flotante {'), 1)
  assert.equal(halla("html[data-x='1']:has(.a:not(.b)) > main {"), 1)
  assert.equal(halla('html:has(.a-dialogo[open]) {'), 0)
  assert.equal(halla("html[data-estados='canto'] .a-cristal:not(:has(.a-cristal)):has(.a-estado) {"), 0)
})

// Medido en Mesas: 1,119 piezas de nuevo al empezar cada cruce y otras tantas al acabar. Colgado de <body>, 10.
test('el color de lo seleccionado no cuelga de la raíz: cada cruce volvería a calcular la página entera', () => {
  const sueltas = hojas.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/^\s*(?:(?:html|:root|\*)\s*)?::selection\s*\{/gm)].map(() => path.basename(f)))
  assert.deepEqual(sueltas, [])
})

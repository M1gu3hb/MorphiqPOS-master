import { comprar, contar, pasaEn, porComprar, proveedorDe, sacar, sumaDe, vender, veces, type Almacen, type Envase, type InsumoDelAlmacen, type LugarId, type Pago, type Proveedor, type Renglon } from './almacen'
import { GRUPOS } from './menu'
import { deMuestra, MENU } from './menus'

// El almacén de la demostración. Todo inventado: nombres, teléfonos y precios. No se escriben existencias: se simulan dos
// semanas de vender y comprar con las mismas reglas que usa el negocio, así lo que hay, lo que se debe y la historia cuadran.

const DIA = 864e5

const PROVEEDORES: readonly Proveedor[] = [
  { id: 'huerta', nombre: 'Verduras La Huerta', telefono: '000 000 0101', contacto: 'Don Chuy', pasa: [1, 3, 5], credito: 0 },
  { id: 'roble', nombre: 'Carnes El Roble', telefono: '000 000 0102', contacto: 'Marisol', pasa: [2, 5], credito: 15 },
  { id: 'brisa', nombre: 'Mariscos Brisa', telefono: '000 000 0103', contacto: 'Beto', pasa: [2, 4, 6], credito: 7 },
  { id: 'isidro', nombre: 'Quesos San Isidro', telefono: '000 000 0104', contacto: 'Lupita', pasa: [3], credito: 8 },
  { id: 'centro', nombre: 'Abarrotes del Centro', telefono: '000 000 0105', contacto: null, pasa: [1], credito: 30 },
  { id: 'cordillera', nombre: 'Bebidas Cordillera', telefono: '000 000 0106', contacto: 'Iván', pasa: [4], credito: 15 },
]

type Fila = readonly [id: string, nombre: string, unidad: 'g' | 'ml' | 'pieza', presentacion: string, trae: number, pesos: number | null, envase: Envase, color: string]
/** Por proveedor y lugar. `pesos`: lo que cuesta la presentación completa. */
const COMPRAS: readonly (readonly [proveedor: string, lugar: LugarId, filas: readonly Fila[]])[] = [
  ['roble', 'refri', [
    ['arrachera', 'Arrachera', 'g', 'Bolsa', 2000, 476, 'charola', '#8f2f2b'],
    ['ribeye', 'Rib eye', 'g', 'Pieza', 5000, 2100, 'charola', '#a63a35'],
    ['costilla', 'Costilla cargada', 'g', 'Pieza', 6000, 990, 'charola', '#7d2c2a'],
    ['pollo', 'Pollo', 'pieza', 'Caja', 10, 1050, 'charola', '#e8c49a'],
    ['tuetano', 'Caña de tuétano', 'pieza', 'Bolsa', 10, 380, 'charola', '#ead9c0'],
    ['lechon', 'Lechón', 'g', 'Pieza', 4000, 592, 'charola', '#d9a184'],
    ['chistorra', 'Chistorra', 'g', 'Paquete', 1000, 190, 'charola', '#b5402f'],
    ['chicharron', 'Chicharrón', 'g', 'Bolsa', 1000, 210, 'charola', '#d49a4e'],
  ]],
  ['brisa', 'refri', [
    ['camaron', 'Camarón', 'g', 'Caja', 2000, 530, 'charola', '#e58f73'],
    ['pulpo', 'Pulpo', 'g', 'Bolsa', 2000, 620, 'charola', '#8c5568'],
    ['atun', 'Atún', 'g', 'Lomo', 1000, 390, 'charola', '#a8344a'],
    ['pescado', 'Pescado del día', 'g', 'Pieza', 3000, 480, 'charola', '#c9d0d3'],
  ]],
  ['huerta', 'refri', [
    ['aguacate', 'Aguacate', 'g', 'Huacal', 5000, 360, 'huacal', '#4b6b2f'],
    ['jitomate', 'Jitomate', 'g', 'Huacal', 5000, 140, 'huacal', '#cf3b2a'],
    ['cebolla', 'Cebolla morada', 'g', 'Arpilla', 3000, 96, 'huacal', '#8d3a63'],
    ['limon', 'Limón', 'g', 'Arpilla', 4000, 136, 'huacal', '#7fa63a'],
    ['naranja', 'Naranja', 'g', 'Arpilla', 4000, 88, 'huacal', '#e8862a'],
    ['elote', 'Elote', 'pieza', 'Costal', 30, 210, 'huacal', '#e9c14b'],
    ['nopal', 'Nopal', 'g', 'Bolsa', 2000, 60, 'huacal', '#5d8a43'],
    ['hongos', 'Setas', 'g', 'Canasta', 1000, 120, 'huacal', '#cbb79c'],
    ['pina', 'Piña', 'g', 'Pieza', 2000, 44, 'huacal', '#e3b53c'],
    ['pepino', 'Pepino', 'g', 'Bolsa', 2000, 48, 'huacal', '#5f8f4c'],
    ['papa', 'Papa cambray', 'g', 'Arpilla', 3000, 108, 'huacal', '#c79b62'],
    ['poblano', 'Chile poblano', 'g', 'Bolsa', 2000, 116, 'huacal', '#2f5a34'],
    ['cilantro', 'Cilantro', 'g', 'Manojo', 200, 18, 'huacal', '#3f7d3a'],
    ['hierbabuena', 'Hierbabuena', 'g', 'Manojo', 200, null, 'huacal', '#4c9460'],
  ]],
  ['isidro', 'refri', [
    ['oaxaca', 'Queso Oaxaca', 'g', 'Bola', 2000, 356, 'charola', '#f3e6c4'],
    ['cotija', 'Queso cotija', 'g', 'Pieza', 500, 120, 'charola', '#efe3c6'],
    ['crema', 'Crema', 'ml', 'Cubeta', 4000, 352, 'frasco', '#f6efe0'],
    ['leche', 'Leche', 'ml', 'Caja', 12000, 312, 'botella', '#f7f3ea'],
    ['nieve', 'Nieve de mamey', 'ml', 'Bote', 5000, 550, 'frasco', '#d9704f'],
  ]],
  ['centro', 'secos', [
    ['tortilla-maiz', 'Tortilla de maíz azul', 'pieza', 'Paquete', 100, 110, 'rejilla', '#5b6584'],
    ['tortilla-harina', 'Tortilla de harina', 'pieza', 'Paquete', 40, 104, 'rejilla', '#ecd9b4'],
    ['totopos', 'Totopos', 'g', 'Bolsa', 1000, 70, 'frasco', '#d9a441'],
    ['frijol', 'Frijol negro', 'g', 'Costal', 5000, 210, 'frasco', '#2f2528'],
    ['chiles', 'Chiles secos', 'g', 'Bolsa', 1000, 260, 'frasco', '#6e1f1b'],
    ['aceite', 'Aceite', 'ml', 'Garrafa', 5000, 240, 'botella', '#e6b84a'],
    ['mayonesa', 'Mayonesa', 'g', 'Galón', 3000, 276, 'frasco', '#f4ead0'],
    ['salgusano', 'Sal de gusano', 'g', 'Frasco', 250, 225, 'frasco', '#b4552f'],
    ['harina', 'Harina', 'g', 'Costal', 5000, 120, 'frasco', '#f1e9da'],
    ['chocolate', 'Chocolate de metate', 'g', 'Paquete', 1000, 220, 'frasco', '#4a2a1d'],
    ['cajeta', 'Cajeta', 'g', 'Frasco', 1000, 160, 'frasco', '#9a5a26'],
    ['huevo', 'Huevo', 'pieza', 'Cono', 30, 96, 'rejilla', '#e2b48c'],
    ['cajita', 'Caja para llevar', 'pieza', 'Paquete', 50, 225, 'rejilla', '#c9a06a'],
  ]],
  ['centro', 'barra', [
    ['cafe', 'Café', 'g', 'Bolsa', 1000, 260, 'frasco', '#3b2418'],
    ['jamaica', 'Flor de jamaica', 'g', 'Bolsa', 1000, 190, 'frasco', '#7c1c33'],
    ['tamarindo', 'Pulpa de tamarindo', 'g', 'Bote', 1000, 85, 'frasco', '#7a4a22'],
  ]],
  ['cordillera', 'barra', [
    ['mezcal', 'Mezcal espadín', 'ml', 'Botella', 750, 390, 'botella', '#dfe3d0'],
    ['tequila', 'Tequila blanco', 'ml', 'Botella', 750, 315, 'botella', '#e4e9e6'],
    ['cerveza', 'Cerveza artesanal', 'pieza', 'Caja', 24, 912, 'rejilla', '#6b3f16'],
  ]],
]

/** `'200 arrachera -12%'`: 200 en el plato y 12 % que se pierde al limpiar. `@`: preparación. `*`: sólo si es para llevar. */
const receta = (texto: string): readonly Renglon[] =>
  texto.split(', ').map((r) => {
    const [, cantidad = '0', prep, id = '', merma, llevar] = /^([\d.]+) (@?)([\w-]+?)(?: -(\d+)%)?(\*?)$/.exec(r) ?? []
    return { de: prep ? 'preparacion' : 'insumo', id, cantidad, mermaPb: Number(merma ?? 0) * 100, cuando: llevar ? 'llevar' : 'siempre' }
  })

const enRenglones = (son: Readonly<Record<string, string>>) => Object.fromEntries(Object.entries(son).map(([id, r]) => [id, receta(r)]))

const LLEVA = ', 1 cajita*'
const RECETAS: Readonly<Record<string, string>> = {
  esquites: '1.5 elote, 30 mayonesa, 20 cotija, 30 limon, 4 chiles, 3 sal' + LLEVA,
  guacamole: '220 @guacamole, 60 totopos, 40 chicharron' + LLEVA,
  queso: '180 oaxaca, 70 chistorra, 4 tortilla-harina' + LLEVA,
  sopa: '150 jitomate -10%, 2 tortilla-maiz, 40 aguacate -25%, 30 crema, 6 chiles, 30 oaxaca, 4 sal' + LLEVA,
  tuetano: '2 tuetano, 40 @macha, 4 tortilla-maiz' + LLEVA,
  ribeye: '400 ribeye, 60 cebolla -10%, 3 salgusano' + LLEVA,
  arrachera: '200 arrachera, 80 nopal -15%, 120 @frijoles, 60 @guacamole, 4 tortilla-maiz' + LLEVA,
  costilla: '550 costilla -10%, 20 chiles, 4 tortilla-maiz' + LLEVA,
  pollo: '0.5 pollo, 60 @adobo, 4 tortilla-maiz' + LLEVA,
  aguachile: '160 camaron -10%, 80 pepino -10%, 40 cebolla -10%, 90 limon, 5 chiles' + LLEVA,
  pulpo: '220 pulpo -30%, 120 papa, 30 mayonesa' + LLEVA,
  tostada: '90 atun, 20 mayonesa, 1 tortilla-maiz, 40 aguacate -25%' + LLEVA,
  // Se vende por peso: ésta es la receta de un kilo.
  pescado: '1000 pescado -8%, 170 @adobo, 90 limon, 8 tortilla-maiz' + LLEVA,
  'taco-ribeye': '130 ribeye, 60 oaxaca, 3 tortilla-maiz, 40 jitomate' + LLEVA,
  'taco-lechon': '150 lechon -10%, 60 @frijoles, 30 cebolla -10%, 3 tortilla-maiz' + LLEVA,
  'taco-hongos': '160 hongos -5%, 60 pina -40%, 6 cilantro, 30 @adobo, 3 tortilla-maiz' + LLEVA,
  'taco-camaron': '120 camaron -10%, 70 oaxaca, 60 poblano -15%, 3 tortilla-harina' + LLEVA,
  flan: '2 huevo, 120 leche, 50 cajeta' + LLEVA,
  churros: '90 harina, 60 aceite, 40 chocolate' + LLEVA,
  nieve: '140 nieve',
  jamaica: '14 jamaica, 4 hierbabuena',
  mezcal: '45 mezcal, 30 naranja, 2 salgusano',
  'mezcal/doble': '90 mezcal, 30 naranja, 2 salgusano',
  'mezcal/botella': '750 mezcal, 200 naranja, 15 salgusano',
  cerveza: '1 cerveza',
  margarita: '60 tequila, 40 tamarindo, 30 limon, 1 salgusano',
  cafe: '14 cafe',
  // Los extras también gastan lo suyo.
  'extras/queso': '60 oaxaca',
  'extras/aguacate': '60 aguacate -25%',
  'extras/macha': '30 @macha',
  'extras/tortillas': '4 tortilla-maiz',
}
/** Los extras que gastan lo mismo en cualquier carta. */
const DE_TODAS = ['extras/aguacate', 'extras/tortillas']
/** Entró a la carta esta semana: todavía nadie le escribe su receta. */
export const SIN_RECETA: readonly string[] = ['betabel']

const PREPARACIONES: Almacen['preparaciones'] = [
  { id: 'guacamole', nombre: 'Guacamole', unidad: 'g', rinde: '2000', renglones: receta('1800 aguacate -25%, 120 limon, 100 cebolla -10%, 30 cilantro') },
  { id: 'macha', nombre: 'Salsa macha', unidad: 'g', rinde: '1200', renglones: receta('300 chiles, 850 aceite') },
  { id: 'adobo', nombre: 'Adobo de guajillo', unidad: 'g', rinde: '1500', renglones: receta('220 chiles, 900 jitomate -10%, 450 naranja') },
  { id: 'frijoles', nombre: 'Frijoles de olla', unidad: 'g', rinde: '4000', renglones: receta('1600 frijol, 150 cebolla -10%, 60 aceite') },
]

/** Cuántos salen en un día parejo, y cuánto pesa cada día de la semana, de domingo a sábado. */
const DE_FABRICA: Readonly<Record<string, number>> = { esquites: 9, guacamole: 8, queso: 5, sopa: 6, tuetano: 6, ribeye: 5, arrachera: 8, pollo: 4, aguachile: 7, pulpo: 4, tostada: 6, pescado: 1, 'taco-ribeye': 10, 'taco-lechon': 6, 'taco-hongos': 5, 'taco-camaron': 7, flan: 7, churros: 6, nieve: 4, jamaica: 14, mezcal: 8, cerveza: 22, margarita: 9, cafe: 12 }
const VENDIDOS = MENU ? Object.fromEntries(Object.entries(MENU.recetas).map(([id, [alDia]]) => [id, alDia])) : DE_FABRICA
const PESA = [1.2, 0.7, 0.8, 0.9, 1, 1.3, 1.4]
const DIAS_DE_ANTES = 16

/** Lo que encontró el conteo de esta mañana: de aquí sale lo que falta comprar. */
const CONTADO: Readonly<Record<string, string>> = { arrachera: '2800', camaron: '1450', aguacate: '3200', costilla: '0', limon: '900', crema: '620', huevo: '19', mezcal: '540', cilantro: '90', nopal: '1900' }

const sumaDePesos = (n: number) => Math.round(n * 100)

/** Lo que se usa en la carta que se enseña: con otra de muestra, sus recetas y sólo los insumos y preparaciones que gastan. */
function deLaCarta() {
  if (!MENU) return { recetas: enRenglones(RECETAS), preparaciones: PREPARACIONES, compras: COMPRAS }
  const deExtras = Object.fromEntries(Object.entries(RECETAS).filter(([id]) => DE_TODAS.includes(id) && GRUPOS.extras.opciones.some((o) => `extras/${o.id}` === id)))
  const recetas = enRenglones({ ...Object.fromEntries(Object.entries(MENU.recetas).map(([id, [, lleva]]) => [id, lleva])), ...deExtras })
  const gastan = (de: readonly (readonly Renglon[])[], clase: Renglon['de']) => new Set(de.flat().filter((r) => r.de === clase).map((r) => r.id))
  const preparaciones = PREPARACIONES.filter((p) => gastan(Object.values(recetas), 'preparacion').has(p.id))
  const usados = gastan([...Object.values(recetas), ...preparaciones.map((p) => p.renglones)], 'insumo')
  const propias = MENU.insumos.map(([proveedor, lugar, ...fila]) => [proveedor, lugar, [fila]] as const)
  return { recetas, preparaciones, compras: [...COMPRAS, ...propias].map(([proveedor, lugar, filas]) => [proveedor, lugar, filas.filter(([id]) => usados.has(id))] as const) }
}

function vacio(): Almacen {
  const { recetas, preparaciones, compras } = deLaCarta()
  const insumos = compras.flatMap(([proveedor, lugar, filas]) =>
    filas.map(([id, nombre, unidad, presentacion, trae, pesos, envase, color]): InsumoDelAlmacen => ({
      id, nombre, unidad, existencia: '0', costo: pesos === null ? null : Math.round((pesos * 1e6) / trae), minimo: null,
      presentacion: { nombre: presentacion, trae: String(trae) }, proveedor, lugar, envase, color, lleno: String(trae), contado: null,
    })),
  )
  const sal: InsumoDelAlmacen = { id: 'sal', nombre: 'Sal', unidad: 'g', existencia: null, costo: 1200, minimo: null, presentacion: { nombre: 'Costal', trae: '10000' }, proveedor: 'centro', lugar: 'secos', envase: 'frasco', color: '#f5f3ee', lleno: '10000', contado: null }
  return {
    insumos: [...insumos, sal],
    recetas,
    preparaciones,
    proveedores: PROVEEDORES,
    operaciones: [],
    porPagar: [],
    fijos: [
      { id: 'renta', dice: 'Renta', ultimo: sumaDePesos(28_000), cada: { mes: 1 } },
      { id: 'luz', dice: 'Luz', ultimo: sumaDePesos(6_480), cada: { mes: 18 } },
      { id: 'gas', dice: 'Gas', ultimo: sumaDePesos(2_350), cada: { semana: 3 } },
      { id: 'agua', dice: 'Agua', ultimo: sumaDePesos(890), cada: { mes: 10 } },
    ],
  }
}
/** Lo que cobra hoy: lo de siempre, con un poco de ruido parejo para que haya historia de precios. */
const conRuido = (total: number, semilla: number) => Math.round((total * (100 + ((semilla * 7) % 5) - 2)) / 10_000) * 100

export function almacenDeMuestra(hoy: number): Almacen {
  const hora = (dia: number, h: number, min = 0) => new Date(new Date(hoy).setHours(h, min, 0, 0) + dia * DIA).getTime()
  // Se empieza con todo surtido para una semana y media.
  let a = vacio()
  const gasto = new Map(vender(a, Object.entries(VENDIDOS).map(([platillo, n]) => ({ platillo, veces: n })), { cuando: 0, quien: '', dice: '' }).operaciones[0].movimientos.map((m) => [m.insumo, m.cantidad]))
  const primero = hora(-DIAS_DE_ANTES, 9)
  for (const i of a.insumos) {
    if (i.existencia === null) continue
    const trae = Number(i.presentacion?.trae ?? 1)
    const cabe = Math.max(1, Math.ceil((-Number(gasto.get(i.id) ?? 0) * 9) / trae))
    a = contar(a, i.id, veces(String(trae), String(cabe)), { cuando: primero, quien: 'Miguel Solís', dice: 'Primer conteo' }).almacen
  }
  for (let dia = -DIAS_DE_ANTES + 1; dia < 0; dia++) {
    const pasan = PROVEEDORES.filter((p) => pasaEn(p, hora(dia, 9)) === 0).map((p) => p.id)
    for (const n of porComprar(a, hora(dia, 9))) {
      if (!n.proveedor || !pasan.includes(n.proveedor)) continue
      // Quien compra trae una de más: por eso casi nada se acaba antes de que vuelva a pasar.
      const renglones = n.renglones.map((r, k) => ({ insumo: r.insumo, trae: r.trae, cuantas: String(r.cuantas + 1), total: conRuido(((r.total ?? 0) / r.cuantas) * (r.cuantas + 1), k - dia) })).filter((r) => r.total > 0)
      if (!renglones.length) continue
      const total = renglones.reduce((s, r) => s + r.total, 0)
      const pagos: readonly Pago[] = proveedorDe(a, n.proveedor)?.credito ? [] : [{ forma: 'efectivo', centavos: total, caja: 'principal' }]
      a = comprar(a, { proveedor: n.proveedor, cuando: hora(dia, 9, 40), quien: 'Miguel Solís', folio: String(1180 + a.operaciones.length), renglones, pagos }).almacen
    }
    const pesa = PESA[new Date(hora(dia, 12)).getDay()] ?? 1
    a = vender(a, Object.entries(VENDIDOS).map(([platillo, n]) => ({ platillo, veces: Math.round(n * pesa) })), { cuando: hora(dia, 22), quien: '', dice: 'Ventas del día' })
    if (dia === -3) a = sacar(a, { platillo: deMuestra('ribeye') }, '1', 'merma', { cuando: hora(dia, 21, 15), quien: 'Ramiro Cárdenas', dice: 'Se quemó' }).almacen
    if (dia === -2) a = sacar(a, { platillo: deMuestra('pollo') }, '3', 'consumo', { cuando: hora(dia, 17, 5), quien: 'Ramiro Cárdenas', dice: 'Comida del personal' }).almacen
  }
  for (const [id, hay] of Object.entries(CONTADO)) if (a.insumos.some((i) => i.id === id)) a = contar(a, id, hay, { cuando: hora(0, 9, 10), quien: 'Miguel Solís', dice: 'Conteo' }).almacen
  // Lo que ya venció se pagó en su día; queda por pagar lo de estos días.
  return { ...a, insumos: a.insumos.map((i) => ({ ...i, existencia: i.existencia === null ? null : sumaDe(i.existencia) })) }
}

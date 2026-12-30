import { DE_FABRICA } from '../estaciones'
import type { GrupoId, Grupo } from '../menu'
import type { MenuDeMuestra } from './tipos'

// DE CARTA DE MUESTRA A CARTA DE VERDAD. Traduce uno de los menús a lo que recibe `crearCarta` (packages/app/src/demostracion/carta.ts),
// que da de alta la carta de un negocio nuevo. Lo que ahí todavía no se puede decir se devuelve aparte, para capturarlo a mano.
// La forma se escribe aquí porque la pantalla no importa nada del servidor; la prueba se la da a `crearCarta` de verdad.

export type CartaNueva = Readonly<{
  estaciones: readonly Readonly<{ nombre: string; color: string; esGeneral?: true }>[]
  grupos: readonly Readonly<{ nombre: string; tipo: 'unica' | 'multiple'; opciones: readonly Readonly<{ nombre: string; precioCentavos?: number }>[] }>[]
  categorias: readonly Readonly<{
    nombre: string
    estacion: string | null
    area: 'cocina' | 'barra' | 'ninguno'
    platillos: readonly Readonly<{ nombre: string; nota?: string; precioCentavos: number; costoCentavos?: number; grupos?: readonly string[] }>[]
  }>[]
}>
/** `aMano`: lo que `crearCarta` no sabe decir todavía, en palabras. */
export type Captura = Readonly<{ carta: CartaNueva; aMano: readonly string[] }>

const centavos = (pesos: number) => Math.round(pesos * 100)
/** Lo que se suele calcular para un platillo mientras no tiene su receta: un tercio del precio. */
const UN_TERCIO = 3
const conPrecio = (nombre: string, pesos: number) => ({ nombre, ...(pesos > 0 && { precioCentavos: centavos(pesos) }) })
const tamanoDe = (platillo: string) => `Tamaño de ${platillo}`

export function paraCapturar(m: MenuDeMuestra): Captura {
  const platillos = m.secciones.flatMap((s) => (m.platillos[s.id] ?? []).map((p) => ({ s, p })))
  const usados = [...new Set(platillos.flatMap(({ p }) => p.grupos ?? []))]
  const grupo = (id: GrupoId): Grupo => m.grupos[id]!
  // Ahí no hay medidas: van como un grupo obligatorio del platillo, con lo que cada una cuesta de más.
  const tamanos = platillos.flatMap(({ p }) => (p.medidas ? [{ nombre: tamanoDe(p.nombre), tipo: 'unica' as const, opciones: p.medidas.map((x) => conPrecio(x.nombre, (x.precio ?? p.precio) - p.precio)) }] : []))
  const carta: CartaNueva = {
    estaciones: DE_FABRICA.estaciones.map((e) => ({ nombre: m.estaciones[e.id as keyof typeof m.estaciones], color: e.color, ...(e.general && { esGeneral: true as const }) })),
    grupos: [...usados.map((id) => ({ nombre: grupo(id).nombre, tipo: grupo(id).modo === 'una' ? ('unica' as const) : ('multiple' as const), opciones: grupo(id).opciones.map((o) => conPrecio(o.nombre, o.precio ?? 0)) })), ...tamanos],
    categorias: m.secciones.map((s) => ({
      nombre: s.nombre,
      estacion: m.estaciones[s.estacion],
      area: s.estacion === 'barra' ? 'barra' : 'cocina',
      platillos: (m.platillos[s.id] ?? []).map((p) => {
        const suyos = [...(p.medidas ? [tamanoDe(p.nombre)] : []), ...(p.grupos ?? []).map((id) => grupo(id).nombre)]
        return { nombre: p.nombre, nota: p.nota, precioCentavos: centavos(p.precio), costoCentavos: Math.round(centavos(p.precio) / UN_TERCIO), ...(suyos.length > 0 && { grupos: suyos }) }
      }),
    })),
  }
  const aMano = [
    ...platillos.flatMap(({ p }) => (p.peso ? [`${p.nombre}: se cobra por peso, el precio es por ${p.peso.unidad === 'g' ? 'kilo' : 'litro'}.`] : [])),
    ...platillos.flatMap(({ s, p }) => (p.estacion && p.estacion !== s.estacion ? [`${p.nombre}: lo prepara ${m.estaciones[p.estacion]}.`] : [])),
    ...usados.flatMap((id) => (grupo(id).minimo ? [`${grupo(id).nombre}: hay que elegir al menos ${grupo(id).minimo}.`] : [])),
    ...usados.flatMap((id) => (grupo(id).modo === 'varias' && grupo(id).maximo ? [`${grupo(id).nombre}: se eligen a lo más ${grupo(id).maximo}.`] : [])),
  ]
  return { carta, aMano }
}

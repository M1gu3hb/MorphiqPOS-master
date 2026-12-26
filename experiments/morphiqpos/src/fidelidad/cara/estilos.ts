import { esHex, type Hex } from '~/portal/colores'

import { LETRAS, type LetraDeCara } from './letras'

// CÓMO SE VE LA TARJETA. El negocio escoge un diseño y le cambia lo que quiera; se guarda el diseño y sólo lo que se apartó de él. De
// lo guardado siempre sale algo que se puede dibujar. Los colores se acomodan solos para que todo se lea (colores.ts).

export type Material = 'vidrio' | 'papel' | 'metal' | 'foto'
export type Acabado = 'claro' | 'esmerilado' | 'tornasol' | 'algodon' | 'liso' | 'cepillado' | 'pulido' | 'brillante' | 'mate'
export type AlSellar = 'gota' | 'tinta' | 'perfora' | 'estampa'
export type SelloId = 'circulo' | 'flor' | 'sol' | 'estrella' | 'corazon' | 'gota' | 'hoja' | 'flama' | 'taza'
export type AvanceId = 'propio' | 'sellos' | 'cifra'
/** Los que se arman con el material, y los que además traen su dibujo (arte/). */
export type Armado = 'cristal' | 'cartulina' | 'placa' | 'postal' | 'cartel' | 'boleto'
export type Escena = 'neon' | 'tornasol' | 'talavera' | 'picado' | 'loteria' | 'rotulo' | 'cafe' | 'brasa' | 'mar' | 'coctel' | 'pasaporte' | 'botanica' | 'onix' | 'setenta'
export type Acomodo = Armado | Escena
export type DisenoId = Acomodo
const ESCENAS: Record<Escena, true> = { neon: true, tornasol: true, talavera: true, picado: true, loteria: true, rotulo: true, cafe: true, brasa: true, mar: true, coctel: true, pasaporte: true, botanica: true, onix: true, setenta: true }
export const esEscena = (a: Acomodo): a is Escena => Object.hasOwn(ESCENAS, a)
export type Familia = 'luz' | 'mexico' | 'cocina' | 'papel' | 'estilo'

export const MATERIALES: Record<Material, { nombre: string; acabados: readonly { id: Acabado; nombre: string }[] }> = {
  vidrio: { nombre: 'Vidrio', acabados: [{ id: 'claro', nombre: 'Claro' }, { id: 'esmerilado', nombre: 'Esmerilado' }, { id: 'tornasol', nombre: 'Tornasol' }] },
  papel: { nombre: 'Papel', acabados: [{ id: 'algodon', nombre: 'De algodón' }, { id: 'liso', nombre: 'Liso' }] },
  metal: { nombre: 'Metal', acabados: [{ id: 'cepillado', nombre: 'Cepillado' }, { id: 'pulido', nombre: 'Pulido' }] },
  foto: { nombre: 'Foto', acabados: [{ id: 'brillante', nombre: 'Brillante' }, { id: 'mate', nombre: 'Mate' }] },
}
export const AL_SELLAR: Record<AlSellar, string> = { gota: 'Cae una gota', tinta: 'Se entinta', perfora: 'Se perfora', estampa: 'Se estampa' }
export const AVANCES: Record<AvanceId, string> = { propio: 'Del diseño', sellos: 'Sellos', cifra: 'Número' }

export type Estilo = {
  acomodo: Acomodo
  material: Material
  acabado: Acabado
  /** El de la tarjeta y el de los sellos. */
  color: Hex
  sello2: Hex
  letra: LetraDeCara
  /** Una imagen con el logo. Sin ella, el nombre en letras. */
  logo: string | null
  /** De fondo, sólo en «Foto». */
  foto: string | null
  /** La foto empieza sin color y se va pintando con cada visita. */
  revela: boolean
  sello: SelloId
  alSellar: AlSellar
  avance: AvanceId
  frase: string
}
export type Cambios = Partial<Omit<Estilo, 'acomodo'>>
export type Guardado = Readonly<{ diseno: DisenoId; cambios: Cambios }>
export const LARGO = { frase: 48 } as const

/** La foto de muestra: pulpo a las brasas, de Daderot, en dominio público (portal/datos/fotos.ts). */
export const FOTO_DE_MUESTRA = '/morphiqpos/assets/platillos/pulpo-800.webp'
const comun = { logo: null, foto: null, revela: false }
export const DISENOS: Record<DisenoId, { nombre: string; familia: Familia; estilo: Estilo }> = {
  cristal: { nombre: 'Cristal', familia: 'luz', estilo: { ...comun, acomodo: 'cristal', material: 'vidrio', acabado: 'claro', color: '#2a1230', sello2: '#ff8a4c', letra: 'limpia', sello: 'circulo', alSellar: 'gota', avance: 'sellos', frase: 'Aquí siempre hay mesa para ti' } },
  neon: { nombre: 'Neón', familia: 'luz', estilo: { ...comun, acomodo: 'neon', material: 'vidrio', acabado: 'claro', color: '#17111f', sello2: '#ff4d8d', letra: 'cercana', sello: 'estrella', alSellar: 'gota', avance: 'propio', frase: 'Abierto hasta que amanezca' } },
  tornasol: { nombre: 'Tornasol', familia: 'luz', estilo: { ...comun, acomodo: 'tornasol', material: 'vidrio', acabado: 'tornasol', color: '#e4def3', sello2: '#6a45e0', letra: 'moderna', sello: 'estrella', alSellar: 'gota', avance: 'propio', frase: 'Cambia según la mires' } },
  postal: { nombre: 'Postal', familia: 'luz', estilo: { ...comun, acomodo: 'postal', material: 'foto', acabado: 'brillante', color: '#1b0f0a', sello2: '#ffd9a0', letra: 'revista', foto: FOTO_DE_MUESTRA, revela: true, sello: 'circulo', alSellar: 'estampa', avance: 'cifra', frase: 'Aquí se come a las brasas' } },
  talavera: { nombre: 'Talavera', familia: 'mexico', estilo: { ...comun, acomodo: 'talavera', material: 'vidrio', acabado: 'claro', color: '#f3eee2', sello2: '#1d3f9c', letra: 'clasica', sello: 'flor', alSellar: 'tinta', avance: 'propio', frase: 'Cocina de la casa' } },
  picado: { nombre: 'Papel picado', familia: 'mexico', estilo: { ...comun, acomodo: 'picado', material: 'papel', acabado: 'liso', color: '#5b1a66', sello2: '#ff5fa2', letra: 'maciza', sello: 'flor', alSellar: 'estampa', avance: 'propio', frase: 'Aquí siempre es fiesta' } },
  loteria: { nombre: 'Lotería', familia: 'mexico', estilo: { ...comun, acomodo: 'loteria', material: 'papel', acabado: 'algodon', color: '#0f5a55', sello2: '#e2412b', letra: 'clasica', sello: 'sol', alSellar: 'estampa', avance: 'propio', frase: 'Corre y se va' } },
  rotulo: { nombre: 'Rótulo', familia: 'mexico', estilo: { ...comun, acomodo: 'rotulo', material: 'papel', acabado: 'liso', color: '#ffd23f', sello2: '#c21f26', letra: 'maciza', sello: 'flama', alSellar: 'estampa', avance: 'propio', frase: 'Con todo y su piña' } },
  cafe: { nombre: 'Café', familia: 'cocina', estilo: { ...comun, acomodo: 'cafe', material: 'papel', acabado: 'liso', color: '#ead9c3', sello2: '#5a2d18', letra: 'maciza', sello: 'taza', alSellar: 'tinta', avance: 'propio', frase: 'Tostado aquí' } },
  brasa: { nombre: 'Brasa', familia: 'cocina', estilo: { ...comun, acomodo: 'brasa', material: 'metal', acabado: 'cepillado', color: '#191412', sello2: '#ff6a1f', letra: 'alta', sello: 'flama', alSellar: 'estampa', avance: 'propio', frase: 'A las brasas' } },
  mar: { nombre: 'Mar', familia: 'cocina', estilo: { ...comun, acomodo: 'mar', material: 'papel', acabado: 'liso', color: '#fdeedd', sello2: '#0b6684', letra: 'rotulo', sello: 'gota', alSellar: 'gota', avance: 'propio', frase: 'Del mar a tu mesa' } },
  coctel: { nombre: 'Coctel', familia: 'cocina', estilo: { ...comun, acomodo: 'coctel', material: 'vidrio', acabado: 'esmerilado', color: '#11352f', sello2: '#ff6a45', letra: 'revista', sello: 'gota', alSellar: 'gota', avance: 'propio', frase: 'La penúltima va por la casa' } },
  cartulina: { nombre: 'Cartulina', familia: 'papel', estilo: { ...comun, acomodo: 'cartulina', material: 'papel', acabado: 'algodon', color: '#f5ecdb', sello2: '#a3261c', letra: 'clasica', sello: 'flor', alSellar: 'tinta', avance: 'sellos', frase: 'Cocina de leña' } },
  boleto: { nombre: 'Boleto', familia: 'papel', estilo: { ...comun, acomodo: 'boleto', material: 'papel', acabado: 'algodon', color: '#c4573a', sello2: '#fff3dc', letra: 'rotulo', sello: 'estrella', alSellar: 'perfora', avance: 'sellos', frase: 'Vale por una vuelta más' } },
  pasaporte: { nombre: 'Pasaporte', familia: 'papel', estilo: { ...comun, acomodo: 'pasaporte', material: 'papel', acabado: 'algodon', color: '#e3ebe4', sello2: '#8a1f3c', letra: 'maquina', sello: 'circulo', alSellar: 'tinta', avance: 'propio', frase: 'Destino: la misma mesa' } },
  botanica: { nombre: 'Botánica', familia: 'papel', estilo: { ...comun, acomodo: 'botanica', material: 'papel', acabado: 'algodon', color: '#17382b', sello2: '#ff9d86', letra: 'clasica', sello: 'hoja', alSellar: 'tinta', avance: 'propio', frase: 'Del huerto' } },
  onix: { nombre: 'Ónix', familia: 'estilo', estilo: { ...comun, acomodo: 'onix', material: 'metal', acabado: 'pulido', color: '#141210', sello2: '#d9b36c', letra: 'clasica', sello: 'circulo', alSellar: 'estampa', avance: 'propio', frase: 'Su mesa lo espera' } },
  placa: { nombre: 'Placa', familia: 'estilo', estilo: { ...comun, acomodo: 'placa', material: 'metal', acabado: 'cepillado', color: '#b9925c', sello2: '#1f1710', letra: 'rotulo', sello: 'circulo', alSellar: 'perfora', avance: 'sellos', frase: 'De la casa' } },
  cartel: { nombre: 'Cartel', familia: 'estilo', estilo: { ...comun, acomodo: 'cartel', material: 'papel', acabado: 'liso', color: '#ffc53d', sello2: '#c2261c', letra: 'cercana', sello: 'sol', alSellar: 'estampa', avance: 'sellos', frase: 'Una más y ya casi' } },
  setenta: { nombre: 'Setenta', familia: 'estilo', estilo: { ...comun, acomodo: 'setenta', material: 'papel', acabado: 'algodon', color: '#f6e3bd', sello2: '#c9431a', letra: 'cercana', sello: 'sol', alSellar: 'estampa', avance: 'propio', frase: 'Buena onda, buena mesa' } },
}
export const FAMILIAS: Record<Familia, string> = { luz: 'De la casa', mexico: 'México', cocina: 'Cocina y barra', papel: 'De papel', estilo: 'Con estilo' }
export const DISENO_DE_FABRICA: DisenoId = 'cristal'
export const DISENO_IDS = Object.keys(DISENOS) as DisenoId[]
/** Lo que es del negocio y no del diseño: se queda al cambiar de uno a otro. */
const DEL_NEGOCIO = ['logo', 'foto', 'frase'] as const

export function estiloDe({ diseno, cambios }: Guardado): Estilo {
  const e = { ...DISENOS[diseno].estilo, ...cambios }
  const { acabados } = MATERIALES[e.material]
  return { ...e, avance: e.avance === 'propio' && !esEscena(e.acomodo) ? 'sellos' : e.avance, acabado: acabados.some((a) => a.id === e.acabado) ? e.acabado : acabados[0].id, foto: e.material === 'foto' ? (e.foto ?? FOTO_DE_MUESTRA) : e.foto }
}
/** Lo que quedó igual que el diseño no se guarda. */
export function cambiar(g: Guardado, c: Cambios): Guardado {
  const de = DISENOS[g.diseno].estilo
  return { ...g, cambios: Object.fromEntries(Object.entries({ ...g.cambios, ...c }).filter(([k, v]) => v !== de[k as keyof Estilo])) as Cambios }
}
export const conDiseno = (g: Guardado, diseno: DisenoId): Guardado => cambiar({ diseno, cambios: {} }, Object.fromEntries(DEL_NEGOCIO.flatMap((k) => (k in g.cambios ? [[k, g.cambios[k]]] : []))) as Cambios)
export const mismaCara = (a: Guardado, b: Guardado) => JSON.stringify([a.diseno, Object.entries(a.cambios).sort()]) === JSON.stringify([b.diseno, Object.entries(b.cambios).sort()])

// ─── Leer lo guardado ───────────────────────────────────────────────────────
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const de = <T extends string>(v: unknown, cuales: Record<T, unknown>): T | undefined => (typeof v === 'string' && Object.hasOwn(cuales, v) ? (v as T) : undefined)
const ACABADOS = Object.fromEntries(Object.values(MATERIALES).flatMap((x) => x.acabados.map((a) => [a.id, 1]))) as Record<Acabado, 1>
export const SELLOS: Record<SelloId, string> = { circulo: 'Círculo', flor: 'Flor', sol: 'Sol', estrella: 'Estrella', corazon: 'Corazón', gota: 'Gota', hoja: 'Hoja', flama: 'Flama', taza: 'Taza' }
/** Una imagen nuestra, del almacén o recortada aquí. Nunca un `javascript:` ni un `data:` que no sea imagen. */
const imagen = (v: unknown) => (typeof v === 'string' && /^(\/(?!\/)|https:\/\/|data:image\/(webp|jpeg|png);base64,)/.test(v) ? v : undefined)

export function leerCara(x: unknown): Guardado {
  const { diseno, cambios } = objeto(x)
  const c = objeto(cambios)
  const g: Guardado = { diseno: de(diseno, DISENOS) ?? DISENO_DE_FABRICA, cambios: {} }
  const leido: Cambios = {
    material: de(c.material, MATERIALES),
    acabado: de(c.acabado, ACABADOS),
    color: esHex(c.color) ? c.color : undefined,
    sello2: esHex(c.sello2) ? c.sello2 : undefined,
    letra: de(c.letra, LETRAS),
    logo: imagen(c.logo),
    foto: imagen(c.foto),
    revela: typeof c.revela === 'boolean' ? c.revela : undefined,
    sello: de(c.sello, SELLOS),
    alSellar: de(c.alSellar, AL_SELLAR),
    avance: de(c.avance, AVANCES),
    frase: typeof c.frase === 'string' ? c.frase.replace(/[\p{C}]/gu, '').slice(0, LARGO.frase) : undefined,
  }
  return cambiar(g, Object.fromEntries(Object.entries(leido).filter(([, v]) => v !== undefined)) as Cambios)
}

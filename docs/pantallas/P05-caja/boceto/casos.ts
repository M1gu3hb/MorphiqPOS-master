import { anadir, cambiar, DE_FABRICA, mover, type Config } from './estado'

// P05 · Los casos de las imágenes.

export type Parte = 'abrir' | 'retiros' | 'corte'
export type Nota = { tipo: 'guardado' } | { tipo: 'quitada'; nombre: string } | { tipo: 'tiene'; quien: string; desde: string } | { tipo: 'red' } | { tipo: 'fallo' }
export type Caso = {
  config: Config
  antes?: Config
  parte: Parte
  elegida?: string
  teclado?: boolean
  escribe?: string
  nota?: Nota
  arrastra?: { id: string; dy: number }
  carga?: boolean
}
const base: Caso = { config: DE_FABRICA, parte: 'abrir' }
const conUnaMas = anadir(DE_FABRICA)
const reglas = (que: Partial<Config['reglas']>): Config => ({ ...DE_FABRICA, reglas: { ...DE_FABRICA.reglas, ...que } })

const CASOS: Record<string, Caso> = {
  abrir: base,
  otro: { ...base, config: { ...DE_FABRICA, monto: 1500 }, antes: DE_FABRICA, teclado: true },
  listo: { ...base, config: { ...DE_FABRICA, monto: 1500 }, antes: DE_FABRICA, nota: { tipo: 'guardado' } },
  propio: { ...base, config: cambiar(DE_FABRICA, 'terraza', { monto: 500 }), elegida: 'terraza' },
  anade: { ...base, config: conUnaMas.config, antes: DE_FABRICA, elegida: conUnaMas.id, escribe: 'Para llevar' },
  repetida: { ...base, config: conUnaMas.config, elegida: conUnaMas.id, escribe: 'Barra' },
  ordena: { ...base, config: mover(DE_FABRICA, 'terraza', 1), antes: DE_FABRICA, elegida: 'terraza', arrastra: { id: 'terraza', dy: 14 } },
  color: { ...base, config: cambiar(DE_FABRICA, 'barra', { color: '#cf4f7d' }), elegida: 'barra' },
  ocupada: { ...base, elegida: 'salon', nota: { tipo: 'tiene', quien: 'Itzel', desde: '13:00' } },
  quitada: { ...base, config: DE_FABRICA, antes: conUnaMas.config, nota: { tipo: 'quitada', nombre: 'Para llevar' } },
  una: { ...base, config: { ...DE_FABRICA, cajas: [{ ...DE_FABRICA.cajas[0]!, nombre: 'Caja' }] } },
  cuatro: { ...base, config: conUnaMas.config },
  largos: {
    ...base,
    config: { ...cambiar(cambiar(DE_FABRICA, 'barra', { nombre: 'Barra de la terraza norte' }), 'terraza', { nombre: 'Salón de eventos', monto: 12500 }), monto: 125000 },
    elegida: 'barra',
  },
  retiros: { ...base, parte: 'retiros' },
  siempre: { ...base, parte: 'retiros', config: reglas({ retiro: 0 }) },
  mil: { ...base, parte: 'retiros', config: reglas({ retiro: 1000 }), antes: DE_FABRICA, nota: { tipo: 'guardado' } },
  dosmil: { ...base, parte: 'retiros', config: reglas({ retiro: 2500 }), teclado: true },
  corte: { ...base, parte: 'corte' },
  mitad: { ...base, parte: 'corte', config: reglas({ cocina: 50 }), antes: DE_FABRICA, nota: { tipo: 'guardado' } },
  sinred: { ...base, nota: { tipo: 'red' } },
  nosube: { ...base, config: { ...DE_FABRICA, monto: 3000 }, antes: DE_FABRICA, nota: { tipo: 'fallo' } },
  carga: { ...base, carga: true },
}
const pedido = typeof localStorage === 'undefined' ? null : localStorage.getItem('p05')
export const CASO: Caso = CASOS[pedido ?? ''] ?? base

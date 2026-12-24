import { COLOR_DE_PUESTO } from './colores-de-puesto'

// QUÉ SE AVISA Y A QUIÉN (P11).

export type Aviso = 'llama' | 'cuenta' | 'lista' | 'comanda' | 'acaba' | 'corte'
export type Entera = 'mesero' | 'meseros' | 'caja' | 'cocina' | 'gerencia' | 'duena' | 'nadie'

export const QUIENES: Readonly<Record<Entera, { nombre: string; enLista: string; color: string }>> = {
  mesero: { nombre: 'Su mesero', enLista: 'a su mesero', color: COLOR_DE_PUESTO.mesero },
  meseros: { nombre: 'Los meseros', enLista: 'a los meseros', color: COLOR_DE_PUESTO.mesero },
  caja: { nombre: 'Caja', enLista: 'a caja', color: COLOR_DE_PUESTO.cajero },
  cocina: { nombre: 'Cocina', enLista: 'a cocina', color: COLOR_DE_PUESTO.cocina },
  gerencia: { nombre: 'Gerencia', enLista: 'a gerencia', color: COLOR_DE_PUESTO.gerente },
  duena: { nombre: 'Dueña', enLista: 'a la dueña', color: COLOR_DE_PUESTO.dueno },
  nadie: { nombre: 'Nadie', enLista: 'no se avisa', color: '#8c879b' },
}
/** `antes`: la frase que termina en a quién. `suben`: si nadie va, puede subir a gerencia. */
export const AVISOS: Readonly<Record<Aviso, { nombre: string; antes: string; quienes: readonly Entera[]; suben: boolean }>> = {
  llama: { nombre: 'Una mesa llama', antes: 'Si una mesa llama, se entera', quienes: ['mesero', 'meseros', 'caja', 'nadie'], suben: true },
  cuenta: { nombre: 'Piden la cuenta', antes: 'Si piden la cuenta, se entera', quienes: ['mesero', 'meseros', 'caja', 'nadie'], suben: true },
  lista: { nombre: 'Platillo listo', antes: 'Si un platillo está listo, se entera', quienes: ['mesero', 'meseros', 'nadie'], suben: true },
  comanda: { nombre: 'Entra una comanda', antes: 'Si entra una comanda, se entera', quienes: ['cocina', 'nadie'], suben: false },
  acaba: { nombre: 'Se acaba un insumo', antes: 'Si un insumo se acaba, se entera', quienes: ['cocina', 'gerencia', 'duena', 'nadie'], suben: false },
  corte: { nombre: 'Falta dinero en un corte', antes: 'Si falta dinero en un corte, se entera', quienes: ['gerencia', 'duena', 'nadie'], suben: false },
}
export const LOS_AVISOS = Object.keys(AVISOS) as Aviso[]
/** En cuántos minutos sube a gerencia. Cero: no sube. */
export const SUBE_EN = [0, 2, 5] as const

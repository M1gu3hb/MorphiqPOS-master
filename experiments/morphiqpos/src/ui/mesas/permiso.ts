import { pedirAutorizacion } from '../autorizar'

/**
 * Cancelar o devolver mueve dinero que ya entró: lo autoriza gerencia, como un retiro. Sin dinero de por medio se hace y ya.
 * `centavos`: lo que se va a mover.
 */
export async function conPermiso({ que, detalle, centavos, hacer }: { que: string; detalle?: string; centavos: number; hacer: () => Promise<unknown> }): Promise<void> {
  if (centavos > 0 && !(await pedirAutorizacion({ que, detalle, cifra: -centavos / 100 }))) return
  await hacer()
}

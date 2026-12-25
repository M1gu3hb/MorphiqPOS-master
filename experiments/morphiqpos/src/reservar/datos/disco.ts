// Leer del aparato sin que un dato roto tire la página.
export function leerJson(d: Pick<Storage, 'getItem'>, clave: string): unknown {
  try {
    return JSON.parse(d.getItem(clave) ?? 'null')
  } catch {
    return null
  }
}

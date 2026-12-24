// Una pantalla con su propia hoja de estilos: llega junto con su código, y las demás pantallas no la cargan.

const puestas = new Map<string, Promise<void>>()

function trae(nombre: string) {
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = `/morphiqpos/css/${nombre}.css`
  const llega = new Promise<void>((si, no) => {
    l.onload = () => si()
    l.onerror = () => {
      l.remove()
      puestas.delete(nombre)
      no(new Error(`No llegó ${l.href}`))
    }
  })
  document.head.append(l)
  return llega
}

export async function conHoja<T>(nombre: string, modulo: Promise<T>): Promise<T> {
  if (!puestas.has(nombre)) puestas.set(nombre, trae(nombre))
  const [m] = await Promise.all([modulo, puestas.get(nombre)])
  return m
}

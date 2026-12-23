import { esHex } from '../colores'
import { leerEstilo, type Guardado } from '../estilos'
import { leerColores } from './esquema'
import type { Foto, Puerta } from './tipos'

// SÓLO LA DEMOSTRACIÓN. Ver el portal de otro modo desde la dirección, sin guardar nada: `?diseno=barra&color=ffd400&sin=precios`.
// Sirve mientras no esté la pantalla donde el negocio lo elige. Pasa por el mismo lector que lo guardado.
//   diseno, letra, fondo, forma, saludo, portada · color=secciones|negocio|ffd400 · logo=no
//   orden, fuera = secciones con coma · con, sin = lo que se ve (precios, fotos, buscar…) · secciones=entradas:ffd400,brasa:111111

const PARTES = ['diseno', 'letra', 'fondo', 'forma', 'saludo', 'portada', 'color', 'logo', 'orden', 'fuera', 'con', 'sin'] as const
const lista = (t: string | null) => t?.split(',').filter(Boolean)
const hex = (t: string) => `#${t.toLowerCase()}`

export function guardadoDe(q: URLSearchParams): Guardado {
  const color = q.get('color')
  const ve = Object.fromEntries([...(lista(q.get('con')) ?? []).map((k) => [k, true]), ...(lista(q.get('sin')) ?? []).map((k) => [k, false])])
  return leerEstilo({
    diseno: q.get('diseno'),
    cambios: {
      letra: q.get('letra'),
      fondo: q.get('fondo'),
      forma: q.get('forma'),
      saludo: q.get('saludo'),
      portada: q.get('portada'),
      color: color && (esHex(hex(color)) ? { de: 'suyo', hex: hex(color) } : { de: color }),
      logo: q.has('logo') ? q.get('logo') !== 'no' : null,
      orden: lista(q.get('orden')),
      fuera: lista(q.get('fuera')),
      ve,
    },
  })
}

/** La misma puerta, vista con lo que pide la dirección. Si no pide nada, tal cual. */
export function comoPide(p: Puerta, q: URLSearchParams): Puerta {
  const guardado = PARTES.some((k) => q.has(k)) ? guardadoDe(q) : null
  const colores = q.has('secciones') ? leerColores(Object.fromEntries((lista(q.get('secciones')) ?? []).map((x) => [x.split(':')[0], hex(x.split(':')[1] ?? '')]))) : null
  if (!guardado && !colores) return p
  let [antes, vista]: [Foto | null, Foto | null] = [null, null]
  return {
    ...p,
    foto() {
      const f = p.foto()
      if (f !== antes || !vista) [antes, vista] = [f, { ...f, ...(guardado && { guardado }), ...(colores && { colores }) }]
      return vista
    },
  }
}

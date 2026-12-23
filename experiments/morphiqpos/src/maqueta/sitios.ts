import type { Esquinas, Sitio } from './viva'

// Lo escribe scripts/imagenes-maqueta.mjs: no se edita a mano.
export const SITIOS: Readonly<Record<string, Sitio>> = {
  negocio: { caja: [0.5434, 0.0481, 0.8869, 0.2667], rotulo: { x: 0.8909, y: 0.188 } },
  cocina: { caja: [0.3393, 0.1849, 0.5847, 0.4061], rotulo: { x: 0.5887, y: 0.3265 } },
  insumos: { caja: [0.6205, 0.2775, 0.8813, 0.447], rotulo: { x: 0.8853, y: 0.386 } },
  avisos: { caja: [0.5171, 0.4525, 0.5754, 0.5311], rotulo: { x: 0.5794, y: 0.5028 } },
  cobro: { caja: [0.5658, 0.4462, 0.6309, 0.5489], rotulo: { x: 0.6349, y: 0.512 } },
  aparatos: { caja: [0.6197, 0.4426, 0.7019, 0.5541], rotulo: { x: 0.7059, y: 0.514 } },
  ticket: { caja: [0.7024, 0.4085, 0.7951, 0.5831], rotulo: { x: 0.7991, y: 0.5203 } },
  cajas: { caja: [0.6065, 0.5809, 0.7375, 0.6863], rotulo: { x: 0.7415, y: 0.6484 } },
  personas: { caja: [0.1917, 0.2338, 0.2876, 0.4312], rotulo: { x: 0.2916, y: 0.3601 } },
  salon: { caja: [0.1953, 0.4208, 0.4838, 0.6857], rotulo: { x: 0.4878, y: 0.5903 } },
  portal: { caja: [0.4148, 0.5121, 0.5449, 0.756], rotulo: { x: 0.5489, y: 0.6682 } },
  datos: { caja: [0.6262, 0.6487, 0.7643, 0.812], rotulo: { x: 0.7683, y: 0.7532 } },
  apariencia: { caja: [0.095, 0.5449, 0.2687, 0.7056], rotulo: { x: 0.2727, y: 0.6477 } },
}

/** En la maqueta, las cuatro esquinas de lo que lleva letras. */
export const ESQUINAS: Readonly<Record<'letrero' | 'canto' | 'papel', Esquinas>> = {
  canto: [[0.0699, 0.6912], [0.3544, 0.7759], [0.355, 0.8078], [0.0717, 0.7219]],
  letrero: [[0.5545, 0.0729], [0.8697, 0.1277], [0.8652, 0.2235], [0.5539, 0.1647]],
  papel: [[0.7325, 0.4288], [0.7697, 0.4351], [0.7659, 0.511], [0.729, 0.5044]],
}

/** En la fachada de frente, su recuadro: [izquierda, arriba, derecha, abajo]. */
export const FRENTE: Readonly<Record<'letrero' | 'canto' | 'placa' | 'cartel', readonly [number, number, number, number]>> = {
  canto: [0.0586, 0.8412, 0.583, 0.8884],
  cartel: [0.7247, 0.5063, 0.7998, 0.5757],
  placa: [0.5603, 0.4685, 0.6705, 0.5864],
  letrero: [0.1336, 0.1189, 0.8664, 0.3536],
}

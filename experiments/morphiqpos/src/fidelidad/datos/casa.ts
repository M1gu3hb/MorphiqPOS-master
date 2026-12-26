// De qué negocio es la página pública. En la demostración, el de ejemplo; el servidor lo saca del enlace.
export type Negocio = Readonly<{ nombre: string; domicilio: string; contacto: string }>
export const DE_FABRICA_NEGOCIO: Negocio = { nombre: 'MorphiqPOS', domicilio: '', contacto: '' }

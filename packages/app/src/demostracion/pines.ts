import { randomInt } from 'node:crypto';

/** Los que prueba primero cualquiera: todos iguales, seguidos, en pares y los años de nacimiento. */
function esFacil(pin: string): boolean {
  const saltos = [...pin].slice(1).map((cifra, i) => Number(cifra) - Number(pin[i]));
  const parejo = saltos.every((salto) => salto === saltos[0]) && Math.abs(saltos[0] ?? 0) <= 1;
  const mitad = pin.length / 2;
  return parejo || pin.slice(0, mitad) === pin.slice(mitad) || /^(19|20)\d\d$/.test(pin);
}

/** `cuantos` PIN distintos, al azar de verdad y sin los fáciles. */
export function generarPines(cuantos: number, cifras: number): readonly string[] {
  const pines = new Set<string>();
  while (pines.size < cuantos) {
    const pin = String(randomInt(10 ** cifras)).padStart(cifras, '0');
    if (!esFacil(pin)) pines.add(pin);
  }
  return [...pines];
}

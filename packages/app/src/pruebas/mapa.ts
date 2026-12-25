import type { CambiosDelMapa, MapaDeMesas, MesaPorGuardar } from '@morphiqpos/contracts';

import { guardarMapa } from '../mapa/guardar.ts';
import { verMapa } from '../mapa/ver.ts';
import type { OtrasSenas, Servicio } from './servicio.ts';

/** La dueña con el editor del mapa abierto. */
export function editorDe(s: Servicio, senas: OtrasSenas = {}) {
  const duena = () => s.como('Dueña', senas);
  const ver = () => duena().hace(verMapa, {});
  const intentar = async (cambios: Omit<CambiosDelMapa, 'version'>) =>
    duena().intenta(guardarMapa, { ...cambios, version: (await ver()).version });
  const guardar = async (cambios: Omit<CambiosDelMapa, 'version'>) => {
    const resultado = await intentar(cambios);
    if (!resultado.ok) throw new Error(JSON.stringify(resultado.error));
    return ver();
  };
  return { ver, intentar, guardar };
}

const ACOMODO = { x: 50, y: 20, ancho: 11, alto: 11, giro: 0, sillas: [1, 1, 1, 1], banco: false } as const;

export function mesaDelMapa(mapa: Pick<MapaDeMesas, 'mesas'>, numero: number) {
  const mesa = mapa.mesas.find((una) => una.numero === numero);
  if (mesa === undefined) throw new Error(`No está la ${String(numero)}.`);
  return mesa;
}

/** Una de las que ya hay, como la mandaría la pantalla. */
export function comoLaManda(mapa: MapaDeMesas, numero: number, mas: Partial<MesaPorGuardar> = {}): MesaPorGuardar {
  const { id, nombre, zonaId, capacidad, forma, acomodo } = mesaDelMapa(mapa, numero);
  return { id, numero, nombre, zonaId, capacidad, forma, acomodo: acomodo ?? ACOMODO, ...mas };
}

export const mesaNueva = (numero: number, mas: Partial<MesaPorGuardar> = {}): MesaPorGuardar => ({
  id: crypto.randomUUID(),
  numero,
  nombre: null,
  zonaId: null,
  capacidad: 4,
  forma: 'redonda',
  acomodo: ACOMODO,
  ...mas,
});

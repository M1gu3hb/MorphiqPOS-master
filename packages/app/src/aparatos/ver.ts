import type { AparatoDelNegocio, AparatosDelNegocio, LoQueSePrueba, MiAparato } from '@morphiqpos/contracts';
import { LO_QUE_SE_PRUEBA, ROLES, TIPOS_DE_APARATO } from '@morphiqpos/contracts';
import { repoAparatos, repoCajas, repoCajasDelNegocio } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { leerConectado } from './entradas.ts';

/** Lo que tarda en hacerse una prueba, y un poco más. Pasado eso, el aparato ya no la hace aunque le llegue. */
export const DURA_LA_PRUEBA_MS = 20_000;

type Encargo = Pick<repoAparatos.AparatoGuardado, 'pruebaDe' | 'pruebaPedidaEn'>;
function encargoDe({ pruebaDe, pruebaPedidaEn }: Encargo, ahora: Date) {
  const que = LO_QUE_SE_PRUEBA.find((una): una is LoQueSePrueba => una === pruebaDe);
  if (que === undefined || pruebaPedidaEn === null) return null;
  const caduco = ahora.getTime() - pruebaPedidaEn.getTime() >= DURA_LA_PRUEBA_MS;
  return { que, cuando: pruebaPedidaEn.toISOString(), caduco };
}

export async function aparatosEnPantalla(ctx: Contexto): Promise<AparatosDelNegocio> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const leidos = await repoAparatos.leerAparatos(tx, organizacionId, sucursalId, ahora);
  const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
  const puestas = (await repoCajasDelNegocio.leerCajasDelNegocio(tx, organizacionId, sucursalId)).filter(
    ({ activa }) => activa,
  );
  const suCaja = ({ id, lugar }: repoAparatos.AparatoGuardado): AparatoDelNegocio['caja'] => {
    const abierta = abiertas.find((caja) => caja.terminalId === id);
    if (abierta !== undefined) return { lugar: abierta.lugar, nombre: abierta.nombre, abierta: true };
    const suya = puestas.find((caja) => caja.lugar === lugar);
    return suya === undefined ? null : { lugar: suya.lugar, nombre: suya.nombre, abierta: false };
  };
  const aparatos = leidos.map(
    (uno): AparatoDelNegocio => ({
      id: uno.id,
      nombre: uno.nombre,
      tipo: TIPOS_DE_APARATO.find((tipo) => tipo === uno.tipo) ?? null,
      sistema: uno.sistema,
      conectado: leerConectado(uno.conectado),
      esEste: uno.id === ambito.terminalId,
      persona: uno.personaId === null || uno.persona === null ? null : { id: uno.personaId, nombre: uno.persona },
      visto: uno.visto.toISOString(),
      caja: suCaja(uno),
      sinMandar: uno.sinMandar,
      pruebaPedida: encargoDe(uno, ahora),
      version: uno.version,
    }),
  );
  return {
    aparatos: [...aparatos.filter((uno) => uno.esEste), ...aparatos.filter((uno) => !uno.esEste)],
    cajas: puestas.map(({ lugar, nombre }) => ({
      lugar,
      nombre,
      deCual: leidos.find((uno) => uno.lugar === lugar)?.nombre ?? null,
    })),
  };
}

export const verAparatos = definirComando({
  nombre: 'aparato.ver_todos',
  entidad: 'terminal',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({}),
  ejecutar: aparatosEnPantalla,
});

export function comoMio(aparato: Encargo & { readonly nombre: string }, ahora: Date): MiAparato {
  const encargo = encargoDe(aparato, ahora);
  return {
    nombre: aparato.nombre,
    prueba: encargo === null || encargo.caduco ? null : { que: encargo.que, cuando: encargo.cuando },
  };
}

/** Lo que el aparato pregunta de sí mismo: cómo se llama y si le pidieron probar algo. Nulo si no está dado de alta. */
export const verMiAparato = definirComando({
  nombre: 'aparato.ver_mio',
  entidad: 'terminal',
  escribe: false,
  roles: ROLES,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<MiAparato | null> => {
    if (ambito.terminalId === null) return null;
    const mio = await repoAparatos.leerMiAparato(tx, ambito.terminalId);
    return mio === null ? null : comoMio(mio, ahora);
  },
});

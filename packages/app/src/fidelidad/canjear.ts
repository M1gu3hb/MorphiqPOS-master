import type { MovimientoDeTarjeta } from '@morphiqpos/contracts';
import { repoFidelidad, repoPlatillos } from '@morphiqpos/data';
import { anulados, esOtroPlatillo, permisoParaCanjear, type PorEscribir } from '@morphiqpos/domain/fidelidad';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { esDeAlguienDeAqui, esDeLaUnicaQueAutoriza } from './de-quien-es.ts';
import { comoQueda, escribir, tomarTarjeta, type EnLaMano } from './en-la-mano.ts';
import { noSuma } from './no-suma.ts';

interface LoQueVio {
  readonly saldo: number;
  readonly en: number;
}

/** El que ya se ganó, por su movimiento; o, con puntos, el de la lista. Si algo ya no es como se vio, se detiene. */
function loQueCanjea({ programa, movimientos, foto }: EnLaMano, premioId: string, vio: LoQueVio): PorEscribir {
  const canje = { que: 'canje', de: programa.como } as const;
  const ganado = foto.ganados.find((uno) => uno.id === premioId);
  if (ganado !== undefined) return { ...canje, cuanto: 0, sobre: ganado.id, premio: ganado.premio };
  const nulos = anulados(movimientos);
  const ya = movimientos.find((uno) => uno.que === 'canje' && uno.sobre === premioId && !nulos.has(uno.id));
  if (ya !== undefined) throw noSuma('ya-canjeado', new Date(ya.cuando).toISOString());

  const premio = programa.como === 'puntos' && programa.puntos.premios.find((uno) => uno.id === premioId);
  if (!premio) throw noSuma('sin-premio');
  if (premio.en !== vio.en) throw noSuma('otro-precio', premio.en);
  if (foto.saldo !== vio.saldo) throw noSuma('cambio', foto.saldo);
  if (foto.saldo < premio.en) throw noSuma('no-alcanza', premio.en - foto.saldo);
  return { ...canje, cuanto: -premio.en, premio };
}

export const loQueSePide = {
  tarjeta: id,
  premio: z.string().min(1).max(40),
  lectura: id.optional(),
  /** El saldo y el precio que tenía la pantalla. */
  vio: z.strictObject({ saldo: z.number().int(), en: z.number().int() }),
};

interface PremioSacado {
  readonly hecho: MovimientoDeTarjeta;
  readonly nombre: string;
  readonly responde: string;
  readonly suya: boolean;
  readonly otroPlatillo: boolean;
}

/**
 * Saca un premio de la tarjeta que ya se tiene en la mano. Quien atiende lo hace con el código del cliente, leído por ella
 * misma y sin gastar: un código, un canje. Sin eso, ya con muchos en el día, en la tarjeta de alguien del equipo, o si el
 * `platillo` de la cuenta que se regala no es el que dice el premio, lo autoriza gerencia. La dueña, si es la única de gerencia, canjea en la suya con su PIN, y queda anotado.
 */
export async function sacarPremio(
  ctx: Contexto,
  mano: EnLaMano,
  { premio, lectura, vio, cuentaId = null, platillo = null }: {
    readonly premio: string;
    readonly lectura?: string | undefined;
    readonly vio: LoQueVio;
    readonly cuentaId?: string | null;
    readonly platillo?: string | null;
  },
): Promise<PremioSacado> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId, empleoId, rol } = ambito;
  const { id: tarjeta } = mano.tarjeta;
  const suya = await esDeLaUnicaQueAutoriza(ctx, tarjeta);
  const delEquipo = suya || (await esDeAlguienDeAqui(ctx, tarjeta));
  const canje = loQueCanjea(mano, premio, vio);
  const nombre = canje.premio?.nombre ?? '';
  const otroPlatillo =
    platillo !== null && esOtroPlatillo(nombre, platillo, await repoPlatillos.nombresDeLaCarta(tx, organizacionId));

  const deQuienLee = { tarjetaId: tarjeta, empleadoId: empleoId, ahora };
  const leida = lectura === undefined ? null : await repoFidelidad.lecturaVigente(tx, deQuienLee, { id: lectura });
  const conCodigo = leida !== null && !leida.fijo;
  const permiso = permisoParaCanjear(rol, {
    canjea: mano.programa.canjea,
    conCodigo,
    canjesDeHoy: mano.deHoy.filter(({ que }) => que === 'canje').length,
    delEquipo,
    suya,
    otroPlatillo,
  });
  const responde = exigirPermiso(ctx, permiso);
  const [movimiento = ''] = await escribir(ctx, mano.donde, [{ ...canje, cuentaId }], {
    como: conCodigo ? 'codigo' : 'telefono',
    autorizaId: permiso === 'libre' ? null : responde,
  });
  if (canje.sobre != null) await repoFidelidad.usar(tx, organizacionId, canje.sobre, movimiento);
  if (conCodigo) await repoFidelidad.gastarLectura(tx, leida.id, movimiento);
  const { saldo } = await comoQueda(ctx, mano);
  const hecho = { movimiento, cuanto: canje.cuanto, saldo, gano: [] };
  return { hecho, nombre, responde, suya, otroPlatillo };
}

/** Da un premio sin una cuenta de por medio, o con ella ya cobrada. */
export const canjear = definirComando({
  nombre: 'fidelidad.canjear',
  entidad: 'tarjeta_de_cliente',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  entrada: z.object(loQueSePide),
  ejecutar: async (ctx: Contexto, { tarjeta, ...pide }): Promise<MovimientoDeTarjeta> => {
    const mano = await tomarTarjeta(ctx, tarjeta, sucursalDe(ctx.ambito));
    const { hecho, suya } = await sacarPremio(ctx, mano, pide);
    const { movimiento, cuanto, saldo } = hecho;
    ctx.auditar({ entidadId: tarjeta, payload: { movimiento, cuanto, saldo, ...(suya && { enLaSuya: true }) } });
    return hecho;
  },
});

import { randomUUID } from 'node:crypto';

import type { CartaDelComensal, MesaDelComensal, RespuestaDelPortal } from '@morphiqpos/contracts';
import { obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';

import { COOKIE_LUGAR } from '../http/cookies.ts';
import { crearPuerta, type RespuestaHttp } from '../http/puerta.ts';
import { CLAVE_PORTAL } from '../portal/ajustes-guardados.ts';
import { topesDeLosGestos } from '../portal/limites.ts';
import { huellaDeLaLlave } from '../portal/llave.ts';
import { mandarLoQuePidieron } from '../portal/mandar.ts';
import { RUTAS } from '../rutas.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { entornoDe, navegadorEn } from './navegador.ts';
import { servicioDePrueba, type Servicio } from './servicio.ts';

/** Teléfonos de clientes contra la puerta de verdad: no saben nada que no les llegue por ella. */

/** `sumar` y lo demás, sin su clave de intento. */
export type GestoDePrueba = { readonly que: string; readonly [mas: string]: unknown };

export interface Comensal {
  readonly frasco: Map<string, string>;
  /** Lee el código de una mesa, o el que se le dé. */
  lee(mesa: number | string): Promise<RespuestaDelPortal>;
  mira(): Promise<MesaDelComensal>;
  carta(): Promise<CartaDelComensal>;
  /** Lo hace, y truena si no se pudo. Contesta la mesa como quedó. */
  hace(gesto: GestoDePrueba, intento?: string): Promise<MesaDelComensal>;
  /** Lo intenta: por qué no se pudo, o nulo. */
  intenta(gesto: GestoDePrueba, intento?: string): Promise<RespuestaDelPortal['no']>;
  pedir(accion: string, entrada?: unknown): Promise<RespuestaHttp>;
  /** Como si llevara un minuto sin tocar nada: puede seguir. */
  descansa(): Promise<void>;
}

export interface PortalDePrueba extends Servicio {
  codigo(mesa: number): string;
  telefono(direccion?: string): Comensal;
  /** Uno que ya leyó el código de esa mesa. */
  sentado(mesa: number): Promise<Comensal>;
  /** La mesera manda a la cocina lo que esa mesa tenga esperando. */
  mandar(mesa: number): Promise<void>;
  /** Uno que ya pidió algo y ya salió: un agua. */
  confirmado(mesa: number): Promise<Comensal>;
  /** Lo que el negocio prendió o apagó. */
  ajustar(portal: Readonly<Record<string, unknown>>, mas?: object): Promise<void>;
  /** Como si todo lo de esa mesa hubiera pasado hace tantos minutos. */
  pasan(minutos: number): Promise<void>;
}

export const datosDe = <T>({ cuerpo }: RespuestaHttp): T => {
  if (cuerpo.ok) return cuerpo.datos as T;
  throw new Error(JSON.stringify(cuerpo.error));
};

export async function portalDePrueba(): Promise<PortalDePrueba> {
  const s = await servicioDePrueba();
  const { organizacionId, slug } = s.negocio;
  const db = obtenerDb();
  const puerta = crearPuerta(RUTAS, () => entornoDe(slug));

  const codigos = new Map<number, string>();
  for (const numero of [1, 2, 3, 4, 5]) {
    const llave = randomUUID().replaceAll('-', '').slice(0, 14);
    codigos.set(numero, llave);
    await db.updateTable('mesas').set({ qr_token: llave }).where('id', '=', s.mesa(numero)).execute();
  }
  const codigo = (mesa: number) => codigos.get(mesa) ?? '';

  const ajustar: PortalDePrueba['ajustar'] = async (portal, mas = {}) => {
    const valores = JSON.stringify({ ...mas, [CLAVE_PORTAL]: { encendido: true, ...portal } });
    await sql`
      insert into configuracion (organizacion_id, valores) values (${organizacionId}, ${valores}::jsonb)
      on conflict (organizacion_id) do update set valores = configuracion.valores || excluded.valores
    `.execute(db);
  };
  await ajustar({});

  const telefono = (direccion = `10.0.${String(Math.floor(Math.random() * 250))}.7`): Comensal => {
    const { frasco, pedir } = navegadorEn(puerta, direccion);
    const responde = async (gesto: GestoDePrueba, intento: string = randomUUID()) =>
      datosDe<RespuestaDelPortal>(await pedir('gesto-del-comensal', { intento, ...gesto }));
    return {
      frasco,
      pedir: (accion, entrada = {}) => pedir(accion, entrada),
      lee: async (mesa) =>
        datosDe(await pedir('sentarse', { llave: typeof mesa === 'number' ? codigo(mesa) : mesa })),
      mira: async () => datosDe(await pedir('mesa-del-comensal')),
      carta: async () => datosDe(await pedir('carta-del-comensal')),
      hace: async (gesto, intento) => {
        const { no, mesa } = await responde(gesto, intento);
        if (no !== null) throw new Error(`${gesto.que}: ${no}`);
        return mesa;
      },
      intenta: async (gesto, intento) => (await responde(gesto, intento)).no,
      descansa: async () => {
        const donde = { organizacionId, red: '', pimienta: entornoDe(slug).pimienta };
        const [suyo] = topesDeLosGestos(donde, huellaDeLaLlave(frasco.get(COOKIE_LUGAR) ?? ''), '');
        await db.deleteFrom('limite_tasa').where('clave', '=', suyo?.clave ?? '').execute();
      },
    };
  };

  const sentado: PortalDePrueba['sentado'] = async (mesa) => {
    const suyo = telefono();
    const { no, mesa: vista } = await suyo.lee(mesa);
    if (vista.yo === null) throw new Error(`No se sentó: ${no ?? vista.parada ?? 'nada'}.`);
    return suyo;
  };
  const mandar: PortalDePrueba['mandar'] = async (numero) => {
    const mesera = s.como('Mesera');
    const mesa = (await mesera.hace(verSalon, {})).mesas.find((una) => una.numero === numero);
    const renglones = (mesa?.llamada?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad }));
    await mesera.hace(mandarLoQuePidieron, { mesaId: s.mesa(numero), renglones });
  };

  return {
    ...s,
    codigo,
    telefono,
    ajustar,
    sentado,
    mandar,
    confirmado: async (mesa) => {
      const suyo = await sentado(mesa);
      await suyo.hace({ que: 'sumar', platillo: s.platillo('Agua'), cantidad: 1 });
      const { rondas } = await suyo.hace({ que: 'pedir' });
      if (rondas.at(-1)?.fase === 'enviando') await mandar(mesa);
      return suyo;
    },
    pasan: async (minutos) => {
      const antes = sql.raw(`make_interval(mins => ${String(minutos)})`);
      await sql`update portal_lugares set toco_en = toco_en - ${antes}, created_at = created_at - ${antes}
                 where organizacion_id = ${organizacionId}`.execute(db);
      await sql`update portal_rondas set pidio_en = pidio_en - ${antes}
                 where organizacion_id = ${organizacionId}`.execute(db);
    },
  };
}

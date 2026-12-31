import { randomUUID } from 'node:crypto';

import type { Ambito, Resultado, Rol } from '@morphiqpos/contracts';
import { conTransaccion, obtenerDb, type Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import { crearComando } from '../comando.ts';
import type { DefinicionComando } from '../definicion.ts';
import { comando, repositorio } from '../produccion.ts';
import { CARTA_DE_PRUEBA } from './carta.ts';
import { negocioDePrueba, type NegocioDePrueba } from './negocio.ts';

/** Un restaurante listo para dar servicio, y cada quien con su sesión: `s.como('Mesera').hace(…)`. */

const EQUIPO = {
  Dueña: 'dueno',
  Gerente: 'gerente',
  Cajero: 'cajero',
  Mesera: 'mesero',
  'Otro mesero': 'mesero',
  Cocinero: 'cocina',
  Almacenista: 'almacen',
} as const satisfies Readonly<Record<string, Rol>>;

export type Quien = keyof typeof EQUIPO;

export interface OtrasSenas {
  /** Quién puso su PIN de gerencia. */
  readonly autoriza?: Quien;
  readonly clave?: string;
  /** Nulo: uno que todavía no es de ninguna sucursal. «Allá» está en la otra. */
  readonly aparato?: 'caja' | 'piso' | 'barra' | 'alla' | null;
  /** Otra hora que la de verdad. */
  readonly ahora?: Date;
  /** Corre cuando la acción ya hizo todo y sólo le falta guardarse. */
  readonly antesDeGuardar?: (tx: Transaccion) => Promise<void>;
}

type Accion<E extends ZodType, S> = DefinicionComando<Transaccion, E, S>;

export interface Sesion {
  /** Lo hace y devuelve sus datos. Si no sale, la prueba truena con su error. */
  hace<E extends ZodType, S>(accion: Accion<E, S>, entrada: E['_input']): Promise<S>;
  /** Lo intenta y devuelve lo que contestó. */
  intenta<E extends ZodType, S>(accion: Accion<E, S>, entrada: unknown): Promise<Resultado<S>>;
}

export interface Servicio {
  readonly negocio: NegocioDePrueba;
  readonly aparatos: { readonly caja: string; readonly piso: string; readonly barra: string; readonly alla: string };
  /** Una mesa de otra sucursal del mismo negocio. */
  readonly ajena: { readonly sucursalId: string; readonly mesaId: string };
  mesa(numero: number): string;
  platillo(nombre: string): string;
  /** «Término · Medio». */
  opcion(nombre: string): string;
  empleo(quien: Quien): string;
  como(quien: Quien, senas?: OtrasSenas): Sesion;
}

const exigir = <T>(valor: T | undefined, que: string): T => {
  if (valor === undefined) throw new Error(`El negocio de prueba no tiene ${que}.`);
  return valor;
};

export async function servicioDePrueba(): Promise<Servicio> {
  const mesa = (numero: number) =>
    ({ numero, capacidad: 4, forma: 'redonda', tamano: 'mediana', x: numero * 10, y: 20 }) as const;
  const negocio = await negocioDePrueba({
    zonas: [{ nombre: 'Salón', mesas: [1, 2, 3, 4, 5].map(mesa) }],
    equipo: Object.entries(EQUIPO).map(([nombre, rol]) => ({ nombre, rol })),
    carta: CARTA_DE_PRUEBA,
  });
  const { organizacionId, sucursalId, carta } = negocio;

  const aparato = async (nombre: string, donde = sucursalId) => {
    const { id } = await obtenerDb()
      .insertInto('terminales')
      .values({
        organizacion_id: organizacionId,
        sucursal_id: donde,
        nombre,
        enrolada_en: new Date(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  };
  const otra = await obtenerDb()
    .insertInto('sucursales')
    .values({ organizacion_id: organizacionId, nombre: 'Otra' })
    .returning('id')
    .executeTakeFirstOrThrow();
  const aparatos = {
    caja: await aparato('Mostrador'),
    piso: await aparato('Piso'),
    barra: await aparato('Barra'),
    alla: await aparato('Allá', otra.id),
  };
  const suya = await obtenerDb()
    .insertInto('mesas')
    .values({ organizacion_id: organizacionId, sucursal_id: otra.id, numero: 90 })
    .returning('id')
    .executeTakeFirstOrThrow();

  const persona = (quien: Quien) =>
    exigir(
      negocio.equipo.find((una) => una.nombre === quien),
      quien,
    );

  const como = (quien: Quien, senas: OtrasSenas = {}): Sesion => {
    const { identidadId, empleoId, rol } = persona(quien);
    const donde = senas.aparato === undefined ? 'piso' : senas.aparato;
    const ambito: Ambito = {
      organizacionId,
      sucursalId: donde === 'alla' ? otra.id : donde === null && rol === 'dueno' ? null : sucursalId,
      terminalId: donde === null ? null : aparatos[donde],
      identidadId,
      empleoId,
      rol,
    };
    const autoriza = senas.autoriza === undefined ? null : persona(senas.autoriza);
    const { ahora, antesDeGuardar } = senas;
    const correr =
      ahora === undefined && antesDeGuardar === undefined
        ? comando
        : crearComando<Transaccion>({
            repositorio,
            conTransaccion: (hacer) =>
              conTransaccion(async (tx) => {
                const hecho = await hacer(tx);
                await antesDeGuardar?.(tx);
                return hecho;
              }),
            ahora: () => ahora ?? new Date(),
          });
    const intenta = <E extends ZodType, S>(accion: Accion<E, S>, entrada: unknown) =>
      correr(accion, {
        entrada,
        ambito,
        autoriza,
        pimienta: 'p'.repeat(32),
        idempotencyKey: senas.clave ?? randomUUID(),
      });
    return {
      intenta,
      hace: async (accion, entrada) => {
        const resultado = await intenta(accion, entrada);
        if (resultado.ok) return resultado.datos;
        throw new Error(`${accion.nombre}: ${JSON.stringify(resultado.error)}`);
      },
    };
  };

  return {
    negocio,
    aparatos,
    ajena: { sucursalId: otra.id, mesaId: suya.id },
    mesa: (numero) => exigir(negocio.mesas.get(numero), `la mesa ${String(numero)}`),
    platillo: (nombre) => exigir(carta.platillos.get(nombre), nombre),
    opcion: (nombre) => exigir(carta.opciones.get(nombre)?.opcionId, nombre),
    empleo: (quien) => persona(quien).empleoId,
    como,
  };
}

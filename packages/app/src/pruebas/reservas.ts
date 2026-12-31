import { randomUUID } from 'node:crypto';

import type { AjustesDeReservas, MiReserva } from '@morphiqpos/contracts';
import { obtenerDb } from '@morphiqpos/data';
import { RESERVAS_DE_FABRICA } from '@morphiqpos/domain/reservas';
import { sql } from 'kysely';

import { configurarCon } from '../reservas/configurar.ts';
import type { Cobrador } from '../publico/cobrador.ts';
import type { Proveedores } from '../publico/proveedores.ts';
import { ORIGEN, paginasDe, type Celular } from './publico.ts';
import type { OtrasSenas, Quien, Servicio } from './servicio.ts';

/** Un restaurante con su página de reservas abierta. Es jueves 4 de marzo de 2027, a mediodía. */

export const HOY = '2027-03-04';
export const MEDIODIA = new Date('2027-03-04T18:00:00Z');
const MINUTO = 60_000;
export const alas = (horas: number, minutos = 0): number => horas * 60 + minutos;

/** Como si ya hubiera con quién mandar los mensajes. */
export const { guardarAjustes, publicar } = configurarCon({ mandar: async () => undefined, esPersona: async () => true, cobrar: null }, ORIGEN);

export async function conReservas(
  s: Servicio,
  cambios: Partial<AjustesDeReservas> = {},
  cobrar: Cobrador | null = null,
  /** Otros: por ejemplo, sin con quién mandar mensajes. */
  proveedores: Partial<Proveedores> = {},
) {
  let ahora = MEDIODIA;
  const como = (quien: Quien, senas: OtrasSenas = {}) => s.como(quien, { ahora, ...senas });
  const paginas = await paginasDe(s, { reloj: () => ahora, proveedores: { cobrar, ...proveedores } });
  const suyos = configurarCon({ mandar: async () => undefined, esPersona: async () => true, cobrar }, ORIGEN);
  const configurar = async (otros: Partial<AjustesDeReservas>) => {
    const { rows } = await sql<{ version: number }>`
      select version from reservas_ajustes where sucursal_id = ${s.negocio.sucursalId}`.execute(obtenerDb());
    const ajustes = { ...RESERVAS_DE_FABRICA, ...otros };
    return como('Dueña').hace(suyos.guardarAjustes, { ajustes, version: rows[0]?.version ?? 0 });
  };
  await configurar(cambios);
  await como('Dueña').hace(suyos.publicar, { si: true });

  const cita = (mas: object = {}) => ({
    intento: randomUUID(), personas: 2, dia: HOY, min: alas(20), lugar: null, respuestas: {}, nombre: 'Ana Pérez', aviso: '2026-12', ...mas,
  });
  /** Un celular con su teléfono comprobado y su mesa apartada. */
  const apartada = async (telefono: string, mas: object = {}): Promise<{ readonly celular: Celular; readonly mia: MiReserva }> => {
    const celular = await paginas.comprobado(telefono);
    const { cuerpo } = await celular.pedir('rl-apartar', cita(mas));
    if (!cuerpo.ok) throw new Error(`No se apartó: ${JSON.stringify(cuerpo)}`);
    return { celular, mia: (cuerpo as unknown as { mia: MiReserva }).mia };
  };
  /** La fila tal como quedó. */
  const guardada = async (folio: string) => {
    const { rows } = await sql<Fila>`
      select r.id, r.estado, r.mesa_id as "mesaId", r.nombre, r.telefono, r.respuestas, r.persona_id as "personaId", r.cuenta_id as "cuentaId",
             (select count(*)::int from reservas_ocupa o where o.reserva_id = r.id) as cuartos, p.visitas, p.faltas
        from reservas_linea r join reservas_personas p on p.id = r.persona_id
       where r.organizacion_id = ${s.negocio.organizacionId} and r.folio = ${folio}`.execute(obtenerDb());
    const [fila] = rows;
    if (fila === undefined) throw new Error(`No hay reserva ${folio}.`);
    return fila;
  };
  return {
    ...paginas, como, configurar, cita, apartada, guardada,
    pasan: (minutos: number) => {
      ahora = new Date(ahora.getTime() + minutos * MINUTO);
    },
    ahora: () => ahora,
  };
}
export type ConReservas = Awaited<ReturnType<typeof conReservas>>;

interface Fila {
  readonly id: string;
  readonly estado: string;
  readonly mesaId: string | null;
  readonly nombre: string | null;
  readonly telefono: string | null;
  readonly respuestas: Readonly<Record<string, string>>;
  readonly personaId: string;
  readonly cuentaId: string | null;
  readonly cuartos: number;
  readonly visitas: number;
  readonly faltas: number;
}

export const miaDe = ({ cuerpo }: { readonly cuerpo: object }): MiReserva => (cuerpo as { mia: MiReserva }).mia;
export const no = (porque: string, mas: object = {}) => ({ cuerpo: { ok: false, porque, ...mas } });

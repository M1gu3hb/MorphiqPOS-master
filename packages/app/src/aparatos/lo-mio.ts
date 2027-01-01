import { CODIGOS_ERROR, ErrorDominio, ROLES, type MiAparato, type TipoDeAparato } from '@morphiqpos/contracts';
import { repoAjustes, repoAparatos } from '@morphiqpos/data';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { apartar, pedirNombre } from './cambiar.ts';
import { leerConectado, loMioEntrada } from './entradas.ts';
import { comoMio } from './ver.ts';

const TIPO: Readonly<Record<TipoDeAparato, string>> = {
  telefono: 'Teléfono',
  tableta: 'Tableta',
  terminal: 'Terminal',
  computadora: 'Computadora',
};
/** Como se le puso al darse de alta, antes de saber qué es. */
const SIN_NOMBRE_PROPIO = /^Aparato \d+$/;
const PRUEBA_HASTA = 20;

/** «Tableta de Ana», o «Tableta 2 de Ana» si ya hay una. Sólo la primera vez: el nombre que alguien le puso no se toca. */
async function suNombre(ctx: Contexto, antes: repoAparatos.AparatoApartado, tipo: TipoDeAparato): Promise<string> {
  const { tx, ambito } = ctx;
  if (antes.tipo !== null || !SIN_NOMBRE_PROPIO.test(antes.nombre)) return antes.nombre;
  const persona = await repoAjustes.nombreDeEmpleo(tx, ambito.organizacionId, ambito.empleoId);
  const pila = persona?.trim().split(/\s+/)[0]?.slice(0, 20);
  if (pila === undefined || pila === '') return antes.nombre;
  await repoAparatos.formarParaNombre(tx, sucursalDe(ambito));
  for (let n = 1; n <= PRUEBA_HASTA; n += 1) {
    const nombre = `${TIPO[tipo]}${n === 1 ? '' : ` ${String(n)}`} de ${pila}`;
    if (await pedirNombre(ctx, nombre, antes.id)) return nombre;
  }
  return antes.nombre;
}

/** El aparato dice qué es, qué tiene conectado y qué le falta mandar. Sólo habla de sí mismo. */
export const contarLoMio = definirComando({
  nombre: 'aparato.contar',
  entidad: 'terminal',
  escribe: true,
  roles: ROLES,
  entrada: loMioEntrada,
  ejecutar: async (ctx: Contexto, { tipo, sistema, conectado, sinMandar }): Promise<MiAparato> => {
    const { tx, ambito, ahora } = ctx;
    if (ambito.terminalId === null) {
      throw new ErrorDominio(CODIGOS_ERROR.TERMINAL_NO_ENCONTRADA, 'Este aparato todavía no es de ninguna sucursal.');
    }
    const antes = await apartar(ctx, ambito.terminalId);
    const nombre = await suNombre(ctx, antes, tipo);
    const mio = await repoAparatos.leerMiAparato(tx, antes.id);
    if (mio === null) throw new Error('El aparato que se acaba de apartar no está.');
    // Contestó si esta prueba es de lo que se le pidió y es otra que la que ya había contado: su reloj puede ir mal.
    const contesto =
      conectado.prueba !== null &&
      conectado.prueba.que === mio.pruebaDe &&
      conectado.prueba.cuando !== leerConectado(antes.conectado)?.prueba?.cuando;
    const cuenta = { tipo, sistema, conectado: JSON.stringify(conectado), sinMandar, nombre };
    await repoAparatos.anotarLoSuyo(tx, antes.id, cuenta, contesto);
    ctx.auditar({ entidadId: antes.id, payload: { tipo, sistema, sinMandar, nombre } });
    return comoMio(contesto ? { nombre, pruebaDe: null, pruebaPedidaEn: null } : { ...mio, nombre }, ahora);
  },
});

import type { Ambito, ClienteEnLista, ClientesEnPantalla, FichaDeCliente } from '@morphiqpos/contracts';
import { repoClientes, repoLimite } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { limpiarTelefono } from '@morphiqpos/domain/publico';
import { folioVisible, loQueLleva } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { fallo } from '../errores.ts';
import { Rechazo } from '../fallos.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { huella } from '../saneado.ts';
import { fronteraDelAmbito } from '../sucursal/frontera.ts';
import { clienteNoEncontrado } from './datos.ts';

/** La lista de clientes, encontrar a cualquiera, y la ficha de uno. */

const POR_PAGINA = 30;
const MEJORES = 4;
const EN_LA_FICHA = { platillos: 5, visitas: 10 } as const;

/** Dónde se quedó la página: su momento y su cliente. La pantalla lo regresa tal cual. */
const DESPUES_DE = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)_([0-9a-f-]{36})$/;
const despuesDe = z.string().transform((texto, ctx) => {
  const [, lugar, cliente] = DESPUES_DE.exec(texto) ?? [];
  if (lugar !== undefined && !Number.isNaN(Date.parse(lugar)) && id.safeParse(cliente).success) {
    return { lugar, id: String(cliente) };
  }
  ctx.addIssue({ code: 'custom', message: 'No se entiende desde dónde seguir.' });
  return z.NEVER;
});

/**
 * Lo que se escribió es un teléfono si no lleva letras. Gerencia lo encuentra por cualquier pedazo; los demás, por las
 * diez cifras o por las últimas cuatro, que son las que ven.
 */
export function entenderCliente(texto: string, deGerencia: boolean): repoClientes.BuscaCliente | 'faltanCifras' {
  const escrito = texto.trim().replace(/\s+/g, ' ');
  if (escrito === '') return null;
  const cifras = limpiarTelefono(escrito);
  if (cifras === '' || /\p{L}/u.test(escrito)) return { nombre: escrito };
  if (cifras.length === 10) return { telefono: cifras };
  if (deGerencia) return { contiene: cifras };
  return cifras.length === 4 ? { termina: cifras } : 'faltanCifras';
}

/** Teléfonos completos que puede buscar en un día, sin que sean de nadie, quien sólo ve las últimas cuatro cifras. */
export const TELEFONOS_SIN_NADIE = { intentos: 60, ventanaSegundos: 24 * 60 * 60 } as const;

/** Cuenta uno, y devuelve con qué clave: si sí era de alguien, se regresa. */
async function contarTelefono({ tx, ambito: { organizacionId, empleoId } }: Contexto): Promise<string> {
  const clave = huella({ tope: 'cliente.telefono', organizacionId, empleoId });
  const rebasado = await repoLimite.contarIntentoEn(tx, [{ ...TELEFONOS_SIN_NADIE, clave }]);
  if (rebasado === null) return clave;
  throw new Rechazo('DEMASIADOS_INTENTOS', null, {
    ...fallo('DEMASIADOS_INTENTOS'),
    mensaje: 'Van muchos teléfonos que no están. Búscalo por su nombre o por los últimos cuatro números.',
    datos: { esperaSegundos: rebasado.esperaSegundos },
  });
}

/** Lo que dejaron en todas las sucursales es de la dirección; los demás ven lo de la suya. */
const dondeMira = (ambito: Ambito): repoClientes.DondeMira => {
  const aqui = sucursalDe(ambito);
  return { organizacionId: ambito.organizacionId, sucursalId: fronteraDelAmbito(ambito, false) === null ? null : aqui, aqui };
};

function comoSeVe(leido: repoClientes.ClienteLeido, deGerencia: boolean): ClienteEnLista {
  const { id: suId, nombre, telefono, nota, visitas, gastado, ultima, platillos, mesa } = leido;
  return {
    id: suId,
    nombre,
    telefono: deGerencia ? telefono : null,
    termina: telefono === null ? null : telefono.slice(-4),
    nota,
    visitas,
    gastadoCentavos: aNumero(gastado),
    ultima: ultima === null ? null : ultima.toISOString(),
    ultimoPedido: loQueLleva(platillos),
    mesa,
  };
}

export const verClientes = definirComando({
  nombre: 'cliente.lista',
  entidad: 'cliente',
  escribe: false,
  roles: DEL_PISO,
  tope: { intentos: 90, ventanaSegundos: 60 },
  entrada: z.object({
    busca: z.string().max(80).optional(),
    /** Sólo ése: el de una cuenta. */
    cliente: id.optional(),
    despuesDe: despuesDe.optional(),
  }),
  ejecutar: async (ctx: Contexto, pedido): Promise<ClientesEnPantalla> => {
    const { tx, ambito } = ctx;
    const deGerencia = esDeGerencia(ambito.rol);
    const donde = dondeMira(ambito);
    const busca = pedido.cliente === undefined ? entenderCliente(pedido.busca ?? '', deGerencia) : { id: pedido.cliente };
    if (busca === 'faltanCifras') return { clientes: [], siguiente: null, faltanCifras: true, suman: null };
    const contado = !deGerencia && busca !== null && 'telefono' in busca ? await contarTelefono(ctx) : null;
    const leidos = await repoClientes.leerClientes(tx, donde, {
      busca,
      despuesDe: pedido.despuesDe ?? null,
      cuantos: POR_PAGINA + 1,
    });
    if (contado !== null && leidos.length > 0) await repoLimite.devolverIntento(tx, [contado]);
    const pagina = leidos.slice(0, POR_PAGINA);
    const ultimo = leidos.length > POR_PAGINA ? pagina.at(-1) : undefined;
    const suman =
      deGerencia && busca === null && pedido.despuesDe === undefined ? await repoClientes.sumarClientes(tx, donde, MEJORES) : null;
    return {
      clientes: pagina.map((uno) => comoSeVe(uno, deGerencia)),
      siguiente: ultimo === undefined ? null : `${ultimo.lugar}_${ultimo.id}`,
      faltanCifras: false,
      suman: suman && {
        ...suman,
        gastadoCentavos: aNumero(suman.gastadoCentavos),
        mejores: suman.mejores.map((uno) => comoSeVe(uno, deGerencia)),
      },
    };
  },
});

export const verCliente = definirComando({
  nombre: 'cliente.ver',
  entidad: 'cliente',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({ cliente: id }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { cliente }): Promise<FichaDeCliente> => {
    const { prefijo } = await leerAjustes(tx, ambito.organizacionId, ahora);
    const ficha = await repoClientes.leerFicha(tx, dondeMira(ambito), cliente, EN_LA_FICHA);
    if (ficha === null) throw clienteNoEncontrado();
    return {
      ...comoSeVe(ficha, true),
      alta: ficha.alta.toISOString(),
      pide: ficha.pide.map(({ nombre, piezas }) => ({ nombre, piezas: Number(piezas) })),
      ultimasVisitas: ficha.ultimasVisitas.map(({ cuentaId, cuando, serie, folio, gastado, platillos }) => ({
        cuentaId,
        cuando: new Date(cuando).toISOString(),
        folio: folioVisible(serie, folio, prefijo),
        gastadoCentavos: gastado,
        dice: loQueLleva(platillos),
      })),
      mismoTelefono: ficha.mismoTelefono,
    };
  },
});

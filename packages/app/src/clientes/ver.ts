import type { Ambito, ClienteEnLista, ClientesEnPantalla, FichaDeCliente } from '@morphiqpos/contracts';
import { repoClientes } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { limpiarTelefono } from '@morphiqpos/domain/publico';
import { folioVisible, loQueLleva } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id, textoEntrada } from '../entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { fronteraDelAmbito } from '../sucursal/frontera.ts';
import { clienteNoEncontrado } from './datos.ts';
import { buscarTelefono } from './telefonos-de-nadie.ts';

/** La lista de clientes, encontrar a cualquiera, y la ficha de uno. */

const POR_PAGINA = 30;
const MEJORES = 4;
const EN_LA_FICHA = { platillos: 5, visitas: 10 } as const;

/** Dónde se quedó la página: su momento y su cliente. La pantalla lo regresa tal cual. */
const DESPUES_DE = /^((?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)_([0-9a-f-]{36})$/;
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
    gastadoCentavos: deGerencia ? aNumero(gastado) : null,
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
    busca: textoEntrada(80).optional(),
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
    const leer = () =>
      repoClientes.leerClientes(tx, donde, { busca, despuesDe: pedido.despuesDe ?? null, cuantos: POR_PAGINA + 1 });
    const leidos = await (busca !== null && 'telefono' in busca ? buscarTelefono(ctx, leer) : leer());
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

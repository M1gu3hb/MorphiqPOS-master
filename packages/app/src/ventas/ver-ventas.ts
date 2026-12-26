import { createHash } from 'node:crypto';

import type {
  AlcanceDeVentas,
  EstadoDeVenta,
  VentaEnLista,
  VentasEnPantalla,
  VentasIgual,
} from '@morphiqpos/contracts';
import { repoListaDeVentas } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { diaAnterior } from '@morphiqpos/domain/tiempo';
import { entenderBusqueda, folioVisible, loQueLleva, type Pedazo } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { faltaContarACiegas } from '../caja/corte.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';

/** Las ventas de esta sucursal: la lista del día, y encontrar cualquiera por lo que se recuerde de ella. */

const POR_PAGINA = 40;
const ESTADOS = ['abierta', 'cobrada', 'parte', 'devuelta', 'cancelada'] as const satisfies EstadoDeVenta[];

/** Dónde se quedó la página: su grupo, su momento y su cuenta. La pantalla lo regresa tal cual. */
const DESPUES_DE = /^(\d{1,2})_(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z)_([0-9a-f-]{36})$/;
const despuesDe = z.string().transform((texto, ctx) => {
  const [, grupo, cuando, cuentaId] = DESPUES_DE.exec(texto) ?? [];
  if (cuando !== undefined && !Number.isNaN(Date.parse(cuando)) && id.safeParse(cuentaId).success) {
    return { grupo: Number(grupo), cuando, cuentaId: String(cuentaId) };
  }
  ctx.addIssue({ code: 'custom', message: 'No se entiende desde dónde seguir.' });
  return z.NEVER;
});

/** A la caja sólo le toca lo de hoy: de otro día no se le busca nada. */
const NINGUNA: repoListaDeVentas.VentasLeidas = {
  ventas: [],
  suma: {
    cobradoCentavos: 0,
    propinaCentavos: 0,
    devueltoCentavos: 0,
    propinaDevueltaCentavos: 0,
    porCobrarCentavos: 0,
    porEstado: {},
    regresadoEseDia: null,
  },
};

export const alcanceDe = (rol: string): AlcanceDeVentas =>
  esDeGerencia(rol) ? 'todas' : rol === 'cajero' ? 'hoy' : 'suyas';

export function comoSeVe({ prefijo }: Ajustes, venta: repoListaDeVentas.VentaLeida): VentaEnLista {
  const { serie, folio, platillos, grupo: _grupo, cuando, ...vista } = venta;
  return {
    ...vista,
    cuando: new Date(cuando).toISOString(),
    folio: folioVisible(serie, folio, prefijo),
    dice: loQueLleva(platillos),
  };
}

/** Lo que no se le dice a quien le falta contar a ciegas su caja: cuánto se cobró, y qué fue en efectivo. */
const SIN_DECIR = { propinaCentavos: null, devueltoCentavos: null, propinaDevueltaCentavos: null };
const VENTA_SIN_DECIR = { ...SIN_DECIR, totalCentavos: null, metodos: [] };
const SUMA_SIN_DECIR = { ...SIN_DECIR, cobradoCentavos: null, regresadoEseDia: null };
/** Ni se encuentra por lo que fue: probando montos se sabría. */
const sinMonto = (uno: Pedazo): Pedazo => (uno.que === 'numero' ? { ...uno, monto: null } : uno);

export const verVentas = definirComando({
  nombre: 'ventas.ver',
  entidad: 'orden',
  escribe: false,
  roles: DEL_PISO,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({
    busca: z.string().max(80).optional(),
    dia: z.iso.date().optional(),
    estado: z.enum(ESTADOS).optional(),
    cajaId: id.optional(),
    despuesDe: despuesDe.optional(),
    huella: z.string().max(64).optional(),
  }),
  ejecutar: async (ctx: Contexto, pedido): Promise<VentasEnPantalla | VentasIgual> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const { hoy, zona, horaCambio } = ajustes;
    const alcance = alcanceDe(rol);
    const aCiegas = await faltaContarACiegas(ctx, ajustes);
    const pedida = entenderBusqueda(pedido.busca ?? '');
    const busca = aCiegas ? { ...pedida, pedazos: pedida.pedazos.map(sinMonto) } : pedida;
    const escrito = busca.dia === null ? undefined : busca.dia === 'hoy' ? hoy : diaAnterior(hoy);
    const buscaAlgo = busca.lugar !== null || busca.pedazos.length > 0;
    const pide = escrito ?? pedido.dia ?? null;
    const dia = pide ?? (alcance === 'hoy' || (!buscaAlgo && pedido.cajaId === undefined) ? hoy : null);
    const leer = alcance === 'hoy' && dia !== hoy ? async () => NINGUNA : repoListaDeVentas.leerVentas;
    const { ventas, suma } = await leer(tx, {
      organizacionId,
      sucursalId: sucursalDe(ambito),
      deEmpleadoId: alcance === 'suyas' ? empleoId : null,
      dia: dia === null ? null : { fecha: dia, esHoy: dia === hoy },
      zona,
      horaCambio,
      estado: pedido.estado ?? null,
      cajaId: pedido.cajaId ?? null,
      busca,
      despuesDe: pedido.despuesDe ?? null,
      cuantas: POR_PAGINA,
    });
    const pagina = ventas.slice(0, POR_PAGINA);
    const ultima = ventas.length > POR_PAGINA ? pagina.at(-1) : undefined;
    const porEstado = { abierta: 0, cobrada: 0, parte: 0, devuelta: 0, cancelada: 0, ...suma.porEstado };
    const leido = {
      alcance,
      dia,
      ventas: pagina.map((venta) => ({ ...comoSeVe(ajustes, venta), ...(aCiegas && VENTA_SIN_DECIR) })),
      siguiente: ultima === undefined ? null : `${String(ultima.grupo)}_${ultima.cuando}_${ultima.cuentaId}`,
      suman: {
        ...suma,
        ...(aCiegas && SUMA_SIN_DECIR),
        cuantas:
          pedido.estado === undefined
            ? Object.values(porEstado).reduce((todas, unas) => todas + unas, 0)
            : porEstado[pedido.estado],
        porEstado,
      },
    };
    const huella = createHash('sha256').update(JSON.stringify(leido)).digest('hex');
    return huella === pedido.huella ? { igual: true } : { ...leido, huella };
  },
});

import type {
  Ambito,
  ComoVaLaTarjeta,
  RegistroDeTarjetas,
  RenglonDelRegistro,
  TarjetaALaVista,
  TarjetaEncontrada,
} from '@morphiqpos/contracts';
import { repoClientes, repoFidelidad, repoFidelidadEnNumeros, repoPublico } from '@morphiqpos/data';
import { anulados, avanceDe, cuandoVence, foto, historia, type Movimiento, type Programa } from '@morphiqpos/domain/fidelidad';
import { TOPES_CODIGO } from '@morphiqpos/domain/publico';
import { z } from 'zod';

import { buscarTelefono } from '../clientes/telefonos-de-nadie.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id, textoEntrada } from '../entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { fronteraDelAmbito } from '../sucursal/frontera.ts';
import { comoMovimiento, movimientosDe } from './en-la-mano.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

const DIA = 86_400_000;
const SEMANAS = 8;

async function programaEncendido({ tx, ambito }: Contexto): Promise<Programa> {
  const { programa } = await leerPrograma(tx, ambito.organizacionId);
  if (!programa.encendido) throw noSuma('apagado');
  return programa;
}

/**
 * Con las diez cifras del teléfono, con las últimas cuatro o con tres letras del nombre. Con cinco a nueve, nada: probando
 * cifra por cifra se sacaría el teléfono completo. Los que no son de nadie se cuentan junto con los de Clientes.
 */
function loQueBusca(texto: string) {
  const cifras = texto.replace(/\D/g, '');
  if (cifras.length === 10) return { telefono: cifras };
  if (cifras.length === 4) return { termina: cifras };
  if (cifras.length > 0) return null;
  const nombre = texto.trim().replace(/\s+/g, ' ');
  return (nombre.match(/\p{L}/gu) ?? []).length >= 3 ? { nombre } : null;
}

const HALLADAS = 5;

/** También quien está en Clientes con su teléfono y todavía no tiene: es la misma persona, y se le hace al momento. */
export const buscarTarjeta = definirComando({
  nombre: 'fidelidad.buscar',
  entidad: 'tarjeta_de_cliente',
  escribe: false,
  roles: DEL_PISO,
  tope: { intentos: 30, ventanaSegundos: 60 },
  entrada: z.object({ texto: textoEntrada(80) }),
  ejecutar: async (ctx: Contexto, { texto }): Promise<readonly TarjetaEncontrada[]> => {
    const { tx, ambito, ahora } = ctx;
    const programa = await programaEncendido(ctx);
    const busca = loQueBusca(texto);
    if (busca === null) return [];
    const buscar = async (): Promise<readonly TarjetaEncontrada[]> => {
      const tarjetas = await repoFidelidad.buscarTarjetas(tx, ambito.organizacionId, busca, HALLADAS);
      const guardados = await repoFidelidad.leerMovimientos(tx, ambito.organizacionId, tarjetas.map((una) => una.id));
      const faltan = HALLADAS - tarjetas.length;
      const fichas = faltan === 0 ? [] : await repoClientes.sinTarjeta(tx, ambito.organizacionId, busca, faltan);
      return [
        ...tarjetas.map(({ id: suId, nombre, telefono }) => {
          const suyos = guardados.filter((uno) => uno.tarjetaId === suId).map(comoMovimiento);
          const { saldo, ganados } = foto(programa, suyos, ahora.getTime());
          return { id: suId, nombre, termina: telefono.slice(-4), saldo, premios: ganados.length };
        }),
        ...fichas.map((ficha) => ({
          id: ficha.id, nombre: ficha.nombre, termina: ficha.telefono.slice(-4), saldo: 0, premios: 0, sinTarjeta: true as const,
        })),
      ];
    };
    return 'telefono' in busca ? buscarTelefono(ctx, buscar) : buscar();
  },
});

const SE_OFRECE_REGRESAR = 30 * DIA;

/** Los premios que usó hace poco en una cuenta que ya se devolvió. Casi nunca hay: sólo se busca si canjeó algo. */
async function porRegresar(
  { tx, ambito, ahora }: Contexto,
  tarjetaId: string,
  movimientos: readonly Movimiento[],
): Promise<Pick<TarjetaALaVista, 'porRegresar'>> {
  const desde = new Date(ahora.getTime() - SE_OFRECE_REGRESAR);
  const nulos = anulados(movimientos);
  const canjeo = movimientos.some(({ id: uno, que, cuando }) => que === 'canje' && cuando >= desde.getTime() && !nulos.has(uno));
  if (!canjeo) return {};
  const sucursalId = fronteraDelAmbito(ambito, true)?.sucursalId ?? null;
  const premios = await repoFidelidad.premiosPorRegresar(tx, ambito.organizacionId, { tarjetaId, sucursalId, desde });
  return premios.length === 0 ? {} : { porRegresar: premios };
}

export const verTarjeta = definirComando({
  nombre: 'fidelidad.ver',
  entidad: 'tarjeta_de_cliente',
  escribe: false,
  roles: DEL_PISO,
  entrada: z.object({ tarjeta: id }),
  ejecutar: async (ctx: Contexto, { tarjeta }): Promise<TarjetaALaVista> => {
    const { tx, ambito, ahora } = ctx;
    const programa = await programaEncendido(ctx);
    const suya = await repoFidelidad.leerTarjeta(tx, ambito.organizacionId, tarjeta);
    if (suya === null) throw noSuma('sin-tarjeta');
    const movimientos = await movimientosDe(tx, ambito.organizacionId, tarjeta);
    const va = foto(programa, movimientos, ahora.getTime());
    const tieneAlgo = va.saldo > 0 || va.ganados.length > 0;
    return {
      id: suya.id,
      nombre: suya.nombre,
      alta: suya.alta.toISOString(),
      delEquipo: await repoFidelidad.esDelEquipo(tx, ambito.organizacionId, tarjeta, null),
      avance: avanceDe(programa, va),
      vence: tieneAlgo && va.vence !== null ? new Date(va.vence).toISOString() : null,
      historia: historia(movimientos, 40),
      ...(await porRegresar(ctx, tarjeta, movimientos)),
    };
  },
});

/** Dueña y administración ven todas: nulo. Los demás, la suya; quien no tiene ninguna, nada. */
const laQueVe = (ambito: Ambito) => (fronteraDelAmbito(ambito, false) === null ? null : sucursalDe(ambito));

/** Todo lo que pasó, con quién y con el permiso de quién. Un gerente ve lo de su sucursal. */
export const verRegistro = definirComando({
  nombre: 'fidelidad.registro',
  entidad: 'tarjeta_de_cliente',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({ desde: z.string().regex(/^\d{1,18}$/).nullable() }),
  ejecutar: async ({ tx, ambito }: Contexto, { desde }): Promise<RegistroDeTarjetas> => {
    const CUANTOS = 60;
    const guardados = await repoFidelidadEnNumeros.leerRegistro(tx, ambito.organizacionId, {
      sucursalId: laQueVe(ambito),
      antesDe: desde === null ? null : BigInt(desde),
      cuantos: CUANTOS + 1,
    });
    const renglones = guardados.slice(0, CUANTOS);
    return {
      renglones: renglones.map(({ orden: _, ...uno }) => ({
        ...uno,
        // Lo de una parte devuelta se dice igual que lo de una cuenta devuelta: con cuánto.
        que: (uno.que === 'parte' ? 'regresa' : uno.que) as RenglonDelRegistro['que'],
        de: uno.de as RenglonDelRegistro['de'],
        como: uno.como as RenglonDelRegistro['como'],
        cuando: uno.cuando.toISOString(),
        nombre: uno.nombre ?? '',
      })),
      sigue: guardados.length > CUANTOS ? String(renglones.at(-1)?.orden) : null,
    };
  },
});

export const verComoVa = definirComando({
  nombre: 'fidelidad.como_va',
  entidad: 'tarjeta_de_cliente',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<ComoVaLaTarjeta> => {
    const { organizacionId } = ambito;
    const { programa } = await leerPrograma(tx, organizacionId);
    const sucursalId = laQueVe(ambito);
    const enUnMes = (cuando: number) => cuando > ahora.getTime() && cuando - ahora.getTime() < 30 * DIA;
    const cuales = { sucursalId, ahora, desde: new Date(ahora.getTime() - 30 * DIA) };
    const numeros = await repoFidelidadEnNumeros.leerNumeros(tx, organizacionId, cuales);
    const empezadas = await repoFidelidadEnNumeros.conSaldo(tx, organizacionId, programa.como);
    const codigosDeHoy = await repoPublico.codigosDesde(tx, organizacionId, new Date(ahora.getTime() - DIA));
    const { tarjetas, nuevas, volvieron, canjes, regalado, consumido, semanas } = numeros;
    return {
      tarjetas,
      nuevas,
      volvieron,
      canjes,
      semanas: Array.from({ length: SEMANAS }, (_, lugar) => semanas[String(SEMANAS - 1 - lugar)] ?? 0),
      regaladoCentavos: aNumero(regalado),
      consumidoCentavos: aNumero(consumido),
      porVencer: empezadas.filter(({ ultima }) => enUnMes(cuandoVence(programa, ultima.getTime()) ?? 0)).length,
      codigos: {
        hoy: codigosDeHoy,
        alcanza: TOPES_CODIGO.porNegocioDia.sinTicket + TOPES_CODIGO.porNegocioDia.conTicket,
        sonMuchos: codigosDeHoy >= TOPES_CODIGO.avisaDesde,
      },
      revisar: await repoFidelidadEnNumeros.leerPorRevisar(tx, organizacionId, { ...cuales, veces: 5 }),
    };
  },
});

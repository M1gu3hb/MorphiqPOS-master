import { createHash } from 'node:crypto';

import {
  CODIGOS_ERROR,
  esErrorDominio,
  TOPES_DEL_PORTAL,
  type NoDelPortal,
  type RespuestaDelPortal,
} from '@morphiqpos/contracts';
import { repoCobros, repoCuentas, repoPortal, repoRenglones, repoSala } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { llevaSuAlergia, notaConAlergia, valeDesde } from '@morphiqpos/domain/portal';

import type { Ajustes } from '../ajustes.ts';
import { apartarParaPedir } from '../caja/elegir.ts';
import { Cruce } from '../fallos.ts';
import { abrirDesdeElTelefono } from '../mesas/abrir.ts';
import { apartarCuenta, apartarMesas, quien, type CuentaConSusMesas } from '../mesas/apartar.ts';
import { registrar } from '../observabilidad.ts';
import { hoyEnLinea } from '../reservas/estorba.ts';
import { ajustesDelPortal, anotar, correr, NoSePudo, type EnElPortal, type Telefono } from './correr.ts';
import type { Gesto, GestoDe } from './entrada.ts';
import { verMesa } from './mesa.ts';
import { pedir } from './pedir.ts';
import { comoOpciones, cotizar, leerDelMenu } from './precio.ts';

/** La mesa de un comensal, con su visita apartada. */
export interface EnLaMesa {
  readonly ctx: EnElPortal;
  readonly ajustes: Ajustes;
  readonly visita: repoPortal.Visita;
  readonly yo: repoPortal.Lugar;
  readonly lugares: readonly repoPortal.Lugar[];
  /** Apartada, si el gesto la toca. Nula también si la mesa no se ha abierto. */
  readonly cuenta: CuentaConSusMesas | null;
}

type Rastro = Readonly<Record<string, unknown>>;
const TOPE = TOPES_DEL_PORTAL;

/**
 * Un gesto de un teléfono: todo o nada, y contesta la mesa como quedó. Quién lo hizo lo dice su cookie. El repetido con la
 * misma clave no vuelve a contar; el que no se pudo no dejó nada, así que ése sí se puede intentar otra vez.
 */
export async function hacerGesto(
  telefono: Telefono & { readonly huella: string },
  gesto: Gesto,
): Promise<RespuestaDelPortal> {
  let no: NoDelPortal | null = null;
  try {
    await correr(telefono, (ctx) => aplicar(ctx, telefono.huella, gesto));
  } catch (error) {
    no = porQueNo(error, telefono, gesto);
  }
  return { no, mesa: await correr(telefono, (ctx) => verMesa(ctx, telefono.huella)) };
}

function porQueNo(error: unknown, { organizacionId, correlationId }: Telefono, { que }: Gesto): NoDelPortal {
  if (error instanceof NoSePudo) return error.no;
  if (!esErrorDominio(error)) throw error;
  // Se acabó justo mientras lo pedían.
  if (error.codigo === CODIGOS_ERROR.PRODUCTO_AGOTADO) return 'agotado';
  // La caja cerrada, un platillo sin estación: a la mesa no se le explica, pero aquí se tiene que poder saber.
  registrar({
    nivel: 'alerta',
    modulo: 'portal',
    correlationId,
    organizacionId,
    mensaje: `${que} no se pudo: ${error.codigo}.`,
  });
  return 'no-se-puede';
}

async function aplicar(ctx: EnElPortal, huella: string, gesto: Gesto): Promise<void> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const valen = valeDesde(ahora);
  const ajustes = await ajustesDelPortal(ctx);
  if (!ajustes.portal.encendido) throw new NoSePudo('no-se-puede');

  // Para saber qué apartar primero hay que verlo, y verlo no lo aparta: después se vuelve a leer.
  const antes = await repoPortal.lugarDe(tx, organizacionId, huella, valen);
  if (antes === null) return;
  // Si el pedido sale solo, también abre su mesa: lo suyo ya cambió de cuenta.
  const abrio = gesto.que === 'pedir' && (await abrirSiSaleSolo(ctx, ajustes, antes, gesto.intento));
  const visto = abrio ? await repoPortal.lugarDe(tx, organizacionId, huella, valen) : antes;
  if (visto === null) return nadaQueHacer(abrio);
  const cuenta = await apartarLoQueToca(ctx, visto, gesto);
  if (gesto.que === 'pedir') await apartarParaPedir(ctx, ajustes, visto.visita.sucursalId);
  await repoPortal.apartarVisita(tx, visto.visita.id);
  const suyo = await repoPortal.lugarDe(tx, organizacionId, huella, valen);
  // Mientras tanto lo sacaron.
  if (suyo === null) return nadaQueHacer(abrio);
  if (suyo.visita.id !== visto.visita.id || suyo.visita.cuentaId !== visto.visita.cuentaId) {
    throw new Cruce('Alguien más movió esa mesa. Vuelve a intentarlo.');
  }

  const { visita, estadoDeLaCuenta: estado } = suyo;
  const pagada = estado === 'pagada';
  if (visita.cerradaEn !== null || (estado !== null && !pagada && !cuentaPorCobrar(estado))) return nadaQueHacer(abrio);
  if (visita.cuentaId === null) await repoPortal.vencer(tx, visita.id, valen, ahora);
  const lugares = await repoPortal.leerLugares(tx, visita.id);
  const yo = lugares.find(({ id }) => id === suyo.lugarId);
  if (yo === undefined) return nadaQueHacer(abrio);
  if (gesto.que !== 'aqui') {
    const toque = { intento: gesto.intento, huella: huellaDelGesto(gesto) };
    const como = await repoPortal.anotarIntento(tx, yo.id, toque);
    if (como === 'repetido') return nadaQueHacer(abrio);
    if (como === 'otro') throw new NoSePudo('clave-usada');
  }
  if (pagada !== (gesto.que === 'calificar')) throw new NoSePudo(pagada ? 'pagada' : 'no-se-puede');

  // Decir que sigue ahí no guarda nada: no cuenta.
  const gestos = gesto.que === 'aqui' ? yo.gestos : yo.gestos + 1;
  if (gesto.que !== 'aqui' && gestos > TOPE.gestos) throw new NoSePudo('lleno');
  await repoPortal.escribirLugar(tx, yo.id, { toco_en: ahora, gestos });
  const rastro = await hacer({ ctx, ajustes, visita, yo, lugares, cuenta }, gesto);
  if (SIN_RASTRO.includes(gesto.que)) return;
  await anotar(ctx, gesto.que, { ...visita, lugarId: yo.id }, rastro);
}

/** No se pidió nada, así que su mesa tampoco se abre: se deshace y se mira otra vez cómo está. */
function nadaQueHacer(abrio: boolean): void {
  if (abrio) throw new Cruce('Alguien más movió esa mesa. Vuelve a intentarlo.');
}

/** Con «confirma la mesa», nadie tiene que ir a abrirla. Si luego no se pudo pedir, tampoco se abrió: es una sola operación. */
async function abrirSiSaleSolo(
  ctx: EnElPortal,
  { portal }: Ajustes,
  { lugarId, visita }: repoPortal.LugarConSuVisita,
  intento: string,
): Promise<boolean> {
  if (!portal.pide || portal.confirma !== 'mesa' || visita.cuentaId !== null || visita.cerradaEn !== null) return false;
  if (await repoPortal.yaLoHizo(ctx.tx, lugarId, intento)) return false;
  const { mesaId } = visita;
  // El día se aparta antes que las cuentas y las mesas.
  const enLinea = await hoyEnLinea(ctx, mesaId);
  const apartado = await apartarMesas(ctx, [mesaId]);
  const personas = Math.max(1, await repoPortal.cuantosEsperan(ctx.tx, visita.id, valeDesde(ctx.ahora)));
  const cuentaId = await abrirDesdeElTelefono(ctx, apartado, { mesaId, personas, enLinea });
  if (cuentaId === null) return false;
  await anotar(ctx, 'abrir', { ...visita, lugarId, cuentaId }, { personas });
  return true;
}

/** Lo que todavía no le importa a nadie más que a la mesa. Lo que se pide sí deja rastro. */
const SIN_RASTRO: readonly Gesto['que'][] = ['aqui', 'nombre', 'sumar', 'quitar'];

/** Qué se quiso hacer, sin la clave ni los precios que tenía a la vista: esos pueden cambiar entre un intento y otro. */
function huellaDelGesto(gesto: Gesto): string {
  const hace = { ...gesto, intento: null, visto: null };
  return createHash('sha256').update(JSON.stringify(hace)).digest('hex');
}

/** Aparta la cuenta si el gesto la va a cambiar. Va antes que la visita, como en todo lo demás. */
async function apartarLoQueToca(
  ctx: EnElPortal,
  { lugarId, visita, estadoDeLaCuenta }: repoPortal.LugarConSuVisita,
  { que }: Gesto,
): Promise<CuentaConSusMesas | null> {
  if (visita.cuentaId === null || !cuentaPorCobrar(estadoDeLaCuenta ?? '')) return null;
  const laToca =
    que === 'pedir' ||
    que === 'cuenta' ||
    (que === 'alergia' && (await repoPortal.yaPidio(ctx.tx, lugarId)));
  return laToca ? apartarCuenta(ctx, visita.cuentaId) : null;
}

async function hacer(mesa: EnLaMesa, gesto: Gesto): Promise<Rastro> {
  const { ctx, yo } = mesa;
  const { portal } = mesa.ajustes;
  const exigir = (sePuede: boolean) => {
    if (!sePuede) throw new NoSePudo('no-se-puede');
  };
  switch (gesto.que) {
    case 'aqui':
      return {};
    case 'nombre':
      await repoPortal.escribirLugar(ctx.tx, yo.id, { nombre: gesto.nombre });
      return {};
    case 'llamar':
      exigir(portal.llamar);
      return llamar(mesa, gesto.si);
    case 'cuenta':
      exigir(portal.cuenta);
      return pedirLaCuenta(mesa, gesto);
    case 'calificar':
      return calificar(mesa, gesto);
    case 'sumar':
      exigir(portal.pide);
      return sumar(mesa, gesto);
    case 'quitar':
      exigir(portal.pide);
      return quitar(mesa, gesto);
    case 'alergia':
      exigir(portal.pide);
      return decirSuAlergia(mesa, gesto.texto);
    case 'pedir':
      exigir(portal.pide);
      return pedir(mesa, gesto.visto);
  }
}

async function llamar({ ctx, visita }: EnLaMesa, si: boolean): Promise<Rastro> {
  // Ya llamaban: la hora es la de la primera vez.
  if (si !== (visita.llamaEn !== null)) {
    await repoPortal.escribirVisita(ctx.tx, visita.id, { llama_en: si ? ctx.ahora : null });
  }
  return { si };
}

const mismas = (a: object, b: object) => {
  const [una, otra] = [a, b].map((opciones) =>
    JSON.stringify(
      Object.entries(opciones)
        .map(([grupo, ids]) => [grupo, [...(ids as readonly string[])].sort()])
        .sort(([x], [y]) => (String(x) < String(y) ? -1 : 1)),
    ),
  );
  return una === otra;
};

async function sumar(mesa: EnLaMesa, gesto: GestoDe<'sumar'>): Promise<Rastro> {
  const { ctx, visita, yo, lugares } = mesa;
  const { tx, ahora, ambito } = ctx;
  const platillo = (await leerDelMenu(ctx, mesa.ajustes, [gesto.platillo])).get(gesto.platillo);
  if (platillo === undefined) throw new NoSePudo('no-existe');
  if (platillo.agotado) throw new NoSePudo('agotado');
  const hoy = cotizar(platillo, gesto.opciones);
  if (hoy === null) throw new NoSePudo('no-se-puede');

  const opciones = comoOpciones(hoy.elegidas);
  // Lo que pidió alguien a quien ya sacaron no les quita lugar a los que siguen.
  const siguen = new Set(lugares.filter(({ salio }) => !salio).map(({ id }) => id));
  const todos = (await repoPortal.leerRenglonesDelPortal(tx, visita.id)).filter(({ lugarId }) => siguen.has(lugarId));
  const juntando = todos.filter(({ rondaId }) => rondaId === null);
  const igual = juntando.find(
    (renglon) =>
      renglon.lugarId === yo.id &&
      renglon.productoId === platillo.id &&
      renglon.nota === gesto.nota &&
      mismas(comoOpciones(renglon.opciones), opciones),
  );
  const cantidad = (igual?.cantidad ?? 0) + gesto.cantidad;
  const cabe =
    igual !== undefined ||
    (juntando.length < TOPE.renglones && todos.length < TOPE.renglonesDeLaVisita);
  if (!cabe || cantidad > TOPE.cantidad) throw new NoSePudo('lleno');

  const { elegidas, precioCentavos } = hoy;
  if (igual !== undefined) {
    await repoPortal.escribirRenglonDelPortal(tx, igual.id, {
      cantidad,
      precio_centavos: precioCentavos,
      opciones: JSON.stringify(elegidas),
    });
  } else {
    await repoPortal.juntarRenglon(
      tx,
      ambito.organizacionId,
      visita.id,
      {
        lugarId: yo.id,
        productoId: platillo.id,
        cantidad,
        opciones: elegidas,
        nota: gesto.nota,
        precioCentavos,
      },
      ahora,
    );
  }
  await repoPortal.decirle(tx, visita.id, null, ahora);
  return { productoId: platillo.id, cantidad: gesto.cantidad };
}

/** Una pieza. Sólo lo propio, y sólo si no ha salido. */
async function quitar({ ctx, visita, yo }: EnLaMesa, { linea }: GestoDe<'quitar'>): Promise<Rastro> {
  const { tx, ambito } = ctx;
  const renglones = await repoPortal.leerRenglonesDelPortal(tx, visita.id);
  // Lo que ya está en la comanda se enseña con el id que tiene allá.
  const enLaComanda =
    visita.cuentaId === null
      ? undefined
      : (await repoRenglones.leerRenglones(tx, ambito.organizacionId, visita.cuentaId)).find(
          ({ id, anulada }) => id === linea && !anulada,
        );
  const renglon = renglones.find(({ id }) => id === (enLaComanda?.portalId ?? linea));
  if (renglon === undefined) throw new NoSePudo('no-existe');
  if (renglon.lugarId !== yo.id) throw new NoSePudo('no-es-tuyo');
  if (renglon.rondaId !== null) throw new NoSePudo('ya-salio');
  const quedan = renglon.cantidad - 1;
  if (quedan === 0) await repoPortal.soltarRenglon(tx, renglon.id);
  else await repoPortal.escribirRenglonDelPortal(tx, renglon.id, { cantidad: quedan });
  return { productoId: renglon.productoId, quedan };
}

/**
 * Se guarda en cuanto llega, y se escribe en lo suyo que todavía no se manda. Si algo ya salió a la cocina sin ella, la mesa
 * llama: alguien tiene que ir a decirlo en voz alta.
 */
async function decirSuAlergia(mesa: EnLaMesa, alergia: string | null): Promise<Rastro> {
  const { ctx, visita, yo, cuenta } = mesa;
  const { tx, ambito } = ctx;
  await repoPortal.escribirLugar(tx, yo.id, { alergia });
  // En la auditoría no va cuál: es de su salud.
  const rastro = { tiene: alergia !== null };
  if (cuenta === null) {
    if (visita.cuentaId !== null && (await repoPortal.yaPidio(tx, yo.id))) {
      throw new Cruce('Alguien pidió en este instante. Vuelve a intentarlo.');
    }
    return rastro;
  }
  const propios = new Set<string | null>(
    (await repoPortal.leerRenglonesDelPortal(tx, visita.id))
      .filter(({ lugarId }) => lugarId === yo.id)
      .map(({ id }) => id),
  );
  const suyos = (
    await repoRenglones.leerRenglones(tx, ambito.organizacionId, cuenta.cuenta.id)
  ).filter(({ portalId, anulada }) => !anulada && propios.has(portalId));
  await repoRenglones.escribirNotas(
    tx,
    ambito.organizacionId,
    suyos
      .filter(({ enviado }) => !enviado)
      .map(({ id, nota }) => ({ id, nota: notaConAlergia(nota, alergia, yo.alergia) })),
  );
  const salioSinElla =
    alergia !== null && suyos.some(({ enviado, nota }) => enviado && !llevaSuAlergia(nota, alergia));
  if (salioSinElla && mesa.ajustes.portal.llamar) await llamar(mesa, true);
  return { ...rastro, salioSinElla };
}

/**
 * Piden la cuenta con la propina que eligieron. Con algo ya pagado, la propina no se mueve. Con algo sin mandar no se podría
 * cobrar: antes lo tiene que ver el mesero.
 */
async function pedirLaCuenta(mesa: EnLaMesa, { propina }: GestoDe<'cuenta'>): Promise<Rastro> {
  const { ctx, visita, cuenta, ajustes } = mesa;
  const { tx, ahora, ambito } = ctx;
  const { organizacionId } = ambito;
  if (cuenta === null) throw new NoSePudo('vacio');
  const { id } = cuenta.cuenta;
  const vivos = (await repoRenglones.leerRenglones(tx, organizacionId, id)).filter(({ anulada }) => !anulada);
  if (vivos.length === 0) throw new NoSePudo('vacio');
  if (vivos.some(({ enviado }) => !enviado)) throw new NoSePudo('sin-confirmar');
  const elegida = ajustes.portal.propina ? propina : null;
  if (elegida?.modo === 'monto' && BigInt(elegida.valor) > cuenta.cuenta.totalCentavos) {
    throw new NoSePudo('datos');
  }
  const yaPagan = (await repoCobros.pagosVigentes(tx, organizacionId, id)).length > 0;
  await repoPortal.escribirVisita(tx, visita.id, {
    cuenta_en: ahora,
    ...(!yaPagan && { propina_modo: elegida?.modo ?? null, propina_valor: elegida?.valor ?? null }),
  });
  await repoCuentas.pedirCuenta(tx, organizacionId, id, false, ahora);
  for (const una of cuenta.mesas) {
    await repoSala.escribirMesa(tx, una, { estado: 'cuenta_solicitada' }, quien(ctx));
  }
  return { propina: elegida };
}

async function calificar({ ctx, yo }: EnLaMesa, gesto: GestoDe<'calificar'>): Promise<Rastro> {
  const { tx, ahora } = ctx;
  if (!(await repoPortal.calificar(tx, yo.id, gesto.nota, gesto.comentario, ahora))) {
    throw new NoSePudo('no-se-puede');
  }
  return { nota: gesto.nota };
}

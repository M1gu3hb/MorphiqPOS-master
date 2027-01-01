import type { CajaAbierta, MovimientoDeTarjeta } from '@morphiqpos/contracts';
import { MOTIVOS_DE_DIFERENCIA } from '@morphiqpos/contracts';
import { repoCajas, repoExistencias, repoPropinasDeCadaQuien } from '@morphiqpos/data';
import { z } from 'zod';

import { abrirCaja } from '../../caja/abrir.ts';
import { cerrarCaja } from '../../caja/cerrar.ts';
import { corteDe } from '../../caja/corte.ts';
import { entregarPropinas } from '../../caja/propinas.ts';
import { agotar } from '../../carta/agotar.ts';
import { registrarGasto } from '../../compras/gastos.ts';
import { pagar } from '../../compras/por-pagar.ts';
import { registrarCompra } from '../../compras/registrar.ts';
import { definirComando } from '../../definicion.ts';
import { aNumero, id } from '../../entradas.ts';
import { canjear } from '../../fidelidad/canjear.ts';
import { sumar } from '../../fidelidad/sumar.ts';
import { verTarjeta } from '../../fidelidad/ver.ts';
import { anotarConteo, explicarDiferencia } from '../../inventario/contar.ts';
import { registrarConsumo, registrarMerma } from '../../inventario/mermar.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { DE_LA_CAJA } from '../../mesas/roles.ts';
import { numeroDe } from '../viva/azar.ts';
import type { Cocina } from '../viva/cocinar.ts';
import { ABRE_LA_CAJA, cobradaEn } from '../viva/dia.ts';
import { PROVEEDORES, type ClaveDeInsumo, type ClaveDeProveedor } from './almacen-inventado.ts';
import { losDias, masTarde, type Calendario } from './calendario.ts';
import { insumoDe, llaves, presentacionDe, proveedorDe } from './despensa.ts';
import { calcularGasto, comeElEquipo, saleSinVenderse } from './gasto.ts';
import { tarjetaDe } from './gente.ts';
import { CAJAS, CLIENTES, COMIDA_DEL_PERSONAL, CONTEOS, GASTOS_QUE_SE_REPITEN, GASTOS_SUELTOS, LO_QUE_SE_TIRO, PAGOS_DE_LA_EXPO, SE_ACABO, type ClaveDeCaja } from './negocio-inventado.ts';
import { guardarElPlan, haySuPlan, loQueSeSirvio, saltadasDe, suPlan } from './plan-guardado.ts';
import { planearCompras, type CompraPlaneada } from './surtido.ts';
import { NoSalio, type Como, type Taller } from './taller.ts';
import { leerSalon, paraVender, planear, servirElDia, vender, type CajaDeLaCuenta, type CuentaServida, type Salon, type Vendido } from './ventas.ts';

/**
 * Las semanas de antes, un día tras otro: se abre la caja, llega lo que se compró, se vende, se cuenta y se hace el corte. El día
 * que ya se cortó no se vuelve a ver, y el que se está viviendo sigue el plan de su primera corrida.
 */

/** Ya se fueron todos. */
const YA_NO_HAY_NADIE = '22:41';
const ABRE_LA_BARRA = '12:55';
/** Las mesas de la barra se cobran en su caja, cuando está abierta. */
const SECCION_DE_LA_BARRA = 'Barra';
/** Hasta aquí, lo de la huerta se paga del cajón. */
const TOPE_EN_EFECTIVO = 90_000;
/** Cuántos días después del de la expo se calcula lo que se va a gastar, para saber cuánto comprar antes. */
const DIAS_DE_MAS = 9;
/** Lo que no cuadró en el corte, por cuántos días antes de la expo. */
const NO_CUADRO: Readonly<Record<number, number>> = { 17: -2_000, 11: 500, 4: -3_500 };

export interface Semanas {
  readonly taller: Taller;
  readonly calendario: Calendario;
  readonly ahora: Date;
  /** El día de trabajo de este momento. */
  readonly hoy: string;
  readonly avisa: (texto: string) => void;
  /** Algo no se hizo, y por qué. */
  readonly noSeHizo: (texto: string) => void;
}

interface Lista extends Semanas {
  readonly salon: Salon;
  readonly compras: readonly CompraPlaneada[];
}

export async function vivirLasSemanas(semanas: Semanas): Promise<void> {
  const { taller, calendario, ahora, hoy, avisa } = semanas;
  const salon = await leerSalon(taller, ahora);
  const lista = { ...semanas, salon, compras: await lasCompras(semanas, salon) };
  for (const dia of losDias(calendario.inicio, hoy)) {
    const antes = taller.cuantos();
    const vendido = await unDia(lista, dia);
    if (taller.cuantos() > antes) avisa(`${dia}: ${vendido === null ? 'sin ventas' : `${String(vendido.cuentas)} cuentas, $${(vendido.centavos / 100).toLocaleString('es-MX')}`}`);
  }
}

/** También una sola vez: con otra carta saldrían otras notas, y lo que se paga ya no sería lo que se debe. */
async function lasCompras({ taller, calendario, hoy }: Semanas, salon: Salon): Promise<readonly CompraPlaneada[]> {
  const conMargen = calendario.dia(-DIAS_DE_MAS);
  const hasta = conMargen > hoy ? conMargen : hoy;
  const paso = `compras:${hasta}`;
  if (taller.hecho(paso)) return taller.dio(paso);
  const gasta = await calcularGasto(taller, calendario, salon, losDias(calendario.inicio, hasta).slice(1));
  return taller.apunta(paso, planearCompras(calendario, gasta, hasta));
}

/**
 * Vender es lo primero. Si una regla del negocio dice que no a otra cosa —se quitó ese gasto, se borró ese cliente, alguien ya lo
 * pagó—, se avisa y se sigue: si no, todas las corridas que faltan se pararían ahí mismo. La siguiente lo vuelve a intentar. Una
 * falla de verdad no es una regla, y detiene al guion.
 */
export async function siSePuede({ noSeHizo }: Pick<Semanas, 'noSeHizo'>, dia: string, hacer: () => Promise<unknown>): Promise<void> {
  try {
    await hacer();
  } catch (error) {
    if (!(error instanceof NoSalio && error.esRegla)) throw error;
    noSeHizo(`${dia}: ${error.enPalabras}`);
  }
}

async function unDia(lista: Lista, dia: string): Promise<Vendido | null> {
  const { taller, calendario, ahora } = lista;
  if (taller.hecho(elCorte('principal', dia))) return null;
  if (dia === calendario.para) await marcarLoQueSeAcabo(lista, dia);
  const esDeVentas = dia > calendario.inicio;
  const caja = esDeVentas ? await abrir(lista, dia, 'principal', ABRE_LA_CAJA) : null;
  if (caja === undefined) return null;
  await comprar(lista, dia, caja);
  if (caja === null) return null;
  await pagarLoDelDia(lista, dia, caja);
  await sacarDelAlmacen(lista, dia);
  const vendido = await venderElDia(lista, dia, caja);
  if (calendario.a(dia, '22:50') > ahora || !(await sigueAbierta(taller, caja.cajaId))) return vendido;
  await contar(lista, dia);
  await cerrarElDia(lista, dia, caja);
  return vendido;
}

// ── La caja ─────────────────────────────────────────────────────────────────

const sigueAbierta = async (taller: Taller, cajaId: string): Promise<boolean> =>
  (await taller.lee((tx) => repoCajas.leerCaja(tx, taller.negocio.id, cajaId)))?.cierre === null;

/** Sin definir: todavía no es hora, o ese día alguien ya abrió o cortó esa caja a mano, y no se le mueve nada. */
async function abrir({ taller, calendario, ahora, avisa }: Lista, dia: string, cual: ClaveDeCaja, hora: string): Promise<CajaDeLaCuenta | undefined> {
  const { negocio } = taller;
  const { lugar, fondoCentavos } = CAJAS[cual];
  const paso = `abrir:${cual}:${dia}`;
  const terminalId = negocio.aparatos[cual];
  const en = calendario.a(dia, hora);
  if (!taller.hecho(paso)) {
    if (en > ahora) return undefined;
    const abiertas = await taller.lee((tx) => repoCajas.cajasAbiertas(tx, negocio.id, negocio.sucursalId));
    if (abiertas.some((una) => una.lugar === lugar || una.terminalId === terminalId)) {
      avisa(`${dia}: «${CAJAS[cual].nombre}» ya estaba abierta. Ese día se queda como está.`);
      return undefined;
    }
  }
  const { cajaId } = await taller.hace<typeof abrirCaja.entrada, CajaAbierta>(paso, abrirCaja, { fondoCentavos, lugar }, { quien: negocio.equipo.cajera, autoriza: negocio.equipo.gerente, en, caja: cual });
  return { cajaId, terminalId };
}

const verLoQueDebeHaber = definirComando({
  nombre: 'demostracion.expo_corte',
  entidad: 'sesion_caja',
  escribe: false,
  roles: DE_LA_CAJA,
  entrada: z.object({ cajaId: id }),
  ejecutar: async (ctx: Contexto, { cajaId }): Promise<number> => {
    const caja = await repoCajas.leerCaja(ctx.tx, ctx.ambito.organizacionId, cajaId);
    if (caja === null) throw new Error('La caja que se iba a cortar no está.');
    return aNumero((await corteDe(ctx, caja)).esperadoCentavos);
  },
});
const loQueDebeHaber = (taller: Taller, cajaId: string, como: Como): Promise<number> => taller.ve(verLoQueDebeHaber, { cajaId }, como);

async function cerrarElDia(lista: Lista, dia: string, caja: CajaDeLaCuenta): Promise<void> {
  const { taller, calendario } = lista;
  await siSePuede(lista, dia, () => darPropinas(lista, dia, caja));
  const barra = taller.hecho(`abrir:barra:${dia}`) ? taller.dio<CajaAbierta>(`abrir:barra:${dia}`) : null;
  if (barra !== null) await siSePuede(lista, dia, () => cortar(lista, dia, { cual: 'barra', cajaId: barra.cajaId, hora: '22:46', noCuadro: 0 }));
  await siSePuede(lista, dia, () => cortar(lista, dia, { cual: 'principal', cajaId: caja.cajaId, hora: '22:50', noCuadro: NO_CUADRO[calendario.hace(dia)] ?? 0 }));
}

const elCorte = (cual: ClaveDeCaja, dia: string) => `cortar:${cual}:${dia}`;

interface Corte {
  readonly cual: ClaveDeCaja;
  readonly cajaId: string;
  readonly hora: string;
  readonly noCuadro: number;
}

async function cortar({ taller, calendario }: Lista, dia: string, { cual, cajaId, hora, noCuadro }: Corte): Promise<void> {
  const paso = elCorte(cual, dia);
  if (taller.hecho(paso) || !(await sigueAbierta(taller, cajaId))) return;
  const { cajera, gerente } = taller.negocio.equipo;
  const como: Como = { quien: cajera, autoriza: gerente, en: calendario.a(dia, hora), caja: cual };
  const esperado = await loQueDebeHaber(taller, cajaId, como);
  await taller.hace(
    paso,
    cerrarCaja,
    {
      cajaId,
      contadoCentavos: Math.max(0, esperado + noCuadro),
      fondoDeMananaCentavos: CAJAS[cual].fondoCentavos,
      ...(noCuadro !== 0 && { motivo: MOTIVOS_DE_DIFERENCIA[0] }),
    },
    como,
  );
}

/** Lo que se le debe a cada quien, también de lo que se cobró en la barra, sale de la caja principal. */
async function darPropinas({ taller, calendario }: Lista, dia: string, { cajaId }: CajaDeLaCuenta): Promise<void> {
  const paso = `propinas:${dia}`;
  if (taller.hecho(paso)) return;
  const { negocio } = taller;
  const { cajera, gerente } = negocio.equipo;
  const como: Como = { quien: cajera, autoriza: gerente, en: calendario.a(dia, '22:44') };
  const donde = { organizacionId: negocio.id, sucursalId: negocio.sucursalId };
  const deCadaQuien = await taller.lee((tx) => repoPropinasDeCadaQuien.propinasDeCadaQuien(tx, donde, null));
  let queda = await loQueDebeHaber(taller, cajaId, como);
  const entregas = deCadaQuien.flatMap(({ para, empleoId, tocaCentavos, entregadoCentavos }) => {
    const centavos = aNumero(tocaCentavos - entregadoCentavos);
    const a = para === 'cocina' ? ('cocina' as const) : empleoId;
    if (a === null || centavos <= 0 || centavos > queda) return [];
    queda -= centavos;
    return [{ a, centavos }];
  });
  if (entregas.length > 0) await taller.hace(paso, entregarPropinas, { cajaId, entregas }, como);
}

// ── Lo que entra y lo que se paga ───────────────────────────────────────────

async function comprar(lista: Lista, dia: string, caja: CajaDeLaCuenta | null): Promise<void> {
  const { taller, calendario, compras, ahora } = lista;
  const { gerente } = taller.negocio.equipo;
  const esLaPrimera = dia === calendario.inicio;
  for (const { proveedor, renglones } of compras.filter((una) => una.dia === dia)) {
    const lugar = llaves(PROVEEDORES).indexOf(proveedor);
    const en = masTarde(calendario.a(dia, esLaPrimera ? '12:00' : '09:10'), lugar * 17);
    if (en > ahora) continue;
    const total = renglones.reduce((suma, { centavos }) => suma + centavos, 0);
    const { diasDeCredito } = PROVEEDORES[proveedor];
    const entrada = {
      proveedor: { id: proveedorDe(taller, proveedor) },
      fecha: dia,
      folio: String(1_000 + (numeroDe(`${proveedor} ${dia}`) % 9_000)),
      renglones: renglones.map(({ insumo, cuantas, suelta, centavos }) => ({
        de: { insumoId: insumoDe(taller, insumo) },
        presentacion: suelta ? null : presentacionDe(taller, insumo),
        cuantas: String(cuantas),
        totalCentavos: centavos,
      })),
      descuentoCentavos: 0,
      pagos: diasDeCredito > 0 ? [] : [deDondeSale(total, caja)],
      venceEn: diasDeCredito > 0 ? calendario.dia(calendario.hace(dia) - diasDeCredito) : null,
      foto: null,
    };
    await siSePuede(lista, dia, () => taller.hace(`compra:${dia}:${proveedor}`, registrarCompra, entrada, { quien: gerente, en }));
  }
}

const deDondeSale = (centavos: number, caja: CajaDeLaCuenta | null) =>
  caja !== null && centavos <= TOPE_EN_EFECTIVO
    ? { forma: 'efectivo' as const, cajaId: caja.cajaId, centavos }
    : { forma: 'transferencia' as const, centavos, referencia: null };

interface PagoPlaneado {
  readonly proveedor: ClaveDeProveedor;
  readonly centavos: number;
  readonly hora: string;
}

/** Lo que ya se pagó cuando se enseña Por pagar: una nota entera y un abono. De las que quedan, a cada proveedor se le paga la más vieja. */
export function pagosDeLaExpo(calendario: Calendario, compras: readonly CompraPlaneada[]): readonly PagoPlaneado[] {
  const seDeben = compras
    .map(({ dia, proveedor, renglones }) => ({
      proveedor,
      vence: calendario.hace(dia) - PROVEEDORES[proveedor].diasDeCredito,
      hace: calendario.hace(dia),
      centavos: renglones.reduce((suma, uno) => suma + uno.centavos, 0),
    }))
    .filter(({ proveedor, vence, hace }) => PROVEEDORES[proveedor].diasDeCredito > 0 && vence <= 0 && hace > 0)
    .toSorted((a, b) => b.vence - a.vence);
  const [primera, ...otras] = seDeben.filter((una, i) => seDeben.findIndex(({ proveedor }) => proveedor === una.proveedor) === i);
  const [grande] = otras.toSorted((a, b) => b.centavos - a.centavos);
  return [
    ...(primera === undefined ? [] : [{ proveedor: primera.proveedor, centavos: primera.centavos, hora: PAGOS_DE_LA_EXPO.entera }]),
    ...(grande === undefined ? [] : [{ proveedor: grande.proveedor, centavos: Math.round(grande.centavos / 20_000) * 10_000, hora: PAGOS_DE_LA_EXPO.abono }]),
  ];
}

/** Si alguien ya la pagó a mano, esa nota se queda como está. */
async function pagarle(lista: Lista, dia: string, paso: string, { proveedor, centavos, hora }: PagoPlaneado): Promise<void> {
  const { taller, calendario } = lista;
  const entrada = { proveedorId: proveedorDe(taller, proveedor), documentos: [], pago: { forma: 'transferencia' as const, centavos, referencia: null } };
  await siSePuede(lista, dia, () => taller.hace(paso, pagar, entrada, { quien: taller.negocio.equipo.gerente, en: calendario.a(dia, hora) }));
}

/** Las notas que vencen ese día, los gastos fijos que tocan y los sueltos. */
async function pagarLoDelDia(lista: Lista, dia: string, { cajaId }: CajaDeLaCuenta): Promise<void> {
  const { taller, calendario, salon, compras, ahora } = lista;
  const { gerente } = taller.negocio.equipo;
  const hace = calendario.hace(dia);
  const como = (hora: string): Como => ({ quien: gerente, en: calendario.a(dia, hora) });

  if (calendario.a(dia, '11:30') <= ahora && hace > 0) {
    for (const { dia: cuando, proveedor, renglones } of compras) {
      const { diasDeCredito } = PROVEEDORES[proveedor];
      if (diasDeCredito === 0 || calendario.hace(cuando) - diasDeCredito !== hace) continue;
      const centavos = renglones.reduce((suma, uno) => suma + uno.centavos, 0);
      await pagarle(lista, dia, `pago:${cuando}:${proveedor}`, { proveedor, centavos, hora: '11:30' });
    }
  }
  if (hace === 0) {
    for (const pago of pagosDeLaExpo(calendario, compras)) {
      if (calendario.a(dia, pago.hora) <= ahora) await pagarle(lista, dia, `pago:expo:${pago.proveedor}`, pago);
    }
  }
  const categoriaDe = (nombre: string) => taller.dio<{ readonly id: string }>(`categoria:${nombre}`).id;
  for (const { clave, concepto, categoria, centavos, cada } of GASTOS_QUE_SE_REPITEN) {
    const toca = cada.tipo === 'semana' ? calendario.deSemana(dia) === cada.dia : Number(dia.slice(8)) === cada.dia;
    if (!toca || calendario.a(dia, '11:45') > ahora) continue;
    const pagos = [{ forma: 'transferencia' as const, centavos, referencia: null }];
    const fijoId = taller.dio<{ readonly id: string }>(`fijo:${clave}`).id;
    const entrada = { concepto, categoriaId: categoriaDe(categoria), totalCentavos: centavos, fecha: dia, pagos, venceEn: null, foto: null, fijoId };
    await siSePuede(lista, dia, () => taller.hace(`gasto:${clave}:${dia}`, registrarGasto, entrada, como('11:45')));
  }
  for (const { hora, concepto, categoria, centavos, forma } of GASTOS_SUELTOS.filter((uno) => uno.hace === hace)) {
    if (calendario.a(dia, hora) > ahora) continue;
    const pago =
      forma === 'efectivo'
        ? { forma, cajaId, centavos }
        : forma === 'tarjeta'
          ? { forma, centavos, referencia: null }
          : { forma, centavos, quien: salon.quienes.todos.get(gerente.empleoId)?.nombre ?? gerente.nombre };
    const entrada = { concepto, categoriaId: categoriaDe(categoria), totalCentavos: centavos, fecha: dia, pagos: [pago], venceEn: null, foto: null, fijoId: null };
    await siSePuede(lista, dia, () => taller.hace(`gasto:${concepto}:${dia}`, registrarGasto, entrada, como(hora)));
  }
}

// ── El almacén ──────────────────────────────────────────────────────────────

async function sacarDelAlmacen(lista: Lista, dia: string): Promise<void> {
  const { taller, calendario, salon, ahora } = lista;
  const { gerente, cocina } = taller.negocio.equipo;
  const hace = calendario.hace(dia);
  const platilloDe = (nombre: string) => salon.carta.orden.find((uno) => uno.nombre === nombre)?.id;
  for (const { hora, que, cantidad, motivo, nota } of LO_QUE_SE_TIRO.filter((uno) => uno.hace === hace)) {
    const en = calendario.a(dia, hora);
    const id = que.tipo === 'insumo' ? insumoDe(taller, que.clave) : platilloDe(que.nombre);
    if (id === undefined || en > ahora) continue;
    const entrada = { que: { tipo: que.tipo, id }, cantidad, motivoId: motivo, nota, hechoEn: en.toISOString() };
    await siSePuede(lista, dia, () => taller.hace(`merma:${dia}:${hora}`, registrarMerma, entrada, { quien: cocina, en }));
  }
  const comen = calendario.a(dia, COMIDA_DEL_PERSONAL.hora);
  const id = platilloDe(COMIDA_DEL_PERSONAL.platillo);
  if (!comeElEquipo(calendario, dia) || id === undefined || comen > ahora) return;
  const entrada = { que: { tipo: 'platillo' as const, id }, cantidad: COMIDA_DEL_PERSONAL.cuantos, para: 'personal' as const, nota: null, hechoEn: comen.toISOString() };
  await siSePuede(lista, dia, () => taller.hace(`consumo:${dia}`, registrarConsumo, entrada, { quien: gerente, en: comen }));
}

/** La cocina avisa que no va a haber. Dura ese día: por eso se marca en la mañana, y no al contar la noche anterior. */
async function marcarLoQueSeAcabo(lista: Lista, dia: string): Promise<void> {
  const { taller, calendario, salon, ahora } = lista;
  const en = calendario.a(dia, ABRE_LA_CAJA);
  const platillo = salon.carta.orden.find(({ nombre }) => nombre === SE_ACABO.platillo);
  if (platillo === undefined || en > ahora) return;
  await siSePuede(lista, dia, () => taller.hace(`agotado:${dia}`, agotar, { tipo: 'platillo', id: platillo.id, agotado: true }, { quien: taller.negocio.equipo.cocina, en }));
}

async function contar(lista: Lista, dia: string): Promise<void> {
  const { taller, calendario } = lista;
  const hace = calendario.hace(dia);
  const { primero, vispera } = CONTEOS;
  const { gerente } = taller.negocio.equipo;
  const cuadra = (insumo: ClaveDeInsumo, en: Date) => siSePuede(lista, dia, () => contarUno(taller, insumo, 0, { quien: gerente, en }));
  if (hace === primero.hace) {
    for (const [i, insumo] of primero.insumos.entries()) await cuadra(insumo, masTarde(calendario.a(dia, primero.hora), i / 10));
  }
  if (hace !== vispera.hace) return;
  const en = calendario.a(dia, vispera.hora);
  for (const [i, insumo] of vispera.insumos.entries()) await cuadra(insumo, masTarde(en, i / 10));
  for (const [i, { insumo, faltan, motivo }] of vispera.faltan.entries()) {
    const como = { quien: gerente, en: masTarde(en, 0.5 + i / 10) };
    await siSePuede(lista, dia, async () => {
      const { operacionId, falto } = await contarUno(taller, insumo, faltan, como);
      if (falto) await taller.hace(`explicar:${insumo}`, explicarDiferencia, { operacionId, motivoId: motivo }, como);
    });
  }
}

/** Cuenta uno. `faltan`: cuánto menos de lo que dice haber; nulo, todo. */
async function contarUno(taller: Taller, insumo: ClaveDeInsumo, faltan: number | null, como: Como): Promise<{ readonly operacionId: string; readonly falto: boolean }> {
  const { negocio } = taller;
  const insumoId = insumoDe(taller, insumo);
  const paso = `conteo:${insumo}:${como.en.toISOString()}`;
  const debia = taller.hecho(paso)
    ? 0
    : Math.max(0, Number((await taller.lee((tx) => repoExistencias.existenciaEn(tx, negocio.id, negocio.sucursalId, [insumoId], como.en))).get(insumoId) ?? 0));
  const cuantas = faltan === null ? 0 : Math.max(0, debia - faltan);
  const entrada = { insumoId, partes: [{ presentacionId: null, cuantas: String(Math.round(cuantas * 10_000) / 10_000) }], hechoEn: como.en.toISOString() };
  const { operacionId, diferencia } = await taller.hace(paso, anotarConteo, entrada, como);
  return { operacionId, falto: diferencia?.startsWith('-') === true };
}

// ── Las ventas ──────────────────────────────────────────────────────────────

/**
 * Lo que se sirve ese día. El que todavía no termina se planea una vez y se guarda con todo y precios: si durante la visita cambian
 * la carta, un nombre o las mesas, las demás corridas siguen el mismo plan. La víspera también, porque sobre ella se arma la expo.
 */
async function lasDelDia(lista: Lista, dia: string, completo: boolean): Promise<readonly CuentaServida[]> {
  const { taller, calendario, salon, ahora } = lista;
  if (haySuPlan(taller, dia)) return suPlan(taller, dia);
  const vispera = calendario.dia(1);
  // Lo que ya se vendió sin guardar su plan salió de un almacén más lleno: para que salga igual, no se mira cuánto queda.
  const yaVendio = taller.dieron(`ventas:${dia}:`).length > 0;
  const deLaExpo = (cocina: Cocina) => ({
    ayer: loQueSeSirvio(taller, vispera),
    almacen: yaVendio ? null : paraVender(cocina, saleSinVenderse(lista, cocina.libro, dia, ahora)),
  });
  const planea = (cocina: Cocina) => planear(taller.negocio.id, calendario, salon, dia, dia === calendario.para ? deLaExpo(cocina) : {});
  const servidas = await servirElDia(taller, salon, planea, calendario.a(dia, ABRE_LA_CAJA));
  return completo && dia !== vispera ? servidas : guardarElPlan(taller, dia, servidas);
}

async function venderElDia(lista: Lista, dia: string, caja: CajaDeLaCuenta): Promise<Vendido> {
  const { taller, calendario, salon, ahora, avisa } = lista;
  const { negocio } = taller;
  const completo = calendario.a(dia, YA_NO_HAY_NADIE) <= ahora;
  const todas = await lasDelDia(lista, dia, completo);
  const barra = await abrirLaBarra(lista, dia, completo);
  const empiezaLaBarra = calendario.a(dia, '13:00');
  const terminadas = completo ? todas : todas.filter((una) => una.dia.terminaEn <= ahora);
  const hasta = completo ? calendario.a(dia, YA_NO_HAY_NADIE) : ahora;
  const paso = `ventas:${dia}:${completo ? 'completo' : String(terminadas.length)}`;
  if (terminadas.length === 0 || (!taller.hecho(paso) && !(await sigueAbierta(taller, caja.cajaId)))) return { cuentas: 0, centavos: 0 };
  const yaSaltadas = saltadasDe(taller, dia);
  const cuentas = terminadas.filter(({ id }) => !yaSaltadas.has(id));
  const hacer = vender({
    negocio,
    saca: salon.quienes.piso[0] ?? null,
    cuentas,
    cajaDe: (una) => (barra !== null && cobradaEn(una) >= empiezaLaBarra && (una.mesa === null || una.mesa.zona === SECCION_DE_LA_BARRA) ? barra : caja),
  });
  const vendido = await taller.hace(paso, hacer, { dia, cuentas: cuentas.map(({ id }) => id) }, { quien: negocio.equipo.duena, en: hasta });
  const saltadas = saltadasDe(taller, dia);
  if (saltadas.size > yaSaltadas.size) avisa(`${dia}: ${String(saltadas.size - yaSaltadas.size)} cuentas no se escribieron: ya no alcanzaba lo que hay en el almacén.`);
  for (const { id, dia: cuenta, cliente: nombre } of cuentas) {
    const cliente = CLIENTES.find((uno) => uno.nombre === nombre);
    if (cliente?.conTarjeta !== true || saltadas.has(id)) continue;
    await siSePuede(lista, dia, () => sumarVisita(lista, dia, { cuentaId: id, cliente, en: masTarde(cobradaEn(cuenta), 2) }));
  }
  return vendido;
}

/** Los viernes, sábados y domingos hay otra caja. La de hoy no se abre: con una sola, cualquier aparato cobra sin preguntar. */
async function abrirLaBarra(lista: Lista, dia: string, completo: boolean): Promise<CajaDeLaCuenta | null> {
  const { taller, calendario, hoy } = lista;
  if (taller.hecho(`abrir:barra:${dia}`)) return (await abrir(lista, dia, 'barra', ABRE_LA_BARRA)) ?? null;
  const empezoConUna = taller.hecho(`unacaja:${dia}`);
  if (!completo) await taller.apunta(`unacaja:${dia}`, true);
  if (!completo || empezoConUna || dia === hoy || calendario.deSemana(dia) < 5) return null;
  return (await abrir(lista, dia, 'barra', ABRE_LA_BARRA)) ?? null;
}

interface Visita {
  readonly cuentaId: string;
  readonly cliente: Parameters<typeof tarjetaDe>[1];
  readonly en: Date;
}

/** Su visita suma a su tarjeta; y si ya tenía un premio y lo usa, se le da en la siguiente. */
async function sumarVisita({ taller, calendario }: Lista, dia: string, { cuentaId, cliente, en }: Visita): Promise<void> {
  const { cajera, gerente, duena } = taller.negocio.equipo;
  const tarjeta = tarjetaDe(taller, cliente);
  // Se la suma quien esté: siempre la misma persona, sin leer el código, sale en «Conviene revisar».
  const quien = [cajera, gerente, duena][cliente.vino.indexOf(calendario.hace(dia)) % 3] ?? gerente;
  const como = { quien, autoriza: gerente, en };
  await taller.hace<typeof sumar.entrada, MovimientoDeTarjeta>(`visita:${dia}:${cliente.nombre}`, sumar, { tarjeta, cuentaId }, como);
  const paso = `premio:${cliente.nombre}`;
  if (cliente.canjeo !== true || taller.hecho(paso) || calendario.hace(dia) > (cliente.vino[4] ?? 0)) return;
  const { ganados, saldo } = (await taller.ve(verTarjeta, { tarjeta }, como)).avance;
  const [ganado] = ganados;
  if (ganado === undefined) return;
  await taller.hace(paso, canjear, { tarjeta, premio: ganado.id, vio: { saldo, en: ganado.premio.en } }, { ...como, en: masTarde(en, 1) });
}

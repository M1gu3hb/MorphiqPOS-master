import {
  CODIGOS_ERROR,
  ErrorDominio,
  type Contado,
  type InsumoPorContar,
  type OperacionHecha,
  type PorContar,
  type ResumenDelConteo,
} from '@morphiqpos/contracts';
import { repoConteos, repoExistencias, repoInsumos, repoInventario } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { aDiezmilesimas } from '@morphiqpos/domain/dinero';
import { sumaDe, valorDe, veces } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { cantidadOCero, idONulo, instanteEntrada, queQuepa } from './entradas.ts';
import { leerAlmacen, unidadDe, type Almacen } from './libro.ts';
import { anotar, cuandoPaso } from './operacion.ts';
import { gastoDiario } from './ritmo.ts';
import { DE_GERENCIA, DE_LA_COCINA_Y_EL_ALMACEN } from './roles.ts';

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

/** Los que se proponen para hoy: en un rato libre se cuentan diez, no doscientos. */
const PARA_HOY = 10;
const DIAS_DE_FALLAS = 60;
const DIA = 86_400_000;
/** Dos personas contando lo mismo a la vez. */
const MINUTOS_JUNTOS = 30;
/** Más que la quinta parte, o que lo de un día: conviene contarlo otra vez. */
const PARTE_NORMAL = 5n;

type Uno = Almacen['insumos'][number];

/** Qué contar hoy y todo lo demás, en el orden del estante. */
export const verPorContar = definirComando({
  nombre: 'inventario.por_contar',
  entidad: 'insumo',
  escribe: false,
  roles: DE_LA_COCINA_Y_EL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<PorContar> => {
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const almacen = await leerAlmacen(tx, organizacionId, sucursalId, ajustes);
    const contados = await repoConteos.ultimosConteos(tx, organizacionId, sucursalId);
    const desde = new Date(ahora.getTime() - DIAS_DE_FALLAS * DIA);
    const fallas = await repoConteos.loQueHaFallado(tx, organizacionId, sucursalId, desde);
    const enPantalla = (uno: Uno): InsumoPorContar => {
      const contado = contados.get(uno.id);
      return {
        id: uno.id,
        nombre: uno.nombre,
        unidad: unidadDe(uno.unidad),
        presentaciones: uno.presentaciones,
        contado: contado === undefined ? null : { en: contado.en.toISOString(), quien: contado.quien },
      };
    };
    const conCuenta = almacen.insumos.filter((uno) => uno.activo && uno.existencia !== null);

    const enRojo = (uno: Uno) => (Number(uno.existencia) < 0 ? 1 : 0);
    /** El dinero que mueve en una semana, más el que ya ha faltado o sobrado. */
    const importa = (uno: Uno) =>
      Number(valorDe(uno.costo, veces(almacen.gastoDe(uno.id) ?? '0', '7')) ?? 0) + (fallas.get(uno.id) ?? 0);
    const yaHoy = (uno: Uno) => {
      const en = contados.get(uno.id)?.en;
      return en !== undefined && ahora.getTime() - en.getTime() < DIA;
    };
    const hoy = conCuenta
      .filter((uno) => !yaHoy(uno) || enRojo(uno) === 1)
      .toSorted((a, b) => enRojo(b) - enRojo(a) || importa(b) - importa(a))
      .slice(0, PARA_HOY);

    const lugares = new Map<string | null, { nombre: string; orden: number; insumos: InsumoPorContar[] }>();
    for (const uno of conCuenta) {
      const clave = uno.lugar?.id ?? null;
      const lugar = lugares.get(clave) ?? {
        nombre: uno.lugar?.nombre ?? 'Sin lugar',
        orden: uno.lugar?.orden ?? Number.MAX_SAFE_INTEGER,
        insumos: [],
      };
      lugar.insumos.push(enPantalla(uno));
      lugares.set(clave, lugar);
    }
    return {
      hoy: hoy.map(enPantalla),
      lugares: [...lugares]
        .toSorted(([, a], [, b]) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'))
        .map(([cual, { nombre, insumos }]) => ({ id: cual, nombre, insumos })),
    };
  },
});

/**
 * Lo que se contó de un insumo. Ya ajusta: cada uno vale aunque no se termine. Se compara con lo que decía haber
 * cuando se contó, no cuando llegó; lo que se vendió entre medio no parece faltante.
 */
export const anotarConteo = definirComando({
  nombre: 'inventario.contar',
  entidad: 'insumo',
  escribe: true,
  roles: DE_LA_COCINA_Y_EL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({
    insumoId: id,
    /** Como se contó: «2 cajas y 300 g». */
    partes: z.array(z.object({ presentacionId: idONulo, cuantas: cantidadOCero })).min(1).max(12),
    hechoEn: instanteEntrada,
  }),
  ejecutar: async (ctx: Contexto, { insumoId, partes, hechoEn }): Promise<Contado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const sucursalId = sucursalDe(ambito);
    let contadoEn = cuandoPaso(ctx, hechoEn);
    await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
    const [insumo] = await repoInsumos.leerInsumos(tx, organizacionId, sucursalId, insumoId);
    if (!insumo?.activo) throw noSePuede('Ese insumo ya no está en el inventario.');
    if (insumo.existencia === null) throw noSePuede(`A ${insumo.nombre} no se le lleva cuenta.`);
    const conto = queQuepa(
      sumaDe(
        ...partes.map(({ presentacionId, cuantas }) => {
          if (presentacionId === null) return cuantas;
          const presentacion = insumo.presentaciones.find((una) => una.id === presentacionId);
          if (presentacion === undefined) throw noSePuede('Esa presentación cambió. Vuelve a contarlo.');
          return veces(presentacion.trae, cuantas);
        }),
      ),
    );

    const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
    const donde = { organizacionId, almacenId, empleadoId: empleoId, ahora };
    await repoExistencias.apartarExistencias(tx, donde, [insumoId]);
    while (await repoConteos.hayConteoEn(tx, sucursalId, insumoId, contadoEn)) {
      contadoEn = new Date(contadoEn.getTime() + 1);
    }
    const debia =
      (await repoExistencias.existenciaEn(tx, organizacionId, sucursalId, [insumoId], contadoEn)).get(insumoId) ?? '0';
    const diferencia = sumaDe(conto, veces(debia, '-1'));
    const choca = await repoConteos.otroConteo(
      tx,
      { organizacionId, sucursalId, insumoId, empleadoId: empleoId },
      { en: contadoEn, minutos: MINUTOS_JUNTOS, conto },
    );

    const hecha = await anotar(ctx, 'conteo', { hechaEn: contadoEn });
    const primero = await repoConteos.anotarConteo(tx, {
      operacionId: hecha.operacionId,
      organizacionId,
      sucursalId,
      insumoId,
      empleadoId: empleoId,
      contadoEn,
      conto,
      debia,
      partes,
      costo: insumo.costo,
    });
    await repoExistencias.moverExistencia(tx, donde, [
      {
        insumoId,
        tipo: primero && Number(diferencia) > 0 ? 'inventario_inicial' : 'ajuste',
        cantidad: diferencia,
        operacionId: hecha.operacionId,
        referencia: { tipo: 'conteo', id: hecha.operacionId },
        ocurrioEn: contadoEn,
      },
    ]);
    ctx.auditar({ entidadId: insumoId, payload: { operacionId: hecha.operacionId, conto, debia, primero } });

    // La primera vez no falta ni sobra nada: es lo que había.
    const loVe = esDeGerencia(ambito.rol) && !primero;
    const valor = valorDe(insumo.costo, diferencia);
    const gasto = (await gastoDe(ctx, insumoId)) ?? '0';
    return {
      ...hecha,
      insumoId,
      conto,
      primero,
      debia: loVe ? debia : null,
      diferencia: loVe ? diferencia : null,
      diferenciaCentavos: loVe && valor !== null ? aNumero(valor) : null,
      raro: !primero && esRaro(diferencia, debia, gasto),
      choca: choca === undefined ? null : { ...choca, en: choca.en.toISOString() },
    };
  },
});

async function gastoDe({ tx, ambito, ahora }: Contexto, insumoId: string): Promise<string | null> {
  const { organizacionId } = ambito;
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  const gastos = await repoInventario.loGastado(tx, organizacionId, sucursalDe(ambito), ajustes);
  return gastoDiario(gastos.gastado.get(insumoId), gastos);
}

function esRaro(diferencia: string, debia: string, gasto: string): boolean {
  const sinSigno = (cantidad: string) => aDiezmilesimas(cantidad.replace('-', ''));
  const falla = sinSigno(diferencia);
  const parte = sinSigno(debia) / PARTE_NORMAL;
  const deUnDia = aDiezmilesimas(gasto);
  return falla > (parte > deUnDia ? parte : deUnDia);
}

/**
 * Dice por qué faltó. Se anota como merma del momento en que se contó: con eso el conteo deja de tener faltante,
 * y lo contado no cambia.
 */
export const explicarDiferencia = definirComando({
  nombre: 'inventario.explicar',
  entidad: 'insumo',
  escribe: true,
  roles: DE_LA_COCINA_Y_EL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({ operacionId: id, motivoId: z.string().min(1).max(60) }),
  ejecutar: async (ctx: Contexto, { operacionId, motivoId }): Promise<OperacionHecha> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const visto = await repoConteos.leerConteo(tx, organizacionId, operacionId);
    if (visto === undefined || visto.sucursalId !== sucursalId) {
      throw noSePuede('Ese conteo ya no está: se deshizo o es de otra sucursal.');
    }
    const motivo = await motivoConocido(ctx, motivoId);
    const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
    const donde = { organizacionId, almacenId, empleadoId: empleoId, ahora };
    // Con la existencia apartada, nadie más lo explica a la vez.
    await repoExistencias.apartarExistencias(tx, donde, [visto.insumoId]);
    const conteo = await repoConteos.leerConteo(tx, organizacionId, operacionId);
    if (conteo === undefined || !conteo.diferencia.startsWith('-')) {
      throw noSePuede('En ese conteo no falta nada que explicar.');
    }
    const hecha = await anotar(ctx, 'merma', { hechaEn: conteo.contadoEn, motivo });
    await repoExistencias.moverExistencia(tx, donde, [
      {
        insumoId: conteo.insumoId,
        tipo: 'merma',
        cantidad: conteo.diferencia,
        operacionId: hecha.operacionId,
        referencia: { tipo: 'conteo', id: operacionId },
        motivo,
        ocurrioEn: conteo.contadoEn,
      },
    ]);
    ctx.auditar({ entidadId: conteo.insumoId, payload: { conteo: operacionId, motivo } });
    return hecha;
  },
});

/** Un motivo de la lista del negocio. */
export async function motivoConocido({ tx, ambito, ahora }: Contexto, motivoId: string): Promise<string> {
  const motivos = await repoConteos.motivosDeMerma(tx, ambito.organizacionId, ahora);
  if (!motivos.some((uno) => uno.id === motivoId)) throw noSePuede('Ese motivo ya no está en la lista.');
  return motivoId;
}

const LOS_PEORES = 5;

/** Cómo salió el conteo de un día de trabajo: qué faltó, qué sobró y cuánto vale. */
export const verResumenDelConteo = definirComando({
  nombre: 'inventario.resumen_del_conteo',
  entidad: 'insumo',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'inventario',
  entrada: z.object({ dia: z.iso.date().optional() }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { dia }): Promise<ResumenDelConteo> => {
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const contados = await repoConteos.diferenciasDelDia(tx, organizacionId, sucursalId, {
      ...ajustes,
      hoy: dia ?? ajustes.hoy,
    });
    const insumos = await repoInsumos.leerInsumos(tx, organizacionId, sucursalId);
    const todos = contados.map(({ centavos, ...uno }) => ({
      ...uno,
      centavos: centavos === null ? null : aNumero(centavos),
    }));
    const suma = (signo: 1 | -1) =>
      todos.reduce((total, { centavos }) => total + Math.max(0, signo * (centavos ?? 0)), 0);
    return {
      contados: todos.length,
      deCuantos: insumos.filter((uno) => uno.activo && uno.existencia !== null).length,
      faltaCentavos: suma(-1),
      sobraCentavos: suma(1),
      peores: todos
        .filter((uno) => uno.diferencia !== '0')
        .toSorted((a, b) => Math.abs(b.centavos ?? 0) - Math.abs(a.centavos ?? 0))
        .slice(0, LOS_PEORES),
    };
  },
});

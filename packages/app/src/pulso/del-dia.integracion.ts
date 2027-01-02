import type { LecturaDelPulso, ReporteDePeriodo } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { darPropina } from '../caja/propinas.ts';
import { fijarReglas } from '../caja/reglas.ts';
import { guardarPlatillo } from '../carta/platillos.ts';
import { guardarSeccion } from '../carta/secciones.ts';
import { verCartaParaEditar, verFichaDePlatillo } from '../carta/ver.ts';
import { fijarCocina, verAjustesDeCocina } from '../cocina/configurar.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { masDias } from '../inventario/ritmo.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regresarRenglon } from '../orden/regresar.ts';
import { ponerNombre } from '../personas/cambiar.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { laCocina } from '../pruebas/atender.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { corregirPago } from '../ventas/corregir.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verReporte, versionDelReporte } from '../ventas/reporte.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { LECTURAS } from './lecturas.ts';
import { contestar } from './pulso.ts';

/**
 * «El día» en el pulso: lo que se cobra, se cancela o se devuelve llega en la vuelta que sigue, y lo demás que dice, al minuto. Mientras
 * no cambia nada, no se vuelve a leer.
 */

const AGUA = 5_899;
const TACOS = 17_201;
const CENA = 2 * AGUA + TACOS;
const PROPINA = 1_000;
const UN_MINUTO = 60_000;
const HOY = { desde: 0, hasta: 0, con: 'horas' } as const;

let s: Servicio;
let tiene: string | undefined;
let visto: unknown;
let vendida: string;
let abierta: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  tiene = undefined;
  await como('Dueña').hace(abrirCaja, { fondoCentavos: 100_000 });
  vendida = await cena(1);
  await paga(vendida);
  abierta = await cena(2);
  // El reloj se queda quieto al empezar un minuto: así se ve qué llega solo y qué espera al que sigue.
  vi.useFakeTimers({ toFake: ['Date'], now: Math.ceil(Date.now() / UN_MINUTO) * UN_MINUTO });
});
afterEach(() => void vi.useRealTimers());
afterAll(cerrarDb);

const pasa = (ms: number) => void vi.setSystemTime(Date.now() + ms);

/** Cada cosa se hace un instante después que la de antes. */
const como = (quien: Quien = 'Dueña', ahora?: Date) => {
  if (vi.isFakeTimers()) pasa(100);
  return s.como(quien, { aparato: 'caja', autoriza: 'Dueña', ...(ahora && { ahora }) });
};
async function cena(mesa: number, ahora?: Date): Promise<string> {
  const mesera = como('Mesera', ahora);
  const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 });
  await mesera.hace(guardarRenglones, {
    cuentaId, agregar: [{ productoId: s.platillo('Agua'), cantidad: 2 }, { productoId: s.platillo('Tacos'), cantidad: 1 }],
  });
  await mesera.hace(enviarACocina, { cuentaId });
  return cuentaId;
}
const paga = (cuentaId: string, ahora?: Date) =>
  como('Dueña', ahora).hace(cobrar, { cuentaId, totalCentavos: CENA, pagos: [{ metodo: 'efectivo', montoCentavos: CENA, propinaCentavos: PROPINA }] });
const venta = (cuentaId: string) => como().hace(verVenta, { cuentaId });
/** Otra cuenta ya cobrada, con los tacos invitados y su queso fuera del almacén: desde aquí, ésa es la venta. `todo`: las aguas también. */
async function vendeInvitando(todo = false): Promise<void> {
  const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
  vendida = await cena(3);
  const { renglones } = await como().hace(verCuenta, { cuentaId: vendida });
  for (const { id, nombre } of renglones) {
    if (todo || nombre === 'Tacos') await como().hace(ponerCortesia, { cuentaId: vendida, lineaId: id, cortesia: { motivo: 'Tardó mucho' } });
  }
  const falta = todo ? 0 : 2 * AGUA;
  await como().hace(cobrar, { cuentaId: vendida, totalCentavos: falta, pagos: falta > 0 ? [{ metodo: 'efectivo', montoCentavos: falta }] : [] });
}
/** Los tacos de la venta se pueden volver a vender. */
async function losTacosVuelven() {
  const { renglones } = await como().hace(verCuenta, { cuentaId: vendida });
  return renglones.filter(({ nombre }) => nombre === 'Tacos').map(({ id }) => ({ renglonId: id, si: true }));
}
const cancela = (seVenden: readonly { readonly renglonId: string; readonly si: boolean }[] = []) =>
  como().hace(cancelarCobro, { cuentaId: vendida, motivo: 'Se arrepintió', seVenden: [...seVenden] });
/** Regresa unas aguas, o todo. Contesta con qué se deshace. */
async function devuelve(aguas?: number, seVenden: Awaited<ReturnType<typeof losTacosVuelven>> = []): Promise<string> {
  const { version, porDevolver } = await venta(vendida);
  const agua = porDevolver.find(({ cantidad }) => cantidad === 2)?.renglonId ?? '';
  const { operacionId } = await como().hace(devolverVenta, {
    cuentaId: vendida, version, todo: aguas === undefined, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
    renglones: aguas === undefined ? [] : [{ renglonId: agua, cantidad: aguas, seGuarda: false }], seVenden,
  });
  return operacionId;
}
const esDeHace = (dias: number, cuentaId: string) => {
  const cuando = new Date(Date.now() - (dias * 24 + 1) * 60 * UN_MINUTO);
  return obtenerDb().updateTable('ordenes').set({ created_at: cuando, cerrada_en: cuando }).where('id', '=', cuentaId).execute();
};
async function corrige(metodo: 'efectivo' | 'tarjeta', propinaCentavos: number): Promise<void> {
  const { version, regresaPor } = await venta(vendida);
  await como().hace(corregirPago, { cuentaId: vendida, version, pagoId: regresaPor[0]?.pagoId ?? '', metodo, propinaCentavos });
}
const lineaDeTacos = async () => {
  const { id } = await obtenerDb()
    .selectFrom('orden_lineas').select('id')
    .where('orden_id', '=', abierta).where('producto_id', '=', s.platillo('Tacos'))
    .executeTakeFirstOrThrow();
  return { cuentaId: abierta, lineaId: id };
};
async function cambiaElPlatillo(cambio: object): Promise<void> {
  const id = s.platillo('Agua');
  const { version } = await como().hace(verFichaDePlatillo, { id });
  await como().hace(guardarPlatillo, { id, version, cambio });
}
const seccion = async (nombre: string) =>
  (await como().hace(verCartaParaEditar, {})).secciones.find((una) => una.nombre === nombre)?.id ?? '';

const ambitoDe = (quien: Quien) => {
  const suyo = s.negocio.equipo.find((uno) => uno.nombre === quien);
  return {
    organizacionId: s.negocio.organizacionId,
    sucursalId: s.negocio.sucursalId,
    terminalId: s.aparatos.caja,
    identidadId: suyo?.identidadId ?? '',
    empleoId: s.empleo(quien),
    rol: suyo?.rol ?? 'mesero',
  };
};
async function pregunta(quien: Quien, cuerpo: Record<string, unknown>, version?: string, lecturas = LECTURAS): Promise<LecturaDelPulso> {
  const pide = [{ accion: 'reporte' as const, cuerpo, ...(version !== undefined && { version }) }];
  const [una] = await contestar(pide, { ambito: ambitoDe(quien), correlationId: 'c', pimienta: 'p'.repeat(32) }, lecturas);
  if (una === undefined) throw new Error('No contestó.');
  return una;
}
const sinLaHora = ({ ahora: _, ...lo }: ReporteDePeriodo) => lo;
/** Una vuelta de la dueña: lo que llegó, o nada si sigue igual. */
async function vuelta(lecturas = LECTURAS) {
  const una = await pregunta('Dueña', HOY, tiene, lecturas);
  if ('igual' in una) {
    tiene = una.version ?? tiene;
    return null;
  }
  if (!('datos' in una)) throw new Error(JSON.stringify(una));
  tiene = una.version;
  return (visto = sinLaHora(una.datos as ReporteDePeriodo));
}
const verlo = async () => sinLaHora(await como().hace(verReporte, HOY));

type Cambios = Readonly<Record<string, () => Promise<unknown>>>;
const EN_LA_QUE_SIGUE: Cambios = {
  'se cobró una cuenta': () => paga(abierta),
  'se regresó un platillo de una venta': () => devuelve(1),
  'se canceló una venta completa': () => devuelve(),
  'se deshizo una devolución': async () => {
    const operacionId = await devuelve(1);
    await vuelta();
    await como().hace(deshacerOperacion, { operacionId });
  },
  'se regresó hoy algo que se vendió ayer': async () => {
    await esDeHace(1, vendida);
    await vuelta();
    await devuelve(1);
  },
  'se regresó hoy algo que se vendió hace cinco días': async () => {
    await esDeHace(5, vendida);
    await vuelta();
    await devuelve(1);
  },
  'de una venta de ayer se deshizo lo que se regresó y se regresó más, entre una vuelta y la que sigue': async () => {
    await esDeHace(1, vendida);
    const operacionId = await devuelve(1);
    await vuelta();
    await como().hace(deshacerOperacion, { operacionId });
    await devuelve(2);
  },
  'se devolvió una venta completa y lo invitado volvió al almacén': async () => {
    await vendeInvitando();
    await vuelta();
    await devuelve(undefined, await losTacosVuelven());
  },
  'se deshizo, y lo invitado volvió a salir': async () => {
    await vendeInvitando();
    const operacionId = await devuelve(undefined, await losTacosVuelven());
    await vuelta();
    await como().hace(deshacerOperacion, { operacionId });
  },
  'se canceló el cobro de una cuenta': () => cancela(),
  'se canceló una cuenta de $0, toda invitada': async () => {
    await vendeInvitando(true);
    await vuelta();
    await cancela(await losTacosVuelven());
  },
  'se corrigió la propina': () => corrige('efectivo', 2_500),
  'se corrigió con qué pagó': () => corrige('tarjeta', PROPINA),
  'se canceló un platillo de una cuenta que sigue abierta': async () =>
    como().hace(cancelarRenglon, { ...(await lineaDeTacos()), motivo: 'Se tardó' }),
  'el platillo cancelado regresó a su cuenta': async () => {
    const linea = await lineaDeTacos();
    await como().hace(cancelarRenglon, { ...linea, motivo: 'Se tardó' });
    await vuelta();
    await como().hace(regresarRenglon, linea);
  },
  'se canceló todo lo de una mesa y se soltó, entre una vuelta y la que sigue': async () => {
    const lineas = await obtenerDb().selectFrom('orden_lineas').select('id').where('orden_id', '=', abierta).execute();
    for (const { id } of lineas) await como().hace(cancelarRenglon, { cuentaId: abierta, lineaId: id, motivo: 'Se fueron' });
    await como().hace(liberarMesa, { mesaId: s.mesa(2) });
  },
};
const AL_MINUTO: Cambios = {
  'la propina era de otra persona': () =>
    como().hace(darPropina, { cuentas: [vendida], de: s.empleo('Mesera'), a: s.empleo('Otro mesero') }),
  'un platillo cambió de nombre': () => cambiaElPlatillo({ nombre: 'Agua de jamaica' }),
  'un platillo cambió de sección': async () => cambiaElPlatillo({ seccionId: await seccion('Fuertes') }),
  'una sección cambió de nombre': async () =>
    como().hace(guardarSeccion, { id: await seccion('Bebidas'), nombre: 'Para tomar' }),
  'una persona cambió de nombre': () => como().hace(ponerNombre, { persona: s.empleo('Mesera'), nombre: 'Lupita' }),
  'desde cuándo se atrasa una comanda': async () => {
    const { version } = await como().hace(verAjustesDeCocina, {});
    await como().hace(fijarCocina, { version, cambios: [{ que: 'minutos', apurar: 7, atrasada: 21 }] });
  },
};

describe('lo que cambia el día', () => {
  it.each(Object.entries(EN_LA_QUE_SIGUE))('%s: llega en la vuelta que sigue, una sola vez', async (_, hace) => {
    await vuelta();
    expect(await vuelta()).toBeNull();
    await hace();
    const antes = visto;
    const llego = await vuelta();
    expect(llego).toEqual(await verlo());
    expect(llego, 'y de verdad dice otra cosa').not.toEqual(antes);
    expect(await vuelta()).toBeNull();
  });

  it.each(Object.entries(AL_MINUTO))('%s: llega al minuto, una sola vez', async (_, hace) => {
    await vuelta();
    await hace();
    const antes = visto;
    pasa(UN_MINUTO);
    const llego = await vuelta();
    expect(llego).toEqual(await verlo());
    expect(llego, 'y de verdad dice otra cosa').not.toEqual(antes);
    expect(await vuelta()).toBeNull();
  });

  it('mientras no se cobra nada, en un minuto se ve su versión una vez y no se vuelve a leer, aunque el salón se mueva', async () => {
    await vuelta();
    const { reporte } = LECTURAS;
    const [version, corre] = [vi.fn(reporte.version), vi.fn(reporte.corre)];
    const contadas = { ...LECTURAS, reporte: { ...reporte, version, corre } };
    pasa(UN_MINUTO);
    for (let van = 0; van < 12; van++) {
      if (van === 3) await cena(3);
      expect(await vuelta(contadas)).toBeNull();
      pasa(4_000);
    }
    expect([version.mock.calls.length, corre.mock.calls.length]).toEqual([1, 0]);
  });
});

describe('lo que cambia con la hora', () => {
  const JUEVES = '2027-03-04';
  const son = (hora: string, dia = JUEVES) => new Date(`${dia}T${hora}-06:00`);
  const version = (ahora: Date) => como('Dueña', ahora).hace(versionDelReporte, HOY);
  const mueve = (cuentaId: string, cuando: Date) =>
    obtenerDb().updateTable('ordenes').set({ created_at: cuando, cerrada_en: cuando }).where('id', '=', cuentaId).execute();

  it('ayer a esta hora: cuenta al minuto en que ayer se vendió, y no en los demás', async () => {
    await mueve(vendida, son('19:40:20', masDias(JUEVES, -1)));
    const antes = await version(son('19:30:00'));
    expect(await version(son('19:40:59'))).toBe(antes);
    const despues = await version(son('19:41:00'));
    expect(despues).not.toBe(antes);
    expect(await version(son('23:10:00'))).toBe(despues);
  });

  it('lo que ayer se devolvió, igual: al minuto en que ayer se regresó', async () => {
    await mueve(vendida, son('19:00:00', masDias(JUEVES, -1)));
    await devuelve(1);
    await obtenerDb().updateTable('devoluciones').set({ created_at: son('20:10:20', masDias(JUEVES, -1)) }).where('orden_id', '=', vendida).execute();
    const antes = await version(son('20:00:00'));
    expect(await version(son('20:10:59'))).toBe(antes);
    expect(await version(son('20:11:00'))).not.toBe(antes);
  });

  it('lo que se sirve cuenta una vez por minuto, no en cada vuelta', async () => {
    await mueve(vendida, son('09:00:00'));
    const cuentaId = await cena(3, son('13:00:00'));
    const mueveLaCocina = async (hacia: 'listo' | 'entregado', ahora: Date) => {
      const { comandas } = await laCocina(como('Cocinero', ahora));
      const ids = comandas.filter((una) => una.cuentaId === cuentaId).flatMap(({ platillos }) => platillos.map(({ id }) => id));
      await como('Cocinero', ahora).hace(moverPlatillos, { platillos: [{ cuentaId, ids }], hacia });
    };
    await mueveLaCocina('listo', son('13:10:00'));
    const antes = await version(son('13:12:00'));
    await mueveLaCocina('entregado', son('13:12:10'));
    expect(await version(son('13:12:55'))).toBe(antes);
    const despues = await version(son('13:13:00'));
    expect(despues).not.toBe(antes);
    expect(await version(son('13:30:00'))).toBe(despues);
  });

  it('a las cinco empieza otro día', async () => {
    const noche = await version(son('23:59:00'));
    expect(await version(son('04:59:59', masDias(JUEVES, 1)))).toBe(noche);
    expect(await version(son('05:00:00', masDias(JUEVES, 1)))).not.toBe(noche);
  });
});

it('los demás reportes no tienen versión aparte, y siguen contestando «igual» si dicen lo mismo', async () => {
  for (const cuerpo of [{ desde: -1, hasta: -1, con: 'horas' }, { desde: -6, hasta: 0, con: 'costumbre' }, { desde: 0, hasta: 0 }]) {
    const primera = await pregunta('Dueña', cuerpo);
    if (!('datos' in primera)) throw new Error(JSON.stringify(primera));
    expect(await pregunta('Dueña', cuerpo, primera.version)).toEqual({ igual: true });
  }
});

it('la versión de hoy no contesta por otro periodo: si cambió algo de ayer, el de la semana se vuelve a leer', async () => {
  const SEMANA = { desde: -6, hasta: 0, con: 'costumbre' };
  await esDeHace(1, vendida);
  const primera = await pregunta('Dueña', SEMANA);
  if (!('datos' in primera)) throw new Error(JSON.stringify(primera));
  await obtenerDb().updateTable('pagos').set({ propina_centavos: 3_000n }).where('orden_id', '=', vendida).execute();
  expect(await pregunta('Dueña', SEMANA, primera.version)).toHaveProperty('datos');
});

it('a quien le toca contar a ciegas se le quita con qué han pagado, al minuto de que se prende', async () => {
  const primera = await pregunta('Gerente', HOY);
  if (!('datos' in primera)) throw new Error(JSON.stringify(primera));
  await como().hace(fijarReglas, { aCiegas: true });
  pasa(UN_MINUTO);
  const segunda = await pregunta('Gerente', HOY, primera.version);
  if (!('datos' in segunda)) throw new Error(JSON.stringify(segunda));
  expect([primera, segunda].map(({ datos }) => (datos as ReporteDePeriodo).formas.length)).toEqual([1, 0]);
});

it('quien no ve el día recibe el mismo «no», traiga la versión que traiga', async () => {
  await vuelta();
  for (const quien of ['Mesera', 'Cajero', 'Cocinero', 'Almacenista'] as const) {
    for (const version of [undefined, tiene]) {
      expect(await pregunta(quien, HOY, version), quien).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
  }
});

it('lo que se cobra en otra sucursal o en otro negocio no cuenta', async () => {
  await vuelta();
  const enLaOtra = (...ids: string[]) => obtenerDb().updateTable('ordenes').set({ sucursal_id: s.ajena.sucursalId }).where('id', 'in', ids).execute();
  const marca = () => LECTURAS.reporte.marca(ambitoDe('Dueña'), HOY);
  const antes = await marca();
  // En la otra sucursal se vende lo mismo: aquí ni la marca cambia. Y se cancela un platillo.
  const alla = await cena(3);
  await paga(alla);
  await enLaOtra(alla);
  expect(await marca()).toBe(antes);
  await como().hace(cancelarRenglon, { ...(await lineaDeTacos()), motivo: 'Se tardó' });
  await enLaOtra(abierta);
  const suyo = s;
  s = await servicioDePrueba();
  await como('Dueña').hace(abrirCaja, { fondoCentavos: 0 });
  await paga(await cena(1));
  s = suyo;
  expect(await vuelta()).toBeNull();
  pasa(UN_MINUTO);
  expect(await vuelta()).toBeNull();
});

import { randomUUID } from 'node:crypto';

import { cerrarDb, conTransaccion, obtenerDb, repoRenglones } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { archivarPlatillo, guardarPlatillo } from '../carta/platillos.ts';
import { abrirCaja } from '../caja/abrir.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { laCocina, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { guardarReceta } from '../recetas/guardar.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { cancelarRenglon } from './cancelar.ts';
import { enviarACocina } from './enviar.ts';
import { guardarRenglones } from './guardar.ts';
import { loQueCuestanHoy } from './lo-de-hoy.ts';
import { verCarta } from './ver-carta.ts';

afterAll(cerrarDb);

const CHICA = { id: randomUUID(), nombre: 'Chica', precioCentavos: 5_901, recetaPb: 10_000 };
const GRANDE = { id: randomUUID(), nombre: 'Grande', precioCentavos: 8_907, recetaPb: 15_000 };
const POR_KILO = { tipo: 'peso' as const, unidad: 'g' as const, minimo: '250', sugeridas: ['250', '500'] };
const KILO = 42_001;

let s: Servicio;
let cuentaId: string;
let chica: string;
let grande: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  // Los ids de las medidas los pone quien edita la carta: en cada negocio son otros.
  chica = randomUUID();
  grande = randomUUID();
  await cambiarCarta('Agua', { medidas: [{ ...CHICA, id: chica }, { ...GRANDE, id: grande }] });
  await cambiarCarta('Arrachera', { vende: POR_KILO, precioCentavos: KILO });
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
});

type CambioDeCarta = (typeof guardarPlatillo.entrada)['_input']['cambio'];
async function cambiarCarta(nombre: string, cambio: CambioDeCarta) {
  const gerente = s.como('Gerente');
  const { version } = await gerente.hace(verFichaDePlatillo, { id: s.platillo(nombre) });
  await gerente.hace(guardarPlatillo, { id: s.platillo(nombre), version, cambio });
}
type Pide = (typeof guardarRenglones.entrada)['_input'];
const guardar = async (pide: Omit<Pide, 'cuentaId'>) =>
  (await s.como('Mesera').hace(guardarRenglones, { cuentaId, ...pide })).cuenta.renglones;
const intenta = (pide: object) => s.como('Mesera').intenta(guardarRenglones, { cuentaId, ...pide });
const agua = (mas: object = {}) => ({ productoId: s.platillo('Agua'), cantidad: 1, ...mas });
const carne = (peso?: number, mas: object = {}) => ({
  productoId: s.platillo('Arrachera'),
  cantidad: 1,
  opciones: [s.opcion('Término · Medio')],
  ...(peso !== undefined && { peso }),
  ...mas,
});
const enCocina = async () => {
  await s.como('Mesera').hace(enviarACocina, { cuentaId });
  return (await laCocina(s.como('Cocinero'))).comandas.flatMap((una) => una.platillos);
};
const costos = async () =>
  (
    await obtenerDb()
      .selectFrom('orden_lineas')
      .select('costo_unitario_centavos as costo')
      .where('orden_id', '=', cuentaId)
      .orderBy('orden_visual')
      .execute()
  ).map(({ costo }) => Number(costo));
const noVale = regla('OPCION_NO_VALIDA');

describe('con medidas', () => {
  it('la carta las trae, y dice qué se vende por peso', async () => {
    const { categorias } = await s.como('Mesera').hace(verCarta, {});
    const platillos = categorias.flatMap((una) => una.platillos);
    const suyo = (nombre: string) => platillos.find((uno) => uno.nombre === nombre);
    expect(suyo('Agua')).toMatchObject({
      precioCentavos: 5_901,
      vende: { tipo: 'pieza' },
      medidas: [{ id: chica, nombre: 'Chica', precioCentavos: 5_901 }, { id: grande, nombre: 'Grande', precioCentavos: 8_907 }],
    });
    // Cuánta receta lleva cada una no es de quien pide ni de quien cocina.
    expect(JSON.stringify(categorias)).not.toMatch(/receta|costo|margen|ganancia/i);
    expect(suyo('Arrachera')).toMatchObject({ precioCentavos: KILO, vende: POR_KILO, medidas: [] });
    expect(suyo('Sopa')).toMatchObject({ vende: { tipo: 'pieza' }, medidas: [] });
  });

  it('sin decirla va la de siempre; con ella, cuesta lo suyo', async () => {
    expect(await guardar({ agregar: [agua(), agua({ cantidad: 2, medidaId: grande })] })).toMatchObject([
      { precioCentavos: 5_901, medida: { id: chica, nombre: 'Chica' }, peso: null, paraLlevar: false },
      { precioCentavos: 8_907, importeCentavos: 17_814, medida: { id: grande, nombre: 'Grande' } },
    ]);
  });

  it('se cambia antes de mandar, y la de otro platillo no vale', async () => {
    const [renglon] = await guardar({ agregar: [agua({ nota: 'sin hielo' })] });
    const lineaId = renglon?.id ?? '';
    expect(await guardar({ cambiar: [{ lineaId, medidaId: grande }] })).toMatchObject([
      { precioCentavos: 8_907, nota: 'sin hielo', medida: { nombre: 'Grande' } },
    ]);
    // Cambiar cuántas no toca la medida.
    expect(await guardar({ cambiar: [{ lineaId, cantidad: 3 }] })).toMatchObject([
      { cantidad: 3, importeCentavos: 26_721, medida: { nombre: 'Grande' } },
    ]);
    expect(await intenta({ agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1, medidaId: chica }] })).toMatchObject(noVale);
    expect(await intenta({ cambiar: [{ lineaId, medidaId: randomUUID() }] })).toMatchObject(noVale);
  });

  it('si la carta ya no tiene su medida, vale lo que valía', async () => {
    await guardar({ agregar: [agua({ medidaId: grande })] });
    await cambiarCarta('Agua', { medidas: [] });
    expect(await guardar({ agregar: [agua()] })).toMatchObject([
      { precioCentavos: 8_907, medida: { nombre: 'Grande' } },
      { medida: null },
    ]);
  });
});

describe('por peso', () => {
  it('vale el kilo por lo que pesó, redondeado una vez, y luego sus opciones', async () => {
    const queso = [s.opcion('Término · Medio'), s.opcion('Extras · Queso')];
    // 735 g de $420.01 son $308.70735.
    expect(await guardar({ agregar: [carne(735), carne(735, { opciones: queso })] })).toMatchObject([
      { precioCentavos: 30_871, importeCentavos: 30_871, cantidad: 1, peso: { cuanto: 735, unidad: 'g' }, medida: null },
      { precioCentavos: 34_421, peso: { cuanto: 735 } },
    ]);
  });

  it('el precio que el motor viejo guardó por gramo se cobra por lo que pesó', async () => {
    await obtenerDb()
      .updateTable('productos')
      .set({
        unidad_variable: 'g',
        precio_por_unidad_variable_centavos: 42n,
        cantidad_minima_variable: '250',
        cantidad_maxima_variable: '2000',
        presets_variable: JSON.stringify([250, 500]),
      })
      .where('id', '=', s.platillo('Arrachera'))
      .execute();
    expect(await guardar({ agregar: [carne(350)] })).toMatchObject([
      { precioCentavos: 14_700, importeCentavos: 14_700, cantidad: 1, peso: { cuanto: 350, unidad: 'g' } },
    ]);
  });

  it('sin peso, con menos del mínimo o dos en un renglón, no', async () => {
    expect(await intenta({ agregar: [carne()] })).toMatchObject(noVale);
    expect(await intenta({ agregar: [carne(249)] })).toMatchObject(noVale);
    expect(await intenta({ agregar: [carne(500, { cantidad: 2 })] })).toMatchObject(noVale);
    expect(await intenta({ agregar: [carne(500.5)] })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    expect(await intenta({ agregar: [agua({ peso: 500 })] })).toMatchObject(noVale);
    const [renglon] = await guardar({ agregar: [carne(250)] });
    expect(await intenta({ cambiar: [{ lineaId: renglon?.id, cantidad: 2 }] })).toMatchObject(noVale);
  });

  it('se vuelve a pesar, y mientras no se manda vale el kilo de hoy', async () => {
    const [renglon] = await guardar({ agregar: [carne(300)] });
    const lineaId = renglon?.id ?? '';
    expect(await guardar({ cambiar: [{ lineaId, peso: 1_000 }] })).toMatchObject([
      { precioCentavos: KILO, peso: { cuanto: 1_000 }, opciones: [{ grupo: 'Término' }] },
    ]);
    await cambiarCarta('Arrachera', { precioCentavos: 50_000 });
    expect(await guardar({ cambiar: [{ lineaId, nota: 'jugosa' }] })).toMatchObject([
      { precioCentavos: 50_000, nota: 'jugosa', peso: { cuanto: 1_000 } },
    ]);
  });
});

describe('en cocina', () => {
  it('dice la medida, el peso y si se empaca', async () => {
    const [aguas] = await guardar({
      agregar: [
        agua({ medidaId: grande }),
        agua({ medidaId: grande }),
        agua({ medidaId: chica }),
        agua({ medidaId: grande, paraLlevar: true }),
        carne(300),
        carne(300),
      ],
    });
    expect(aguas?.paraLlevar).toBe(false);
    // La barra y la cocina llevan cada una su comanda.
    const platillos = await enCocina();
    const barra = platillos.filter(({ nombre }) => nombre === 'Agua');
    expect(barra).toMatchObject([
      { medida: { nombre: 'Grande' }, peso: null, paraLlevar: false },
      { medida: { nombre: 'Grande' } },
      { medida: { nombre: 'Chica' } },
      { medida: { nombre: 'Grande' }, paraLlevar: true },
    ]);
    const pesada = { medida: null, peso: { cuanto: 300, unidad: 'g' } };
    expect(platillos.filter(({ nombre }) => nombre === 'Arrachera')).toMatchObject([pesada, pesada]);
  });

  it('al cancelar unas piezas, las canceladas y las que quedan siguen diciendo lo mismo', async () => {
    const [renglon] = await guardar({ agregar: [agua({ cantidad: 3, medidaId: grande, paraLlevar: true })] });
    await enCocina();
    const { cuenta } = await s.como('Gerente').hace(cancelarRenglon, {
      cuentaId,
      lineaId: renglon?.id ?? '',
      piezas: 1,
      motivo: 'Ya no lo quiso',
    });
    const igual = { medida: { nombre: 'Grande' }, paraLlevar: true };
    expect(cuenta.renglones).toMatchObject([
      { cantidad: 2, importeCentavos: 17_814, ...igual },
      { cantidad: 1, ...igual, cancelado: { motivo: 'Ya no lo quiso' } },
    ]);
    const platillos = (await laCocina(s.como('Cocinero'))).comandas.flatMap((una) => una.platillos);
    expect(platillos).toHaveLength(2);
    for (const uno of platillos) expect(uno).toMatchObject(igual);
  });
});

describe('lo que cuesta', () => {
  it('sale de la receta de ese momento, según la medida o lo que pesó', async () => {
    const limon = await insumo(s, 'Limón', { hay: '1000', costoCentavos: 10_000 });
    const res = await insumo(s, 'Res', { hay: '10000', costoCentavos: 200_000 });
    await receta(s, 'Agua', [[limon, '33']]);
    await receta(s, 'Arrachera', [[res, '1100']]);
    await guardar({
      agregar: [
        agua(),
        agua({ medidaId: grande }),
        carne(735),
        // Sin receta, el de la carta.
        { productoId: s.platillo('Sopa'), cantidad: 1 },
      ],
    });
    // 33 g a 10 centavos; vez y media; 1.1 kg a 20 centavos el gramo, por 0.735.
    expect(await costos()).toEqual([330, 495, 16_170, 3_000]);
  });

  it('el empaque cuenta si se lo llevan, en la mesa o en un pedido', async () => {
    const vaso = await insumo(s, 'Vaso', { unidad: 'pieza', hay: '100', costoCentavos: 20_000 });
    await s.como('Gerente').hace(guardarReceta, {
      de: { tipo: 'platillo', id: s.platillo('Agua') },
      version: 1,
      rinde: '1',
      renglones: [{ de: { tipo: 'insumo', id: vaso }, cantidad: '1', mermaPb: 0, cuando: 'llevar' }],
    });
    await guardar({ agregar: [agua(), agua({ paraLlevar: true }), agua({ medidaId: grande, paraLlevar: true })] });
    // Lo que come aquí no gasta nada, y la grande lleva el mismo vaso.
    expect(await costos()).toEqual([0, 200, 200]);
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    ({ id: cuentaId } = await s.como('Mesera').hace(abrirParaLlevar, {}));
    await guardar({ agregar: [agua()] });
    expect(await costos()).toEqual([200]);
  });
});

describe('cuánto cuestan hoy unos renglones', () => {
  /** Lo que diría hoy la carta de cada renglón, en su orden. Nulo: ya no sabe. */
  const hoy = () =>
    conTransaccion(async (tx) => {
      const { organizacionId, sucursalId } = s.negocio;
      const ctx = { tx, ahora: new Date(), ambito: { organizacionId, empleoId: null } };
      const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
      const cuestan = await loQueCuestanHoy(ctx, { sucursalId, paraLlevar: false }, renglones);
      return renglones.map(({ id }) => cuestan.get(id) ?? null);
    });
  const loDeAntes = async () =>
    (await s.como('Mesera').hace(verCuenta, { cuentaId })).renglones.map(({ precioCentavos }) => precioCentavos);

  it('con su medida, su peso y sus opciones, y sin escribir nada', async () => {
    const limon = await insumo(s, 'Limón', { hay: '1000', costoCentavos: 10_000 });
    await guardar({
      agregar: [
        agua({ cantidad: 2, medidaId: grande }),
        carne(735, { opciones: [s.opcion('Término · Medio'), s.opcion('Extras · Queso')] }),
      ],
    });
    await receta(s, 'Agua', [[limon, '33']]);
    await cambiarCarta('Agua', { medidas: [{ ...CHICA, id: chica }, { ...GRANDE, id: grande, precioCentavos: 9_907 }] });
    await cambiarCarta('Arrachera', { precioCentavos: 50_001 });
    expect(await hoy()).toMatchObject([
      // De una pieza: quien pregunta sabe cuántas son.
      { precioCentavos: 9_907n, costoCentavos: 495n, medida: { id: grande }, peso: null },
      // 735 g de $500.01 son $367.50735, y el queso.
      { precioCentavos: 40_301n, peso: { cuanto: 735, precioCentavos: 50_001n } },
    ]);
    expect(await loDeAntes()).toEqual([8_907, 34_421]);
    // Al tocar la cuenta sí se escribe.
    await guardar({});
    expect(await loDeAntes()).toEqual([9_907, 40_301]);
  });

  it('el que la carta ya no sabe cotizar no viene, y no estorba a los demás', async () => {
    await guardar({
      agregar: [agua({ medidaId: grande }), { productoId: s.platillo('Sopa'), cantidad: 1 }, carne(500)],
    });
    await cambiarCarta('Agua', { medidas: [{ ...CHICA, id: chica }, { ...GRANDE, id: randomUUID(), nombre: 'Jarra' }] });
    await s.como('Gerente').hace(archivarPlatillo, { id: s.platillo('Sopa') });
    expect(await hoy()).toMatchObject([null, null, { precioCentavos: 21_001n }]);
  });
});

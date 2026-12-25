import { randomUUID } from 'node:crypto';

import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verCocina } from '../cocina/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { verCarta } from '../orden/ver-carta.ts';
import { insumo, receta } from '../pruebas/almacen.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { agotar } from './agotar.ts';
import { fijarFotosDeLaCarta } from './fotos.ts';
import { guardarGrupo } from './grupos.ts';
import { ordenarCarta } from './ordenar.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo, volverPlatillo } from './platillos.ts';
import { verCartaParaEditar, verFichaDePlatillo } from './ver.ts';

/** La carta: lo que se edita de un platillo, y lo que ve quien toma la orden. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const gerente = () => s.como('Gerente');
const invalido = regla('CATALOGO_INVALIDO');
const conflicto = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };
const sinPermiso = { ok: false, error: { codigo: 'SIN_PERMISO' } };
const malEscrito = { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } };

const verla = () => gerente().hace(verCartaParaEditar, {});
const ficha = (nombre: string) => gerente().hace(verFichaDePlatillo, { id: s.platillo(nombre) });
const guardar = async (nombre: string, cambio: unknown, version?: number) =>
  gerente().intenta(guardarPlatillo, {
    id: s.platillo(nombre),
    version: version ?? (await ficha(nombre)).version,
    cambio,
  });
const seccion = async (nombre: string) => {
  const suya = (await verla()).secciones.find((una) => una.nombre === nombre);
  if (suya === undefined) throw new Error(`No está ${nombre} en la carta.`);
  return suya;
};
const estacion = async (nombre: string) => {
  const suya = (await verla()).estaciones.find((una) => una.nombre === nombre);
  if (suya === undefined) throw new Error(`No hay estación ${nombre}.`);
  return suya.id;
};
const enOrden = async (nombre: string) =>
  (await s.como('Mesera').hace(verCarta, {})).categorias
    .flatMap((una) => una.platillos)
    .find((uno) => uno.nombre === nombre);
const pedir = async (mesa: number, nombre: string, opciones: readonly string[] = []) => {
  const mesera = s.como('Mesera');
  const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 1 });
  return mesera.intenta(guardarRenglones, {
    cuentaId,
    agregar: [{ productoId: s.platillo(nombre), cantidad: 1, opciones }],
  });
};
const chica = (precioCentavos: number) => ({ id: randomUUID(), nombre: 'Chica', precioCentavos, recetaPb: 10_000 });
const grande = (precioCentavos: number) => ({ id: randomUUID(), nombre: 'Grande', precioCentavos, recetaPb: 15_000 });

describe('la carta para editar', () => {
  it('trae cada parte en su orden, con su estación, y lo que le falta a cada platillo', async () => {
    const carne = await insumo(s, 'Carne', { hay: '1000', costoCentavos: 20_000 });
    const sal = await insumo(s, 'Sal', { hay: '500' });
    await receta(s, 'Tacos', [[carne, '200']]);
    await receta(s, 'Sopa', [[sal, '5']]);
    const carta = await verla();
    expect(carta.secciones.map((una) => una.nombre)).toEqual(['Entradas', 'Fuertes', 'Bebidas', 'Caja']);
    expect(carta.estaciones[0]).toMatchObject({ nombre: 'Línea' });
    const [entradas, fuertes] = carta.secciones;
    // Sin estación propia, una parte de la carta va a la general.
    expect(entradas).toMatchObject({
      estacionId: await estacion('Línea'),
      platillos: [{ nombre: 'Sopa', falta: 'costo', costoCentavos: null, alcanzaPara: 100 }],
    });
    expect(fuertes).toMatchObject({
      estacionId: await estacion('Brasa'),
      platillos: [
        { nombre: 'Arrachera', precioCentavos: 38_500, falta: 'receta', costoCentavos: null, alcanzaPara: null },
        { nombre: 'Tacos', falta: null, costoCentavos: 4_000, alcanzaPara: 5, agotado: false },
      ],
    });
    expect(carta.grupos).toMatchObject([
      { nombre: 'Extras', minimo: 0, maximo: null, loUsan: [{ nombre: 'Arrachera' }, { nombre: 'Tacos' }] },
      { nombre: 'Término', minimo: 1, maximo: 1, opciones: [{ nombre: 'Medio' }, { nombre: 'Bien cocido' }] },
    ]);
    expect(carta).toMatchObject({ fotos: 'sin', archivados: [] });
  });

  it('sólo la ve y la cambia gerencia', async () => {
    const id = s.platillo('Sopa');
    for (const quien of ['Cajero', 'Mesera', 'Cocinero', 'Almacenista'] as const) {
      const suya = s.como(quien);
      expect(await suya.intenta(verCartaParaEditar, {})).toMatchObject(sinPermiso);
      expect(await suya.intenta(guardarPlatillo, { id, version: 1, cambio: { nombre: 'Otra' } })).toMatchObject(sinPermiso);
      expect(await suya.intenta(fijarFotosDeLaCarta, { fotos: 'foto' })).toMatchObject(sinPermiso);
    }
  });

  it('cómo se enseña es uno para todo el negocio', async () => {
    await gerente().hace(fijarFotosDeLaCarta, { fotos: 'mancha' });
    expect(await verla()).toMatchObject({ fotos: 'mancha' });
  });

  it('nada de otro negocio se ve ni se toca', async () => {
    const otro = await servicioDePrueba();
    const id = otro.platillo('Sopa');
    expect(await gerente().intenta(verFichaDePlatillo, { id })).toMatchObject(invalido);
    expect(await gerente().intenta(guardarPlatillo, { id, version: 1, cambio: { nombre: 'Mía' } })).toMatchObject(invalido);
    expect(await gerente().intenta(archivarPlatillo, { id })).toMatchObject(invalido);
    expect(await gerente().intenta(agotar, { tipo: 'platillo', id, agotado: true })).toMatchObject(invalido);
    const opcion = otro.opcion('Extras · Queso');
    expect(await gerente().intenta(agotar, { tipo: 'opcion', id: opcion, agotado: true })).toMatchObject(invalido);
    const { grupos, estaciones } = await otro.como('Gerente').hace(verCartaParaEditar, {});
    expect(await guardar('Sopa', { grupoIds: [grupos[0]?.id] })).toMatchObject(invalido);
    expect(await guardar('Sopa', { estacionId: estaciones[0]?.id })).toMatchObject(invalido);
    expect(await otro.como('Gerente').hace(verFichaDePlatillo, { id })).toMatchObject({ nombre: 'Sopa', version: 1 });
  });
});

describe('un platillo nuevo', () => {
  const crear = async (nombre: string, en: string, precioCentavos = 9_000) =>
    gerente().intenta(crearPlatillo, { nombre, precioCentavos, seccionId: (await seccion(en)).id });

  it('pide nombre y precio; lo demás lo toma de los que ya están en su parte de la carta', async () => {
    const barra = await estacion('Barra');
    for (const nombre of ['Arrachera', 'Tacos']) {
      await guardar(nombre, { estacionId: barra, seVe: { puntoDeVenta: true, portal: false } });
    }
    const hecho = await crear('Costilla', 'Fuertes');
    const { grupos } = await verla();
    expect(hecho).toMatchObject({
      ok: true,
      datos: {
        nombre: 'Costilla',
        precioCentavos: 9_000,
        estacionId: barra,
        // Sólo Extras lo tienen todos: el término es de la arrachera.
        grupoIds: [grupos.find((uno) => uno.nombre === 'Extras')?.id],
        seVe: { puntoDeVenta: true, portal: false },
        falta: 'receta',
        version: 1,
      },
    });
    expect((await seccion('Fuertes')).platillos.map((uno) => uno.nombre)).toEqual(['Arrachera', 'Tacos', 'Costilla']);
    expect(await enOrden('Costilla')).toMatchObject({ precioCentavos: 9_000 });
  });

  it('dos con el mismo nombre no caben en la misma parte; ni uno sin precio', async () => {
    expect(await crear('  TACOS ', 'Fuertes')).toMatchObject(invalido);
    expect(await crear('Tacos', 'Entradas')).toMatchObject({ ok: true });
    expect(await crear('Gratis', 'Entradas', 0)).toMatchObject(malEscrito);
  });
});

describe('la ficha', () => {
  it('guarda sólo lo que cambió y la devuelve entera', async () => {
    const antes = await ficha('Tacos');
    const hecho = await guardar('Tacos', { descripcion: 'De arrachera', marcas: ['popular', 'picante'], precioCentavos: 18_000 });
    expect(hecho).toMatchObject({
      ok: true,
      datos: {
        ...antes,
        descripcion: 'De arrachera',
        marcas: ['popular', 'picante'],
        precioCentavos: 18_000,
        precioAnterior: { centavos: 17_201 },
        version: expect.any(Number),
      },
    });
    expect(await guardar('Tacos', {}, antes.version)).toMatchObject(malEscrito);
    expect(await guardar('Tacos', { precioCentavos: 0 })).toMatchObject(malEscrito);
    expect(await guardar('Tacos', { precio: 100 })).toMatchObject(malEscrito);
  });

  it('si otro la cambió mientras tanto, no se le encima', async () => {
    const { version } = await ficha('Tacos');
    await guardar('Tacos', { nombre: 'Tacos de res' });
    expect(await guardar('Tacos', { nombre: 'Taquitos' }, version)).toMatchObject(conflicto);
    expect(await ficha('Tacos')).toMatchObject({ nombre: 'Tacos de res' });
  });

  it('cambiar un precio no toca lo que ya se pidió', async () => {
    const cuenta = await atender(s, 1, [['Tacos', 2]]);
    await guardar('Tacos', { precioCentavos: 20_000 });
    const mesera = s.como('Mesera');
    const { cuenta: despues } = await mesera.hace(guardarRenglones, {
      cuentaId: cuenta.id,
      agregar: [{ productoId: s.platillo('Tacos'), cantidad: 1 }],
    });
    expect(despues.renglones.map((uno) => uno.precioCentavos)).toEqual([17_201, 20_000]);
  });

  it('su estación, sólo si es otra que la de su parte de la carta', async () => {
    const [brasa, barra] = [await estacion('Brasa'), await estacion('Barra')];
    expect(await guardar('Tacos', { estacionId: barra })).toMatchObject({ datos: { estacionId: barra } });
    await atender(s, 1, [['Tacos'], ['Sopa']]);
    const { comandas } = await s.como('Cocinero').hace(verCocina, {});
    expect(comandas.map((una) => una.estacion.nombre).sort()).toEqual(['Barra', 'Línea']);
    expect(await guardar('Tacos', { estacionId: brasa })).toMatchObject({ datos: { estacionId: null } });
    await guardar('Tacos', { estacionId: barra });
    // Al irse a Bebidas, que ya es de la barra, deja de ser una excepción.
    const { id: seccionId } = await seccion('Bebidas');
    expect(await guardar('Tacos', { seccionId })).toMatchObject({ datos: { seccionId, estacionId: null } });
  });

  it('a lo que no pasaba por cocina, elegirle estación lo manda a cocina', async () => {
    await guardar('Dulces', { estacionId: await estacion('Barra') });
    const cuenta = await atender(s, 1, [['Dulces']]);
    expect(cuenta.renglones).toMatchObject([{ ronda: 1 }]);
  });

  it('con medidas, su precio es el de la primera', async () => {
    const medidas = [chica(8_000), grande(12_000)];
    expect(await guardar('Agua', { medidas })).toMatchObject({ datos: { medidas, precioCentavos: 8_000 } });
    expect(await guardar('Agua', { precioCentavos: 9_000 })).toMatchObject(invalido);
    const alReves = [...medidas].reverse();
    expect(await guardar('Agua', { medidas: alReves })).toMatchObject({ datos: { medidas: alReves, precioCentavos: 12_000 } });
    expect(await guardar('Agua', { medidas: [] })).toMatchObject({ datos: { medidas: [], precioCentavos: 12_000 } });
    expect(await guardar('Agua', { medidas: [chica(8_000)] })).toMatchObject(malEscrito);
    expect(await guardar('Agua', { medidas: [chica(8_000), { ...grande(9_000), nombre: ' CHICA' }] })).toMatchObject(malEscrito);
    // Una medida de otro platillo no se puede traer.
    await guardar('Agua', { medidas });
    expect(await guardar('Sopa', { medidas })).toMatchObject(invalido);
  });

  it('por peso, el precio es del kilo; y no se mezcla con medidas', async () => {
    const vende = { tipo: 'peso', unidad: 'g', minimo: '250', sugeridas: ['250', '500', '1000'] };
    expect(await guardar('Arrachera', { vende, precioCentavos: 64_050 })).toMatchObject({
      datos: { vende, precioCentavos: 64_050, precioAnterior: null },
    });
    // Mientras Orden no sepa pesar, no se ofrece como si fuera por pieza.
    expect(await enOrden('Arrachera')).toBeUndefined();
    expect(await guardar('Arrachera', { precioCentavos: 70_010 })).toMatchObject({
      datos: { vende, precioCentavos: 70_010, precioAnterior: { centavos: 64_050 } },
    });
    expect(await guardar('Arrachera', { medidas: [chica(100), grande(200)] })).toMatchObject(invalido);
    expect(await guardar('Arrachera', { vende: { tipo: 'pieza' }, precioCentavos: 38_500 })).toMatchObject({
      datos: { vende: { tipo: 'pieza' }, precioCentavos: 38_500 },
    });
    expect(await enOrden('Arrachera')).toMatchObject({ precioCentavos: 38_500 });
  });

  it('al cambiar entre pieza, peso y volumen se dice el precio: el del kilo no es el de la pieza', async () => {
    const vende = (unidad: 'g' | 'ml', minimo = '250') => ({ tipo: 'peso', unidad, minimo, sugeridas: [] });
    expect(await guardar('Arrachera', { vende: vende('g') })).toMatchObject(invalido);
    expect(await guardar('Arrachera', { vende: vende('g'), precioCentavos: 64_000 })).toMatchObject({ ok: true });
    // Lo menos que se vende cambia sin tocar el precio.
    expect(await guardar('Arrachera', { vende: vende('g', '300') })).toMatchObject({ datos: { precioCentavos: 64_000 } });
    expect(await guardar('Arrachera', { vende: vende('ml') })).toMatchObject(invalido);
    expect(await guardar('Arrachera', { vende: { tipo: 'pieza' } })).toMatchObject(invalido);
    expect(await guardar('Arrachera', { vende: { tipo: 'pieza' }, precioCentavos: 38_500 })).toMatchObject({ ok: true });
    // Con medidas, el precio viene en cada una.
    await guardar('Arrachera', { vende: vende('g'), precioCentavos: 64_000 });
    const enMedidas = { vende: { tipo: 'pieza' }, medidas: [chica(30_000), grande(45_000)] };
    expect(await guardar('Arrachera', enMedidas)).toMatchObject({ datos: { precioCentavos: 30_000 } });
  });

  it('por peso, hasta un decimal: más no cabe, y se dice en vez de redondearlo', async () => {
    const vende = (minimo: string, ...sugeridas: string[]) => ({ tipo: 'peso', unidad: 'g', minimo, sugeridas });
    const pone = (como: object) => guardar('Arrachera', { vende: como, precioCentavos: 6_400_000 });
    for (const mala of [vende('0.04'), vende('12.34'), vende('12.5', '20.25')]) {
      expect(await pone(mala)).toMatchObject(invalido);
    }
    expect(await pone(vende('12.5', '20.5'))).toMatchObject({ datos: { vende: vende('12.5', '20.5') } });
    expect(await pone(vende('0.10'))).toMatchObject({ datos: { vende: vende('0.1') } });
  });

  it('por peso, lo que se cuida es lo menos que se vende', async () => {
    const grupo = {
      id: null,
      version: null,
      nombre: 'Sin guarnición',
      minimo: 0,
      maximo: null,
      opciones: [{ id: randomUUID(), nombre: 'Sola', precioCentavos: -15_000, gasta: [] }],
      soloEn: s.platillo('Arrachera'),
    };
    await gerente().hace(guardarGrupo, grupo);
    const vende = (minimo: string) => ({ tipo: 'peso', unidad: 'g', minimo, sugeridas: ['500'] });
    // A $640 el kilo, 250 g son $160 y 200 g son $128: menos que los $150 que quita la opción.
    expect(await guardar('Arrachera', { vende: vende('200'), precioCentavos: 64_000 })).toMatchObject(invalido);
    expect(await guardar('Arrachera', { vende: vende('250'), precioCentavos: 64_000 })).toMatchObject({ ok: true });
    expect(await guardar('Arrachera', { vende: vende('200') })).toMatchObject(invalido);
    expect(await guardar('Arrachera', { vende: vende('600') })).toMatchObject(malEscrito);
  });

  it('cuenta lo vendido en treinta días, sin lo cancelado', async () => {
    await atender(s, 1, [['Tacos', 3]]);
    const { id: cuentaId, renglones } = await atender(s, 2, [['Tacos', 2], ['Sopa'], ['Agua', 4]]);
    const agua = renglones.find((uno) => uno.nombre === 'Agua')?.id;
    await gerente().hace(cancelarRenglon, { cuentaId, lineaId: agua ?? '', motivo: 'Se equivocaron de mesa' });
    expect(await ficha('Tacos')).toMatchObject({ vendidosEnTreintaDias: 5 });
    expect(await ficha('Agua')).toMatchObject({ vendidosEnTreintaDias: 0 });
  });
});

describe('sacarlo, regresarlo y acomodarlo', () => {
  it('archivado no se pide, pero la cuenta que lo trae lo conserva', async () => {
    const id = s.platillo('Sopa');
    const cuenta = await atender(s, 1, [['Sopa']]);
    await gerente().hace(archivarPlatillo, { id });
    expect(await enOrden('Sopa')).toBeUndefined();
    expect(await pedir(2, 'Sopa')).toMatchObject({ ok: false });
    expect(await verla()).toMatchObject({ archivados: [{ id, nombre: 'Sopa', seccion: 'Entradas', precioCentavos: 9_633 }] });
    expect(await guardar('Sopa', { nombre: 'Crema' }, 2)).toMatchObject(invalido);
    expect(await gerente().intenta(archivarPlatillo, { id })).toMatchObject(invalido);
    const { cuenta: sigue } = await s.como('Mesera').hace(guardarRenglones, { cuentaId: cuenta.id });
    expect(sigue.totalCentavos).toBe(9_633);
    expect(await gerente().hace(volverPlatillo, { id })).toMatchObject({ nombre: 'Sopa' });
    expect(await enOrden('Sopa')).toMatchObject({ precioCentavos: 9_633 });
  });

  it('no vuelve si mientras tanto sus opciones lo dejarían sin precio', async () => {
    const id = s.platillo('Sopa');
    const opcion = { id: randomUUID(), nombre: 'Media orden', gasta: [] };
    const grupo = { nombre: 'Tamaño', minimo: 0, maximo: null, soloEn: null };
    const { id: grupoId } = await gerente().hace(guardarGrupo, {
      ...grupo, id: null, version: null, opciones: [{ ...opcion, precioCentavos: -1_000 }],
    });
    await guardar('Sopa', { grupoIds: [grupoId] });
    await gerente().hace(archivarPlatillo, { id });
    const queQuite = (precioCentavos: number, version: number) =>
      gerente().hace(guardarGrupo, { ...grupo, id: grupoId, version, opciones: [{ ...opcion, precioCentavos }] });
    await queQuite(-9_633, 1);
    expect(await gerente().intenta(volverPlatillo, { id })).toMatchObject(invalido);
    expect(await verla()).toMatchObject({ archivados: [{ id }] });
    await queQuite(-9_632, 2);
    expect(await gerente().intenta(volverPlatillo, { id })).toMatchObject({ ok: true });
  });

  it('no vuelve si otro ya tomó su nombre', async () => {
    const id = s.platillo('Sopa');
    await gerente().hace(archivarPlatillo, { id });
    const { id: seccionId } = await seccion('Entradas');
    await gerente().hace(crearPlatillo, { nombre: 'Sopa', precioCentavos: 100, seccionId });
    expect(await gerente().intenta(volverPlatillo, { id })).toMatchObject(invalido);
  });

  it('se acomoda una parte entera, o no se acomoda', async () => {
    const { id: seccionId } = await seccion('Fuertes');
    const [arrachera, tacos] = [s.platillo('Arrachera'), s.platillo('Tacos')];
    const ordenar = (platilloIds: readonly string[]) => gerente().intenta(ordenarCarta, { seccionId, platilloIds });
    expect(await ordenar([tacos, arrachera])).toMatchObject({ ok: true });
    expect((await seccion('Fuertes')).platillos.map((uno) => uno.nombre)).toEqual(['Tacos', 'Arrachera']);
    expect(await ordenar([tacos])).toMatchObject(conflicto);
    expect(await ordenar([tacos, tacos])).toMatchObject(malEscrito);
    expect(await ordenar([tacos, arrachera, s.platillo('Sopa')])).toMatchObject(conflicto);
    // Alguien ya la había acomodado: quien la veía como antes no se le encima.
    const vieja = { seccionId, platilloIds: [arrachera, tacos], antes: [arrachera, tacos] };
    expect(await gerente().intenta(ordenarCarta, vieja)).toMatchObject(conflicto);
    expect(await gerente().intenta(ordenarCarta, { ...vieja, antes: [tacos, arrachera] })).toMatchObject({ ok: true });
  });
});

describe('lo que se acabó', () => {
  const seAcabo = (id: string, agotado = true, tipo: 'platillo' | 'opcion' = 'platillo') => ({ tipo, id, agotado });

  it('lo marca cualquiera del servicio, y dura hasta que termina el día', async () => {
    const id = s.platillo('Sopa');
    for (const quien of ['Cocinero', 'Cajero', 'Mesera', 'Gerente'] as const) {
      expect(await s.como(quien).hace(agotar, seAcabo(id))).toEqual({ id, agotado: true, tambien: [] });
      expect(await enOrden('Sopa')).toMatchObject({ agotado: true });
      expect(await s.como(quien).hace(agotar, seAcabo(id, false))).toMatchObject({ agotado: false });
    }
    expect(await s.como('Almacenista').intenta(agotar, seAcabo(id))).toMatchObject(sinPermiso);
    await gerente().hace(agotar, seAcabo(id));
    expect(await pedir(1, 'Sopa')).toMatchObject({ ok: false });
    const manana = s.como('Mesera', { ahora: new Date(Date.now() + 25 * 3_600_000) });
    const [entradas] = (await manana.hace(verCarta, {})).categorias;
    expect(entradas).toMatchObject({ platillos: [{ nombre: 'Sopa', agotado: false }] });
  });

  it('una opción agotada no se ofrece; si a un grupo obligatorio no le queda ninguna, se agota el platillo', async () => {
    const [medio, cocido, queso] = [
      s.opcion('Término · Medio'),
      s.opcion('Término · Bien cocido'),
      s.opcion('Extras · Queso'),
    ];
    const arrachera = s.platillo('Arrachera');
    expect(await gerente().hace(agotar, seAcabo(medio, true, 'opcion'))).toEqual({ id: medio, agotado: true, tambien: [] });
    expect(await pedir(1, 'Arrachera', [medio])).toMatchObject({ ok: false });
    expect(await pedir(2, 'Arrachera', [cocido])).toMatchObject({ ok: true });
    expect(await gerente().hace(agotar, seAcabo(cocido, true, 'opcion'))).toMatchObject({
      tambien: [{ id: arrachera, nombre: 'Arrachera' }],
    });
    // Los extras no obligan a nada: sin queso, los tacos se siguen pidiendo. Y la arrachera ya estaba detenida.
    expect(await gerente().hace(agotar, seAcabo(queso, true, 'opcion'))).toMatchObject({ tambien: [] });
    expect(await enOrden('Arrachera')).toMatchObject({ agotado: true });
    expect(await enOrden('Tacos')).toMatchObject({ agotado: false });
    expect(await pedir(3, 'Arrachera', [cocido])).toMatchObject({ ok: false });
    // Decir que sí hay no lo arregla: contesta cómo quedó de verdad.
    expect(await gerente().hace(agotar, seAcabo(arrachera, false))).toMatchObject({ agotado: true });
    await gerente().hace(agotar, seAcabo(medio, false, 'opcion'));
    expect(await enOrden('Arrachera')).toMatchObject({ agotado: false });
    const { grupos } = await verla();
    expect(grupos.find((uno) => uno.nombre === 'Término')?.opciones.map((una) => una.agotada)).toEqual([false, true]);
  });
});

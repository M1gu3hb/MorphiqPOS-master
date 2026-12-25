import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { noCuadra } from '../pruebas/almacen.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';

/** Inventario, recetas, compras y gastos por la puerta de verdad: con su sesión, su puesto y su clave. */

const PINES = { Mesera: '6293', Cajero: '5182', Gerente: '4071', Almacenista: '7318', Cocinero: '8526' };

/** Todas las de la familia: si se agrega una, aquí se pide también. */
const LEEN = [
  'inventario',
  'movimientos-de-insumo',
  'insumos-unidos',
  'por-contar',
  'resumen-del-conteo',
  'motivos-de-merma',
  'compras-y-gastos',
  'nota-propuesta',
  'categorias-de-gasto',
  'gastos-fijos',
  'por-pagar',
  'proveedores',
  'proveedor',
  'receta',
  'recetas-por-escribir',
  'preparaciones',
];
const ESCRIBEN = [
  'guardar-insumo',
  'archivar-insumo',
  'unir-insumos',
  'poner-costo',
  'anotar-conteo',
  'explicar-diferencia',
  'registrar-merma',
  'registrar-consumo',
  'registrar-entrada',
  'deshacer-operacion',
  'registrar-compra',
  'registrar-gasto',
  'guardar-categoria-de-gasto',
  'guardar-gasto-fijo',
  'archivar-gasto-fijo',
  'pagar',
  'mover-vencimiento',
  'guardar-proveedor',
  'archivar-proveedor',
  'guardar-receta',
  'guardar-preparacion',
];

let s: Servicio;
let puerta: ReturnType<typeof crearPuerta>;
const vistas = new Set<string>();

beforeEach(async () => {
  s = await servicioDePrueba();
  vistas.clear();
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  puerta = crearPuerta(RUTAS, () => entorno);
  for (const [nombre, pin] of Object.entries(PINES)) {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
  }
});
afterAll(cerrarDb);

const entra = async (quien: keyof typeof PINES) => {
  const aparato = navegadorEn(puerta, crypto.randomUUID());
  expect((await aparato.entrar(PINES[quien])).estado).toBe(200);
  return aparato;
};
type Aparato = Awaited<ReturnType<typeof entra>>;

/** Lo pide, exige que salga bien y devuelve sus datos, que en cada ruta son otros. */
const pide = async (aparato: Aparato, accion: string, entrada: unknown = {}): Promise<any> => {
  vistas.add(accion);
  const clave = ESCRIBEN.includes(accion) ? crypto.randomUUID() : undefined;
  const { estado, cuerpo } = await aparato.pedir(accion, entrada, clave);
  expect([accion, estado, cuerpo.ok ? null : cuerpo.error]).toEqual([accion, 200, null]);
  return cuerpo.ok ? cuerpo.datos : undefined;
};

const nuevo = (nombre: string) => ({
  id: null,
  version: null,
  nombre,
  unidad: 'g',
  categoria: null,
  lugarId: null,
  proveedorId: null,
  presentaciones: [],
  minimo: null,
  llevaCuenta: true,
});
const proveedor = (nombre: string) => ({
  id: null,
  version: null,
  nombre,
  telefono: null,
  contacto: null,
  vieneLos: [],
  diasDeCredito: 0,
});

it('sin sesión, nadie; y a un mesero no le toca ninguna', async () => {
  const nadie = navegadorEn(puerta, crypto.randomUUID());
  const mesera = await entra('Mesera');
  for (const accion of [...LEEN, ...ESCRIBEN]) {
    expect([accion, (await nadie.pedir(accion, {}, crypto.randomUUID())).estado]).toEqual([accion, 401]);
    // Deshacer lo piden todos: a quién le toca depende de lo que fue, y se ve abajo con una merma.
    const espera = accion === 'deshacer-operacion' ? 400 : 403;
    expect([accion, (await mesera.pedir(accion, {}, crypto.randomUUID())).estado]).toEqual([accion, espera]);
  }
});

it('las que escriben piden su clave, y con la misma no se hacen dos veces', async () => {
  const gerente = await entra('Gerente');
  for (const accion of ESCRIBEN) {
    expect([accion, (await gerente.pedir(accion, {})).estado]).toEqual([accion, 400]);
  }
  const { id: insumoId } = await pide(gerente, 'guardar-insumo', nuevo('Jitomate'));
  const entrada = { insumoId, cantidad: '500', costoCentavos: 1_000, nota: null, hechoEn: new Date().toISOString() };
  const [una, otra] = [
    await gerente.pedir('registrar-entrada', entrada, 'la-misma-clave'),
    await gerente.pedir('registrar-entrada', entrada, 'la-misma-clave'),
  ];
  expect(una.cuerpo).toMatchObject({ ok: true });
  expect(otra.cuerpo).toMatchObject({ ok: true, datos: una.cuerpo.ok ? una.cuerpo.datos : null });
  expect(await pide(gerente, 'inventario')).toMatchObject({ insumos: [{ existencia: '500' }] });
});

it('un día de almacén completo, ruta por ruta, y todo cuadra', async () => {
  const [gerente, almacen, cocina, cajero] = [
    await entra('Gerente'),
    await entra('Almacenista'),
    await entra('Cocinero'),
    await entra('Cajero'),
  ];
  const { cajaId } = await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 200_000 });
  const ahora = () => new Date().toISOString();
  await pide(gerente, 'compras-y-gastos');
  // Hoy o ayer en cualquier zona de México: nunca un día que todavía no llega.
  const fecha = new Date(Date.now() - 12 * 3_600_000).toISOString().slice(0, 10);

  // El almacén.
  const { id: carne } = await pide(almacen, 'guardar-insumo', nuevo('Carne'));
  const { id: repetida } = await pide(almacen, 'guardar-insumo', nuevo('Carne de res'));
  const { id: sobra } = await pide(almacen, 'guardar-insumo', nuevo('Sobra'));
  await pide(almacen, 'poner-costo', { insumoId: carne, centavos: 18_000, por: '1000' });
  const { id: huerta } = await pide(almacen, 'guardar-proveedor', proveedor('La Huerta'));
  const { id: otro } = await pide(almacen, 'guardar-proveedor', proveedor('Otro'));

  // La nota: la mitad del cajón, hasta el límite de la caja, y lo demás a deber.
  const compra = {
    proveedor: { id: huerta },
    fecha,
    folio: 'A-1',
    renglones: [{ de: { insumoId: carne }, presentacion: null, cuantas: '5000', totalCentavos: 90_000 }],
    descuentoCentavos: 0,
    pagos: [{ forma: 'efectivo', cajaId, centavos: 60_000 }],
    venceEn: fecha,
    foto: null,
  };
  expect((await almacen.pedir('registrar-compra', compra, crypto.randomUUID())).cuerpo).toMatchObject({
    error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } },
  });
  await pide(almacen, 'registrar-compra', { ...compra, pinDeGerencia: PINES.Gerente });
  await pide(cajero, 'nota-propuesta', { proveedorId: huerta });
  const debe = await pide(cajero, 'por-pagar');
  expect(debe).toMatchObject({ debeCentavos: 30_000, cajas: [{ id: cajaId, efectivoCentavos: 140_000 }] });
  const [{ id: documentoId }] = debe.documentos;
  await pide(almacen, 'mover-vencimiento', { documentoId, vence: fecha });
  await pide(gerente, 'pagar', {
    proveedorId: huerta,
    documentos: [{ id: documentoId, centavos: 30_000 }],
    pago: { forma: 'transferencia', centavos: 30_000, referencia: null },
  });
  expect(await pide(gerente, 'proveedores')).toMatchObject({ proveedores: expect.any(Array) });
  await pide(gerente, 'proveedor', { id: huerta });
  await pide(gerente, 'archivar-proveedor', { id: otro });

  // Los gastos.
  const { id: categoriaId } = await pide(gerente, 'guardar-categoria-de-gasto', { id: null, nombre: 'Luz' });
  await pide(gerente, 'categorias-de-gasto');
  const fijo = { id: null, concepto: 'Recibo de luz', categoriaId, ultimoCentavos: 50_000 };
  const { id: fijoId } = await pide(gerente, 'guardar-gasto-fijo', { ...fijo, cada: { tipo: 'mes', dia: 5 } });
  await pide(gerente, 'gastos-fijos');
  await pide(gerente, 'registrar-gasto', {
    concepto: 'Recibo de luz',
    categoriaId,
    totalCentavos: 50_000,
    fecha,
    pagos: [{ forma: 'transferencia', centavos: 50_000, referencia: null }],
    venceEn: null,
    foto: null,
    fijoId,
  });
  await pide(gerente, 'archivar-gasto-fijo', { id: fijoId });

  // Contar, mermar, consumir y deshacer.
  await pide(cocina, 'por-contar');
  const contar = (cuantas: string) =>
    pide(cocina, 'anotar-conteo', {
      insumoId: carne,
      partes: [{ presentacionId: null, cuantas }],
      hechoEn: ahora(),
    });
  expect(await contar('5000')).toMatchObject({ primero: true });
  const { operacionId } = await contar('4800');
  const { motivos } = await pide(cocina, 'motivos-de-merma');
  const motivoId = motivos[0].id;
  await pide(cocina, 'explicar-diferencia', { operacionId, motivoId });
  await pide(gerente, 'resumen-del-conteo');
  const sale = { que: { tipo: 'insumo', id: carne }, cantidad: '100', nota: null, hechoEn: ahora() };
  const merma = await pide(cocina, 'registrar-merma', { ...sale, motivoId });
  await pide(gerente, 'registrar-consumo', { ...sale, para: 'personal' });
  const deshacer = { operacionId: merma.operacionId };
  const mesera = await entra('Mesera');
  expect((await mesera.pedir('deshacer-operacion', deshacer, crypto.randomUUID())).estado).toBe(403);
  await pide(cocina, 'deshacer-operacion', deshacer);
  await pide(almacen, 'registrar-entrada', {
    insumoId: repetida,
    cantidad: '300',
    costoCentavos: null,
    nota: null,
    hechoEn: ahora(),
  });
  await pide(gerente, 'unir-insumos', { seQueda: carne, seVa: repetida });
  await pide(almacen, 'movimientos-de-insumo', { insumoId: carne });
  expect(await pide(almacen, 'insumos-unidos')).toMatchObject({ uniones: [{ seVa: { id: repetida } }] });
  await pide(almacen, 'archivar-insumo', { id: sobra });

  // Las recetas.
  const salsa = await pide(gerente, 'guardar-preparacion', { id: null, nombre: 'Salsa', unidad: 'g', rinde: '1000' });
  await pide(gerente, 'preparaciones');
  await pide(gerente, 'recetas-por-escribir');
  const tacos = { tipo: 'platillo', id: s.platillo('Tacos') };
  const renglon = { cantidad: '100', mermaPb: 0, cuando: 'siempre' };
  await pide(gerente, 'guardar-receta', {
    de: tacos,
    version: 1,
    rinde: '1',
    renglones: [
      { de: { tipo: 'insumo', id: carne }, ...renglon },
      { de: { tipo: 'preparacion', id: salsa.id }, ...renglon },
    ],
  });
  expect(await pide(gerente, 'receta', tacos)).toMatchObject({ renglones: [{}, {}], version: 2 });

  // 4800 contados, menos 100 del personal, más 300 del que se unió. La merma se deshizo.
  expect(await pide(almacen, 'inventario')).toMatchObject({ insumos: [{ nombre: 'Carne', existencia: '5000' }] });
  expect(await noCuadra(s)).toEqual([]);
  expect([...vistas].sort()).toEqual([...LEEN, ...ESCRIBEN].sort());
});

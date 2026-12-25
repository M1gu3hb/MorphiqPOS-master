import type { ComandaDeEstacion, PlatilloEnEstacion } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { regresarRenglon } from '../orden/regresar.ts';
import { mandarLoQuePidieron } from '../portal/mandar.ts';
import { atender, laCocina, regla } from '../pruebas/atender.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import type { OtrasSenas } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { fijarCocina } from './configurar.ts';
import { moverPlatillos, verCancelacion } from './mover.ts';
import { verCocina } from './ver.ts';

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const MINUTO = 60_000;
const cocinero = (senas: OtrasSenas = {}) => s.como('Cocinero', senas);
const cocina = (estacionId?: string) => laCocina(cocinero(), estacionId);
const estacion = async (nombre: string) =>
  (await cocina()).estaciones.find((una) => una.nombre === nombre)?.id ?? '';
const platillosDe = (comandas: readonly ComandaDeEstacion[]) => comandas.flatMap((una) => una.platillos);
const platillo = async (nombre: string): Promise<PlatilloEnEstacion> => {
  const suyo = platillosDe((await cocina()).comandas).find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(`En cocina no hay ${nombre}.`);
  return suyo;
};
/** Todo lo de unas cuentas, como lo toca la cocina. */
const deLas = async (...cuentas: readonly string[]) => {
  const { comandas } = await cocina();
  return cuentas.map((cuentaId) => ({
    cuentaId,
    ids: platillosDe(comandas.filter((una) => una.cuentaId === cuentaId)).map(({ id }) => id),
  }));
};
const horas = (id: string) =>
  obtenerDb()
    .selectFrom('comanda_items')
    .select(['created_at', 'iniciado_en', 'listo_en'])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();
const cancelar = (cuentaId: string, lineaId: string, piezas?: number) =>
  s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, {
    cuentaId,
    lineaId,
    motivo: 'Ya no lo quiso',
    ...(piezas !== undefined && { piezas }),
  });

describe('la pantalla de una estación', () => {
  it('ve los pedidos donde tiene algo, con lo de las demás; sin decir cuál, todo', async () => {
    const con = await atender(s, 1, [['Tacos'], ['Agua']]);
    await atender(s, 2, [['Sopa']]);
    const todo = await cocina();
    expect(todo.comandas).toHaveLength(3);
    expect(todo.minutos).toEqual({ apurar: 8, atrasada: 14 });
    expect(todo.estaciones.map(({ nombre, enCurso }) => [nombre, enCurso])).toEqual([
      ['Línea', 1],
      ['Brasa', 1],
      ['Barra', 1],
    ]);
    const brasa = await cocina(await estacion('Brasa'));
    expect(brasa.comandas.map((una) => una.estacion.nombre).sort()).toEqual(['Barra', 'Brasa']);
    expect(brasa.comandas.map(({ pedidoId }) => pedidoId)).toEqual([`${con.id}:1`, `${con.id}:1`]);
    // La siguiente ronda de la misma mesa es otro pedido.
    await s.como('Mesera').hace(guardarRenglones, {
      cuentaId: con.id,
      agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }],
    });
    await s.como('Mesera').hace(enviarACocina, { cuentaId: con.id });
    expect((await cocina(await estacion('Brasa'))).comandas).toHaveLength(2);
    expect((await cocina(await estacion('Barra'))).comandas).toHaveLength(3);
  });

  it('lo que se prepara igual se puede juntar; con nota, va solo', async () => {
    const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const arrachera = (opciones: readonly string[], nota?: string) => ({
      productoId: s.platillo('Arrachera'),
      cantidad: 1,
      opciones: opciones.map((una) => s.opcion(una)),
      ...(nota !== undefined && { nota }),
    });
    const [medio, bien, queso, aguacate] = [
      'Término · Medio',
      'Término · Bien cocido',
      'Extras · Queso',
      'Extras · Aguacate',
    ] as const;
    await s.como('Mesera').hace(guardarRenglones, {
      cuentaId,
      agregar: [
        arrachera([medio, queso, aguacate]),
        arrachera([medio, aguacate, queso]),
        arrachera([bien, queso, aguacate]),
        arrachera([medio]),
        arrachera([medio], 'Sin sal'),
      ],
    });
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const [uno, dos, tres, cuatro, cinco] = platillosDe((await cocina()).comandas).map((p) => p.igualA);
    expect(uno).toEqual(expect.any(String));
    expect(dos).toBe(uno);
    expect(new Set([uno, tres, cuatro]).size).toBe(3);
    expect(cinco).toBeNull();
  });

  it('pregunta sólo si cambió', async () => {
    const cuenta = await atender(s, 1, [['Sopa']]);
    const { huella } = await cocina();
    expect(await cocinero().hace(verCocina, { huella })).toEqual({ igual: true, ahora: expect.any(String) });
    await cocinero().hace(moverPlatillos, { platillos: await deLas(cuenta.id), hacia: 'en_preparacion' });
    const despues = await cocinero().hace(verCocina, { huella });
    expect(despues).toMatchObject({ comandas: [{ estado: 'en_preparacion' }] });
  });

  it('dice cuánto suele tardar cada platillo: de sus últimas veces, o lo que dice su ficha', async () => {
    const cuenta = await atender(s, 1, [['Sopa'], ['Tacos']]);
    expect(await platillo('Sopa')).toMatchObject({ tardaMinutos: null });
    await obtenerDb()
      .updateTable('productos')
      .set({ minutos_preparacion: 25 })
      .where('id', 'in', [s.platillo('Sopa'), s.platillo('Tacos')])
      .execute();
    const [comanda] = (await cocina()).comandas;
    const salio = async (minutos: number, haceHoras: number) => {
      const listo = new Date(Date.now() - haceHoras * 60 * MINUTO);
      await obtenerDb()
        .insertInto('comanda_items')
        .values({
          organizacion_id: s.negocio.organizacionId,
          comanda_id: comanda?.id ?? '',
          producto_id: s.platillo('Sopa'),
          producto_nombre: 'De antes',
          cantidad: '1',
          estado: 'cancelado',
          cancelacion_vista_en: listo,
          created_at: new Date(listo.getTime() - minutos * MINUTO),
          listo_en: listo,
        })
        .execute();
    };
    // Los que nadie avisó que empezaban no dicen nada, y los de antes de las últimas treinta ya no cuentan.
    for (let i = 0; i < 40; i += 1) await salio(0, 1);
    for (let i = 0; i < 30; i += 1) await salio(i < 16 ? 7 : 12, 2);
    for (let i = 0; i < 60; i += 1) await salio(90, 50);
    expect(await platillo('Sopa')).toMatchObject({ tardaMinutos: 7 });
    expect(await platillo('Tacos')).toMatchObject({ tardaMinutos: 25 });
    expect(cuenta.renglones).toHaveLength(2);
  });

  it('la alergia de quien lo pidió va aparte, y no se repite en la nota', async () => {
    const uno = await s.sentado(1);
    await uno.hace({ que: 'alergia', texto: 'nuez' });
    await uno.hace({ que: 'sumar', platillo: s.platillo('Sopa'), cantidad: 1, nota: 'Sin crema' });
    await uno.hace({ que: 'pedir' });
    const { mesas } = await s.como('Mesera').hace(verSalon, {});
    const pedidos = mesas.find(({ numero }) => numero === 1)?.llamada?.renglones ?? [];
    await s.como('Mesera').hace(mandarLoQuePidieron, {
      mesaId: s.mesa(1),
      renglones: pedidos.map(({ renglonId, cantidad }) => ({ renglonId, cantidad })),
      abrirPara: 1,
    });
    expect(await platillo('Sopa')).toMatchObject({ alergia: 'nuez', nota: 'Sin crema' });
  });

  it('una que se quitó sigue ahí hasta que acaba lo que tenía', async () => {
    const cuenta = await atender(s, 1, [['Tacos']]);
    const brasa = await estacion('Brasa');
    await s.como('Gerente').hace(fijarCocina, { version: 0, cambios: [{ que: 'quitar', id: brasa }] });
    expect((await cocina()).estaciones.at(-1)).toMatchObject({ id: brasa, enCurso: 1, quitada: true });
    await cocinero().hace(moverPlatillos, { platillos: await deLas(cuenta.id), hacia: 'listo' });
    await cocinero().hace(moverPlatillos, { platillos: await deLas(cuenta.id), hacia: 'entregado' });
    expect((await cocina()).estaciones.map(({ nombre }) => nombre)).toEqual(['Línea', 'Barra']);
  });
});

describe('terminar de un toque', () => {
  it('lo de varias mesas a la vez, y no se inventa cuándo se empezó', async () => {
    const [una, otra] = [await atender(s, 1, [['Tacos']]), await atender(s, 2, [['Tacos'], ['Sopa']])];
    const platillos = await deLas(una.id, otra.id);
    const listos = await cocinero().hace(moverPlatillos, { platillos, hacia: 'listo' });
    expect(listos.movidos.map(({ estado }) => estado)).toEqual(['listo', 'listo', 'listo']);
    expect(listos.noSePudo).toEqual([]);
    const { comandas } = await cocina();
    expect(comandas.every((c) => c.estado === 'listo' && c.salio !== null && c.empezo === null)).toBe(true);
    // La segunda pantalla que lo toca contesta igual y no repite nada.
    const antes = await horas(platillos[0]?.ids[0] ?? '');
    expect(await cocinero().hace(moverPlatillos, { platillos, hacia: 'listo' })).toEqual(listos);
    expect(await horas(platillos[0]?.ids[0] ?? '')).toEqual(antes);
  });

  it('en cada mesa, todo o nada; la que no se puede no detiene a las demás', async () => {
    const [una, otra] = [await atender(s, 1, [['Tacos'], ['Sopa']]), await atender(s, 2, [['Tacos']])];
    const platillos = await deLas(una.id, otra.id);
    await cancelar(una.id, una.renglones[0]?.id ?? '');
    const suyos = platillos.find(({ cuentaId }) => cuentaId === una.id);
    const quedo = await cocinero().hace(moverPlatillos, { platillos, hacia: 'listo' });
    expect(quedo.movidos).toMatchObject([{ id: platillos[1]?.ids[0], estado: 'listo' }]);
    expect(quedo.noSePudo.map(({ id }) => id).sort()).toEqual([...(suyos?.ids ?? [])].sort());
    expect(quedo.noSePudo[0]?.porque).toBe('Ese platillo se canceló: ya no se prepara.');
    expect((await platillo('Sopa')).estado).toBe('pendiente');
    const solo = platillos.filter(({ cuentaId }) => cuentaId === una.id);
    expect(await cocinero().intenta(moverPlatillos, { platillos: solo, hacia: 'listo' })).toMatchObject(
      regla('TRANSICION_INVALIDA'),
    );
  });

  it('sin red cuenta la hora en que se tocó: ni antes de que llegara, ni después de ahora', async () => {
    const cuenta = await atender(s, 1, [['Sopa'], ['Tacos'], ['Agua']]);
    const llego = Date.now();
    const ahora = new Date(llego + 20 * MINUTO);
    const listo = async (nombre: string, hechoEn: Date) => {
      const { id } = await platillo(nombre);
      await cocinero({ ahora }).hace(moverPlatillos, {
        platillos: [{ cuentaId: cuenta.id, ids: [id] }],
        hacia: 'listo',
        hechoEn: hechoEn.toISOString(),
      });
      return horas(id);
    };
    const alos5 = new Date(llego + 5 * MINUTO);
    expect((await listo('Sopa', alos5)).listo_en).toEqual(alos5);
    const antes = await listo('Tacos', new Date(llego - 60 * MINUTO));
    expect(antes.listo_en).toEqual(antes.created_at);
    expect((await listo('Agua', new Date(llego + 90 * MINUTO))).listo_en).toEqual(ahora);
  });
});

describe('lo que se canceló después de mandarlo', () => {
  it('se queda, con quién y cuándo, hasta que alguien se entera', async () => {
    const cuenta = await atender(s, 1, [['Tacos', 3], ['Sopa']]);
    await cancelar(cuenta.id, cuenta.renglones[0]?.id ?? '', 1);
    const cancelados = async () =>
      platillosDe((await cocina()).comandas).filter((uno) => uno.cancelado !== null);
    const [uno] = await cancelados();
    expect(uno).toMatchObject({ nombre: 'Tacos', cantidad: 1, cancelado: { quien: 'Mesera' } });
    expect(Date.now() - Date.parse(uno?.cancelado?.en ?? '')).toBeLessThan(MINUTO);
    const enterado = { platillos: [uno?.id ?? '', (await platillo('Sopa')).id] };
    expect(await cocinero().hace(verCancelacion, enterado)).toEqual({ vistos: [uno?.id] });
    expect(await cancelados()).toEqual([]);
    expect((await platillo('Tacos')).cantidad).toBe(2);
    expect(await s.como('Mesera').hace(verCancelacion, enterado)).toEqual({ vistos: [] });
    const quien = await obtenerDb()
      .selectFrom('comanda_items')
      .select('cancelacion_vista_por')
      .where('id', '=', uno?.id ?? '')
      .executeTakeFirstOrThrow();
    expect(quien.cancelacion_vista_por).toBe(s.empleo('Cocinero'));
  });

  it('también si se canceló la comanda entera; pasadas dos horas ya no importa', async () => {
    const cuenta = await atender(s, 1, [['Sopa']]);
    const [linea] = cuenta.renglones;
    await cancelar(cuenta.id, linea?.id ?? '');
    const linea_ = await estacion('Línea');
    const cuantas = async (minutos: number) => {
      const quien = cocinero({ ahora: new Date(Date.now() + minutos * MINUTO) });
      return (await laCocina(quien, linea_)).comandas.length;
    };
    expect((await cocina()).comandas).toMatchObject([{ estado: 'cancelado' }]);
    expect([await cuantas(119), await cuantas(121)]).toEqual([1, 0]);
    await cocinero().hace(verCancelacion, { platillos: [(await platillo('Sopa')).id] });
    expect((await cocina()).comandas).toEqual([]);
    // Si se deshace, regresa; y si se vuelve a cancelar, hay que enterarse otra vez.
    await s.como('Mesera').hace(regresarRenglon, { cuentaId: cuenta.id, lineaId: linea?.id ?? '' });
    expect(await platillo('Sopa')).toMatchObject({ estado: 'pendiente', cancelado: null });
    await cancelar(cuenta.id, linea?.id ?? '');
    expect(await platillo('Sopa')).toMatchObject({ estado: 'cancelado' });
  });

  it('no se toca lo de otro negocio', async () => {
    const otro = await portalDePrueba();
    const cuenta = await atender(otro, 1, [['Sopa']]);
    await otro.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, {
      cuentaId: cuenta.id,
      lineaId: cuenta.renglones[0]?.id ?? '',
      motivo: 'Ya no',
    });
    const [suyo] = platillosDe((await laCocina(otro.como('Cocinero'))).comandas);
    const intento = await cocinero().intenta(verCancelacion, { platillos: [suyo?.id ?? ''] });
    expect(intento).not.toMatchObject({ datos: { vistos: [suyo?.id] } });
    expect((await laCocina(otro.como('Cocinero'))).comandas).toHaveLength(1);
    expect((await cocina()).comandas).toEqual([]);
  });
});

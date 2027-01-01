import { randomUUID } from 'node:crypto';

import type { AparatosDelNegocio, Conectado } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { agregarCaja, quitarCaja } from '../caja/cajas-del-negocio.ts';
import { verCaja } from '../caja/ver.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { cerrarSesionDeAparato, fijarAparato, olvidarAparato } from './cambiar.ts';
import { contarLoMio } from './lo-mio.ts';
import { pedirPrueba } from './probar.ts';
import { verAparatos, verMiAparato } from './ver.ts';

afterAll(cerrarDb);

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

const gerente = (senas: OtrasSenas = {}) => s.como('Gerente', senas);
const lista = () => gerente().hace(verAparatos, {});
const suyo = ({ aparatos }: AparatosDelNegocio, id: string) => {
  const uno = aparatos.find((cual) => cual.id === id);
  if (uno === undefined) throw new Error('Ese aparato no salió.');
  return uno;
};
const version = async (id: string) => suyo(await lista(), id).version;
const conflicto = { ok: false, error: { codigo: 'CONFLICTO_ESTADO' } };
const noSePuede = regla('CONFIGURACION_CONFLICTO');

const TICKETS = { nombre: 'Tickets', anchoMm: 80, por: 'usb' } as const;
const CON_TODO: Conectado = { impresora: TICKETS, cajon: true, prueba: null };
const cuenta = (conectado: Conectado = CON_TODO, mas: object = {}) => ({
  tipo: 'terminal' as const, sistema: 'Android 15 · Chrome', conectado, sinMandar: 0, ...mas,
});

describe('la lista', () => {
  it('éste primero, sin los de otra sucursal, y con lo que cada uno contó', async () => {
    const { caja, piso, barra } = s.aparatos;
    await s.como('Cajero', { aparato: 'caja' }).hace(contarLoMio, cuenta(CON_TODO, { sinMandar: 3 }));
    const { aparatos, cajas } = await lista();
    expect(aparatos.map(({ id }) => id).toSorted()).toEqual([caja, piso, barra].toSorted());
    expect(aparatos[0]).toMatchObject({ id: piso, esEste: true, tipo: null, sistema: null, conectado: null, persona: null });
    expect(suyo({ aparatos, cajas }, caja)).toMatchObject({
      nombre: 'Mostrador', esEste: false, tipo: 'terminal', sistema: 'Android 15 · Chrome', conectado: CON_TODO, sinMandar: 3,
    });
    expect(cajas[0]).toMatchObject({ lugar: 1, deCual: null });
  });

  it('sólo la ven y la cambian la dueña y gerencia', async () => {
    const aparatoId = s.aparatos.barra;
    for (const quien of ['Cajero', 'Mesera', 'Cocinero'] as const) {
      const no = { ok: false, error: { codigo: 'SIN_PERMISO' } };
      expect(await s.como(quien).intenta(verAparatos, {})).toMatchObject(no);
      expect(await s.como(quien).intenta(fijarAparato, { aparatoId, version: 1, nombre: 'Mío' })).toMatchObject(no);
      expect(await s.como(quien).intenta(cerrarSesionDeAparato, { aparatoId, version: 1 })).toMatchObject(no);
      expect(await s.como(quien).intenta(pedirPrueba, { aparatoId, que: 'impresora' })).toMatchObject(no);
    }
    const ajeno = { aparatoId: s.aparatos.alla, version: 1 };
    const noEsta = regla('TERMINAL_NO_ENCONTRADA');
    expect(await gerente().intenta(fijarAparato, { ...ajeno, nombre: 'Mío' })).toMatchObject(noEsta);
    expect(await gerente().intenta(cerrarSesionDeAparato, ajeno)).toMatchObject(noEsta);
    expect(await gerente({ autoriza: 'Gerente' }).intenta(olvidarAparato, ajeno)).toMatchObject(noEsta);
  });
});

describe('su nombre y su caja', () => {
  it('se cambia uno sin tocar el otro, y no se repite', async () => {
    const aparatoId = s.aparatos.barra;
    const con = await gerente().hace(fijarAparato, { aparatoId, version: 1, nombre: 'Barra de abajo', lugar: 1 });
    expect(suyo(con, aparatoId)).toMatchObject({ nombre: 'Barra de abajo', caja: { lugar: 1, abierta: false }, version: 2 });
    expect(con.cajas[0]).toMatchObject({ lugar: 1, deCual: 'Barra de abajo' });
    const sinCaja = await gerente().hace(fijarAparato, { aparatoId, version: 2, lugar: null });
    expect(suyo(sinCaja, aparatoId)).toMatchObject({ nombre: 'Barra de abajo', caja: null });
    expect(await gerente().intenta(fijarAparato, { aparatoId, version: 3, nombre: 'mostrador' })).toMatchObject(
      regla('TERMINAL_NOMBRE_REPETIDO'),
    );
    expect(await gerente().intenta(fijarAparato, { aparatoId, version: 1, nombre: 'Otra' })).toMatchObject(conflicto);
  });

  it('una caja le toca a uno solo, y es la que él abre', async () => {
    const { caja, barra } = s.aparatos;
    const { cajas } = await s.como('Dueña').hace(agregarCaja, {});
    const [primera, segunda] = cajas.map(({ lugar }) => lugar);
    if (primera === undefined || segunda === undefined) throw new Error('Hacen falta dos cajas.');
    await gerente().hace(fijarAparato, { aparatoId: barra, version: 1, lugar: segunda });
    const pasa = await gerente().hace(fijarAparato, { aparatoId: caja, version: 1, lugar: segunda });
    expect(suyo(pasa, barra).caja).toBeNull();
    expect(suyo(pasa, caja).caja).toMatchObject({ lugar: segunda });

    const cajero = s.como('Cajero', { aparato: 'caja' });
    expect((await cajero.hace(verCaja, {})).libres.map(({ lugar }) => lugar)).toEqual([segunda, primera]);
    expect((await s.como('Cajero', { aparato: 'barra' }).hace(verCaja, {})).libres[0]?.lugar).toBe(primera);
    await cajero.hace(abrirCaja, { fondoCentavos: 10_000 });
    expect(suyo(await lista(), caja).caja).toMatchObject({ lugar: segunda, abierta: true });

    // Abierta en otro, no se le puede poner a nadie más.
    const quita = { aparatoId: barra, version: await version(barra), lugar: segunda };
    expect(await gerente().intenta(fijarAparato, quita)).toMatchObject({
      ...noSePuede, error: { ...noSePuede.error, datos: { aparato: 'Mostrador' } },
    });
  });

  it('la caja que se quitó ya no le toca, ni se le puede poner', async () => {
    const aparatoId = s.aparatos.barra;
    const { cajas } = await s.como('Dueña').hace(agregarCaja, {});
    const lugar = cajas.at(-1)?.lugar ?? 0;
    await gerente().hace(fijarAparato, { aparatoId, version: 1, lugar });
    await s.como('Dueña').hace(quitarCaja, { lugar });
    expect(suyo(await lista(), aparatoId).caja).toBeNull();
    expect(await gerente().intenta(fijarAparato, { aparatoId, version: 2, lugar })).toMatchObject(noSePuede);
  });
});

describe('lo que cuenta de sí mismo', () => {
  it('la primera vez toma nombre de quien lo trae; el que alguien le puso no se toca', async () => {
    await gerente().hace(fijarAparato, { aparatoId: s.aparatos.barra, version: 1, nombre: 'Aparato 7' });
    await gerente().hace(fijarAparato, { aparatoId: s.aparatos.piso, version: 1, nombre: 'Aparato 8' });
    const tableta = { ...cuenta(), tipo: 'tableta' as const };
    expect(await s.como('Mesera', { aparato: 'barra' }).hace(contarLoMio, tableta)).toMatchObject({ nombre: 'Tableta de Mesera' });
    expect(await s.como('Mesera').hace(contarLoMio, tableta)).toMatchObject({ nombre: 'Tableta 2 de Mesera' });
    expect(await s.como('Cajero', { aparato: 'caja' }).hace(contarLoMio, tableta)).toMatchObject({ nombre: 'Mostrador' });
    // Ya tiene el suyo, aunque lo traiga otra persona.
    expect(await s.como('Cajero').hace(contarLoMio, tableta)).toMatchObject({ nombre: 'Tableta 2 de Mesera' });
  });

  it('dos que entran a la vez con la misma persona no piden el mismo nombre', async () => {
    await gerente().hace(fijarAparato, { aparatoId: s.aparatos.barra, version: 1, nombre: 'Aparato 7' });
    await gerente().hace(fijarAparato, { aparatoId: s.aparatos.piso, version: 1, nombre: 'Aparato 8' });
    const tableta = { ...cuenta(), tipo: 'tableta' as const };
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) => s.como('Mesera', { aparato: 'barra', antesDeGuardar }).hace(contarLoMio, tableta),
      () => s.como('Mesera').hace(contarLoMio, tableta),
    );
    expect([una.nombre, otra.nombre]).toEqual(['Tableta de Mesera', 'Tableta 2 de Mesera']);
  });

  it('un cajón sin impresora, o algo que no es de su forma, no se guarda', async () => {
    const mala = { ok: false, error: { codigo: 'ENTRADA_INVALIDA' } };
    const raros = [
      cuenta({ impresora: null, cajon: true, prueba: null }),
      cuenta(CON_TODO, { sinMandar: -1 }),
      cuenta(CON_TODO, { tipo: 'reloj' }),
      cuenta({ ...CON_TODO, llave: 'x' } as Conectado),
    ];
    for (const raro of raros) expect(await s.como('Cajero').intenta(contarLoMio, raro)).toMatchObject(mala);
    expect(await s.como('Dueña', { aparato: null }).intenta(contarLoMio, cuenta())).toMatchObject(regla('TERMINAL_NO_ENCONTRADA'));
    expect(await s.como('Dueña', { aparato: null }).hace(verMiAparato, {})).toBeNull();
  });
});

describe('probar a distancia', () => {
  const T = Date.now();
  const a = (segundos: number) => new Date(T + segundos * 1000);
  const enCaja = (segundos: number) => s.como('Cajero', { aparato: 'caja', ahora: a(segundos) });
  const encargo = async (segundos: number) =>
    suyo(await gerente({ ahora: a(segundos) }).hace(verAparatos, {}), s.aparatos.caja).pruebaPedida;
  const prueba = (cuando: string, bien = true) => ({ que: 'impresora', cuando, paso: 'sale', bien }) as const;

  it('el otro la recoge, la hace y contesta; lo que ya había probado antes no cuenta', async () => {
    const aparatoId = s.aparatos.caja;
    const vieja = prueba('2026-12-01T10:00:00Z');
    await enCaja(0).hace(contarLoMio, cuenta({ ...CON_TODO, prueba: vieja }));
    await gerente({ ahora: a(1) }).hace(pedirPrueba, { aparatoId, que: 'impresora' });
    expect(await enCaja(3).hace(verMiAparato, {})).toMatchObject({ prueba: { que: 'impresora', cuando: a(1).toISOString() } });
    // Cuenta otra cosa mientras la hace.
    const sigue = await enCaja(4).hace(contarLoMio, cuenta({ ...CON_TODO, prueba: vieja }, { sinMandar: 1 }));
    expect(sigue.prueba).toMatchObject({ que: 'impresora' });
    expect(await encargo(5)).toMatchObject({ que: 'impresora', caduco: false });
    const hecha = prueba('2026-12-24T10:00:00Z', false);
    expect((await enCaja(6).hace(contarLoMio, cuenta({ ...CON_TODO, prueba: hecha }))).prueba).toBeNull();
    expect(await encargo(7)).toBeNull();
    expect(suyo(await lista(), aparatoId).conectado?.prueba).toEqual(hecha);
  });

  it('a los veinte segundos caduca: él ya no la hace y se ve que no contestó', async () => {
    const aparatoId = s.aparatos.caja;
    await enCaja(0).hace(contarLoMio, cuenta());
    await gerente({ ahora: a(1) }).hace(pedirPrueba, { aparatoId, que: 'impresora' });
    expect((await enCaja(20.9).hace(verMiAparato, {}))?.prueba).not.toBeNull();
    expect((await enCaja(21).hace(verMiAparato, {}))?.prueba).toBeNull();
    expect(await encargo(21)).toMatchObject({ que: 'impresora', caduco: true });
  });

  it('el cajón de otro lleva PIN aunque lo pida gerencia, y sólo si lo tiene', async () => {
    const { caja, barra } = s.aparatos;
    await enCaja(0).hace(contarLoMio, cuenta());
    await s.como('Mesera', { aparato: 'barra' }).hace(contarLoMio, cuenta({ impresora: TICKETS, cajon: false, prueba: null }));
    expect(await gerente().intenta(pedirPrueba, { aparatoId: caja, que: 'cajon' })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    const conPin = gerente({ autoriza: 'Gerente' });
    expect(await conPin.intenta(pedirPrueba, { aparatoId: caja, que: 'cajon' })).toMatchObject({ ok: true });
    expect(await conPin.intenta(pedirPrueba, { aparatoId: barra, que: 'cajon' })).toMatchObject(noSePuede);
    // Del que nunca contó nada no se sabe si tiene.
    expect(await gerente().intenta(pedirPrueba, { aparatoId: s.aparatos.piso, que: 'impresora' })).toMatchObject(noSePuede);
  });
});

describe('olvidarlo', () => {
  it('lleva el PIN de quien lo hace, y no el que se está usando ni uno con caja abierta', async () => {
    const { caja, piso, barra } = s.aparatos;
    expect(await gerente().intenta(olvidarAparato, { aparatoId: barra, version: 1 })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await gerente({ autoriza: 'Dueña' }).intenta(olvidarAparato, { aparatoId: barra, version: 1 })).toMatchObject(
      regla('PIN_DE_GERENCIA_INVALIDO'),
    );
    const conPin = gerente({ autoriza: 'Gerente' });
    expect(await conPin.intenta(olvidarAparato, { aparatoId: piso, version: 1 })).toMatchObject(noSePuede);
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    expect(await conPin.intenta(olvidarAparato, { aparatoId: caja, version: 1 })).toMatchObject(noSePuede);
    const queda = await conPin.hace(olvidarAparato, { aparatoId: barra, version: 1 });
    expect(queda.aparatos.map(({ id }) => id)).not.toContain(barra);
  });

  it('su nombre queda libre para otro, y su caja también', async () => {
    const { piso, barra } = s.aparatos;
    await gerente().hace(fijarAparato, { aparatoId: barra, version: 1, lugar: 1 });
    const queda = await gerente({ autoriza: 'Gerente' }).hace(olvidarAparato, { aparatoId: barra, version: 2 });
    expect(queda.cajas[0]).toMatchObject({ lugar: 1, deCual: null });
    const otro = await gerente().hace(fijarAparato, { aparatoId: piso, version: 1, nombre: 'BARRA' });
    expect(suyo(otro, piso).nombre).toBe('BARRA');
  });
});

describe('por la puerta de verdad', () => {
  const PINES = { Gerente: '4071', Cajero: '5182', Mesera: '6293' } as const;
  let puerta: ReturnType<typeof crearPuerta>;
  beforeEach(async () => {
    const entorno = entornoDe(s.negocio.slug);
    puerta = crearPuerta(RUTAS, () => entorno);
    for (const [nombre, pin] of Object.entries(PINES)) {
      const identidadId = s.negocio.equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
      await asignarPin({ organizacionId: s.negocio.organizacionId, identidadId, pin }, entorno.pimienta);
    }
  });
  const nuevo = async (pin: string) => {
    const navegador = navegadorEn(puerta, randomUUID());
    expect((await navegador.entrar(pin)).estado).toBe(200);
    return navegador;
  };
  const deQuien = async (nombre: string) => {
    const { aparatos } = await lista();
    return aparatos.filter(({ persona }) => persona?.nombre === nombre);
  };

  it('se ve quién lo trae; al cerrarle la sesión vuelve a la entrada y sigue dado de alta', async () => {
    const tableta = await nuevo(PINES.Mesera);
    const [suya] = await deQuien('Mesera');
    if (suya === undefined) throw new Error('No se ve con quién está abierto.');
    expect(Date.now() - Date.parse(suya.visto)).toBeLessThan(60_000);
    expect((await tableta.pedir('sesion')).estado).toBe(200);

    await gerente().hace(cerrarSesionDeAparato, { aparatoId: suya.id, version: suya.version });
    expect((await tableta.pedir('sesion')).estado).toBe(401);
    expect(await deQuien('Mesera')).toEqual([]);

    // Entra otra persona en el mismo aparato: no se da de alta otro.
    expect((await tableta.entrar(PINES.Cajero)).estado).toBe(200);
    expect((await deQuien('Cajero')).map(({ id }) => id)).toEqual([suya.id]);
  });

  it('una sesión de antes de que se anotara el aparato: se anota al usarla, y al cerrarlo se cierra aunque no se haya usado', async () => {
    const [usada, guardada] = [await nuevo(PINES.Mesera), await nuevo(PINES.Cajero)];
    const [suya, laOtra] = [(await deQuien('Mesera'))[0], (await deQuien('Cajero'))[0]];
    await obtenerDb().updateTable('sesiones').set({ terminal_id: null }).where('organizacion_id', '=', s.negocio.organizacionId).execute();
    expect(await deQuien('Mesera')).toEqual([]);

    expect((await usada.pedir('sesion')).estado).toBe(200);
    expect((await deQuien('Mesera')).map(({ id }) => id)).toEqual([suya?.id]);
    await gerente().hace(cerrarSesionDeAparato, { aparatoId: laOtra?.id ?? '', version: await version(laOtra?.id ?? '') });
    expect((await guardada.pedir('sesion')).estado).toBe(401);
    expect((await usada.pedir('sesion')).estado).toBe(200);
  });

  it('si mientras lo veía entró otra persona, no le cierra la sesión', async () => {
    const tableta = await nuevo(PINES.Mesera);
    const [suya] = await deQuien('Mesera');
    await tableta.entrar(PINES.Cajero);
    const cierra = { aparatoId: suya?.id, version: suya?.version };
    expect(await gerente().intenta(cerrarSesionDeAparato, cierra)).toMatchObject(conflicto);
    expect((await tableta.pedir('sesion')).estado).toBe(200);
  });

  it('al olvidarlo su llave deja de valer: la próxima vez entra como uno nuevo', async () => {
    const tableta = await nuevo(PINES.Mesera);
    const [suya] = await deQuien('Mesera');
    const olvida = { aparatoId: suya?.id ?? '', version: suya?.version ?? 0 };
    const gerencia = await nuevo(PINES.Gerente);
    const pide = (mas: object) => gerencia.pedir('olvidar-aparato', { ...olvida, ...mas }, randomUUID());
    expect((await pide({})).cuerpo).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect((await pide({ pinDeGerencia: PINES.Gerente })).cuerpo).toMatchObject({ ok: true });
    expect((await tableta.pedir('sesion')).estado).toBe(401);
    await tableta.entrar(PINES.Mesera);
    const [otra] = await deQuien('Mesera');
    expect(otra?.id).not.toBe(suya?.id);
  });

  it('cerrar la sesión de uno con la caja abierta la deja abierta y dice cuál', async () => {
    const mostrador = await nuevo(PINES.Cajero);
    expect((await mostrador.pedir('abrir-caja', { fondoCentavos: 0 }, randomUUID())).cuerpo).toMatchObject({ ok: true });
    const [suya] = await deQuien('Cajero');
    const cierra = { aparatoId: suya?.id ?? '', version: suya?.version ?? 0 };
    expect(await gerente().hace(cerrarSesionDeAparato, cierra)).toEqual({ cajaAbierta: suya?.caja?.nombre });
    expect(suyo(await lista(), cierra.aparatoId).caja).toMatchObject({ abierta: true });
  });
});

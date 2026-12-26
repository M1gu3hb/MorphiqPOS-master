import type { PersonaDelEquipo, PersonasDelNegocio, PinDado } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import type { Entorno } from '../entorno.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { pasarMesa } from '../mesas/mover.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';

/** El equipo por la puerta de verdad: cada quien entra con su PIN y pide desde su aparato. */

const PINES = { Dueña: '7318', Gerente: '4071', Cajero: '5182', Mesera: '6293' } as const;
const CLAVE = Buffer.alloc(32, 7);

let s: Servicio;
let entorno: Entorno;
let puerta: ReturnType<typeof crearPuerta>;

beforeEach(async () => {
  s = await servicioDePrueba();
  entorno = { ...entornoDe(s.negocio.slug), clavePines: CLAVE };
  puerta = crearPuerta(RUTAS, () => entorno);
  for (const [nombre, pin] of Object.entries(PINES)) {
    const identidadId = s.negocio.equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId: s.negocio.organizacionId, identidadId, pin }, entorno.pimienta);
  }
});
afterAll(cerrarDb);

const abre = async (pin: string) => (await navegadorEn(puerta, crypto.randomUUID()).entrar(pin)).estado === 200;

/** Alguien que ya entró en su aparato. */
async function entra(pin: string) {
  const aparato = navegadorEn(puerta, crypto.randomUUID());
  expect((await aparato.entrar(pin)).estado).toBe(200);
  const pide = async (accion: string, entrada: object = {}, clave: string = crypto.randomUUID()) =>
    (await aparato.pedir(accion, entrada, clave)).cuerpo;
  const hace = async <T>(accion: string, entrada: object = {}, clave?: string): Promise<T> => {
    const cuerpo = await pide(accion, entrada, clave);
    if (!cuerpo.ok) throw new Error(`${accion}: ${JSON.stringify(cuerpo.error)}`);
    return cuerpo.datos as T;
  };
  return { pide, hace, lista: () => hace<PersonasDelNegocio>('personas') };
}
const laDuena = () => entra(PINES.Dueña);
const conMiPin = { pinDeGerencia: PINES.Dueña };

const no = (regla: string) => ({ ok: false, error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla } } });
const suya = ({ personas }: PersonasDelNegocio, nombre: string): PersonaDelEquipo => {
  const persona = personas.find((una) => una.nombre === nombre);
  if (persona === undefined) throw new Error(`No está ${nombre}.`);
  return persona;
};
const rastros = async (accion: string) =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select(['entidad_id', 'payload'])
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', accion)
      .orderBy('id')
      .execute()
  ).map(({ entidad_id: de, payload }): Record<string, unknown> => ({ ...(payload as object), de }));

/** Todo lo que se guardó de lo que se pidió, en una sola tira. */
async function loGuardado(): Promise<string> {
  const { rows } = await sql<{ todo: string }>`
    select coalesce(string_agg(x, ' '), '') as todo from (
      select a.payload::text as x from auditoria a where a.organizacion_id = ${s.negocio.organizacionId}
      union all select c.respuesta::text from comandos_ejecutados c where c.organizacion_id = ${s.negocio.organizacionId}
    ) lo
  `.execute(obtenerDb());
  // Sin los ids: cuatro cifras seguidas salen solas en alguno.
  return (rows[0]?.todo ?? '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '');
}

describe('ver al equipo', () => {
  it('la dueña y administración ven a todos, sin ningún PIN; los demás no entran', async () => {
    const duena = await laDuena();
    const lista = await duena.lista();
    expect(lista.personas.map(({ nombre, puesto, conPin }) => [nombre, puesto, conPin])).toEqual([
      ['Almacenista', 'almacen', false],
      ['Cajero', 'cajero', true],
      ['Cocinero', 'cocina', false],
      ['Dueña', 'dueno', true],
      ['Gerente', 'gerente', true],
      ['Mesera', 'mesero', true],
      ['Otro mesero', 'mesero', false],
    ]);
    expect(lista).toMatchObject({
      yaNoEstan: [],
      doy: ['dueno', 'administrador', 'gerente', 'cajero', 'mesero', 'cocina'],
      veoPin: true,
      seDeshace: null,
    });
    expect(suya(lista, 'Dueña')).toMatchObject({ esYo: true, seCambia: true, ultima: expect.any(String) });
    expect(suya(lista, 'Mesera')).toMatchObject({ esYo: false, seCambia: true, ultima: null });
    // Sin los ids: cuatro cifras seguidas salen solas en alguno.
    expect(JSON.stringify(lista).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '')).not.toMatch(/7318|4071|5182|6293|argon|v1\./);

    for (const quien of ['Gerente', 'Cajero', 'Mesera'] as const) {
      const otro = await entra(PINES[quien]);
      const pedidos = ['personas', 'anadir-persona', 'nombrar-persona', 'poner-puesto', 'dar-pin', 'ver-pin', 'baja-de-persona', 'regresar-persona', 'deshacer-persona'];
      for (const accion of pedidos) {
        expect(await otro.pide(accion, { persona: s.empleo('Cocinero') }), accion).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
      }
    }
  });

  it('cuándo entró por última vez se sabe aunque su sesión ya se haya borrado', async () => {
    await entra(PINES.Mesera);
    await obtenerDb().deleteFrom('sesiones').where('empleo_id', '=', s.empleo('Mesera')).execute();
    const { ultima } = suya(await (await laDuena()).lista(), 'Mesera');
    expect(Date.now() - Date.parse(ultima ?? '')).toBeLessThan(60_000);
  });

  it('sin la clave del servidor, nadie ve un PIN', async () => {
    entorno = { ...entorno, clavePines: null };
    expect(await (await laDuena()).lista()).toMatchObject({ veoPin: false });
  });
});

describe('añadir a alguien', () => {
  it('con su nombre basta: contesta un PIN que ya abre, y no lo guarda donde se lea', async () => {
    const duena = await laDuena();
    const { id, pin } = await duena.hace<PinDado>('anadir-persona', { nombre: '  Renata   Flores ', puesto: 'mesero' }, 'una-vez-1');
    expect(pin).toMatch(/^\d{4}$/);
    expect(suya(await duena.lista(), 'Renata Flores')).toMatchObject({ id, puesto: 'mesero', conPin: true, ultima: null });
    const renata = await entra(pin ?? '');
    expect(await renata.pide('sesion')).toMatchObject({ datos: { nombre: 'Renata Flores', rol: 'mesero', sucursal: 'Matriz' } });

    // El reintento de la red no la añade otra vez, y ya no enseña el PIN.
    expect(await duena.pide('anadir-persona', { nombre: '  Renata   Flores ', puesto: 'mesero' }, 'una-vez-1')).toMatchObject({
      reintento: true,
      datos: { id, pin: null },
    });
    expect((await duena.lista()).personas).toHaveLength(8);
    expect(await loGuardado()).not.toContain(`"${pin ?? ''}"`);
  });

  it('dos no se llaman igual, y el nombre tiene que ser un nombre', async () => {
    const duena = await laDuena();
    const anade = (nombre: string) => duena.pide('anadir-persona', { nombre, puesto: 'cocina' });
    for (const nombre of ['Mesera', 'MESERA', 'mésera', ' otro  mesero']) {
      expect(await anade(nombre), nombre).toMatchObject(no('NOMBRE_DE_PERSONA_REPETIDO'));
    }
    for (const nombre of ['', ' ', 'R', '1234', 'Rena\u0000ta', 'R\u202Eenata', 'x'.repeat(41)]) {
      expect(await anade(nombre), nombre).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(await anade('Íñigo O’Farrill')).toMatchObject({ ok: true });
  });

  it('un puesto que manda lleva otra vez el PIN de quien lo da: ni sin él, ni con el de otro', async () => {
    const duena = await laDuena();
    const anade = (puesto: string, mas: object = {}) => duena.pide('anadir-persona', { nombre: `Renata ${puesto}`, puesto, ...mas });
    for (const puesto of ['gerente', 'administrador', 'dueno']) {
      expect(await anade(puesto)).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
      expect(await anade(puesto, { pinDeGerencia: PINES.Gerente })).toMatchObject({
        error: { mensaje: 'Ese PIN no es el tuyo.', datos: { regla: 'PIN_DE_GERENCIA_INVALIDO' } },
      });
      expect(await anade(puesto, conMiPin)).toMatchObject({ ok: true });
    }
    expect(await anade('almacen', conMiPin)).toMatchObject(no('PUESTO_NO_OTORGABLE'));
    expect(await anade('jefe', conMiPin)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });
});

describe('administración', () => {
  it('da y cambia hasta gerente; a otra administración y a la dueña, ni el nombre', async () => {
    const duena = await laDuena();
    const nueva = async (nombre: string) =>
      (await duena.hace<PinDado>('anadir-persona', { nombre, puesto: 'administrador', ...conMiPin })).pin ?? '';
    const pin = await nueva('Ana');
    await nueva('Berta');
    const ana = await entra(pin);
    const lista = await ana.lista();
    expect(lista).toMatchObject({ doy: ['gerente', 'cajero', 'mesero', 'cocina'], veoPin: true });
    expect(lista.personas.filter(({ seCambia }) => !seCambia).map(({ nombre }) => nombre)).toEqual(['Berta', 'Dueña']);

    const suPin = { pinDeGerencia: pin };
    for (const nombre of ['Berta', 'Dueña']) {
      const persona = suya(lista, nombre).id;
      const intentos = [
        ['nombrar-persona', { nombre: 'Otra cosa' }],
        ['poner-puesto', { puesto: 'mesero', ...suPin }],
        ['dar-pin', suPin],
        ['ver-pin', suPin],
        ['baja-de-persona', {}],
      ] as const;
      for (const [accion, mas] of intentos) {
        expect(await ana.pide(accion, { persona, ...mas }), accion).toMatchObject(no('PUESTO_NO_OTORGABLE'));
      }
    }
    for (const puesto of ['administrador', 'dueno']) {
      expect(await ana.pide('anadir-persona', { nombre: 'Carla', puesto, ...suPin })).toMatchObject(no('PUESTO_NO_OTORGABLE'));
      expect(await ana.pide('poner-puesto', { persona: s.empleo('Mesera'), puesto, ...suPin })).toMatchObject(no('PUESTO_NO_OTORGABLE'));
    }
    const { pin: elDeMesera } = await ana.hace<PinDado>('dar-pin', { persona: s.empleo('Mesera') });
    expect(await ana.pide('ver-pin', { persona: s.empleo('Mesera') })).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await ana.pide('ver-pin', { persona: s.empleo('Mesera'), ...suPin })).toMatchObject({ datos: { pin: elDeMesera } });
    expect(await ana.pide('poner-puesto', { persona: s.empleo('Almacenista'), puesto: 'cocina' })).toMatchObject({ ok: true });
    expect(await ana.pide('poner-puesto', { persona: s.empleo('Mesera'), puesto: 'gerente', ...suPin })).toMatchObject({ ok: true });
  });

  it('las cuentas de Morphiq sólo las cambia su titular', async () => {
    const duena = await laDuena();
    const { id } = await duena.hace<PinDado>('anadir-persona', { nombre: 'General', puesto: 'dueno', ...conMiPin });
    const poner = (valores: object) =>
      sql`insert into configuracion (organizacion_id, valores) values (${s.negocio.organizacionId}, ${JSON.stringify(valores)}::jsonb)
          on conflict (organizacion_id) do update set valores = excluded.valores`.execute(obtenerDb());
    for (const valores of [{ presentacion_dueno_empleo: id }, { plataforma: { empleos: [id] } }]) {
      await poner(valores);
      expect(suya(await duena.lista(), 'General').seCambia).toBe(false);
      for (const [accion, pin] of [['dar-pin', conMiPin], ['ver-pin', conMiPin], ['baja-de-persona', conMiPin]] as const) {
        expect(await duena.pide(accion, { persona: id, ...pin }), accion).toMatchObject(no('PUESTO_NO_OTORGABLE'));
      }
    }
    await poner({ plataforma: 'x', presentacion_dueno_empleo: 7 });
    expect(await duena.pide('baja-de-persona', { persona: id, ...conMiPin })).toMatchObject({ ok: true });
  });
});

describe('su nombre y su puesto', () => {
  it('el nombre se cambia, también el propio; con otro que ya está, no', async () => {
    const duena = await laDuena();
    await duena.hace('nombrar-persona', { persona: s.empleo('Mesera'), nombre: 'Itzel Cruz' });
    await duena.hace('nombrar-persona', { persona: s.empleo('Dueña'), nombre: 'Doña Lety' });
    // El suyo, escrito mejor, no choca consigo.
    await duena.hace('nombrar-persona', { persona: s.empleo('Mesera'), nombre: 'Itzél Cruz' });
    expect((await duena.lista()).personas.map(({ nombre }) => nombre)).toEqual(expect.arrayContaining(['Itzél Cruz', 'Doña Lety']));
    expect(await duena.pide('nombrar-persona', { persona: s.empleo('Cajero'), nombre: 'itzel cruz' })).toMatchObject(
      no('NOMBRE_DE_PERSONA_REPETIDO'),
    );
    expect(await duena.pide('nombrar-persona', { persona: crypto.randomUUID(), nombre: 'Nadie' })).toMatchObject(no('ACCESO_NO_ENCONTRADO'));
  });

  it('otro puesto cierra lo que tenga abierto; al volver a entrar ya es el nuevo', async () => {
    const [duena, mesera] = [await laDuena(), await entra(PINES.Mesera)];
    const persona = s.empleo('Mesera');
    // El que ya tenía no le cierra nada.
    await duena.hace('poner-puesto', { persona, puesto: 'mesero' });
    expect(await mesera.pide('mesas')).toMatchObject({ ok: true });
    await duena.hace('poner-puesto', { persona, puesto: 'cajero' });
    expect(await mesera.pide('mesas')).toMatchObject({ error: { codigo: 'NO_AUTENTICADO' } });
    expect(await (await entra(PINES.Mesera)).pide('sesion')).toMatchObject({ datos: { rol: 'cajero' } });
  });

  it('subir o bajar a alguien de un puesto que manda lleva su PIN; el propio puesto no se toca', async () => {
    const duena = await laDuena();
    const cambia = (quien: Quien, puesto: string, mas: object = {}) =>
      duena.pide('poner-puesto', { persona: s.empleo(quien), puesto, ...mas });
    expect(await cambia('Mesera', 'gerente')).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await cambia('Gerente', 'mesero')).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await cambia('Gerente', 'mesero', conMiPin)).toMatchObject({ ok: true });
    expect(await cambia('Dueña', 'mesero', conMiPin)).toMatchObject(no('PUESTO_NO_OTORGABLE'));
    expect(suya(await duena.lista(), 'Dueña').puesto).toBe('dueno');
  });
});

describe('dar otro PIN', () => {
  it('uno libre: el de antes deja de abrir y lo que tenía abierto se cierra', async () => {
    const [duena, mesera] = [await laDuena(), await entra(PINES.Mesera)];
    const { pin } = await duena.hace<PinDado>('dar-pin', { persona: s.empleo('Mesera') });
    expect(await mesera.pide('mesas')).toMatchObject({ error: { codigo: 'NO_AUTENTICADO' } });
    expect([await abre(PINES.Mesera), await abre(pin ?? '')]).toEqual([false, true]);
  });

  it('el que le escriban, si no se adivina ni es de alguien; no queda escrito en ningún lado', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    const da = (pin: unknown, clave?: string) => duena.pide('dar-pin', { persona, pin }, clave);
    expect(await da('1234')).toMatchObject(no('PIN_QUE_SE_ADIVINA'));
    expect(await da('27185')).toMatchObject(no('CONFIGURACION_INVALIDA'));
    expect(await da(2718)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    const ajeno = await da(PINES.Cajero);
    expect(ajeno).toMatchObject(no('PIN_REPETIDO'));
    expect(JSON.stringify(ajeno)).not.toMatch(/Cajero|caja/);
    expect(await da('2718', 'con-el-mismo-1')).toMatchObject({ datos: { pin: '2718' } });
    // El suyo se le puede volver a poner.
    expect(await da('2718')).toMatchObject({ datos: { pin: '2718' } });
    expect([await abre('2718'), await abre(PINES.Mesera)]).toEqual([true, false]);
    expect(await da('2718', 'con-el-mismo-1')).toMatchObject({ reintento: true, datos: { pin: null } });
    expect(await loGuardado()).not.toContain('2718');
    expect((await rastros('persona.dar_pin')).map((uno) => uno['loEligio'])).toEqual([true, true]);
  });

  it('probando a ver cuáles son de alguien, se acaba pronto; darle uno libre sigue sirviendo', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    for (let i = 0; i < 10; i += 1) await duena.pide('dar-pin', { persona, pin: PINES.Cajero });
    expect(await duena.pide('dar-pin', { persona, pin: '2718' })).toMatchObject({
      error: { codigo: 'DEMASIADOS_INTENTOS', datos: { esperaSegundos: expect.any(Number) } },
    });
    expect(await duena.pide('dar-pin', { persona })).toMatchObject({ ok: true });
    // Quien no puede no le gasta sus intentos a nadie.
    const cajero = await entra(PINES.Cajero);
    for (let i = 0; i < 12; i += 1) {
      expect(await cajero.pide('dar-pin', { persona, pin: '2718' })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
  });

  it('el de quien manda, también el propio, lleva su PIN; quien cambia el suyo sigue ahí y se cierra en sus otros aparatos', async () => {
    const [duena, enOtro] = [await laDuena(), await laDuena()];
    for (const quien of ['Gerente', 'Dueña'] as const) {
      expect(await duena.pide('dar-pin', { persona: s.empleo(quien) })).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
    }
    const { pin } = await duena.hace<PinDado>('dar-pin', { persona: s.empleo('Dueña'), ...conMiPin });
    expect((await duena.lista()).personas).toHaveLength(7);
    expect(await enOtro.pide('sesion')).toMatchObject({ ok: false, error: { codigo: 'NO_AUTENTICADO' } });
    expect([await abre(PINES.Dueña), await abre(pin ?? '')]).toEqual([false, true]);
  });

  it('dos a la vez con el mismo: sólo una persona se lo queda', async () => {
    const duena = await laDuena();
    const da = (quien: Quien) => duena.pide('dar-pin', { persona: s.empleo(quien), pin: '2718' });
    const [una, otra] = await Promise.all([da('Mesera'), da('Otro mesero')]);
    expect([una.ok, otra.ok].filter(Boolean)).toHaveLength(1);
    expect(una.ok ? otra : una).toMatchObject(no('PIN_REPETIDO'));
  });
});

describe('ver un PIN', () => {
  it('la dueña, con el suyo cada vez; queda quién vio el de quién, y nunca el PIN', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    const ve = (mas: object = {}, clave?: string) => duena.pide('ver-pin', { persona, ...mas }, clave);
    // Se lo pusieron antes de guardar copias.
    expect(await ve(conMiPin)).toMatchObject(no('PIN_QUE_NO_SE_VE'));
    const { pin } = await duena.hace<PinDado>('dar-pin', { persona });
    expect(await ve()).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await ve({ pinDeGerencia: PINES.Gerente })).toMatchObject(no('PIN_DE_GERENCIA_INVALIDO'));
    expect(await ve(conMiPin, 'una-mirada')).toMatchObject({ datos: { id: persona, pin } });
    expect(await ve(conMiPin, 'una-mirada')).toMatchObject({ reintento: true, datos: { pin: null } });
    expect(await rastros('persona.ver_pin')).toEqual([
      expect.objectContaining({ de: persona, nombre: 'Mesera', autoriza: { empleoId: s.empleo('Dueña'), rol: 'dueno' } }),
    ]);
    expect(await loGuardado()).not.toContain(`"${pin ?? ''}"`);
    entorno = { ...entorno, clavePines: Buffer.alloc(32, 8) };
    expect(await ve(conMiPin)).toMatchObject(no('PIN_QUE_NO_SE_VE'));
  });

  it('sin la clave, dar otro PIN borra la copia que enseñaría el de antes', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    await duena.hace('dar-pin', { persona });
    entorno = { ...entorno, clavePines: null };
    await duena.hace('dar-pin', { persona });
    entorno = { ...entorno, clavePines: CLAVE };
    expect(await duena.pide('ver-pin', { persona, ...conMiPin })).toMatchObject(no('PIN_QUE_NO_SE_VE'));
  });
});

describe('irse y regresar', () => {
  it('de baja no entra, sus mesas las toma cualquiera y su cuenta sigue siendo suya', async () => {
    const [duena, mesera] = [await laDuena(), await entra(PINES.Mesera)];
    const persona = s.empleo('Mesera');
    const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    await s.como('Otro mesero').hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 });
    expect(await duena.hace('baja-de-persona', { persona })).toEqual({ mesas: 1 });
    expect(await mesera.pide('mesas')).toMatchObject({ error: { codigo: 'NO_AUTENTICADO' } });
    expect(await abre(PINES.Mesera)).toBe(false);

    const lista = await duena.lista();
    expect(lista.personas.map(({ nombre }) => nombre)).not.toContain('Mesera');
    expect(lista.yaNoEstan).toEqual([{ id: persona, nombre: 'Mesera', puesto: 'mesero', seCambia: true }]);
    const { mesas } = await duena.hace<{ mesas: { numero: number; atiende: string | null }[] }>('mesas');
    expect(mesas.filter(({ numero }) => numero < 3).map(({ atiende }) => atiende)).toEqual([null, 'Otro mesero']);
    const cuenta = () =>
      obtenerDb().selectFrom('ordenes').select('empleado_atiende_id as de').where('id', '=', cuentaId).executeTakeFirst();
    expect(await cuenta()).toEqual({ de: persona });
    await s.como('Otro mesero').hace(pasarMesa, { cuentaId, meseroId: s.empleo('Otro mesero') });
    expect(await cuenta()).toEqual({ de: s.empleo('Otro mesero') });
  });

  it('con su caja abierta, primero su corte; a sí misma no se da de baja', async () => {
    const duena = await laDuena();
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    expect(await duena.pide('baja-de-persona', { persona: s.empleo('Cajero') })).toMatchObject({
      error: { mensaje: 'Primero hay que hacer el corte de su caja, Mostrador.', datos: { regla: 'PERSONA_CON_CAJA_ABIERTA' } },
    });
    expect(await duena.pide('baja-de-persona', { persona: s.empleo('Dueña') })).toMatchObject(no('PUESTO_NO_OTORGABLE'));
  });

  it('a quien manda, con el PIN de quien lo da de baja; a los demás, sin él', async () => {
    const duena = await laDuena();
    const { id } = await duena.hace<PinDado>('anadir-persona', { nombre: 'Socia', puesto: 'dueno', ...conMiPin });
    const administra = await duena.hace<PinDado>('anadir-persona', { nombre: 'Ana', puesto: 'administrador', ...conMiPin });
    for (const persona of [s.empleo('Gerente'), administra.id, id]) {
      expect(await duena.pide('baja-de-persona', { persona })).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
      // El de otra persona no vale por el suyo.
      expect(await duena.pide('baja-de-persona', { persona, pinDeGerencia: PINES.Gerente })).toMatchObject({ ok: false });
      expect((await duena.lista()).yaNoEstan.map((una) => una.id)).not.toContain(persona);
      expect(await duena.hace('baja-de-persona', { persona, ...conMiPin })).toEqual({ mesas: 0 });
      // Lo que llevó PIN no se deshace de un toque.
      expect((await duena.lista()).seDeshace).toBeNull();
    }
    expect(await duena.hace('baja-de-persona', { persona: s.empleo('Cajero') })).toEqual({ mesas: 0 });
  });

  it('regresa con su puesto y otro PIN; quien mandaba, con el PIN de quien lo regresa', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Gerente');
    expect(await duena.pide('regresar-persona', { persona, ...conMiPin })).toMatchObject(no('ACCESO_NO_ENCONTRADO'));
    await duena.hace('baja-de-persona', { persona, ...conMiPin });
    expect(await duena.pide('regresar-persona', { persona })).toMatchObject(no('PIN_DE_GERENCIA_REQUERIDO'));
    const { pin } = await duena.hace<PinDado>('regresar-persona', { persona, ...conMiPin });
    expect([await abre(PINES.Gerente), await abre(pin ?? '')]).toEqual([false, true]);
    expect(await duena.lista()).toMatchObject({ yaNoEstan: [] });
  });

  it('si mientras tanto entró alguien con su nombre, primero hay que distinguirlos', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    await duena.hace('baja-de-persona', { persona });
    await duena.hace('anadir-persona', { nombre: 'mesera', puesto: 'mesero' });
    expect(await duena.pide('regresar-persona', { persona })).toMatchObject(no('NOMBRE_DE_PERSONA_REPETIDO'));
  });

  it('dos dueñas que se dan de baja a la vez: siempre queda una', async () => {
    const duena = await laDuena();
    const { id, pin } = await duena.hace<PinDado>('anadir-persona', { nombre: 'Socia', puesto: 'dueno', ...conMiPin });
    const socia = await entra(pin ?? '');
    const salidas = await Promise.all([
      duena.pide('baja-de-persona', { persona: id, ...conMiPin }),
      socia.pide('baja-de-persona', { persona: s.empleo('Dueña'), pinDeGerencia: pin }),
    ]);
    expect(salidas.filter(({ ok }) => ok)).toHaveLength(1);
    // Según cuál llegue antes: ya no hay quien mande, o a esa persona ya se le cerró la sesión.
    expect(['SIN_PERMISO', 'NO_AUTENTICADO']).toContain(salidas.flatMap((una) => (una.ok ? [] : [una.error.codigo]))[0]);
  });

  it('lo de otro negocio no existe', async () => {
    const otro = await servicioDePrueba();
    const duena = await laDuena();
    const pide: Readonly<Record<string, object>> = {
      'nombrar-persona': { nombre: 'Robada' },
      'poner-puesto': { puesto: 'cocina', ...conMiPin },
      'dar-pin': conMiPin,
      'ver-pin': conMiPin,
      'baja-de-persona': conMiPin,
      'regresar-persona': conMiPin,
    };
    for (const [accion, lleva] of Object.entries(pide)) {
      const entrada = { persona: otro.empleo('Mesera'), ...lleva };
      expect(await duena.pide(accion, entrada), accion).toMatchObject(no('ACCESO_NO_ENCONTRADO'));
    }
  });
});

describe('deshacer lo último', () => {
  const deshace = async (duena: Awaited<ReturnType<typeof laDuena>>) =>
    duena.pide('deshacer-persona', { cambio: (await duena.lista()).seDeshace ?? '0' });
  const como = async (duena: Awaited<ReturnType<typeof laDuena>>) =>
    (await duena.lista()).personas.map(({ nombre, puesto }) => `${nombre} · ${puesto}`);

  it('un nombre, un puesto y una persona de más: queda como estaba, y sólo una vez', async () => {
    const duena = await laDuena();
    const antes = await como(duena);
    const persona = s.empleo('Mesera');
    const cambios = [
      ['nombrar-persona', { persona, nombre: 'Itzel' }],
      ['poner-puesto', { persona, puesto: 'cocina' }],
      ['anadir-persona', { nombre: 'Renata', puesto: 'mesero' }],
    ] as const;
    for (const [accion, entrada] of cambios) {
      await duena.hace(accion, entrada);
      const { seDeshace } = await duena.lista();
      expect(await como(duena), accion).not.toEqual(antes);
      expect(await deshace(duena), accion).toMatchObject({ ok: true });
      expect(await como(duena), accion).toEqual(antes);
      expect(await duena.lista()).toMatchObject({ seDeshace: null, yaNoEstan: [] });
      expect(await duena.pide('deshacer-persona', { cambio: seDeshace })).toMatchObject(no('CAMBIO_QUE_NO_SE_DESHACE'));
    }
  });

  it('quien se añadió y ya entró no desaparece: queda entre quienes ya no están', async () => {
    const duena = await laDuena();
    const { pin } = await duena.hace<PinDado>('anadir-persona', { nombre: 'Renata', puesto: 'mesero' });
    const renata = await entra(pin ?? '');
    await deshace(duena);
    expect((await duena.lista()).yaNoEstan.map(({ nombre }) => nombre)).toEqual(['Renata']);
    expect(await renata.pide('mesas')).toMatchObject({ error: { codigo: 'NO_AUTENTICADO' } });
  });

  it('una baja: vuelve a entrar con su PIN y recupera las mesas que nadie tomó', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    const abrir = (numero: number) => s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(numero), personas: 2 });
    await abrir(1);
    const { cuentaId } = await abrir(2);
    await duena.hace('baja-de-persona', { persona });
    await s.como('Otro mesero').hace(pasarMesa, { cuentaId, meseroId: s.empleo('Otro mesero') });
    expect(await deshace(duena)).toMatchObject({ ok: true });
    expect(await abre(PINES.Mesera)).toBe(true);
    const { mesas } = await duena.hace<{ mesas: { numero: number; atiende: string | null }[] }>('mesas');
    expect(mesas.filter(({ numero }) => numero < 4).map(({ atiende }) => atiende)).toEqual(['Mesera', 'Otro mesero', null]);
  });

  it('un regreso: se vuelve a ir', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    await duena.hace('baja-de-persona', { persona });
    const { pin } = await duena.hace<PinDado>('regresar-persona', { persona });
    expect(await deshace(duena)).toMatchObject({ ok: true });
    expect((await duena.lista()).yaNoEstan.map(({ id }) => id)).toEqual([persona]);
    expect(await abre(pin ?? '')).toBe(false);
  });

  it('no lo que llevó PIN, ni un PIN, ni lo de otra persona, ni lo de hace más de una hora', async () => {
    const duena = await laDuena();
    const persona = s.empleo('Mesera');
    const nada = async () => expect((await duena.lista()).seDeshace).toBeNull();
    await duena.hace('nombrar-persona', { persona, nombre: 'Itzel' });
    await duena.hace('poner-puesto', { persona: s.empleo('Gerente'), puesto: 'cajero', ...conMiPin });
    await nada();
    await duena.hace('dar-pin', { persona });
    await nada();

    const { pin } = await duena.hace<PinDado>('anadir-persona', { nombre: 'Ana', puesto: 'administrador', ...conMiPin });
    const ana = await entra(pin ?? '');
    await ana.hace('nombrar-persona', { persona, nombre: 'Itzel Cruz' });
    await nada();
    const { seDeshace } = await ana.lista();
    expect(await duena.pide('deshacer-persona', { cambio: seDeshace })).toMatchObject(no('CAMBIO_QUE_NO_SE_DESHACE'));
    await sql`update auditoria set created_at = created_at - interval '61 minutes'
               where organizacion_id = ${s.negocio.organizacionId} and accion like 'persona.%'`.execute(obtenerDb());
    expect((await ana.lista()).seDeshace).toBeNull();
  });
});

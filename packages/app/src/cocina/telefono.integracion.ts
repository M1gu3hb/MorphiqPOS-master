import { randomUUID } from 'node:crypto';

import type { CocinaDelTelefono, PlatillosDeVarias } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { COOKIE_ESTACION } from '../http/cookies.ts';
import { crearPuerta } from '../http/puerta.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender, laCocina, regla } from '../pruebas/atender.ts';
import { datosDe } from '../pruebas/comensal.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { RUTAS } from '../rutas.ts';
import { conectarTelefono, desconectarTelefono, verTelefonos } from './conectar-telefono.ts';

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const INVALIDO = regla('TELEFONO_DE_COCINA_INVALIDO');
const gerente = (senas: OtrasSenas = {}) => s.como('Gerente', senas);
const estacion = async (nombre: string) =>
  (await laCocina(s.como('Cocinero'))).estaciones.find((una) => una.nombre === nombre)?.id ?? '';
const codigoPara = async (nombre: string, quien: Quien = 'Gerente') =>
  s.como(quien).hace(conectarTelefono, { estacionId: await estacion(nombre) });

function telefono(agente = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)') {
  const direccion = `10.1.${String(Math.floor(Math.random() * 250))}.9`;
  const { frasco, pedir } = navegadorEn(crearPuerta(RUTAS, () => entornoDe(s.negocio.slug)), direccion);
  const manda = (accion: string, entrada: unknown = {}) =>
    pedir(accion, entrada, undefined, { 'user-agent': agente });
  return {
    frasco,
    manda,
    entra: (llave: string) => manda('entrar-como-cocina', { llave }),
    mira: async () => datosDe<CocinaDelTelefono>(await manda('cocina-del-telefono')),
    toca: async (que: string, platillos: readonly string[], mas: object = {}) =>
      datosDe<PlatillosDeVarias>(await manda('tocar-en-cocina', { que, platillos, intento: randomUUID(), ...mas })),
  };
}
async function conectado(nombre: string) {
  const uno = telefono();
  datosDe(await uno.entra((await codigoPara(nombre)).llave));
  return uno;
}
const losDe = ({ comandas }: Pick<CocinaDelTelefono, 'comandas'>) =>
  comandas.flatMap((una) => una.platillos.map(({ id, nombre, estado }) => ({ id, nombre, estado })));
const idDe = async (nombre: string) =>
  losDe(await laCocina(s.como('Cocinero'))).find((uno) => uno.nombre === nombre)?.id ?? '';

describe('conectar', () => {
  it('con un código de un solo uso ve su estación, y nada más', async () => {
    const cuenta = await atender(s, 1, [['Tacos'], ['Agua'], ['Sopa']]);
    const { llave } = await codigoPara('Brasa');
    const uno = telefono();
    expect(datosDe(await uno.entra(llave))).toMatchObject({ estacion: { nombre: 'Brasa' } });
    const vista = await uno.mira();
    expect(vista.estacion.nombre).toBe('Brasa');
    expect(vista.estaciones.map(({ nombre }) => nombre)).toEqual(['Brasa']);
    expect(vista.comandas).toMatchObject([{ mesa: 1, cuentaId: cuenta.id, esMia: false }]);
    expect(losDe(vista).map(({ nombre }) => nombre)).toEqual(['Tacos']);
    expect(JSON.stringify(vista)).not.toMatch(/centavos|17201/i);
    // Ya se usó: ni otro teléfono, ni el mismo.
    expect((await telefono().entra(llave)).cuerpo).toMatchObject(INVALIDO);
    expect((await uno.entra(llave)).cuerpo).toMatchObject(INVALIDO);
    expect((await uno.mira()).estacion.nombre).toBe('Brasa');
  });

  it('el código vence a los cinco minutos, y no sirve uno inventado ni el de otro negocio', async () => {
    const { llave, venceEn } = await codigoPara('Brasa');
    expect(Math.round((Date.parse(venceEn) - Date.now()) / 60_000)).toBe(5);
    await sql`update telefonos_de_cocina set codigo_vence_en = now() - interval '1 second'
               where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    const uno = telefono();
    expect((await uno.entra(llave)).cuerpo).toMatchObject(INVALIDO);
    expect((await uno.entra('x'.repeat(43))).cuerpo).toMatchObject(INVALIDO);
    expect((await uno.entra('nada')).cuerpo).toMatchObject(INVALIDO);
    expect(uno.frasco.has(COOKIE_ESTACION)).toBe(false);
    const { llave: bueno } = await codigoPara('Brasa');
    s = await servicioDePrueba();
    expect((await telefono().entra(bueno)).cuerpo).toMatchObject(INVALIDO);
  });

  it('dos en la misma estación; quien manda ve cuáles son y los puede desconectar', async () => {
    const [uno, otro] = [await conectado('Brasa'), await conectado('Brasa')];
    const { conectados } = await gerente().hace(verTelefonos, {});
    expect(conectados.map(({ aparato }) => aparato)).toEqual(['iPhone', 'iPhone']);
    await atender(s, 1, [['Tacos']]);
    expect(losDe(await uno.mira())).toEqual(losDe(await otro.mira()));
    const quita = { id: conectados[0]?.id ?? '' };
    expect((await gerente().hace(desconectarTelefono, quita)).conectados).toHaveLength(1);
    expect((await gerente().hace(desconectarTelefono, quita)).conectados).toHaveLength(1);
    expect((await uno.manda('cocina-del-telefono')).cuerpo).toMatchObject(INVALIDO);
    expect((await otro.mira()).comandas).toHaveLength(1);
  });

  it('dura el día de trabajo', async () => {
    const uno = await conectado('Brasa');
    await sql`update telefonos_de_cocina set dia = dia - 1
               where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect((await uno.manda('cocina-del-telefono')).cuerpo).toMatchObject(INVALIDO);
    expect((await gerente().hace(verTelefonos, {})).conectados).toEqual([]);
  });

  it('lo conecta gerencia o quien cocina ahí; el que tiene estación fija, sólo a la suya', async () => {
    for (const quien of ['Mesera', 'Cajero'] as const) {
      const intento = await s.como(quien).intenta(conectarTelefono, { estacionId: await estacion('Brasa') });
      expect(intento).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    expect((await codigoPara('Brasa', 'Cocinero')).llave).toHaveLength(43);
    const barra = await conectado('Barra');
    await obtenerDb()
      .updateTable('empleos')
      .set({ estacion_preparacion_id: await estacion('Brasa') })
      .where('id', '=', s.empleo('Cocinero'))
      .execute();
    expect((await codigoPara('Brasa', 'Cocinero')).conectados).toHaveLength(1);
    const cocinero = s.como('Cocinero');
    expect(await cocinero.intenta(conectarTelefono, { estacionId: await estacion('Barra') })).toMatchObject(
      regla('ESTACION_AJENA'),
    );
    const { conectados } = await gerente().hace(verTelefonos, {});
    const suyo = { id: conectados[0]?.id ?? '' };
    expect(await cocinero.intenta(desconectarTelefono, suyo)).toMatchObject(regla('ESTACION_AJENA'));
    expect((await barra.mira()).estacion.nombre).toBe('Barra');
    expect(await gerente().intenta(conectarTelefono, { estacionId: randomUUID() })).toMatchObject(
      regla('ESTACION_NO_ENCONTRADA'),
    );
    expect(await gerente().intenta(desconectarTelefono, { id: randomUUID() })).toMatchObject({
      error: { codigo: 'NO_ENCONTRADO' },
    });
  });

  it('su llave no queda en la base, ni la del código después de usarse', async () => {
    const { llave } = await codigoPara('Brasa');
    const uno = telefono();
    await uno.entra(llave);
    const guardado = await sql<{ todo: string }>`
      select t::text || coalesce((select string_agg(a::text, '') from auditoria a
                                   where a.organizacion_id = t.organizacion_id), '') as todo
        from telefonos_de_cocina t where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect(guardado.rows).toHaveLength(1);
    expect(guardado.rows[0]?.todo).not.toContain(llave);
    expect(guardado.rows[0]?.todo).not.toContain(uno.frasco.get(COOKIE_ESTACION));
  });

  it('en Registros queda que entró, sólo en su sucursal', async () => {
    await conectado('Brasa');
    const losDe = async (aparato: 'piso' | 'alla') => {
      const vistos = await gerente({ aparato }).hace(verRegistros, {});
      return 'igual' in vistos ? [] : vistos.hechos.map(({ que }) => que);
    };
    expect(await losDe('piso')).toEqual(['aparato', 'aparato']);
    expect(await losDe('alla')).toEqual([]);
  });

  it('con el módulo apagado no entra ni sigue', async () => {
    const uno = await conectado('Brasa');
    const { llave } = await codigoPara('Brasa');
    await sql`
      insert into organizacion_modulos (organizacion_id, modulo, activo)
      values (${s.negocio.organizacionId}, 'cocina', false)
      on conflict (organizacion_id, modulo) do update set activo = false`.execute(obtenerDb());
    expect((await uno.manda('cocina-del-telefono')).cuerpo).toMatchObject(INVALIDO);
    expect((await telefono().entra(llave)).cuerpo).toMatchObject(INVALIDO);
  });
});

describe('tocar desde el teléfono', () => {
  it('termina lo suyo; lo de otra estación, no', async () => {
    await atender(s, 1, [['Tacos'], ['Agua']]);
    const [tacos, agua] = [await idDe('Tacos'), await idDe('Agua')];
    const uno = await conectado('Brasa');
    expect(await uno.toca('mover', [tacos, agua], { hacia: 'listo' })).toEqual({
      movidos: [{ id: tacos, estado: 'listo' }],
      noSePudo: [{ id: agua, porque: 'Ese platillo no es de esta estación.' }],
    });
    expect(losDe(await uno.mira())).toMatchObject([{ nombre: 'Tacos', estado: 'listo' }]);
    const solo = { que: 'mover', platillos: [agua], intento: randomUUID(), hacia: 'listo' };
    expect((await uno.manda('tocar-en-cocina', solo)).cuerpo).toMatchObject(regla('ESTACION_AJENA'));
    // Servir es de quien lo lleva a la mesa.
    const servir = { ...solo, platillos: [tacos], hacia: 'entregado' };
    expect((await uno.manda('tocar-en-cocina', servir)).cuerpo).toMatchObject({
      error: { codigo: 'ENTRADA_INVALIDA' },
    });
    expect((await telefono().manda('tocar-en-cocina', solo)).cuerpo).toMatchObject(INVALIDO);
  });

  it('un toque repetido no cuenta dos veces', async () => {
    await atender(s, 1, [['Tacos']]);
    const tacos = await idDe('Tacos');
    const uno = await conectado('Brasa');
    await uno.toca('mover', [tacos], { hacia: 'listo' });
    const intento = randomUUID();
    expect((await uno.toca('regresar', [tacos], { intento })).movidos).toEqual([
      { id: tacos, estado: 'en_preparacion' },
    ]);
    await uno.toca('mover', [tacos], { hacia: 'listo' });
    expect((await uno.toca('regresar', [tacos], { intento })).movidos).toEqual([{ id: tacos, estado: 'listo' }]);
  });

  it('se entera de lo cancelado', async () => {
    const cuenta = await atender(s, 1, [['Tacos']]);
    await s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, {
      cuentaId: cuenta.id,
      lineaId: cuenta.renglones[0]?.id ?? '',
      motivo: 'Ya no',
    });
    const uno = await conectado('Brasa');
    const [cancelado] = losDe(await uno.mira());
    expect(cancelado).toMatchObject({ estado: 'cancelado' });
    await uno.toca('enterado', [cancelado?.id ?? '']);
    expect((await uno.mira()).comandas).toEqual([]);
    expect((await laCocina(s.como('Cocinero'))).comandas).toEqual([]);
  });

  it('no dice cómo se llama quien viene por su pedido', async () => {
    const cajero = s.como('Cajero');
    const { id: cuentaId } = await cajero.hace(abrirParaLlevar, { nombre: 'Rosaura' });
    const agregar = [{ productoId: s.platillo('Tacos'), cantidad: 1 }];
    await cajero.hace(guardarRenglones, { cuentaId, agregar });
    await cajero.hace(enviarACocina, { cuentaId });
    const uno = await conectado('Brasa');
    const vista = await uno.mira();
    expect(vista.comandas).toMatchObject([{ paraLlevar: { numero: 1, nombre: null } }]);
    expect(JSON.stringify(vista)).not.toContain('Rosaura');
  });

  it('las opciones van sin lo que cuestan', async () => {
    const { cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const tacos = { productoId: s.platillo('Tacos'), cantidad: 1, opciones: [s.opcion('Extras · Queso')] };
    await s.como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [tacos] });
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const [comanda] = (await (await conectado('Brasa')).mira()).comandas;
    expect(comanda?.platillos[0]?.opciones).toMatchObject([{ opciones: [{ nombre: 'Queso', precioCentavos: 0 }] }]);
  });

  it('quien inventa llaves también se frena: cuenta su red', async () => {
    const uno = telefono();
    const estados = new Set<number>();
    for (let i = 0; i < 1_201; i += 1) {
      uno.frasco.set(COOKIE_ESTACION, randomUUID());
      estados.add((await uno.manda(i % 2 === 0 ? 'cocina-del-telefono' : 'tocar-en-cocina')).estado);
    }
    expect(estados).toContain(429);
  });

  it('muy de prisa se frena', async () => {
    const uno = await conectado('Brasa');
    const estados = [];
    for (let i = 0; i < 241; i += 1) estados.push((await uno.manda('tocar-en-cocina')).estado);
    expect(estados.at(-2)).toBe(400);
    expect(estados.at(-1)).toBe(429);
  });
});

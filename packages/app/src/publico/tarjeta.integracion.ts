import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { guardarCara, verCara } from '../fidelidad/cara.ts';
import { hacerPase } from '../fidelidad/pase.ts';
import { DE_FABRICA } from '../fidelidad/programa.ts';
import { sumar } from '../fidelidad/sumar.ts';
import { verComoVa, verTarjeta } from '../fidelidad/ver.ts';
import { atender } from '../pruebas/atender.ts';
import { cobrada, encender, leer, loQueEnsena, noPorque, ponerTarjeta, SECRETO } from '../pruebas/fidelidad.ts';
import { paginasDe, type Celular, type Paginas } from '../pruebas/publico.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';

/** La tarjeta vista por su dueño: darse de alta, verla, sumar su ticket y borrarla. */

const TELEFONO = '5541234567';
const DIA = 86_400_000;
const pase = hacerPase(SECRETO);

let s: Servicio;
let paginas: Paginas;
beforeEach(async () => {
  s = await servicioDePrueba();
  await encender(s, { topes: { porDia: 5 } });
  paginas = await paginasDe(s);
});
afterAll(cerrarDb);

interface Mia {
  readonly id: string;
  readonly llave: string;
  readonly secreto: string;
  readonly nombre: string;
  readonly avance: { readonly saldo: number };
  readonly historia: readonly unknown[];
}
const miaDe = ({ cuerpo }: { readonly cuerpo: object }) => (cuerpo as { mia: Mia }).mia;
const suyas = { nombre: 'Ana Pérez', aviso: '2026-12' };
const no = (porque: string, mas: object = {}) => ({ cuerpo: { ok: false, porque, ...mas } });
const conCaja = () => s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
const paseDeUna = async (mesa = 1) => {
  const cuentaId = await cobrada(s, mesa, [['Sopa']]);
  return { cuentaId, ...(await s.como('Mesera').hace(pase, { cuentaId })) };
};
const conTarjeta = async (telefono = TELEFONO): Promise<Celular> => {
  const suyo = await paginas.comprobado(telefono);
  expect(await suyo.pedir('tarjeta-alta', suyas)).toMatchObject({ estado: 200 });
  return suyo;
};
const cuantas = async (tabla: 'fidelidad_tarjetas' | 'fidelidad_movimientos') => {
  const { rows } = await sql<{ n: number }>`
    select count(*)::int as n from ${sql.table(tabla)} where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
  return rows[0]?.n;
};

describe('lo que ve quien todavía no tiene', () => {
  it('las reglas, los premios sin lo que cuestan y cómo se ve; se puede guardar un minuto', async () => {
    const seccion = await obtenerDb()
      .selectFrom('categorias').select(['id', 'nombre'])
      .where('organizacion_id', '=', s.negocio.organizacionId).limit(1).executeTakeFirstOrThrow();
    await encender(s, { fuera: [seccion.id] });
    const cara = { diseno: 'cartulina', cambios: { color: '#1a2b3c', frase: 'Gracias por volver' } } as const;
    expect(await s.como('Dueña').hace(guardarCara, { cara, version: 0 })).toMatchObject({ cara, version: 1 });
    const casa = await paginas.celular().pedir('tarjeta-casa', {}, { metodo: 'GET' });
    expect(casa).toMatchObject({
      estado: 200,
      cabeceras: { 'cache-control': 'public, max-age=60' },
      cuerpo: { ok: true, cara, noCuenta: [seccion.nombre], programa: { como: 'visitas', visitas: { cuantas: 8 } } },
    });
    const todo = JSON.stringify(casa.cuerpo);
    for (const nuestro of ['costo', 'topes', 'canjea', 'enCobrar', s.negocio.organizacionId]) expect(todo).not.toContain(nuestro);
  });

  it('la cara la guarda la dirección, sobre la que vio y sólo con lo de la lista', async () => {
    const cara = { diseno: 'placa', cambios: {} } as const;
    expect(await s.como('Gerente').intenta(guardarCara, { cara, version: 0 })).toMatchObject({ ok: false });
    await s.como('Dueña').hace(guardarCara, { cara, version: 0 });
    expect(await s.como('Dueña').intenta(guardarCara, { cara, version: 0 })).toMatchObject({
      error: { codigo: 'CONFLICTO_ESTADO' },
    });
    for (const cambios of [{ color: 'red;}' }, { logo: 'https://otra.pagina/x.png' }, { foto: '/morphiqpos/assets/../x.png' }, { otro: 1 }]) {
      expect([cambios, await s.como('Dueña').intenta(guardarCara, { cara: { diseno: 'placa', cambios }, version: 1 })])
        .toMatchObject([cambios, { error: { codigo: 'ENTRADA_INVALIDA' } }]);
    }
    expect(await s.como('Gerente').hace(verCara, {})).toEqual({ cara, version: 1 });
  });
});

describe('darse de alta', () => {
  it('sin comprobar su teléfono no hay nada que ver ni que hacer', async () => {
    const nadie = paginas.celular();
    for (const [accion, cuerpo] of [
      ['tarjeta-mia', {}], ['tarjeta-alta', suyas], ['tarjeta-borrar', {}], ['tarjeta-ticket', { pase: 'x' }],
    ] as const) {
      expect([accion, await nadie.pedir(accion, cuerpo)]).toMatchObject([accion, { estado: 401, ...no('sin-comprobar') }]);
    }
    expect(await cuantas('fidelidad_tarjetas')).toBe(0);
  });

  it('queda hecha, y el código que hace su teléfono lo lee el mesero', async () => {
    const suyo = await paginas.comprobado(TELEFONO);
    const hecha = await suyo.pedir('tarjeta-alta', { nombre: '  Ana \u202e<b> Pérez  ', aviso: '2026-12' });
    expect(hecha).toMatchObject({ estado: 200, cuerpo: { ticket: null, mia: { nombre: 'Ana b Pérez', avance: { saldo: 0 } } } });
    const { id, llave } = miaDe(hecha);
    expect(llave).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    const texto = loQueEnsena(s, { id, llave, telefono: TELEFONO });
    expect(await s.como('Mesera').hace(leer, { texto })).toMatchObject({ tarjeta: id, fijo: false });
    // En la pantalla del equipo, sólo los últimos cuatro.
    expect(JSON.stringify(await s.como('Mesera').hace(verTarjeta, { tarjeta: id }))).not.toContain(TELEFONO);
  });

  it('repetida, a la vez o desde otro celular con el mismo teléfono, es la misma tarjeta', async () => {
    const suyo = await paginas.comprobado(TELEFONO);
    const [una, otra] = await Promise.all([suyo.pedir('tarjeta-alta', suyas), suyo.pedir('tarjeta-alta', suyas)]);
    await paginas.otroRato(TELEFONO);
    const nuevo = await paginas.comprobado(TELEFONO);
    const tercera = await nuevo.pedir('tarjeta-alta', { ...suyas, nombre: 'Otro nombre' });
    expect(new Set([una, otra, tercera].map((x) => miaDe(x).id)).size).toBe(1);
    expect(miaDe(tercera).nombre).toBe('Ana Pérez');
    expect(await cuantas('fidelidad_tarjetas')).toBe(1);
  });

  it('con el código de su ticket, de una vez suma esa cuenta; y si no se pudo, la tarjeta queda hecha', async () => {
    await conCaja();
    const { pase: bueno } = await paseDeUna();
    const suyo = await paginas.comprobado(TELEFONO);
    expect(await suyo.pedir('tarjeta-alta', { ...suyas, pase: bueno })).toMatchObject({
      estado: 200, cuerpo: { mia: { avance: { saldo: 1 } }, ticket: { cuanto: 1, saldo: 1 } },
    });
    const beto = await paginas.comprobado('5598765432');
    expect(await beto.pedir('tarjeta-alta', { nombre: 'Beto', aviso: '2026-12', pase: bueno })).toMatchObject({
      estado: 200,
      cuerpo: { mia: { nombre: 'Beto', avance: { saldo: 0 } }, ticket: { ok: false, porque: 'ticket', suma: 'cuenta-usada' } },
    });
  });
});

describe('su tarjeta', () => {
  it('cada quien ve la suya, con lo que pasó y sin nada de la cuenta', async () => {
    await conCaja();
    const ana = await conTarjeta();
    const { id } = miaDe(await ana.pedir('tarjeta-mia'));
    const beto = await conTarjeta('5598765432');
    const { cuentaId } = await paseDeUna();
    await s.como('Mesera').hace(sumar, { tarjeta: id, cuentaId });
    const suya = await ana.pedir('tarjeta-mia');
    expect(miaDe(suya)).toMatchObject({ id, avance: { saldo: 1 } });
    expect(miaDe(suya).historia).toHaveLength(1);
    for (const ajeno of [cuentaId, s.empleo('Mesera'), TELEFONO]) expect(JSON.stringify(suya.cuerpo)).not.toContain(ajeno);
    expect(miaDe(await beto.pedir('tarjeta-mia'))).toMatchObject({ avance: { saldo: 0 }, historia: [] });
  });

  it('borrarla quita quién era, apaga su código y cierra todos sus celulares', async () => {
    const suyo = await conTarjeta();
    const { id, llave } = miaDe(await suyo.pedir('tarjeta-mia'));
    await paginas.otroRato(TELEFONO);
    const otro = await paginas.comprobado(TELEFONO);
    expect(await suyo.pedir('tarjeta-borrar')).toMatchObject({ estado: 200, cuerpo: { ok: true } });
    expect(suyo.frasco.size).toBe(0);
    expect(await otro.pedir('tarjeta-mia')).toMatchObject(no('sin-comprobar'));
    const texto = loQueEnsena(s, { id, llave, telefono: TELEFONO });
    expect(await s.como('Mesera').intenta(leer, { texto })).toMatchObject({ ok: false });
    const { rows } = await sql<{ fila: string }>`
      select to_jsonb(t)::text as fila from fidelidad_tarjetas t where id = ${id}`.execute(obtenerDb());
    for (const suyoDeAna of ['Ana', TELEFONO, llave]) expect(rows[0]?.fila).not.toContain(suyoDeAna);
    // Puede volver a empezar, y es otra.
    await paginas.otroRato(TELEFONO);
    const nueva = await conTarjeta();
    expect(miaDe(await nueva.pedir('tarjeta-mia')).id).not.toBe(id);
  });
});

describe('sumar su ticket', () => {
  beforeEach(conCaja);

  it('una vez; repetirlo contesta lo mismo, aunque lleguen dos juntos', async () => {
    const suyo = await conTarjeta();
    const { pase: suPase } = await paseDeUna();
    const juntos = await Promise.all([suyo.pedir('tarjeta-ticket', { pase: suPase }), suyo.pedir('tarjeta-ticket', { pase: suPase })]);
    const tercera = await suyo.pedir('tarjeta-ticket', { pase: suPase });
    expect(tercera).toMatchObject({ estado: 200, cuerpo: { cuanto: 1, saldo: 1 } });
    for (const una of juntos) expect(una.cuerpo).toEqual(tercera.cuerpo);
    expect(await cuantas('fidelidad_movimientos')).toBe(1);
    const { rows } = await sql<{ como: string; empleado_id: string | null }>`
      select como, empleado_id from fidelidad_movimientos where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect(rows).toEqual([{ como: 'ticket', empleado_id: null }]);
  });

  it('de dos personas con el mismo ticket al mismo tiempo, suma una', async () => {
    const [ana, beto] = [await conTarjeta(), await conTarjeta('5598765432')];
    const { pase: suPase } = await paseDeUna();
    const salieron = await Promise.all([ana, beto].map((uno) => uno.pedir('tarjeta-ticket', { pase: suPase })));
    expect(salieron.map(({ estado }) => estado).toSorted()).toEqual([200, 409]);
    expect(salieron.find(({ estado }) => estado === 409)).toMatchObject(no('ticket', { suma: 'cuenta-usada' }));
  });

  it('inventado, cambiado, de otro negocio o sin pagar, no', async () => {
    const suyo = await conTarjeta();
    const { pase: bueno } = await paseDeUna();
    const cambiado = (bueno.startsWith('A') ? 'B' : 'A') + bueno.slice(1);
    const otro = await servicioDePrueba();
    await encender(otro);
    await otro.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    const ajeno = await otro.como('Mesera').hace(pase, { cuentaId: await cobrada(otro, 1, [['Sopa']]) });
    for (const malo of ['inventado', cambiado, bueno.slice(0, -2), ajeno.pase]) {
      expect([malo, await suyo.pedir('tarjeta-ticket', { pase: malo })]).toMatchObject([malo, no('ticket', { suma: 'sin-cuenta' })]);
    }
    const { id: abierta } = await atender(s, 2, [['Sopa']]);
    const sinPagar = await s.como('Mesera').hace(pase, { cuentaId: abierta });
    expect(await suyo.pedir('tarjeta-ticket', sinPagar)).toMatchObject({ estado: 409, ...no('ticket') });
    expect(await cuantas('fidelidad_movimientos')).toBe(0);
  });

  it('de hace cuatro días ya no', async () => {
    const { pase: suPase } = await paseDeUna();
    const despues = await paginasDe(s, { reloj: () => new Date(Date.now() + 4 * DIA) });
    const suyo = await despues.comprobado(TELEFONO);
    await suyo.pedir('tarjeta-alta', suyas);
    expect(await suyo.pedir('tarjeta-ticket', { pase: suPase })).toMatchObject(no('ticket', { suma: 'cuenta-vieja' }));
  });

  it('la de quien trabaja aquí no suma con ticket; la de quien ya se fue, sí', async () => {
    const suyo = await conTarjeta();
    const { persona_id } = await obtenerDb()
      .selectFrom('empleos').select('persona_id').where('id', '=', s.empleo('Mesera')).executeTakeFirstOrThrow();
    await obtenerDb().updateTable('personas').set({ telefono: `+52 ${TELEFONO}` }).where('id', '=', persona_id).execute();
    const { pase: suPase } = await paseDeUna();
    expect(await suyo.pedir('tarjeta-ticket', { pase: suPase })).toMatchObject(no('ticket', { suma: 'es-tuya' }));
    await obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo('Mesera')).execute();
    expect(await suyo.pedir('tarjeta-ticket', { pase: suPase })).toMatchObject({ estado: 200 });
  });

  it('queda quién sacó el código de cada ticket, y gerencia ve si se juntan muchos en una tarjeta', async () => {
    const suyo = await conTarjeta();
    const revisar = async () => (await s.como('Gerente').hace(verComoVa, {})).revisar;
    for (const mesa of [1, 2, 3, 4]) {
      const { pase: suPase } = await paseDeUna(mesa);
      expect(await suyo.pedir('tarjeta-ticket', { pase: suPase })).toMatchObject({ estado: 200 });
    }
    expect(await revisar()).toEqual([]);
    const { cuentaId, pase: ultimo } = await paseDeUna(5);
    // Reimprimirlo no lo cuenta dos veces.
    expect(await s.como('Mesera').hace(pase, { cuentaId })).toEqual({ pase: ultimo });
    await s.como('Cajero').hace(pase, { cuentaId });
    expect(await suyo.pedir('tarjeta-ticket', { pase: ultimo })).toMatchObject({ estado: 200 });
    expect(await revisar()).toEqual([{ que: 'con-ticket', quien: 'Mesera', tarjeta: 'Ana Pérez', veces: 5 }]);
    const { rows } = await sql<{ quien: string }>`
      select empleado_id as quien from fidelidad_pases where cuenta_id = ${cuentaId} order by created_at`.execute(obtenerDb());
    expect(rows.map(({ quien }) => quien)).toEqual([s.empleo('Mesera'), s.empleo('Cajero')]);
  });

  it('las que sumó sin código cuentan junto con las del ticket', async () => {
    const suyo = await conTarjeta();
    const { id } = miaDe(await suyo.pedir('tarjeta-mia'));
    await suyo.pedir('tarjeta-ticket', { pase: (await paseDeUna(1)).pase });
    for (const mesa of [2, 3, 4, 5]) {
      await s.como('Mesera').hace(sumar, { tarjeta: id, cuentaId: await cobrada(s, mesa, [['Sopa']]) });
    }
    expect((await s.como('Gerente').hace(verComoVa, {})).revisar).toEqual([
      { que: 'misma-tarjeta', quien: 'Mesera', tarjeta: 'Ana Pérez', veces: 5 },
    ]);
  });

  it('el código del ticket no se hace con el programa apagado ni sin la llave en el servidor', async () => {
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    expect(await s.como('Mesera').intenta(hacerPase(null), { cuentaId })).toMatchObject(noPorque('apagado'));
    expect(await s.como('Cocinero').intenta(pase, { cuentaId })).toMatchObject({ ok: false });
    await encender(s, { encendido: false });
    expect(await s.como('Mesera').intenta(pase, { cuentaId })).toMatchObject(noPorque('apagado'));
  });
});

it('apagada, la tarjeta que ya tenían contesta como si no existiera, y vuelve igual al encenderla', async () => {
  const suyo = await conTarjeta();
  await encender(s, { encendido: false });
  for (const [accion, cuerpo] of [['tarjeta-mia', {}], ['tarjeta-alta', suyas], ['tarjeta-ticket', { pase: 'x' }]] as const) {
    expect([accion, await suyo.pedir(accion, cuerpo)]).toMatchObject([accion, { estado: 404, ...no('cerrada') }]);
  }
  await encender(s, { visitas: DE_FABRICA.visitas });
  expect(await suyo.pedir('tarjeta-mia')).toMatchObject({ estado: 200 });
});

it('una tarjeta puesta por otro teléfono no se ve con el mío', async () => {
  await ponerTarjeta(s, { telefono: '5598765432' });
  const suyo = await paginas.comprobado(TELEFONO);
  expect(await suyo.pedir('tarjeta-mia')).toMatchObject({ estado: 404, ...no('no-encontrada') });
});

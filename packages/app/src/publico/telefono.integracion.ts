import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { TOPES_CODIGO } from '@morphiqpos/domain/publico';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { hacerPase } from '../fidelidad/pase.ts';
import { verComoVa } from '../fidelidad/ver.ts';
import { atender } from '../pruebas/atender.ts';
import { cobrada, encender, SECRETO } from '../pruebas/fidelidad.ts';
import { paginasDe, type OtrasPaginas } from '../pruebas/publico.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { clavesDe } from './accion.ts';
import { ponerEnlace } from './enlace.ts';
import { NoSeMando } from './proveedores.ts';
import { RUTAS_PUBLICAS } from './rutas.ts';

/** La puerta de las páginas de los clientes, y comprobar que un teléfono es de quien lo escribe. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const TELEFONO = '5541234567';
const DIA_EN_SEGUNDOS = 86_400;
const abiertas = async (mas: OtrasPaginas = {}) => {
  await encender(s);
  return paginasDe(s, mas);
};
const pide = (telefono = TELEFONO, intento: string = randomUUID()) => ({ telefono, reto: 'reto', intento });
const no = (porque: string, mas: object = {}) => ({ cuerpo: { ok: false, porque, ...mas } });
const envioDe = ({ cuerpo }: { readonly cuerpo: object }) => (cuerpo as { envio?: string }).envio ?? '';
const otroCodigo = (codigo: string) => String((Number(codigo) + 1) % 1_000_000).padStart(6, '0');

describe('la puerta', () => {
  it('cerrada, nada existe: contesta lo mismo a lo que hay y a lo que no', async () => {
    const enTodas = async (mas: OtrasPaginas, otra: { readonly enlace?: string } = {}) => {
      const { celular } = await paginasDe(s, mas);
      // Las que se guardan un minuto traen otra cabecera.
      const suyas = Object.values(RUTAS_PUBLICAS).filter((una) => una.seGuarda === undefined).map((una) => una.nombre);
      const salieron = await Promise.all(
        [...suyas, 'cobrar', 'constructor'].map((accion) => celular().pedir(accion, {}, otra)),
      );
      return [...new Set(salieron.map((una) => JSON.stringify(una)))];
    };
    const cerrada = [expect.stringContaining('"cuerpo":{"ok":false,"porque":"cerrada"}')];
    await encender(s);
    // Sin secreto o sin dirección en el servidor: así viene de fábrica.
    const deFabrica = await enTodas({ entorno: { origenDeClientes: null } });
    expect(deFabrica).toEqual(cerrada);
    expect(await enTodas({ entorno: { secretoDeClientes: null } })).toEqual(deFabrica);
    // Una dirección que no es de nadie, o de otro negocio que no atiende este servidor.
    expect(await enTodas({}, { enlace: 'no-hay-nadie-aqui' })).toEqual(deFabrica);
    const otro = await servicioDePrueba();
    const { enlace } = await paginasDe(otro);
    expect(await enTodas({}, { enlace })).toEqual(deFabrica);
  });

  it('la red que se pasa espera, también si pregunta por una casa que no existe; y ya pasada no se vuelve a la base', async () => {
    const { celular } = await abiertas();
    const suyo = celular('203.0.113.40');
    const una = (enlace: string) => suyo.pedir('tarjeta-mia', {}, { enlace });
    const salen = await Promise.all(Array.from({ length: 120 }, (_, n) => una(`no-hay-${String(n)}`)));
    expect(new Set(salen.map(({ estado }) => estado))).toEqual(new Set([404]));
    expect(await una('no-hay-otra')).toMatchObject({ estado: 429, ...no('espera') });
    const [suya] = clavesDe({ secreto: SECRETO, negocio: { organizacionId: 'puerta' } }, [{ de: 'red:203.0.113.40', intentos: 120, ventanaSegundos: 60 }]);
    const { numAffectedRows } = await sql`delete from limite_tasa where clave = ${suya?.clave}`.execute(obtenerDb());
    expect(numAffectedRows).toBe(1n);
    expect(await suyo.pedir('tarjeta-mia')).toMatchObject({ estado: 429, ...no('espera') });
    expect(await celular().pedir('tarjeta-mia')).toMatchObject({ estado: 401 });
  });

  it('con el programa apagado no hay tarjeta ni se manda un código', async () => {
    const { celular, recados } = await paginasDe(s);
    expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 404, ...no('cerrada') });
    expect(await celular().pedir('tarjeta-casa', {}, { metodo: 'GET' })).toMatchObject({ estado: 404, ...no('cerrada') });
    expect(recados).toEqual([]);
  });

  it('sólo habla con su propia página, en JSON y con poco', async () => {
    const { celular, recados } = await abiertas();
    const malas = [
      { metodo: 'GET' },
      { cabeceras: { origin: 'https://otra.pagina' } },
      { cabeceras: { origin: null } },
      { cabeceras: { 'x-morphiqpos-request': null } },
      { cabeceras: { 'content-type': 'text/plain' } },
      { cabeceras: { 'content-length': null } },
      { cabeceras: { 'content-length': '20000' } },
    ];
    for (const mala of malas) {
      expect([mala, await celular().pedir('telefono-codigo', pide(), mala)]).toMatchObject([mala, { estado: 400, ...no('datos') }]);
    }
    expect(recados).toEqual([]);
    const { cabeceras } = await celular().pedir('telefono-codigo', pide());
    expect(cabeceras).toMatchObject({ 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    expect(Object.keys(cabeceras).filter((una) => una.startsWith('access-control'))).toEqual([]);
  });
});

describe('comprobar el teléfono', () => {
  it('manda el código por mensaje y en ningún otro lado; con él, ese aparato queda comprobado', async () => {
    const { celular, recados, elCodigo } = await abiertas();
    const suyo = celular();
    const salio = await suyo.pedir('telefono-codigo', pide('+52 1 55 4123 4567'));
    expect(salio).toMatchObject({ estado: 200, cuerpo: { ok: true, a: '67' } });
    expect(recados).toEqual([{ telefono: TELEFONO, texto: expect.stringMatching(/\b\d{6}\b/) }]);
    expect(JSON.stringify(salio)).not.toContain(elCodigo());

    const hecho = await suyo.pedir('telefono-comprobar', { envio: envioDe(salio), codigo: elCodigo() });
    expect(hecho).toMatchObject({ estado: 200, cuerpo: { ok: true, a: '67' } });
    const [cookie = ''] = [hecho.cabeceras['set-cookie'] ?? []].flat();
    expect(cookie).toMatch(/^__Host-tel-[0-9a-f]{8}=/);
    expect(cookie.split('; ')).toEqual(expect.arrayContaining(['HttpOnly', 'Secure', 'Path=/']));
    expect(cookie).not.toMatch(/Domain/i);
    expect(await suyo.pedir('tarjeta-mia')).toMatchObject(no('no-encontrada'));
    // El código sirve una vez.
    expect(await celular().pedir('telefono-comprobar', { envio: envioDe(salio), codigo: elCodigo() })).toMatchObject(
      no('codigo-vencido'),
    );
  });

  it('ni el código, ni el teléfono, ni la cookie quedan en la base ni en el rastro', async () => {
    const { comprobado, elCodigo } = await abiertas();
    const suyo = await comprobado(TELEFONO);
    const [llave = ''] = suyo.frasco.values();
    const { organizacionId } = s.negocio;
    const { rows: codigos } = await sql<{ fila: string }>`
      select to_jsonb(c)::text as fila from telefono_codigos c where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    const { rows: rastro } = await sql<{ fila: string }>`
      select to_jsonb(a)::text as fila from auditoria a
       where organizacion_id = ${organizacionId} and accion like 'publico.%'`.execute(obtenerDb());
    const { rows: aparatos } = await sql<{ fila: string }>`
      select (to_jsonb(a) - 'telefono')::text as fila from telefono_aparatos a
       where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    expect([codigos.length, aparatos.length, rastro.length > 0]).toEqual([1, 1, true]);
    const todo = JSON.stringify([codigos, rastro, aparatos]);
    for (const secreto of [elCodigo(), TELEFONO, llave]) expect(todo).not.toContain(secreto);
  });

  it('la misma petición repetida, o dos iguales a la vez, mandan uno solo y contestan lo mismo', async () => {
    const { celular, recados } = await abiertas();
    const suyo = celular();
    const igual = pide();
    const [una, otra] = await Promise.all([suyo.pedir('telefono-codigo', igual), suyo.pedir('telefono-codigo', igual)]);
    const tercera = await suyo.pedir('telefono-codigo', igual);
    // De dos en el mismo instante, a una se le puede pedir que espere; nunca salen dos mensajes.
    expect([una, otra].filter((x) => x.cuerpo.ok).length).toBeGreaterThan(0);
    expect(tercera.cuerpo).toEqual([una, otra].find((x) => x.cuerpo.ok)?.cuerpo);
    expect(recados).toHaveLength(1);
  });

  it('cinco intentos y se acabó, también si llegan todos juntos', async () => {
    const { celular, elCodigo } = await abiertas();
    const envio = envioDe(await celular().pedir('telefono-codigo', pide()));
    const malo = otroCodigo(elCodigo());
    const prueba = (codigo: string) => celular().pedir('telefono-comprobar', { envio, codigo });
    expect(await prueba(malo)).toMatchObject({ estado: 400, ...no('codigo-malo', { quedan: 4 }) });
    const juntos = await Promise.all(Array.from({ length: 12 }, () => prueba(malo)));
    const quedan = juntos.flatMap(({ cuerpo }) => (cuerpo.ok || cuerpo.quedan === undefined ? [] : [cuerpo.quedan]));
    expect(quedan.sort()).toEqual([1, 2, 3]);
    // El bueno ya tampoco.
    expect(await prueba(elCodigo())).toMatchObject(no('codigo-vencido'));
  });

  it('dos con el código bueno a la vez: entra uno', async () => {
    const { celular, elCodigo } = await abiertas();
    const envio = envioDe(await celular().pedir('telefono-codigo', pide()));
    const salieron = await Promise.all(
      [celular(), celular()].map((uno) => uno.pedir('telefono-comprobar', { envio, codigo: elCodigo() })),
    );
    expect(salieron.filter(({ cuerpo }) => cuerpo.ok)).toHaveLength(1);
  });

  it('uno nuevo apaga al anterior, y a los diez minutos ninguno sirve', async () => {
    let ahora = new Date();
    const { celular, elCodigo, otroRato } = await abiertas({ reloj: () => ahora });
    const primero = envioDe(await celular().pedir('telefono-codigo', pide()));
    const suCodigo = elCodigo();
    await otroRato(TELEFONO);
    const segundo = envioDe(await celular().pedir('telefono-codigo', pide()));
    expect(await celular().pedir('telefono-comprobar', { envio: primero, codigo: suCodigo })).toMatchObject(no('codigo-vencido'));
    ahora = new Date(ahora.getTime() + 600_000);
    expect(await celular().pedir('telefono-comprobar', { envio: segundo, codigo: elCodigo() })).toMatchObject(no('codigo-vencido'));
  });

  it('el mismo teléfono espera medio minuto, y lleva tres por hora desde cualquier red', async () => {
    const { celular, recados, otroRato } = await abiertas();
    expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 200 });
    const espera = await celular().pedir('telefono-codigo', pide());
    expect(espera).toMatchObject({ estado: 429, ...no('espera') });
    expect(Number(espera.cabeceras['retry-after'])).toBeLessThanOrEqual(30);
    for (const estado of [200, 200, 429]) {
      await otroRato(TELEFONO);
      expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado });
    }
    expect(recados).toHaveLength(3);
    // A otro teléfono no le afecta.
    expect(await celular().pedir('telefono-codigo', pide('5598765432'))).toMatchObject({ estado: 200 });
  });

  it('si el proveedor dice que no lo mandó, lo dice y no gasta uno de los de la hora; a los treinta segundos se repite', async () => {
    let falla = true;
    const mandados: string[] = [];
    const { celular, otroRato } = await abiertas({
      proveedores: {
        mandar: async ({ texto }) => {
          if (falla) throw new NoSeMando('sin saldo');
          mandados.push(texto);
        },
      },
    });
    const igual = pide();
    expect(await celular().pedir('telefono-codigo', igual)).toMatchObject({ estado: 503, ...no('fallo') });
    falla = false;
    await otroRato(TELEFONO);
    const salio = await celular().pedir('telefono-codigo', igual);
    expect(salio).toMatchObject({ estado: 200 });
    const codigo = /\d{6}/.exec(mandados[0] ?? '')?.[0];
    expect(await celular().pedir('telefono-comprobar', { envio: envioDe(salio), codigo })).toMatchObject({ estado: 200 });
  });

  it('si el proveedor no contesta, ese mensaje cuenta como mandado: quizá sí llegó', async () => {
    const mandados: string[] = [];
    const { celular, otroRato } = await abiertas({
      proveedores: {
        mandar: async ({ texto }) => {
          mandados.push(texto);
          throw new DOMException('tardó', 'TimeoutError');
        },
      },
    });
    const salio = await celular().pedir('telefono-codigo', pide());
    expect(salio).toMatchObject({ estado: 200 });
    // Si llegó, sirve.
    const codigo = /\d{6}/.exec(mandados[0] ?? '')?.[0];
    expect(await celular().pedir('telefono-comprobar', { envio: envioDe(salio), codigo })).toMatchObject({ estado: 200 });
    expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 429, ...no('espera') });
    for (const estado of [200, 200, 429]) {
      await otroRato(TELEFONO);
      expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado });
    }
    expect(mandados).toHaveLength(3);
  });

  it('aunque el proveedor diga que no lo mandó, el medio minuto y lo del negocio sí cuentan', async () => {
    const { celular, otroRato, llevan } = await abiertas({
      proveedores: {
        mandar: async () => {
          throw new NoSeMando('sin saldo');
        },
      },
    });
    expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 503 });
    expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 429 });
    for (const _ of [1, 2, 3]) {
      await otroRato(TELEFONO);
      expect(await celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 503 });
    }
    expect(await llevan('negocio', DIA_EN_SEGUNDOS)).toBe(4);
    expect(await llevan(`telefono:${TELEFONO}`, DIA_EN_SEGUNDOS)).toBe(0);
  });

  it('a un robot no se le manda; y si el que lo revisa no contesta, se sigue con la mitad', async () => {
    const robot = await abiertas({ proveedores: { esPersona: async () => false } });
    expect(await robot.celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 403, ...no('robot') });
    expect(robot.recados).toEqual([]);
    const caido = await paginasDe(s, {
      proveedores: {
        esPersona: async () => {
          throw new Error('no contesta');
        },
      },
    });
    // Tres por hora entre dos: uno.
    expect(await caido.celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 200 });
    await caido.otroRato(TELEFONO);
    expect(await caido.celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 429 });
  });

  it('sin proveedor contratado no se manda nada; un teléfono que no existe, tampoco', async () => {
    const sin = await abiertas({ proveedores: { mandar: null } });
    expect(await sin.celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 503, ...no('fallo') });
    const { celular, recados } = await paginasDe(s);
    for (const malo of ['123', '0123456789', '5555555555']) {
      expect(await celular().pedir('telefono-codigo', pide(malo))).toMatchObject({ estado: 400, ...no('telefono') });
    }
    expect(recados).toEqual([]);
  });

  it('lo comprobado en un negocio no sirve en otro, ni con la cookie copiada', async () => {
    const { comprobado } = await abiertas();
    const suyo = await comprobado(TELEFONO);
    const otro = await servicioDePrueba();
    await encender(otro);
    const alla = (await paginasDe(otro)).celular();
    const [llave = ''] = suyo.frasco.values();
    await (await paginasDe(otro)).comprobado(TELEFONO).then((uno) => {
      for (const nombre of uno.frasco.keys()) alla.frasco.set(nombre, llave);
    });
    expect(await alla.pedir('tarjeta-mia')).toMatchObject({ estado: 401, ...no('sin-comprobar') });
  });

  it('un servidor con el reloj adelantado no le quita su sesión a nadie, y lo vencido sí se borra', async () => {
    const { comprobado } = await abiertas();
    const suyo = await comprobado(TELEFONO);
    const viejo = await comprobado('5598765432');
    await sql`
      update telefono_aparatos set created_at = now() - interval '31 days', vence_en = now() - interval '1 day'
       where organizacion_id = ${s.negocio.organizacionId} and telefono = '5598765432'`.execute(obtenerDb());
    const otro = await servicioDePrueba();
    await encender(otro);
    const adelantado = await paginasDe(otro, { reloj: () => new Date(Date.now() + 40 * DIA_EN_SEGUNDOS * 1_000) });
    expect(await adelantado.celular().pedir('telefono-codigo', pide())).toMatchObject({ estado: 200 });
    expect(await suyo.pedir('tarjeta-mia')).toMatchObject(no('no-encontrada'));
    expect(await viejo.pedir('tarjeta-mia')).toMatchObject(no('sin-comprobar'));
    const { rows } = await sql<{ telefono: string | null }>`
      select telefono from telefono_aparatos where organizacion_id = ${s.negocio.organizacionId} order by vence_en`.execute(obtenerDb());
    expect(rows).toEqual([{ telefono: null }, { telefono: TELEFONO }]);
  });

  it('«este no es mi teléfono» lo olvida, y repetirlo también contesta que sí', async () => {
    const { comprobado } = await abiertas();
    const suyo = await comprobado(TELEFONO);
    const deAntes = new Map(suyo.frasco);
    expect(await suyo.pedir('telefono-olvidar')).toMatchObject({ estado: 200, cuerpo: { ok: true } });
    expect(suyo.frasco.size).toBe(0);
    for (const [nombre, valor] of deAntes) suyo.frasco.set(nombre, valor);
    expect(await suyo.pedir('tarjeta-mia')).toMatchObject(no('sin-comprobar'));
    expect(await suyo.pedir('telefono-olvidar')).toMatchObject({ cuerpo: { ok: true } });
  });
});

describe('lo que se aparta para quien trae un ticket', () => {
  const HORA_EN_SEGUNDOS = 3_600;
  beforeEach(async () => {
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
  });
  const ticket = async (mesa = 1, de = s) => {
    const cuentaId = await cobrada(de, mesa, [['Sopa']]);
    return { cuentaId, ...(await de.como('Mesera').hace(hacerPase(SECRETO), { cuentaId })) };
  };
  let cual = 0;
  const otro = () => `55${String(30_000_000 + (cual += 1))}`;

  it('lleno lo de todos, quien trae su ticket todavía entra', async () => {
    const { celular, gastar } = await abiertas();
    const { pase } = await ticket();
    await gastar('negocio', HORA_EN_SEGUNDOS, TOPES_CODIGO.porNegocioHora.sinTicket);
    expect(await celular().pedir('telefono-codigo', pide(otro()))).toMatchObject({ estado: 429, ...no('espera') });
    expect(await celular().pedir('telefono-codigo', { ...pide(otro()), pase })).toMatchObject({ estado: 200 });
    await gastar('negocio-ticket', DIA_EN_SEGUNDOS, TOPES_CODIGO.porNegocioDia.conTicket);
    expect(await celular().pedir('telefono-codigo', { ...pide(otro()), pase })).toMatchObject({ estado: 429 });
  });

  it('desde la red del restaurante, con ticket caben más y no le quitan lugar a los demás', async () => {
    const { celular } = await abiertas();
    const { pase } = await ticket();
    const red = randomUUID();
    expect(await celular(red).pedir('telefono-codigo', { ...pide(otro()), pase })).toMatchObject({ estado: 200 });
    for (let van = 0; van < TOPES_CODIGO.porRedHora.sinTicket; van += 1) {
      expect(await celular(red).pedir('telefono-codigo', pide(otro()))).toMatchObject({ estado: 200 });
    }
    expect(await celular(red).pedir('telefono-codigo', pide(otro()))).toMatchObject({ estado: 429 });
    expect(await celular(red).pedir('telefono-codigo', { ...pide(otro()), pase })).toMatchObject({ estado: 200 });
  });

  it('un ticket sirve para eso unas cuantas veces, y sólo si es de una cuenta pagada, de aquí y sin sumar', async () => {
    let ahora = new Date();
    const { celular, gastar, comprobado } = await abiertas({ reloj: () => ahora });
    const { pase } = await ticket();
    const usado = await ticket(2);
    const suyo = await comprobado(TELEFONO);
    await suyo.pedir('tarjeta-alta', { nombre: 'Ana', aviso: '2026-12', pase: usado.pase });
    const { id: abierta } = await atender(s, 3, [['Sopa']]);
    const sinPagar = await s.como('Mesera').hace(hacerPase(SECRETO), { cuentaId: abierta });
    const deOtro = await servicioDePrueba();
    await encender(deOtro);
    await deOtro.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
    const ajeno = await ticket(1, deOtro);
    for (const cuentaId of [ajeno.cuentaId, randomUUID()]) {
      expect(await s.como('Mesera').intenta(hacerPase(SECRETO), { cuentaId })).toMatchObject({ ok: false, error: { codigo: 'NO_ENCONTRADO' } });
    }
    await gastar('negocio', HORA_EN_SEGUNDOS, TOPES_CODIGO.porNegocioHora.sinTicket);
    const con = async (suPase: string) => (await celular().pedir('telefono-codigo', { ...pide(otro()), pase: suPase })).estado;
    for (const malo of ['inventado', usado.pase, sinPagar.pase, ajeno.pase]) expect([malo, await con(malo)]).toEqual([malo, 429]);
    const veces = await Promise.all(Array.from({ length: TOPES_CODIGO.porTicketDia + 2 }, () => con(pase)));
    expect(veces.filter((estado) => estado === 200)).toHaveLength(TOPES_CODIGO.porTicketDia);
    const otroTicket = await ticket(4);
    ahora = new Date(ahora.getTime() + 4 * DIA_EN_SEGUNDOS * 1_000);
    expect(await con(otroTicket.pase)).toBe(429);
  });

  it('gerencia ve cuántos códigos van en el día, y si ya son muchos', async () => {
    const { celular, enLaBase } = await abiertas();
    const codigos = async () => (await s.como('Gerente').hace(verComoVa, {})).codigos;
    const alcanza = TOPES_CODIGO.porNegocioDia.sinTicket + TOPES_CODIGO.porNegocioDia.conTicket;
    expect(await codigos()).toEqual({ hoy: 0, alcanza, sonMuchos: false });
    await celular().pedir('telefono-codigo', pide());
    expect(await codigos()).toMatchObject({ hoy: 1, sonMuchos: false });
    await enLaBase(TOPES_CODIGO.avisaDesde - 1);
    expect(await codigos()).toMatchObject({ hoy: TOPES_CODIGO.avisaDesde, sonMuchos: true });
  });
});

describe('la dirección de cada sucursal', () => {
  it('la escoge la dirección; la de antes sigue llevando ahí, y ninguna se le da a otro', async () => {
    const { enlace, celular } = await abiertas();
    const nuevo = `otra-${randomUUID().slice(0, 8)}`;
    expect(await s.como('Gerente').intenta(ponerEnlace, { enlace: nuevo })).toMatchObject({ ok: false });
    expect(await s.como('Dueña').hace(ponerEnlace, { enlace: nuevo.toUpperCase() })).toEqual({ enlace: nuevo });
    for (const cual of [enlace, nuevo]) {
      expect(await celular().pedir('tarjeta-casa', {}, { enlace: cual, metodo: 'GET' })).toMatchObject({ estado: 200 });
    }
    const otro = await servicioDePrueba();
    for (const cual of [enlace, nuevo]) {
      expect(await otro.como('Dueña').intenta(ponerEnlace, { enlace: cual })).toMatchObject({
        ok: false, error: { datos: { regla: 'ENLACE_OCUPADO' } },
      });
    }
    expect(await s.como('Dueña').intenta(ponerEnlace, { enlace: 'con espacios' })).toMatchObject({ ok: false });
  });
});

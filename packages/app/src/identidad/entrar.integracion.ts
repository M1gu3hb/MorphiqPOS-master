import type { Rol } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import type { Entorno } from '../entorno.ts';
import { COOKIE_APARATO, COOKIE_SESION } from '../http/cookies.ts';
import { crearPuerta, type RespuestaHttp } from '../http/puerta.ts';
import { negocioDePrueba, type NegocioDePrueba } from '../pruebas/negocio.ts';
import { RUTAS } from '../rutas.ts';
import { asignarPin } from './asignar-pin.ts';

/** Entrar con PIN de punta a punta contra Postgres: la petición entra por la puerta de verdad. */

const PINES = { dueno: '4071', cajero: '5182', mesero: '6293' } as const;
const MALO = '9999';

let negocio: NegocioDePrueba;
let puerta: ReturnType<typeof crearPuerta>;
/** Cada prueba usa una dirección propia: comparten la base. */
let direccion: string;

const entornoDe = (slug: string): Entorno => ({
  secretoSesion: 's'.repeat(32),
  pimienta: 'p'.repeat(32),
  organizacion: slug,
  origenes: ['http://localhost'],
  cookiesSeguras: false,
});

const darPin = (rol: Rol, pin: string, en = negocio) =>
  asignarPin(
    { organizacionId: en.organizacionId, identidadId: en.ambito(rol).identidadId, pin },
    entornoDe(en.slug).pimienta,
  );

beforeEach(async () => {
  negocio = await negocioDePrueba();
  puerta = crearPuerta(RUTAS, () => entornoDe(negocio.slug));
  direccion = crypto.randomUUID();
  for (const [rol, pin] of Object.entries(PINES)) await darPin(rol as Rol, pin);
});
afterAll(cerrarDb);

/** Un navegador: guarda las cookies que le mandan. */
function navegador(desde = direccion) {
  const frasco = new Map<string, string>();
  return {
    frasco,
    async pedir(accion: string, entrada: unknown = {}): Promise<RespuestaHttp> {
      const cabeceras: Record<string, string> = {
        'content-type': 'application/json',
        'content-length': '20',
        'x-morphiqpos-request': '1',
        'x-forwarded-for': desde,
        cookie: [...frasco].map(([nombre, valor]) => `${nombre}=${valor}`).join('; '),
      };
      const respuesta = await puerta(accion, {
        metodo: 'POST',
        cabeceras: { get: (nombre) => cabeceras[nombre] ?? null },
        leerCuerpo: async () => entrada,
      });
      for (const cookie of respuesta.cabeceras['set-cookie'] ?? []) {
        const [par = '', ...banderas] = cookie.split('; ');
        const [nombre = '', valor = ''] = par.split('=');
        if (banderas.includes('Max-Age=0')) frasco.delete(nombre);
        else frasco.set(nombre, valor);
      }
      return respuesta;
    },
    entrar(pin: string) {
      return this.pedir('entrar', { pin });
    },
  };
}

const rastros = (accion: string) =>
  obtenerDb()
    .selectFrom('auditoria')
    .select(['payload', 'identidad_id', 'terminal_id'])
    .where('organizacion_id', '=', negocio.organizacionId)
    .where('accion', '=', accion)
    .execute();

const sinRastroPropio = ({ cuerpo }: RespuestaHttp) => ({ ...cuerpo, correlationId: '' });

describe('entrar', () => {
  it('con su PIN: sabe quién es, y con la cookie ve las mesas de su sucursal', async () => {
    const tableta = navegador();
    expect(await tableta.entrar(PINES.mesero)).toMatchObject({
      estado: 200,
      cuerpo: { datos: { nombre: 'Mesera', rol: 'mesero', sucursal: 'Matriz' } },
    });
    expect(await tableta.pedir('sesion')).toMatchObject({ cuerpo: { datos: { nombre: 'Mesera' } } });

    const mesas = await tableta.pedir('mesas');
    expect(mesas).toMatchObject({
      estado: 200,
      cuerpo: {
        datos: {
          zonas: [{ nombre: 'Salón' }, { nombre: 'Terraza' }],
          mesas: [{ numero: 1, x: 20, estado: 'libre', ocupadaDesde: null }, { numero: 2 }, { numero: 3 }],
        },
      },
    });
  });

  it('la respuesta no trae el PIN, ni ids, ni el token', async () => {
    const caja = navegador();
    const { cuerpo } = await caja.entrar(PINES.cajero);
    const texto = JSON.stringify(cuerpo);
    expect(texto).not.toContain(PINES.cajero);
    expect(texto).not.toContain(negocio.ambito('cajero').identidadId);
    expect(texto).not.toContain(caja.frasco.get(COOKIE_SESION));
  });

  it('el PIN no queda en ningún lado de la base', async () => {
    await navegador().entrar(PINES.cajero);
    await navegador().entrar(MALO);
    const { rows } = await sql<{ texto: string }>`
      select (to_jsonb(a) - 'id' - 'created_at')::text as texto from auditoria a
       where organizacion_id = ${negocio.organizacionId}
    `.execute(obtenerDb());
    expect(rows.length).toBeGreaterThan(0);
    for (const { texto } of rows) expect(texto).not.toMatch(/"(5182|9999)"/);
  });

  it('el aparato se reconoce la siguiente vez, aunque entre otra persona', async () => {
    const tableta = navegador();
    await tableta.entrar(PINES.mesero);
    const cookie = tableta.frasco.get(COOKIE_APARATO);
    await tableta.entrar(PINES.dueno);
    expect(tableta.frasco.get(COOKIE_APARATO)).toBe(cookie);
    const filas = await rastros('sesion.entrar');
    expect(new Set(filas.map((fila) => fila.terminal_id)).size).toBe(1);
    expect(filas.map((fila) => fila.identidad_id)).toContain(negocio.ambito('dueno').identidadId);
  });

  it('al entrar otra persona en el aparato, la sesión anterior se cierra en el servidor', async () => {
    const tableta = navegador();
    await tableta.entrar(PINES.dueno);
    const deLaDuena = tableta.frasco.get(COOKIE_SESION) ?? '';
    await tableta.entrar(PINES.mesero);
    const quienLaCopio = navegador();
    quienLaCopio.frasco.set(COOKIE_SESION, deLaDuena);
    expect((await quienLaCopio.pedir('sesion')).estado).toBe(401);
  });

  it('salir cierra la sesión y conserva el aparato; salir dos veces no falla', async () => {
    const caja = navegador();
    await caja.entrar(PINES.cajero);
    const vieja = caja.frasco.get(COOKIE_SESION) ?? '';
    expect((await caja.pedir('salir')).estado).toBe(200);
    expect([...caja.frasco.keys()]).toEqual([COOKIE_APARATO]);
    expect((await caja.pedir('salir')).estado).toBe(200);
    caja.frasco.set(COOKIE_SESION, vieja);
    expect((await caja.pedir('mesas')).estado).toBe(401);
  });

  it('dos aparatos nuevos a la vez, con la misma persona: entran los dos', async () => {
    const [a, b] = [navegador(), navegador()];
    const dos = await Promise.all([a.entrar(PINES.mesero), b.entrar(PINES.mesero)]);
    expect(dos.map((r) => r.estado)).toEqual([200, 200]);
    expect(a.frasco.get(COOKIE_APARATO)).not.toBe(b.frasco.get(COOKIE_APARATO));
    expect((await a.pedir('mesas')).estado).toBe(200);
    expect((await b.pedir('mesas')).estado).toBe(200);
  });

  it('cocina entra y no ve las mesas: no es de su puesto', async () => {
    await darPin('cocina', '7304');
    const pantalla = navegador();
    await pantalla.entrar('7304');
    expect((await pantalla.pedir('mesas')).estado).toBe(403);
  });
});

describe('la misma respuesta para todo error', () => {
  it('PIN de nadie, mal escrito, de baja, bloqueado o de otro negocio: idéntica', async () => {
    const otro = await negocioDePrueba();
    await darPin('cajero', '8415', otro);
    await obtenerDb()
      .updateTable('empleos')
      .set({ activo: false })
      .where('id', '=', negocio.ambito('cajero').empleoId)
      .execute();
    await obtenerDb()
      .updateTable('credenciales_pin')
      .set({ bloqueada_hasta: new Date(Date.now() + 60_000) })
      .where('identidad_id', '=', negocio.ambito('mesero').identidadId)
      .execute();

    const casos = { nadie: MALO, malEscrito: '12a4', deBaja: PINES.cajero, bloqueado: PINES.mesero, deOtro: '8415' };
    const respuestas = await Promise.all(
      Object.values(casos).map((pin, i) => navegador(`${direccion}-${String(i)}`).entrar(pin)),
    );
    for (const respuesta of respuestas) {
      expect(respuesta.estado).toBe(401);
      expect(sinRastroPropio(respuesta)).toEqual(sinRastroPropio(respuestas[0] ?? respuesta));
      expect(respuesta.cabeceras['set-cookie']).toBeUndefined();
    }
  });

  it('un PIN que no es de nadie tarda lo que uno bueno: también se compara', async () => {
    const tiempo = async (pin: string, i: string) => {
      const desde = performance.now();
      await navegador(`${direccion}-${i}`).entrar(pin);
      return performance.now() - desde;
    };
    await tiempo(MALO, 'calienta');
    const nadie = [];
    for (let i = 0; i < 5; i += 1) nadie.push(await tiempo(MALO, `n${String(i)}`));
    // Sin comparar contestaría en unos 5 ms; Argon2id con este costo no baja de 10.
    expect(Math.min(...nadie)).toBeGreaterThan(10);
  });
});

describe('el bloqueo', () => {
  it('un aparato nuevo: cinco fallos y espera, aunque el sexto sea el bueno', async () => {
    const intruso = navegador();
    for (let i = 0; i < 5; i += 1) expect((await intruso.entrar(MALO)).estado).toBe(401);
    const frenado = await intruso.entrar(PINES.dueno);
    expect(frenado).toMatchObject({ estado: 429, cuerpo: { error: { codigo: 'DEMASIADOS_INTENTOS' } } });
    expect(Number(frenado.cabeceras['retry-after'])).toBeGreaterThan(800);
    expect(frenado.cabeceras['set-cookie']).toBeUndefined();
  });

  it('treinta a la vez cuentan como treinta: sólo cinco llegan a compararse', async () => {
    const todas = await Promise.all(Array.from({ length: 30 }, () => navegador().entrar(MALO)));
    expect(todas.filter((r) => r.estado === 401)).toHaveLength(5);
    expect(todas.filter((r) => r.estado === 429)).toHaveLength(25);
    expect(await rastros('sesion.frenar')).toHaveLength(1);
  });

  it('un ataque desde fuera no frena a la caja que ya se conoce, aunque salga por la misma red', async () => {
    const caja = navegador();
    await caja.entrar(PINES.cajero);
    await Promise.all(Array.from({ length: 12 }, () => navegador().entrar(MALO)));
    expect((await navegador().entrar(PINES.cajero)).estado).toBe(429);
    expect((await caja.entrar(PINES.cajero)).estado).toBe(200);
  });

  it('repartido entre muchas direcciones también se frena: cuarenta para todos los aparatos nuevos', async () => {
    const caja = navegador();
    await caja.entrar(PINES.cajero);
    const todas = [];
    for (let i = 0; i < 45; i += 1) todas.push((await navegador(`${direccion}-${String(i)}`).entrar(MALO)).estado);
    expect(todas.filter((estado) => estado === 401)).toHaveLength(40);
    expect((await caja.entrar(PINES.cajero)).estado).toBe(200);
  });

  it('una sola dirección ya frenada no gasta la cuenta de todos los nuevos', async () => {
    await Promise.all(Array.from({ length: 80 }, () => navegador().entrar(MALO)));
    expect((await navegador(`${direccion}-otra`).entrar(PINES.mesero)).estado).toBe(200);
  });

  it('un aparato conocido aguanta diez fallos, y entrar bien no gasta ni borra la cuenta', async () => {
    const caja = navegador();
    await caja.entrar(PINES.cajero);
    for (let i = 0; i < 9; i += 1) expect((await caja.entrar(MALO)).estado).toBe(401);
    for (let i = 0; i < 5; i += 1) expect((await caja.entrar(PINES.cajero)).estado).toBe(200);
    expect((await caja.entrar(MALO)).estado).toBe(401);
    expect((await caja.entrar(PINES.cajero)).estado).toBe(429);
    expect(await rastros('sesion.frenar')).toMatchObject([
      { payload: { motivo: 'aparato' }, terminal_id: expect.any(String) as string },
    ]);
  });

  it('una cookie de aparato inventada no da los intentos de uno conocido', async () => {
    const intruso = navegador();
    intruso.frasco.set(COOKIE_APARATO, 'x'.repeat(43));
    for (let i = 0; i < 5; i += 1) await intruso.entrar(MALO);
    expect((await intruso.entrar(MALO)).estado).toBe(429);
  });
});

describe('asignar un PIN', () => {
  it('no se repite dentro del negocio, ni pidiéndolo dos personas a la vez', async () => {
    await expect(darPin('mesero', PINES.dueno)).rejects.toMatchObject({ codigo: 'PIN_REPETIDO' });
    const dos = await Promise.allSettled([darPin('mesero', '3333'), darPin('cajero', '3333')]);
    expect(dos.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    // Quien no lo consiguió conserva el suyo.
    expect((await navegador().entrar(PINES.dueno)).estado).toBe(200);
  });

  it('en otro negocio sí se puede repetir, y cada quien entra al suyo', async () => {
    const otro = await negocioDePrueba();
    await darPin('mesero', PINES.dueno, otro);
    expect(await navegador().entrar(PINES.dueno)).toMatchObject({ cuerpo: { datos: { rol: 'dueno' } } });
  });

  it('al cambiarlo, el anterior deja de abrir y queda libre; volver a poner el mismo funciona', async () => {
    await darPin('mesero', '3333');
    await darPin('mesero', '3333');
    expect((await navegador().entrar('3333')).estado).toBe(200);
    expect((await navegador().entrar(PINES.mesero)).estado).toBe(401);
    await darPin('cajero', PINES.mesero);
    expect(await navegador().entrar(PINES.mesero)).toMatchObject({ cuerpo: { datos: { rol: 'cajero' } } });
  });

  it.each([
    ['dueno', 'mesero'],
    ['mesero', 'dueno'],
  ] satisfies [keyof typeof PINES, Rol][])(
    'si el motor viejo le cambia el PIN a %s, el de antes ya no abre aquí y lo puede usar %s',
    async (antes, despues) => {
      await obtenerDb()
        .updateTable('credenciales_pin')
        .set({ pin_hash: '$argon2id$otro' })
        .where('identidad_id', '=', negocio.ambito(antes).identidadId)
        .execute();
      expect((await navegador().entrar(PINES[antes])).estado).toBe(401);
      await darPin(despues, PINES[antes]);
      expect(await navegador().entrar(PINES[antes])).toMatchObject({
        cuerpo: { datos: { rol: despues } },
      });
    },
  );

  it('sólo de cuatro a ocho cifras', async () => {
    await expect(darPin('mesero', '12')).rejects.toThrow(/cifras/);
  });
});

describe('la configuración', () => {
  it('si el negocio del servidor no existe, no entra nadie y contesta 500', async () => {
    puerta = crearPuerta(RUTAS, () => entornoDe('no-existe'));
    expect((await navegador().entrar(PINES.dueno)).estado).toBe(500);
  });
});

import { ErrorDominio, type Ambito, type Rol } from '@morphiqpos/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { crearComando, type PeticionComando } from './comando.ts';
import { definirComando, type ContextoComando } from './definicion.ts';
import { Cruce, elNegocioNo, RechazoQueCuenta } from './fallos.ts';
import { ambitoDeCajero, BaseFalsa, type TxFalsa } from './pruebas/dobles.ts';

const ORDEN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CLAVE = 'clave-de-prueba';
const PIMIENTA = 'p'.repeat(32);

let base: BaseFalsa;
/** Lo que recibió el cuerpo cada vez que corrió. */
let corridas: { ambito: Ambito; entrada: unknown }[];
let cuerpo: (ctx: ContextoComando<TxFalsa>) => Promise<unknown>;

beforeEach(() => {
  base = new BaseFalsa();
  corridas = [];
  cuerpo = async (ctx) => {
    ctx.auditar({ entidadId: ORDEN, payload: { total: 100n } });
    return { hecho: true };
  };
});

const entrada = z.object({ ordenId: z.uuid(), nota: z.string().max(5).optional() });

const cobrar = definirComando({
  nombre: 'venta.cobrar',
  entidad: 'orden',
  escribe: true,
  roles: ['cajero', 'dueno'] satisfies Rol[],
  modulo: 'ventas',
  sucursal: { ordenId: 'ordenes' },
  entrada,
  ejecutar: async (ctx: ContextoComando<TxFalsa>, datos) => {
    corridas.push({ ambito: ctx.ambito, entrada: datos });
    return cuerpo(ctx);
  },
});
const leer = { ...cobrar, nombre: 'venta.leer', escribe: false };

function correr(cambios: Partial<PeticionComando> = {}, definicion: typeof cobrar = cobrar) {
  const comando = crearComando({
    repositorio: base.repositorio,
    conTransaccion: base.conTransaccion,
    esperar: async () => undefined,
  });
  return comando(definicion, {
    entrada: { ordenId: ORDEN },
    ambito: ambitoDeCajero(),
    idempotencyKey: CLAVE,
    pimienta: PIMIENTA,
    ...cambios,
  });
}

const codigoDe = (r: Awaited<ReturnType<typeof correr>>) => (r.ok ? 'ok' : r.error.codigo);
const conCodigo = (code: string) => Object.assign(new Error('detalle de la base'), { code });

describe('quién puede', () => {
  it('un puesto fuera de la lista no llega ni a abrir la transacción, y deja rastro', async () => {
    const r = await correr({ ambito: ambitoDeCajero({ rol: 'mesero' }), entrada: 'basura' });
    expect(codigoDe(r)).toBe('SIN_PERMISO');
    expect(base.transacciones).toBe(0);
    expect(base.auditoria[0]?.payload).toMatchObject({ resultado: 'denegado', rol: 'mesero' });
  });

  it('sólo un restaurante: otro giro, o uno que no se puede leer, no pasa', async () => {
    base.perfil = { esRestaurante: false, modulos: new Set(['ventas']) };
    expect(codigoDe(await correr())).toBe('PAQUETE_NO_INCLUYE');
    base.perfil = null;
    expect(codigoDe(await correr())).toBe('PAQUETE_NO_INCLUYE');
    expect(corridas).toEqual([]);
  });

  it('con su módulo apagado no corre, y se dice antes de mirar la entrada', async () => {
    base.apagarModulo('ventas');
    expect(codigoDe(await correr({ entrada: 'basura' }))).toBe('PAQUETE_NO_INCLUYE');
  });

  it('el cuerpo recibe el ámbito de la sesión, no lo que venga en la petición', async () => {
    const r = await correr({ entrada: { ordenId: ORDEN, organizacionId: 'otra' } });
    expect(codigoDe(r)).toBe('ENTRADA_INVALIDA');
    await correr();
    expect(corridas[0]?.ambito).toEqual(ambitoDeCajero());
  });
});

describe('la entrada', () => {
  it('dice qué campo falló y nunca devuelve el valor recibido', async () => {
    const r = await correr({ entrada: { ordenId: ORDEN, nota: 'un teléfono' } });
    expect(r).toMatchObject({ ok: false, error: { problemas: [{ ruta: 'nota' }] } });
    expect(JSON.stringify(r)).not.toContain('teléfono');
    expect(base.auditoria).toEqual([]);
  });
});

describe('tocar dos veces', () => {
  it('escribir sin clave no se permite; leer no la pide', async () => {
    const sinClave = { entrada: { ordenId: ORDEN }, ambito: ambitoDeCajero(), pimienta: PIMIENTA };
    const comando = crearComando({
      repositorio: base.repositorio,
      conTransaccion: base.conTransaccion,
    });
    expect(codigoDe(await comando(cobrar, sinClave))).toBe('IDEMPOTENCIA_REQUERIDA');
    expect(codigoDe(await comando(leer, sinClave))).toBe('ok');
  });

  it('tres veces la misma clave: una ejecución, la misma respuesta y un solo rastro', async () => {
    const [una, dos, tres] = [await correr(), await correr(), await correr()];
    expect(corridas).toHaveLength(1);
    expect([una, dos, tres].map((r) => r.ok && r.reintento)).toEqual([false, true, true]);
    expect(dos).toMatchObject({ datos: { hecho: true } });
    expect(base.auditoria).toHaveLength(1);
    expect(base.reintentos).toHaveLength(2);
  });

  it('la huella guardada lleva el secreto del servidor: con otro, la misma entrada ya no es la misma', async () => {
    await correr();
    expect(codigoDe(await correr({ pimienta: 'q'.repeat(32) }))).toBe('IDEMPOTENCIA_CONFLICTO');
    expect(codigoDe(await correr())).toBe('ok');
    expect(corridas).toHaveLength(1);
  });

  it('lo que se enseña una sola vez no se guarda: el reintento contesta sin eso', async () => {
    const queSeEnsena = { ...cobrar, seGuarda: (salida: object) => ({ ...salida, pin: null }) } as typeof cobrar;
    cuerpo = async (ctx) => {
      ctx.auditar({ entidadId: ORDEN, payload: {} });
      return { pin: '4821' };
    };
    expect(await correr({}, queSeEnsena)).toMatchObject({ datos: { pin: '4821' } });
    expect(await correr({}, queSeEnsena)).toMatchObject({ reintento: true, datos: { pin: null } });
    expect(corridas).toHaveLength(1);
  });

  it('si no se puede contar el reintento, la respuesta guardada sale igual', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await correr();
    base.fallaElContador = true;
    expect(await correr()).toMatchObject({ ok: true, reintento: true });
    expect(consola).toHaveBeenCalledOnce();
    consola.mockRestore();
  });

  it('la misma clave con otros datos es un conflicto', async () => {
    await correr();
    const r = await correr({ entrada: { ordenId: ORDEN, nota: 'otra' } });
    expect(codigoDe(r)).toBe('IDEMPOTENCIA_CONFLICTO');
  });

  it('la clave de un negocio no choca con la de otro', async () => {
    await correr();
    const otro = ambitoDeCajero({ organizacionId: '99999999-9999-4999-8999-999999999999' });
    expect(await correr({ ambito: otro })).toMatchObject({ ok: true, reintento: false });
  });

  it('una lectura no se congela con la clave: vuelve a leer', async () => {
    await correr({}, leer);
    expect(await correr({}, leer)).toMatchObject({ ok: true, reintento: false });
    expect(corridas).toHaveLength(2);
  });

  it('si falló, la clave queda libre y el reintento sí corre', async () => {
    const bueno = cuerpo;
    cuerpo = async () => Promise.reject(new ErrorDominio('MESA_YA_ABIERTA', 'Ya está ocupada.'));
    expect(codigoDe(await correr())).toBe('REGLA_DE_NEGOCIO');
    cuerpo = bueno;
    expect(await correr()).toMatchObject({ ok: true, reintento: false });
  });
});

describe('un rechazo que se cuenta', () => {
  const YA_ESTA = new ErrorDominio('CLIENTE_YA_ESTA', 'Ya es de otro.');

  it('contesta lo mismo que si no se contara, y cuenta una vez, ya deshecho lo demás', async () => {
    const abiertas: number[] = [];
    cuerpo = async () => Promise.reject(new RechazoQueCuenta(YA_ESTA, async () => void abiertas.push(base.confirmadas)));
    expect(await correr()).toMatchObject({
      ok: false, error: { codigo: 'REGLA_DE_NEGOCIO', mensaje: 'Ya es de otro.', datos: { regla: 'CLIENTE_YA_ESTA' } },
    });
    expect(abiertas).toEqual([0]);
  });

  it('si no se pudo contar, no dice por qué se rechazó', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    cuerpo = async () => Promise.reject(new RechazoQueCuenta(YA_ESTA, () => Promise.reject(new Error('sin base'))));
    const respuesta = await correr();
    expect(codigoDe(respuesta)).toBe('ERROR_INTERNO');
    expect(JSON.stringify(respuesta)).not.toContain('CLIENTE_YA_ESTA');
    consola.mockRestore();
  });
});

describe('dos a la vez', () => {
  it.each(['40P01', '40001', '55P03'])(
    'si Postgres abortó por el cruce (%s), se repite sola y sale bien',
    async (codigo) => {
      base.erroresAlEmpezar = [conCodigo(codigo), conCodigo(codigo)];
      expect(codigoDe(await correr())).toBe('ok');
      expect(base.transacciones).toBe(3);
    },
  );

  it('al tercer intento dice que alguien más lo estaba cambiando; otro error no se repite', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    base.erroresAlEmpezar = [conCodigo('40P01'), conCodigo('40P01'), conCodigo('40P01')];
    expect(await correr()).toMatchObject({
      ok: false,
      error: {
        codigo: 'CONFLICTO_ESTADO',
        mensaje: 'Alguien más estaba cambiando lo mismo. Vuelve a intentarlo.',
      },
    });
    expect(base.auditoria.map((fila) => fila.payload['resultado'])).toEqual(['conflicto']);
    base.erroresAlEmpezar = [conCodigo('23505')];
    expect(codigoDe(await correr())).toBe('ERROR_INTERNO');
    expect(base.transacciones).toBe(4);
    consola.mockRestore();
  });

  it('si lo que se cruzó fue una mesa, lo dice; y con la misma clave se puede repetir', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bueno = cuerpo;
    cuerpo = () => Promise.reject(new Cruce('Alguien más movió esa mesa. Vuelve a intentarlo.'));
    expect(await correr()).toMatchObject({
      error: { codigo: 'CONFLICTO_ESTADO', mensaje: 'Alguien más movió esa mesa. Vuelve a intentarlo.' },
    });
    expect(corridas).toHaveLength(3);
    expect(base.confirmadas).toBe(0);
    cuerpo = bueno;
    expect(await correr()).toMatchObject({ ok: true, reintento: false });
    consola.mockRestore();
  });
});

describe('todo o nada', () => {
  it('interrumpida en un paso, no queda nada confirmado salvo el rastro del fallo', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    cuerpo = async (ctx) => {
      ctx.auditar({ entidadId: ORDEN, payload: {} });
      return ctx.paso('cobrar', async () => 'hecho');
    };
    expect(codigoDe(await correr({ interrumpirEn: 'cobrar' }))).toBe('ERROR_INTERNO');
    expect(base.confirmadas).toBe(0);
    expect(base.auditoria.map((f) => f.payload['resultado'])).toEqual(['error']);
    consola.mockRestore();
  });

  it('interrumpir un paso que no existe es un error, no una prueba que pasa sola', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(codigoDe(await correr({ interrumpirEn: 'mal_escrito' }))).toBe('ERROR_INTERNO');
    expect(base.confirmadas).toBe(0);
    consola.mockRestore();
  });

  it('una acción que escribe y no deja rastro no se confirma', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    cuerpo = async () => 'sin rastro';
    expect(codigoDe(await correr())).toBe('ERROR_INTERNO');
    expect(base.confirmadas).toBe(0);
    consola.mockRestore();
  });
});

describe('lo que se contesta y lo que se anota', () => {
  it('una regla del negocio llega con su código y su mensaje', async () => {
    cuerpo = async () => Promise.reject(new ErrorDominio('MESA_YA_ABIERTA', 'Ya está ocupada.'));
    expect(await correr()).toMatchObject({
      error: {
        codigo: 'REGLA_DE_NEGOCIO',
        mensaje: 'Ya está ocupada.',
        datos: { regla: 'MESA_YA_ABIERTA' },
      },
    });
  });

  it('con los datos que da la regla, sin que puedan cambiar su código', async () => {
    const datos = { cuentaId: ORDEN, regla: 'OTRA' };
    cuerpo = async () => Promise.reject(new ErrorDominio('MESA_YA_ABIERTA', 'Ocupada.', datos));
    expect(await correr()).toMatchObject({
      error: { datos: { cuentaId: ORDEN, regla: 'MESA_YA_ABIERTA' } },
    });
  });

  it('si alguien la autorizó, el rastro dice quién', async () => {
    const autoriza = { identidadId: ORDEN, empleoId: ORDEN, rol: 'gerente' } as const;
    await correr({ autoriza });
    expect(base.auditoria[0]?.payload).toMatchObject({
      autoriza: { empleoId: ORDEN, rol: 'gerente' },
    });
    expect(base.auditoria[0]?.payload['autoriza']).not.toHaveProperty('identidadId');
  });

  it('un fallo inesperado no enseña el mensaje de la base, ni a la pantalla ni en los registros', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    cuerpo = async () => Promise.reject(conCodigo('23503'));
    expect(JSON.stringify(await correr())).not.toContain('detalle');
    expect(String(consola.mock.calls[0]?.[0])).toContain('codigo=23503');
    expect(String(consola.mock.calls[0]?.[0])).not.toContain('detalle');
    consola.mockRestore();
  });

  it('el rastro lleva quién, qué y cuánto, sin secretos', async () => {
    cuerpo = async (ctx) => {
      ctx.auditar({ entidadId: ORDEN, payload: { total: 100n, cliente: { pin: '1234' } } });
      return null;
    };
    await correr();
    expect(base.auditoria[0]).toMatchObject({
      accion: 'venta.cobrar',
      entidad: 'orden',
      entidadId: ORDEN,
      payload: { resultado: 'ok', total: '100', cliente: { pin: '[redactado]' } },
    });
  });

  it('respeta el número de correlación si tiene forma; si no, hace otro', async () => {
    const bueno = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    expect((await correr({ correlationId: bueno })).correlationId).toBe(bueno);
    expect((await correr({ correlationId: 'basura' })).correlationId).not.toBe('basura');
  });
});

describe('lo que ya pasó afuera no se deshace', () => {
  const conTerminal = {
    ...cobrar,
    yaPaso: ({ nota }: { nota?: string | undefined }) =>
      nota === undefined
        ? null
        : { entidadId: ORDEN, payload: { cobradoSinAplicar: nota }, aviso: 'Quedó anotado.' },
  };
  const cobroCon = (nota: string | undefined) =>
    correr({ entrada: { ordenId: ORDEN, nota } }, conTerminal);

  it('si se rechaza, se anota con su clave y se avisa; si se hizo, o no pasó nada, no', async () => {
    await cobroCon('$100');
    expect(base.auditoria).toMatchObject([{ payload: { resultado: 'ok' } }]);
    base = new BaseFalsa();
    const datos = { quedoAnotado: false };
    cuerpo = async () => Promise.reject(new ErrorDominio('MESA_YA_ABIERTA', 'Ya se cobró.', datos));
    expect(await cobroCon('$100')).toMatchObject({
      error: { mensaje: 'Ya se cobró. Quedó anotado.', datos: { regla: 'MESA_YA_ABIERTA', quedoAnotado: true } },
    });
    expect(base.auditoria).toMatchObject([
      {
        entidadId: ORDEN,
        payload: {
          resultado: 'rechazado',
          codigo: 'MESA_YA_ABIERTA',
          intento: CLAVE,
          cobradoSinAplicar: '$100',
        },
      },
    ]);
    expect(await cobroCon(undefined)).toMatchObject({ error: { mensaje: 'Ya se cobró.' } });
    expect(base.auditoria).toHaveLength(1);
  });

  it('también si lo rechazó el negocio, se cruzó o tronó: queda un solo rastro', async () => {
    for (const [error, codigo] of [
      [elNegocioNo('Aquí no se cobra con tarjeta.'), 'SIN_PERMISO'],
      [new Cruce('Alguien más la movió.'), 'CONFLICTO_ESTADO'],
      [new Error('sin red'), 'ERROR_INTERNO'],
    ] as const) {
      base = new BaseFalsa();
      cuerpo = async () => Promise.reject(error);
      const respuesta = await cobroCon('$100');
      expect(respuesta).toMatchObject({ error: { codigo, datos: { quedoAnotado: true } } });
      expect(base.auditoria).toMatchObject([{ payload: { codigo, intento: CLAVE, cobradoSinAplicar: '$100' } }]);
    }
  });

  it('si no se pudo anotar, no se dice que quedó', async () => {
    cuerpo = async () => Promise.reject(new ErrorDominio('MESA_YA_ABIERTA', 'Ya se cobró.'));
    base.fallaLaAuditoria = true;
    const respuesta = await cobroCon('$100');
    expect(respuesta).toMatchObject({ error: { mensaje: 'Ya se cobró.' } });
    expect(JSON.stringify(respuesta)).not.toContain('quedoAnotado');
  });
});

describe('la frontera de sucursal', () => {
  it('lo suyo llega intacto', async () => {
    await correr();
    expect(corridas[0]?.entrada).toEqual({ ordenId: ORDEN });
    expect(base.preguntas).toHaveLength(1);
  });

  it('lo de otra sucursal llega como un id que no existe, y se anota lo que se pidió', async () => {
    base.deOtraSucursal = [ORDEN];
    await correr();
    expect(corridas[0]?.entrada).not.toEqual({ ordenId: ORDEN });
    expect(base.auditoria[0]?.payload['entrada']).toEqual({ ordenId: ORDEN });
  });

  it('el dueño lee todo; al escribir desde un aparato opera esa sucursal', async () => {
    const dueno = { ambito: ambitoDeCajero({ rol: 'dueno' }) };
    await correr(dueno, leer);
    expect(base.preguntas).toEqual([]);
    await correr(dueno);
    expect(base.preguntas).toHaveLength(1);
  });

  it('un cajero sin sucursal pregunta con la sucursal nula: no puede tocar nada de ninguna', async () => {
    await correr({ ambito: ambitoDeCajero({ sucursalId: null }) });
    expect(base.preguntas[0]?.sucursalId).toBeNull();
  });
});

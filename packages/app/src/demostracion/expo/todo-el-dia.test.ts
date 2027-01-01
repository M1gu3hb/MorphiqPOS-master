import { describe, expect, it } from 'vitest';

import { abrirNegocio, NoSalio, NoSeLlena } from './taller.ts';
import { elDetalle, HayOtra, todoElDia, type ComoVa, type PorRepetir } from './todo-el-dia.ts';

const MINUTO = 60_000;
const SEGUNDO = 1_000;
const BIEN: ComoVa = { va: 14.4, falta: [] };
const conCodigo = (code: string) => Object.assign(new Error(`connect ${code}`), { code });
const mala = new TypeError('no es una función');
const delMotor = (codigo: 'REGLA_DE_NEGOCIO' | 'ERROR_INTERNO') => new NoSalio('ventas', 'vender', { codigo, mensaje: 'La caja está cerrada.' });

/** Un reloj de mentira: cada vuelta tarda lo suyo y esperar lo adelanta. `vueltas`: lo que pasa en cada una; al acabarse, ya es hora del corte. */
function aCorrer(vueltas: readonly (ComoVa | Error)[], { tarda = 20 * SEGUNDO, contesta = true }: { readonly tarda?: number; readonly contesta?: boolean } = {}) {
  let reloj = 0;
  let adentro = 0;
  const empezaron: number[] = [];
  const dicho: string[] = [];
  const apuntado: string[] = [];
  const por: PorRepetir = {
    vuelta: async (empieza) => {
      const suya = vueltas[empezaron.length];
      if (suya === undefined) return null;
      empezaron.push(empieza.getTime());
      adentro += 1;
      expect(adentro).toBe(1);
      await Promise.resolve();
      reloj += tarda;
      adentro -= 1;
      if (suya instanceof Error) throw suya;
      return suya;
    },
    contesta: () => Promise.resolve(contesta),
    ahora: () => new Date(reloj),
    espera: (ms) => {
      reloj += ms;
      return Promise.resolve();
    },
    avisa: (texto) => dicho.push(texto),
    apunta: (texto) => apuntado.push(texto),
    noTieneCaso: (error) => error instanceof NoSeLlena,
  };
  return { empezaron, dicho, apuntado, fin: todoElDia(por) };
}

const SIN_INTERNET = 'Sin conexión con la base: esta vuelta no se hizo. Sigo intentando.';

describe('el guion, todo el día', () => {
  it('empieza una vuelta cada minuto, tarde lo que tarde, y se detiene sola antes del corte', async () => {
    const { empezaron, dicho, fin } = aCorrer([BIEN, { va: null, falta: [] }, { va: 9, falta: [] }]);
    await fin;
    expect(empezaron).toEqual([0, MINUTO, 2 * MINUTO]);
    expect(dicho).toEqual(['Hoy va 14.4 % arriba de ayer.', 'Todavía no hay ventas de ayer a esta hora.', 'Hoy va 9 % arriba de ayer.', 'Ya son las 22:40: se detuvo sola. La caja de hoy sigue abierta.']);
  });

  it('si una tarda más de un minuto, la que sigue espera a que acabe', async () => {
    const { empezaron, fin } = aCorrer([BIEN, BIEN, BIEN], { tarda: 90 * SEGUNDO });
    await fin;
    expect(empezaron).toEqual([0, 90 * SEGUNDO, 180 * SEGUNDO]);
  });

  it('sin internet sigue intentando, las veces que haga falta', async () => {
    const caidas = ['ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED'].map(conCodigo);
    const tardaron = ['timeout exceeded when trying to connect', 'timeout expired'].map((texto) => new Error(texto));
    const { empezaron, dicho, fin } = aCorrer([BIEN, ...caidas, ...tardaron, BIEN]);
    await fin;
    expect(empezaron).toHaveLength(8);
    expect(dicho.filter((uno) => uno.startsWith('Sin conexión'))).toHaveLength(6);
  });

  it('si arranca sin internet, entra en cuanto vuelve', async () => {
    const { dicho, fin } = aCorrer([conCodigo('ENOTFOUND'), new Error('timeout expired'), conCodigo('ENOTFOUND'), BIEN]);
    await fin;
    expect(dicho.slice(0, 4)).toEqual([SIN_INTERNET, SIN_INTERNET, SIN_INTERNET, 'Hoy va 14.4 % arriba de ayer.']);
  });

  it('si se cae a media acción, el motor contesta que falló: se sabe que es internet porque la base no contesta', async () => {
    const { dicho, fin } = aCorrer(Array.from({ length: 5 }, () => delMotor('ERROR_INTERNO')), { contesta: false });
    await fin;
    expect(dicho.filter((uno) => uno.startsWith('Sin conexión'))).toHaveLength(5);
  });

  it.each([
    ['a media jornada', [BIEN]],
    ['desde la primera', []],
  ])('cinco fallas seguidas %s no lo detienen, y se dicen con palabras; lo técnico va aparte', async (_cuando, antes) => {
    const { empezaron, dicho, apuntado, fin } = aCorrer([...antes, mala, mala, delMotor('ERROR_INTERNO'), mala, mala, BIEN]);
    await fin;
    expect(empezaron).toEqual(Array.from({ length: antes.length + 6 }, (_, cual) => cual * MINUTO));
    expect(dicho.filter((uno) => uno === 'Algo falló y esta vuelta no acabó. Sigo intentando cada minuto.')).toHaveLength(5);
    expect(dicho.at(-2)).toBe('Hoy va 14.4 % arriba de ayer.');
    expect(dicho.join('\n')).not.toMatch(/TypeError|no es una función|ERROR_INTERNO|ventas\.|\bat /);
    expect(apuntado).toHaveLength(5);
    expect(apuntado[0]).toContain('causa=TypeError');
  });

  it('lo que dice que no una regla del negocio se avisa, y no lo detiene: alguien puede arreglarlo', async () => {
    const { dicho, fin } = aCorrer([...Array.from({ length: 4 }, () => delMotor('REGLA_DE_NEGOCIO')), BIEN]);
    await fin;
    expect(dicho.filter((uno) => uno === 'OJO. Esta vuelta no acabó. En «ventas» no se pudo: La caja está cerrada.')).toHaveLength(4);
    expect(dicho).toContain('Hoy va 14.4 % arriba de ayer.');
  });

  it('si otra corrida está trabajando, le deja esa vuelta', async () => {
    const { dicho, fin } = aCorrer([new HayOtra(), BIEN]);
    await fin;
    expect(dicho.slice(0, 2)).toEqual(['Otra corrida está trabajando: esta vuelta se la deja.', 'Hoy va 14.4 % arriba de ayer.']);
  });

  it('a la segunda seguida, de verdad hay otra: se detiene. El candado de una que se cortó ya se habría soltado', async () => {
    const { empezaron, fin } = aCorrer([new HayOtra(), BIEN, new HayOtra(), new HayOtra(), BIEN]);
    await expect(fin).rejects.toBeInstanceOf(HayOtra);
    expect(empezaron).toHaveLength(4);
  });

  it('lo que hay que arreglar antes lo detiene a la primera, también a media jornada', async () => {
    const otroNegocio: unknown = await abrirNegocio('otro-negocio', new Date()).catch((error: unknown) => error);
    if (!(otroNegocio instanceof NoSeLlena)) throw new Error('Con otro negocio tiene que negarse.');
    for (const antes of [[], [BIEN]]) {
      const { empezaron, fin } = aCorrer([...antes, otroNegocio, BIEN]);
      await expect(fin).rejects.toBe(otroNegocio);
      expect(empezaron).toHaveLength(antes.length + 1);
    }
  });

  it('lo que falta se dice una vez, y otra si vuelve después de arreglarse', async () => {
    const conFalta = { va: 12, falta: ['NO SE HIZO · pagar la luz'] };
    const { dicho, fin } = aCorrer([conFalta, conFalta, BIEN, conFalta]);
    await fin;
    expect(dicho.filter((uno) => uno.includes('pagar la luz'))).toHaveLength(2);
  });
});

describe('lo técnico, en su archivo', () => {
  it('dice qué fue y en dónde, sin el texto del error: el de la base y el de la red traen a dónde se conecta', () => {
    const error = Object.assign(new Error('getaddrinfo ENOTFOUND la-base.example\nusuario alguien, clave secreta, puerto 6543, datos de postgres'), { code: 'ENOTFOUND', hostname: 'la-base.example' });
    const detalle = elDetalle(error);
    expect(detalle).toContain('causa=Error codigo=ENOTFOUND');
    expect(detalle).toContain('todo-el-dia.test.ts');
    expect(detalle).not.toMatch(/la-base|secreta|alguien|postgres|6543/);
  });

  it('lo que contestó el motor sí va entero: ya viene limpio', () => {
    expect(elDetalle(delMotor('ERROR_INTERNO'))).toBe('En «ventas», vender contestó ERROR_INTERNO: La caja está cerrada.');
  });
});

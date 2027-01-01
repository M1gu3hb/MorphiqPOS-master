import { describe, expect, it } from 'vitest';

import { NoSalio } from './taller.ts';
import { HayOtra, todoElDia, type ComoVa, type PorRepetir } from './todo-el-dia.ts';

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
    noTieneCaso: (error) => error instanceof RangeError,
  };
  return { empezaron, dicho, fin: todoElDia(por) };
}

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
    const { empezaron, dicho, fin } = aCorrer([BIEN, ...caidas, new Error('timeout exceeded when trying to connect'), BIEN]);
    await fin;
    expect(empezaron).toHaveLength(7);
    expect(dicho.filter((uno) => uno.startsWith('Sin conexión'))).toHaveLength(5);
  });

  it('si se cae a media acción, el motor contesta que falló: se sabe que es internet porque la base no contesta', async () => {
    const { dicho, fin } = aCorrer(Array.from({ length: 5 }, () => delMotor('ERROR_INTERNO')), { contesta: false });
    await fin;
    expect(dicho.filter((uno) => uno.startsWith('Sin conexión'))).toHaveLength(5);
  });

  it('una falla de verdad se ve entera, y a la tercera seguida se detiene', async () => {
    const { empezaron, dicho, fin } = aCorrer([BIEN, mala, BIEN, mala, mala, mala, BIEN]);
    await expect(fin).rejects.toBe(mala);
    expect(empezaron).toHaveLength(6);
    expect(dicho.filter((uno) => uno.startsWith('FALLA.') && uno.includes('no es una función'))).toHaveLength(3);
  });

  it('si falla antes de que salga una vuelta, es que algo está mal puesto: se detiene ahí', async () => {
    const { empezaron, fin } = aCorrer([conCodigo('ETIMEDOUT'), mala, BIEN]);
    await expect(fin).rejects.toBe(mala);
    expect(empezaron).toHaveLength(2);
  });

  it('lo que dice que no una regla del negocio se avisa, y no lo detiene: alguien puede arreglarlo', async () => {
    const { dicho, fin } = aCorrer([...Array.from({ length: 4 }, () => delMotor('REGLA_DE_NEGOCIO')), BIEN]);
    await fin;
    expect(dicho.filter((uno) => uno.startsWith('OJO.') && uno.includes('La caja está cerrada.'))).toHaveLength(4);
    expect(dicho).toContain('Hoy va 14.4 % arriba de ayer.');
  });

  it('si otra corrida está trabajando, le deja esa vuelta', async () => {
    const { dicho, fin } = aCorrer([new HayOtra(), BIEN]);
    await fin;
    expect(dicho[0]).toBe('Otra corrida está trabajando: esta vuelta se la deja.');
  });

  it('lo que hay que arreglar antes no se vuelve a intentar', async () => {
    const { empezaron, fin } = aCorrer([new RangeError('No es el negocio de prueba.'), BIEN]);
    await expect(fin).rejects.toThrow('No es el negocio de prueba.');
    expect(empezaron).toHaveLength(1);
  });

  it('lo que falta se dice una vez, y otra si vuelve después de arreglarse', async () => {
    const conFalta = { va: 12, falta: ['NO SE HIZO · pagar la luz'] };
    const { dicho, fin } = aCorrer([conFalta, conFalta, BIEN, conFalta]);
    await fin;
    expect(dicho.filter((uno) => uno.includes('pagar la luz'))).toHaveLength(2);
  });
});

import type { ErrorComando } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { siSePuede } from './semanas.ts';
import { NoSalio } from './taller.ts';

const DIA = '2026-12-18';
const noSalio = (codigo: ErrorComando['codigo']) => new NoSalio('gasto:luz', 'gastos.registrar', { codigo, mensaje: 'Ese gasto fijo ya no existe.' });

/** Corre algo que lanza eso, y contesta lo que se avisó. */
async function avisosDe(error: Error): Promise<readonly string[]> {
  const avisos: string[] = [];
  await siSePuede({ noSeHizo: (texto) => void avisos.push(texto) }, DIA, () => Promise.reject(error));
  return avisos;
}

describe('lo que no es vender', () => {
  it('si lo que dijo que no es una regla del negocio, se avisa y se sigue', async () => {
    const [aviso = '', ...otros] = await avisosDe(noSalio('REGLA_DE_NEGOCIO'));
    expect(aviso).toContain(DIA);
    expect(aviso).toContain('Ese gasto fijo ya no existe.');
    expect(otros).toEqual([]);
  });

  it.each(['ERROR_INTERNO', 'CONFLICTO_ESTADO', 'SIN_PERMISO', 'ENTRADA_INVALIDA', 'PAQUETE_NO_INCLUYE'] as const)('%s es una falla, y detiene al guion', async (codigo) => {
    await expect(avisosDe(noSalio(codigo))).rejects.toThrow(codigo);
  });

  it('también lo que no contestó el motor: se cayó la base o algo está mal escrito', async () => {
    await expect(avisosDe(new TypeError('no es una función'))).rejects.toThrow('no es una función');
  });
});

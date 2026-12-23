import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { crearPuerta } from '../http/puerta.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { asignarPin } from './asignar-pin.ts';

/** El PIN de gerencia por la puerta de verdad: alguien del piso cancela algo que ya se mandó. */

const PINES = { Mesera: '6293', Cajero: '5182', Gerente: '4071', Dueña: '7318', Cocinero: '8526' };
const MALO = '9999';

let s: Servicio;
let puerta: ReturnType<typeof crearPuerta>;
let cancelar: { cuentaId: string; lineaId: string; piezas: number; motivo: string };

beforeEach(async () => {
  s = await servicioDePrueba();
  const { slug, organizacionId, equipo } = s.negocio;
  const entorno = entornoDe(slug);
  puerta = crearPuerta(RUTAS, () => entorno);
  for (const [nombre, pin] of Object.entries(PINES)) {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
  }
  const mesera = s.como('Mesera');
  const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
  const { cuenta } = await mesera.hace(guardarRenglones, {
    cuentaId,
    agregar: [{ productoId: s.platillo('Tacos'), cantidad: 30 }],
  });
  await mesera.hace(enviarACocina, { cuentaId });
  cancelar = { cuentaId, lineaId: cuenta.renglones[0]?.id ?? '', piezas: 1, motivo: 'Salió frío' };
});
afterAll(cerrarDb);

const aparatoDe = async (quien: keyof typeof PINES) => {
  const aparato = navegadorEn(puerta, crypto.randomUUID());
  expect((await aparato.entrar(PINES[quien])).estado).toBe(200);
  const pedir = (pinDeGerencia: unknown, clave: string = crypto.randomUUID()) =>
    aparato.pedir('cancelar-renglon', { ...cancelar, pinDeGerencia }, clave);
  return { ...aparato, pedir, aparato };
};
const noAutoriza = {
  estado: 422,
  cuerpo: { error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: 'PIN_DE_GERENCIA_INVALIDO' } } },
};
const canceladas = async () => {
  const filas = await obtenerDb()
    .selectFrom('orden_lineas')
    .select('empleado_anula_id')
    .where('orden_id', '=', cancelar.cuentaId)
    .where('anulada_en', 'is not', null)
    .execute();
  return filas.map((fila) => fila.empleado_anula_id);
};

describe('el PIN de gerencia', () => {
  it('sin él lo pide; con el bueno pasa, y queda quién lo autorizó', async () => {
    const { aparato, pedir } = await aparatoDe('Mesera');
    expect(await aparato.pedir('cancelar-renglon', cancelar, 'sin-pin-1')).toMatchObject({
      estado: 422,
      cuerpo: { error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } },
    });
    expect(await pedir(PINES.Gerente)).toMatchObject({ estado: 200 });
    expect(await canceladas()).toEqual([s.empleo('Gerente')]);
  });

  it('uno malo, el de la caja, el propio y el de otra sucursal contestan igual', async () => {
    await obtenerDb()
      .updateTable('empleos')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', s.empleo('Gerente'))
      .execute();
    const { pedir } = await aparatoDe('Mesera');
    const cuerpos = [];
    for (const pin of [MALO, PINES.Cajero, PINES.Mesera, PINES.Gerente, 'x', '']) {
      const { estado, cuerpo } = await pedir(pin);
      cuerpos.push({ estado, cuerpo: { ...cuerpo, correlationId: '' } });
    }
    expect(cuerpos[0]).toMatchObject(noAutoriza);
    for (const uno of cuerpos) expect(uno).toEqual(cuerpos[0]);
    expect(await canceladas()).toEqual([]);
    // La dueña manda en todas.
    expect(await pedir(PINES.Dueña)).toMatchObject({ estado: 200 });
  });

  it('usa los mismos topes que la entrada, y acertar no gasta', async () => {
    const { pedir } = await aparatoDe('Mesera');
    for (let i = 0; i < 12; i += 1) expect((await pedir(PINES.Gerente)).estado).toBe(200);
    for (let i = 0; i < 10; i += 1) expect(await pedir(MALO)).toMatchObject(noAutoriza);
    const frenado = await pedir(PINES.Gerente);
    expect(frenado).toMatchObject({
      estado: 429,
      cuerpo: { error: { codigo: 'DEMASIADOS_INTENTOS' } },
    });
    expect(Number(frenado.cabeceras['retry-after'])).toBeGreaterThan(0);
    expect(await canceladas()).toHaveLength(12);
  });

  it('quien no puede pedir la acción no la usa para probar PIN', async () => {
    const { pedir } = await aparatoDe('Cocinero');
    for (const pin of [PINES.Gerente, MALO]) {
      expect(await pedir(pin)).toMatchObject({ estado: 403, cuerpo: { error: { codigo: 'SIN_PERMISO' } } });
    }
  });

  it('no queda escrito en ningún lado', async () => {
    const { pedir } = await aparatoDe('Mesera');
    const clave = 'cancelar-1-vez';
    expect(await pedir(PINES.Gerente, clave)).toMatchObject({ estado: 200 });
    await pedir(MALO, 'cancelar-otra');
    const { organizacionId } = s.negocio;
    const auditoria = await obtenerDb()
      .selectFrom('auditoria')
      .selectAll()
      .where('organizacion_id', '=', organizacionId)
      .execute();
    const ejecutados = await obtenerDb()
      .selectFrom('comandos_ejecutados')
      .selectAll()
      .where('organizacion_id', '=', organizacionId)
      .execute();
    // Sólo donde se escribe texto: un id o un importe puede traer esos cuatro números.
    const escrito = JSON.stringify([
      auditoria.map((fila) => fila.payload),
      ejecutados.map((fila) => fila.respuesta),
    ]).replaceAll(/[0-9a-f]{8}-[0-9a-f-]{27}|\d{4}-\d\d-\d\dT[\d:.]+Z?/g, '');
    expect(escrito).not.toContain(PINES.Gerente);
    expect(escrito).not.toContain(MALO);
    expect(escrito).not.toContain('pinDeGerencia');
  });

  it('un doble toque con el PIN cancela una sola pieza', async () => {
    const { pedir } = await aparatoDe('Mesera');
    const clave = 'doble-toque-pin';
    expect(await pedir(PINES.Gerente, clave)).toMatchObject({ cuerpo: { reintento: false } });
    expect(await pedir(PINES.Gerente, clave)).toMatchObject({ cuerpo: { reintento: true } });
    // Otra persona de gerencia, la misma clave: es la misma petición.
    expect(await pedir(PINES.Dueña, clave)).toMatchObject({ cuerpo: { reintento: true } });
    expect(await canceladas()).toHaveLength(1);
  });

  it('sólo se acepta en lo que lo pide', async () => {
    const { aparato } = await aparatoDe('Mesera');
    expect(
      await aparato.pedir('abrir-mesa', { mesaId: s.mesa(2), personas: 1, pinDeGerencia: PINES.Gerente }, 'abrir-con-pin'),
    ).toMatchObject({ estado: 400, cuerpo: { error: { codigo: 'ENTRADA_INVALIDA' } } });
  });
});

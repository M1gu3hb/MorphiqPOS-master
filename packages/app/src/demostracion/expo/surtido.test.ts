import type { PlatilloEnCarta, Rol } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { programaEntrada } from '../../fidelidad/programa.ts';
import { CARTA_DE_DEMOSTRACION } from '../carta-de-demostracion.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../restaurante.ts';
import { INSUMOS, leerReceta, PREPARACIONES, PROVEEDORES, RECETAS } from './almacen-inventado.ts';
import { calendarioPara, losDias, type Calendario } from './calendario.ts';
import { porNombrar } from './casa.ts';
import { llaves } from './despensa.ts';
import { EQUIPO, HORARIO, POR_ACABARSE, PROGRAMA, RESERVAS, SE_ACABO } from './negocio-inventado.ts';
import { loQueFallaDeLosPremios, loQueFallaDelHorario } from './revision.ts';
import { pagosDeLaExpo } from './semanas.ts';
import { planearCompras, type LoQueSeGasta } from './surtido.ts';

/** Lo que se compra y lo que lleva cada platillo, sin la base. */

/** Llenado la víspera, y llenado diez días antes: entonces hay más días de ventas. */
const LAS_DOS = [
  ['tres semanas antes', calendarioPara('2027-01-08', 'America/Mexico_City')],
  ['un mes antes', calendarioPara('2027-01-08', 'America/Mexico_City', '2026-12-08')],
] as const;

/** Cada día se va una décima parte de una presentación; los fines de semana, el doble. La cajeta se acaba la víspera. */
const gastaEn =
  (calendario: Calendario): LoQueSeGasta =>
  (dia, insumo) => {
    if (insumo === SE_ACABO.insumo && dia >= calendario.para) return 0;
    return (INSUMOS[insumo].cuanto / 10) * (calendario.deSemana(dia) >= 5 ? 2 : 1);
  };

describe.each(LAS_DOS)('las compras, con ventas desde %s', (_, calendario) => {
  const hasta = calendario.dia(-9);
  const gasta = gastaEn(calendario);
  const compras = planearCompras(calendario, gasta, hasta);

  /** Con cuánto amanece y anochece cada insumo. */
  function seguir(clave: keyof typeof INSUMOS) {
    let hay = 0;
    return new Map(
      losDias(calendario.inicio, hasta).map((dia) => {
        const llega = compras.filter((una) => una.dia === dia).flatMap(({ renglones }) => renglones.filter(({ insumo }) => insumo === clave));
        hay += llega.reduce((suma, { cuantas, suelta }) => suma + (suelta ? cuantas : cuantas * INSUMOS[clave].cuanto), 0);
        const amanece = hay;
        hay -= gasta(dia, clave);
        return [dia, { amanece, anochece: hay }];
      }),
    );
  }

  it('alcanzan todos los días hasta la expo', () => {
    for (const clave of llaves(INSUMOS).filter((una) => INSUMOS[una].llevaCuenta)) {
      for (const [dia, { anochece }] of seguir(clave)) if (dia <= calendario.para) expect([clave, dia, anochece >= -0.001]).toEqual([clave, dia, true]);
    }
  });

  it('el día de la expo no llega nada, y amanece poco de lo que se está acabando', () => {
    expect(compras.some(({ dia }) => dia === calendario.para)).toBe(false);
    for (const clave of POR_ACABARSE) {
      const amanece = seguir(clave).get(calendario.para)?.amanece ?? 0;
      expect(amanece).toBeGreaterThanOrEqual(gasta(calendario.para, clave));
      expect(amanece).toBeLessThan(Number(INSUMOS[clave].minimo));
    }
  });

  it('cada renglón cuesta pesos enteros', () => {
    const centavos = compras.flatMap(({ renglones }) => renglones.map((uno) => uno.centavos));
    expect(centavos.every((uno) => Number.isInteger(uno) && uno > 0 && uno % 100 === 0)).toBe(true);
  });
});

describe.each(LAS_DOS)('lo que se debe, con ventas desde %s', (_, calendario) => {
  const compras = planearCompras(calendario, gastaEn(calendario), calendario.dia(-9));
  const pagos = pagosDeLaExpo(calendario, compras);

  it('la mañana de la expo se paga una nota entera y se abona a otro proveedor, sin pagar de más', () => {
    const [entera, abono] = pagos;
    expect(pagos).toHaveLength(2);
    expect(entera?.proveedor).not.toBe(abono?.proveedor);
    for (const { proveedor, centavos } of pagos) {
      const { diasDeCredito } = PROVEEDORES[proveedor];
      const [masVieja] = compras.filter((una) => una.proveedor === proveedor && calendario.hace(una.dia) - diasDeCredito <= 0);
      const debe = (masVieja?.renglones ?? []).reduce((suma, uno) => suma + uno.centavos, 0);
      expect(debe).toBeGreaterThan(0);
      expect(centavos).toBeLessThanOrEqual(debe);
      if (proveedor === abono?.proveedor) expect(centavos).toBeLessThan(debe);
      else expect(centavos).toBe(debe);
    }
  });
});

describe('los nombres del equipo', () => {
  const persona = (nombre: string, rol: Rol) => ({ empleoId: nombre, identidadId: nombre, nombre, rol });

  it('sólo cambian a quien sigue como lo dejó la instalación, con su mismo puesto', () => {
    const deFabrica = RESTAURANTE_DE_DEMOSTRACION.equipo.map(({ nombre, rol }) => persona(nombre, rol));
    expect(porNombrar(deFabrica).map(({ era }) => era).toSorted()).toEqual(deFabrica.map(({ nombre }) => nombre).toSorted());
    expect(new Set(EQUIPO.map(({ nombre }) => nombre)).size).toBe(EQUIPO.length);
    const ajenos = [persona('Dueña de prueba 2', 'dueno'), persona('dueña de prueba', 'dueno'), persona('Gerente de prueba', 'dueno'), persona('Mesero uno', 'cajero'), persona('Ofelia Cantoral', 'dueno')];
    expect(porNombrar(ajenos)).toEqual([]);
  });
});

describe('las recetas', () => {
  it('todos los platillos de la demostración tienen la suya, y todo lo que llevan existe', () => {
    const platillos = CARTA_DE_DEMOSTRACION.categorias.flatMap(({ platillos: suyos }) => suyos.map(({ nombre }) => nombre));
    expect(Object.keys(RECETAS).toSorted()).toEqual(platillos.toSorted());
    for (const lleva of [...Object.values(RECETAS), ...Object.values(PREPARACIONES).map((una) => una.lleva)]) {
      for (const { clave, esPreparacion } of leerReceta(lleva)) expect([clave, clave in (esPreparacion ? PREPARACIONES : INSUMOS)]).toEqual([clave, true]);
    }
  });
});

describe('el horario', () => {
  const horas = RESERVAS.map(({ hora }) => hora);
  it('abre los siete días todo el día y caben las reservas', () => {
    expect(loQueFallaDelHorario({ semana: HORARIO, cerrados: ['2027-01-01'] }, '2027-01-08', horas)).toEqual([]);
  });
  it('dice qué falta si alguien lo cambió', () => {
    const corto = HORARIO.map((dia, i) => (i === 1 ? [{ desde: 540, hasta: 1_200 }] : dia));
    const faltas = loQueFallaDelHorario({ semana: corto, cerrados: ['2027-01-09'] }, '2027-01-08', horas);
    expect(faltas).toHaveLength(3);
    expect(faltas.join(' ')).toContain('2027-01-09');
  });
});

describe('los premios de la tarjeta', () => {
  const platillos = CARTA_DE_DEMOSTRACION.categorias.flatMap(({ platillos: suyos }) => suyos.map(({ nombre }) => nombre));
  const enCarta = (nombre: string, cambios: Partial<PlatilloEnCarta> = {}): PlatilloEnCarta => ({
    id: nombre,
    nombre,
    precioCentavos: 10_000,
    agotado: nombre === SE_ACABO.platillo,
    foto: null,
    seVe: { puntoDeVenta: true, portal: true, paraLlevar: true },
    costoCentavos: 1_000,
    falta: null,
    alcanzaPara: 20,
    ...cambios,
  });
  const carta = platillos.map((nombre) => enCarta(nombre));
  const con = (nombre: string, cambios: Partial<PlatilloEnCarta>) => carta.map((uno) => (uno.nombre === nombre ? { ...uno, ...cambios } : uno));
  const deSiempre = [...PROGRAMA.visitas.premios, ...PROGRAMA.puntos.premios].map(({ nombre }) => nombre);

  it('se llaman como un platillo de la carta, y ninguno es el que se acabó', () => {
    expect(programaEntrada.safeParse(PROGRAMA).success).toBe(true);
    expect(deSiempre.filter((nombre) => !platillos.includes(nombre))).toEqual([]);
    expect(loQueFallaDeLosPremios(deSiempre, carta)).toEqual([]);
  });
  it('dice cuál no se puede dar, y por qué', () => {
    expect(loQueFallaDeLosPremios(['Postre de la casa'], carta).join()).toContain('«Postre de la casa» no es un platillo');
    // Parecido no basta: con otro nombre, el premio valdría para varios.
    expect(loQueFallaDeLosPremios(['Café'], carta)).toHaveLength(1);
    expect(loQueFallaDeLosPremios([SE_ACABO.platillo], carta).join()).toContain('se acabó');
    expect(loQueFallaDeLosPremios([SE_ACABO.platillo], con(SE_ACABO.platillo, { agotado: false }))).toHaveLength(1);
    expect(loQueFallaDeLosPremios(['Café de olla'], con('Café de olla', { alcanzaPara: 0 })).join()).toContain('no alcanza');
    expect(loQueFallaDeLosPremios(['Café de olla'], con('Café de olla', { seVe: { puntoDeVenta: false, portal: true, paraLlevar: true } }))).toHaveLength(1);
  });
});

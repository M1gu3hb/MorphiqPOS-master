import type { Frase, Frases, ParaEscribir } from '../frase.ts';
import { conSigno, junto, laCaja } from '../frase.ts';
import { campo, dinero, esCierto, ids, lista, numero, sumaDe, texto, unId } from '../leer-rastro.ts';

/** La caja y las propinas. */

/** Cómo se dice cada movimiento del cajón. */
const MOVIMIENTOS: Readonly<Record<string, string>> = {
  retiro: 'sacó dinero de',
  gasto: 'pagó un gasto con',
  propina_entregada: 'entregó propina de',
  deposito: 'metió dinero a',
  entrada_cambio: 'metió cambio a',
  ajuste: 'ajustó el dinero de',
};

/** Lo que falta o sobra: sólo se le dice a gerencia, porque la caja cuenta sin saber cuánto debía haber. */
function comoCuadro(una: ParaEscribir, diferencia: bigint | null): Pick<Frase, 'detalle' | 'ojo'> {
  if (!una.deGerencia || diferencia === null) return {};
  if (diferencia === 0n) return { detalle: 'Cuadró' };
  const cuanto = conSigno(diferencia < 0n ? -diferencia : diferencia) ?? '';
  const dicho = diferencia < 0n ? `Faltaron ${cuanto}` : `Sobraron ${cuanto}`;
  return { detalle: dicho, ojo: 'El cajón no cuadró' };
}

const viejaEntrega = (p: unknown) => ({ a: campo(p, 'beneficiario'), centavos: campo(p, 'entregadoCentavos') });

export const FRASES_DE_CAJA: Frases = {
  'caja.abrir': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    const fondo = dinero(una.p, 'fondoCentavos') ?? dinero(una.p, 'entrada.fondoCentavos');
    return {
      familia: 'caja',
      que: 'caja_abierta',
      dice: `abrió ${nombre}`,
      detalle: fondo === null ? null : `Con ${conSigno(fondo) ?? ''} de fondo`,
      hilos: [hilo],
    };
  },
  'caja.contar': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    return { familia: 'caja', que: 'caja_contada', dice: `contó ${nombre}`, hilos: [hilo] };
  },
  'caja.cambiar_billetes': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    return { familia: 'caja', que: 'billetes_cambiados', dice: `cambió unos billetes por otros en ${nombre}`, hilos: [hilo] };
  },
  'caja.cerrar': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    return {
      familia: 'caja',
      que: 'corte',
      dice: `cerró ${nombre}`,
      ...comoCuadro(una, dinero(una.p, 'diferenciaCentavos')),
      motivo: texto(una.p, 'motivo'),
      hilos: [hilo],
      hizo: `corte:${una.rastro.entidadId ?? ''}`,
    };
  },
  'caja.reabrir': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    return {
      familia: 'caja',
      que: 'caja_reabierta',
      dice: `volvió a abrir ${nombre}`,
      motivo: texto(una.p, 'motivo'),
      hilos: [hilo],
      ojo: 'Ya se había hecho su corte',
      deshace: `corte:${una.rastro.entidadId ?? ''}`,
    };
  },
  'caja.mover': (una) => {
    const { p } = una;
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    const tipo = texto(p, 'tipo') ?? texto(p, 'entrada.tipo') ?? 'ajuste';
    return {
      familia: tipo === 'propina_entregada' ? 'propina' : 'caja',
      que: tipo,
      dice: `${MOVIMIENTOS[tipo] ?? 'movió dinero de'} ${nombre}`,
      motivo: texto(p, 'motivo'),
      centavos: dinero(p, 'montoCentavos'),
      hilos: [hilo],
      hizo: `movimiento:${unId(p, 'movimientoId') ?? ''}`,
    };
  },
  'caja.deshacer': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    return {
      familia: 'caja',
      que: 'movimiento_deshecho',
      dice: `deshizo un movimiento de ${nombre}`,
      centavos: dinero(una.p, 'montoCentavos'),
      hilos: [hilo],
      deshace: `movimiento:${unId(una.p, 'deshaceId') ?? ''}`,
    };
  },
  'caja.traer': (una) => {
    if (esCierto(una.p, 'yaEstaba') || esCierto(una.p, 'yaEstabaAqui')) return null;
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    const de = una.n.de('aparato', unId(una.p, 'deAparatoId') ?? unId(una.p, 'deTerminalId'))?.nombre;
    const detalle = de === undefined ? null : `Estaba en ${de}`;
    return { familia: 'caja', que: 'caja_traida', dice: `se trajo ${nombre} a este aparato`, detalle, hilos: [hilo] };
  },
  'caja.devolver': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    const a = una.n.de('aparato', unId(una.p, 'aAparatoId'))?.nombre ?? 'su aparato';
    return { familia: 'caja', que: 'caja_regresada', dice: `regresó ${nombre} a ${a}`, hilos: [hilo] };
  },
  'caja.abrir_cajon': (una) => {
    const { hilo, nombre } = laCaja(una, una.rastro.entidadId);
    return {
      familia: 'caja',
      que: 'cajon_sin_venta',
      dice: `abrió el cajón de ${nombre} sin cobrar`,
      motivo: texto(una.p, 'motivo'),
      hilos: [hilo],
      ojo: 'El cajón se abrió sin una venta',
    };
  },
  'propinas.entregar': (una) => {
    const { hilo } = laCaja(una, una.rastro.entidadId);
    // El viejo entregaba a una persona por vez.
    const suyas = campo(una.p, 'beneficiario') === undefined ? lista(una.p, 'entregas') : [viejaEntrega(una.p)];
    const entregas = suyas.map((uno) => ({
      a: texto(uno, 'a') === 'cocina' ? 'cocina' : (una.n.de('empleo', unId(uno, 'a'))?.nombre ?? 'alguien del equipo'),
      centavos: dinero(uno, 'centavos'),
    }));
    const [sola] = entregas;
    return {
      familia: 'propina',
      que: 'propina_entregada',
      dice: entregas.length === 1 && sola !== undefined ? `le entregó su propina a ${sola.a}` : 'entregó propinas',
      detalle: entregas.length < 2 ? null : junto(...entregas.map(({ a, centavos }) => `${a} ${conSigno(centavos) ?? ''}`.trim())),
      centavos: -sumaDe(entregas.map(({ centavos }) => centavos)),
      hilos: [hilo],
    };
  },
  'propinas.dar': (una) => {
    const a = una.n.de('empleo', unId(una.p, 'a'))?.nombre ?? 'otra persona';
    const de = una.n.de('empleo', unId(una.p, 'de'))?.nombre ?? null;
    const cuentas = ids(una.p, 'cuentas');
    return {
      familia: 'propina',
      que: 'propina_pasada',
      dice: `le pasó a ${a} la propina de ${cuentas.length === 1 ? 'una cuenta' : `${String(cuentas.length)} cuentas`}`,
      detalle: de === null ? 'No era de nadie' : `Era de ${de}`,
      hilos: cuentas.map((id) => ({ tipo: 'cuenta' as const, id, nombre: una.n.de('cuenta', id)?.nombre ?? 'Cuenta' })),
    };
  },
};

const LUGAR = (p: unknown) => texto(p, 'despues.nombre') ?? texto(p, 'nombre') ?? `la caja ${String(numero(p, 'lugar') ?? '')}`.trim();

/** Cuáles cajas hay y sus reglas. */
export const FRASES_DE_LAS_CAJAS: Frases = {
  'caja.agregar': ({ p }) => ({ familia: 'ajuste', que: 'cajas', dice: `puso ${LUGAR(p)}` }),
  'caja.cambiar': ({ p }) => {
    const antes = texto(p, 'antes.nombre');
    const detalle = antes === null || antes === LUGAR(p) ? null : `Se llamaba ${antes}`;
    return { familia: 'ajuste', que: 'cajas', dice: `cambió ${LUGAR(p)}`, detalle };
  },
  'caja.quitar': ({ p }) => ({ familia: 'ajuste', que: 'cajas', dice: `quitó ${LUGAR(p)}` }),
  'caja.ordenar': () => ({ familia: 'ajuste', que: 'cajas', dice: 'cambió el orden de las cajas' }),
  'caja.fijar_fondo': ({ p }) => ({
    familia: 'ajuste',
    que: 'reglas_de_caja',
    dice: 'cambió el fondo de las cajas',
    detalle: junto(
      `De ${conSigno(dinero(p, 'antesCentavos')) ?? 'ninguno'} a ${conSigno(dinero(p, 'despuesCentavos')) ?? 'ninguno'}`,
    ),
  }),
  'caja.fijar_reglas': () => ({ familia: 'ajuste', que: 'reglas_de_caja', dice: 'cambió las reglas de la caja' }),
};

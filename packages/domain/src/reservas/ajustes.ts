import type { AjustesDeReservas, MontoDeReserva, PideDeReserva, TramoAbierto } from '@morphiqpos/contracts';

/** Lo que trae puesto quien nunca ha guardado nada: cualquiera llega sin anticipo, y cancelar no cuesta. */

/** Cien pesos por persona: lo que más se ve en México como anticipo chico. */
const DE_CIEN: MontoDeReserva = { por: 'persona', centavos: 10_000 };
const DE_UNA_A_ONCE: TramoAbierto = { desde: 13 * 60, hasta: 23 * 60 };

export const RESERVAS_DE_FABRICA: AjustesDeReservas = {
  siempre: { revisa: false, cobro: 'nada' },
  reglas: [],
  siFalto: { desde: 1, pide: 'anticipo', monto: DE_CIEN },
  elige: 'asignan',
  mesasFuera: [],
  zonasFuera: [],
  enLinea: 38,
  maxPersonas: 8,
  semana: Array.from({ length: 7 }, () => [DE_UNA_A_ONCE]),
  cerrados: [],
  cada: 30,
  dura: { chica: 90, grande: 120, grandeDesde: 5 },
  antes: { minimo: 60, maximoDias: 30 },
  tolerancia: 15,
  cancela: { cobra: false, horas: 4 },
  preguntas: ['ocasion', 'nota'],
  textos: { titulo: '', bienvenida: '', gracias: '' },
  guardaDias: 90,
  cara: null,
};

/** ¿Alguna de sus reglas pide dinero? Sin con quién cobrarlo, eso no se publica. */
export const pideDinero = ({ siempre, reglas }: AjustesDeReservas): boolean =>
  [siempre, ...reglas.map(({ trato }) => trato)].some(({ cobro }) => cobro !== 'nada');

/** Sin con quién cobrar, a quien le tocaba pagar lo contesta el restaurante. */
export const sinCobrar = (pide: PideDeReserva): PideDeReserva =>
  pide.cobro === 'nada' ? pide : { revisa: true, cobro: 'nada', total: 0, porque: pide.porque };

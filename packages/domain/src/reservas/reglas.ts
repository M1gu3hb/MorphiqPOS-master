import type {
  AjustesDeReservas,
  CitaParecida,
  CuandoAplica,
  DiaLibre,
  HoraLibre,
  LugaresLibres,
  LugarPedido,
  MesaDelPlano,
  MontoDeReserva,
  PideDeReserva,
  PlanoDeReservas,
  PorqueNoHayLugar,
  TratoDeReserva,
} from '@morphiqpos/contracts';

import { diaDeSemana, entreDias, instanteDe, sumaDias, type HoraDePared } from './reloj.ts';
import { TOPES_RESERVA } from './topes.ts';

/**
 * Qué hay y qué se pide. Puras cuentas: reciben lo que el negocio eligió, su plano y lo que ya está ocupado. Son las
 * mismas que usa la página.
 */

/** Lo menos que queda de servicio para dar una mesa. */
const PARA_CENAR = 60;
/** Con estas mesas o menos, se dice que quedan pocas. */
const POCAS = 2;
const UN_DIA = 1_440;
/** Hasta cuántos días después se le propone. */
export const DIAS_PARECIDOS = 7;

/** Un rato de un día de trabajo. */
export interface Rato {
  readonly dia: string;
  readonly desde: number;
  readonly hasta: number;
}

/** Algo que ocupa lugar. `mesaId` nulo: todavía no la tiene. `enLinea`: gasta de los lugares que se dan en línea. */
export interface Ocupa extends Rato {
  readonly mesaId: string | null;
  readonly personas: number;
  readonly enLinea: boolean;
}

interface Sala {
  readonly ajustes: AjustesDeReservas;
  readonly plano: PlanoDeReservas;
  readonly ocupa: readonly Ocupa[];
}
export interface Reloj {
  readonly ahora: HoraDePared;
  readonly zona: string;
}
export type Cita = Sala & HoraDePared & { readonly personas: number };
export type Consulta = Sala & Reloj & { readonly personas: number };

// ── Qué se pide ─────────────────────────────────────────────────────────────

interface Pedida extends HoraDePared {
  readonly personas: number;
}

function toca(cuando: CuandoAplica, { personas, dia, min }: Pedida): boolean {
  switch (cuando.tipo) {
    case 'personas':
      return personas >= cuando.desde;
    case 'dias':
      return cuando.dias.includes(diaDeSemana(dia));
    case 'fecha':
      return cuando.dia === dia;
    case 'hora':
      return min >= cuando.desde;
  }
}

const totalDe = ({ por, centavos }: MontoDeReserva, personas: number): number =>
  Math.min(TOPES_RESERVA.montoMaximo, por === 'persona' ? centavos * personas : centavos);

function alQueFalto({ siFalto }: AjustesDeReservas, faltas: number): readonly TratoDeReserva[] {
  if (siFalto.pide === 'nada' || faltas < siFalto.desde) return [];
  return siFalto.pide === 'reviso'
    ? [{ revisa: true, cobro: 'nada' }]
    : [{ revisa: false, cobro: 'anticipo', monto: siFalto.monto }];
}

/** Lo que se le pide a esta reserva. Si le tocan varias reglas, se suman: de los montos queda el mayor. */
export function quePide(ajustes: AjustesDeReservas, pedida: Pedida, faltas: number): PideDeReserva {
  const tratos = [
    ['siempre', ajustes.siempre] as const,
    ...ajustes.reglas.filter(({ cuando }) => toca(cuando, pedida)).map(({ trato }) => ['regla', trato] as const),
    ...alQueFalto(ajustes, faltas).map((trato) => ['falto', trato] as const),
  ];
  return tratos.reduce<PideDeReserva>(
    (hay, [porque, trato]) => {
      const total = trato.cobro === 'nada' ? 0 : totalDe(trato.monto, pedida.personas);
      // Un anticipo le gana a una garantía del mismo monto: ya está pagado.
      const empata = total > 0 && total === hay.total && trato.cobro === 'anticipo' && hay.cobro === 'garantia';
      const gana = total > hay.total || empata;
      return {
        revisa: hay.revisa || trato.revisa,
        cobro: gana ? trato.cobro : hay.cobro,
        total: gana ? total : hay.total,
        porque: gana || (trato.revisa && !hay.revisa) ? porque : hay.porque,
      };
    },
    { revisa: false, cobro: 'nada', total: 0, porque: 'siempre' },
  );
}

// ── A qué horas ─────────────────────────────────────────────────────────────

export const duraPara = ({ dura }: AjustesDeReservas, personas: number): number =>
  personas >= dura.grandeDesde ? dura.grande : dura.chica;

/** Las horas de ese día, sin ver si hay lugar. */
export function horasDelDia({ cerrados, semana, cada }: AjustesDeReservas, dia: string): readonly number[] {
  if (cerrados.includes(dia)) return [];
  return (semana[diaDeSemana(dia)] ?? []).flatMap(({ desde, hasta }) => {
    const primera = Math.ceil(desde / cada) * cada;
    const cuantas = Math.max(0, Math.floor((hasta - PARA_CENAR - primera) / cada) + 1);
    return Array.from({ length: cuantas }, (_, lugar) => primera + lugar * cada);
  });
}

/** Minutos que faltan para esa hora. */
export function faltanPara({ ahora, zona }: Reloj, { dia, min }: HoraDePared): number {
  const dias = entreDias(ahora.dia, dia);
  // De lejos no importa una hora de más o de menos; de cerca se mide con el reloj de verdad.
  if (Math.abs(dias) > 8) return dias * UN_DIA + min - ahora.min;
  return Math.round((instanteDe({ dia, min }, zona).getTime() - instanteDe(ahora, zona).getTime()) / 60_000);
}

/** Por qué no se da esa hora, sin ver si hay lugar. Nulo: sí se da. */
export function porqueNoEsHora(ajustes: AjustesDeReservas, reloj: Reloj, cita: HoraDePared): PorqueNoHayLugar | null {
  if (entreDias(reloj.ahora.dia, cita.dia) > ajustes.antes.maximoDias) return 'muy-lejos';
  if (!horasDelDia(ajustes, cita.dia).includes(cita.min)) return 'dia-cerrado';
  const faltan = faltanPara(reloj, cita);
  return faltan <= 0 || faltan < ajustes.antes.minimo ? 'muy-pronto' : null;
}

// ── Qué mesas ───────────────────────────────────────────────────────────────

/** El plano sin lo que no se da en línea. */
export function planoEnLinea({ zonasFuera, mesasFuera }: AjustesDeReservas, plano: PlanoDeReservas): PlanoDeReservas {
  const zonas = plano.zonas.filter(({ id }) => !zonasFuera.includes(id));
  const suyas = new Set(zonas.map(({ id }) => id));
  return { zonas, mesas: plano.mesas.filter(({ id, zona }) => !mesasFuera.includes(id) && suyas.has(zona)) };
}

/** Caben, y no se quedan con una mesa enorme: dos personas no se llevan la de ocho. */
export const cabe = ({ sillas }: MesaDelPlano, personas: number): boolean =>
  sillas >= personas && sillas <= Math.max(4, personas * 2);

/** Lo de ese día y sus vecinos, contado desde sus doce de la noche: lo que se alarga de un día al otro sigue ocupando. */
export function cercaDe<T extends Rato>(ratos: readonly T[], dia: string): readonly T[] {
  const corren = new Map([[sumaDias(dia, -1), -UN_DIA], [dia, 0], [sumaDias(dia, 1), UN_DIA]]);
  return ratos.flatMap((uno) => {
    const corre = corren.get(uno.dia);
    return corre === undefined ? [] : [{ ...uno, dia, desde: uno.desde + corre, hasta: uno.hasta + corre }];
  });
}
const sePisan = (uno: Rato, otro: Rato): boolean => uno.desde < otro.hasta && otro.desde < uno.hasta;

/** Los que se pisan con ese rato, a la hora de verdad: las 4:30 de esta noche van justo antes de las 5:00 de mañana. */
export const losQueSeEnciman = <T extends Rato>(ratos: readonly T[], rato: Rato): readonly T[] =>
  cercaDe(ratos, rato.dia).filter((uno) => sePisan(uno, rato));

/** Las mesas que se pueden dar en esa cita. */
function libresEn({ ajustes, plano, ocupa, dia, min, personas }: Cita): readonly MesaDelPlano[] {
  const hasta = min + duraPara(ajustes, personas);
  const tomadas = new Set(losQueSeEnciman(ocupa, { dia, desde: min, hasta }).map(({ mesaId }) => mesaId));
  return planoEnLinea(ajustes, plano).mesas.filter((mesa) => cabe(mesa, personas) && !tomadas.has(mesa.id));
}

/** Los lugares que quedan en línea durante toda esa cita. */
export function lugaresQueQuedan({ ajustes, ocupa, dia, min, personas }: Omit<Cita, 'plano'>): number {
  const hasta = min + duraPara(ajustes, personas);
  const encima = losQueSeEnciman(ocupa.filter(({ enLinea }) => enLinea), { dia, desde: min, hasta });
  // Lo más lleno que llega a estar pasa justo cuando alguien se sienta.
  const llenos = [min, ...encima.map(({ desde }) => Math.max(min, desde))].map((minuto) =>
    encima.reduce((suma, uno) => suma + (uno.desde <= minuto && minuto < uno.hasta ? uno.personas : 0), 0),
  );
  return ajustes.enLinea - Math.max(0, ...llenos);
}

/** El banco de la barra es de quien viene solo y lo escogió. */
const deAsiento = ({ forma }: MesaDelPlano): boolean => forma !== 'banco';

/** La mesa que se le daría: la más justa. `zona`: sólo en ésa. */
export function mesaPara(cita: Cita, zona?: string): MesaDelPlano | null {
  const sirven = libresEn(cita).filter((mesa) => (zona === undefined ? deAsiento(mesa) : mesa.zona === zona));
  return [...sirven].sort((una, otra) => una.sillas - otra.sillas)[0] ?? null;
}

/** Libre u ocupada, y nada más: ni quién, ni hasta cuándo. */
export function lugaresDe(cita: Cita): LugaresLibres {
  const libres = lugaresQueQuedan(cita) >= cita.personas ? libresEn(cita) : [];
  const { mesas, zonas } = planoEnLinea(cita.ajustes, cita.plano);
  return {
    mesas: mesas.map(({ id }) => ({ id, libre: libres.some((mesa) => mesa.id === id) })),
    zonas: zonas.map(({ id }) => ({ id, libre: libres.some((mesa) => mesa.zona === id) })),
  };
}

function cuantoHay(cita: Cita): HoraLibre['hay'] {
  if (lugaresQueQuedan(cita) < cita.personas) return 'no';
  const cuantas = libresEn(cita).filter((mesa) => cita.ajustes.elige !== 'asignan' || deAsiento(mesa)).length;
  if (cuantas === 0) return 'no';
  return cuantas <= POCAS ? 'pocas' : 'si';
}

const lasQueSeDan = (consulta: Consulta, dia: string): readonly number[] =>
  horasDelDia(consulta.ajustes, dia).filter((min) => porqueNoEsHora(consulta.ajustes, consulta, { dia, min }) === null);

export const horasDe = (consulta: Consulta, dia: string, faltas: number): readonly HoraLibre[] =>
  lasQueSeDan(consulta, dia).map((min) => {
    const cita = { ...consulta, dia, min };
    return { min, hay: cuantoHay(cita), pide: quePide(consulta.ajustes, cita, faltas) };
  });

export const diasDe = (consulta: Consulta): readonly DiaLibre[] =>
  Array.from({ length: consulta.ajustes.antes.maximoDias + 1 }, (_, cuantos) => {
    const dia = sumaDias(consulta.ahora.dia, cuantos);
    const horas = lasQueSeDan(consulta, dia);
    if (horas.length === 0) return { dia, hay: 'cerrado' };
    return { dia, hay: horas.some((min) => cuantoHay({ ...consulta, dia, min }) !== 'no') ? 'si' : 'lleno' };
  });

// ── La mesa que le toca ─────────────────────────────────────────────────────

export interface Sitio {
  readonly mesa: MesaDelPlano;
  readonly laEligio: boolean;
}
export interface SinSitio {
  readonly porque: PorqueNoHayLugar | 'datos';
  readonly parecidas?: readonly CitaParecida[];
}

/** La mesa que le toca con lo de este instante. Si no hay, por qué, y lo más parecido. Nada de lo que ya vio se da por bueno. */
export function sitioPara(consulta: Consulta, hora: HoraDePared, lugar: LugarPedido): Sitio | SinSitio {
  const { ajustes, plano, personas } = consulta;
  if (personas > ajustes.maxPersonas) return { porque: 'no-cabe' };
  const noEsHora = porqueNoEsHora(ajustes, consulta, hora);
  if (noEsHora !== null) return { porque: noEsHora };
  const [mesaId, zonaId] = [lugar !== null && 'mesa' in lugar ? lugar.mesa : null, lugar !== null && 'zona' in lugar ? lugar.zona : null];
  if ((ajustes.elige === 'mapa') !== (mesaId !== null) || (ajustes.elige === 'zona') !== (zonaId !== null)) return { porque: 'datos' };

  const seDan = planoEnLinea(ajustes, plano);
  const pedida = seDan.mesas.find(({ id }) => id === mesaId);
  if (mesaId !== null && pedida === undefined) return { porque: 'datos' };
  if (zonaId !== null && !seDan.zonas.some(({ id }) => id === zonaId)) return { porque: 'datos' };
  if (!(pedida === undefined ? seDan.mesas : [pedida]).some((mesa) => cabe(mesa, personas))) return { porque: 'no-cabe' };

  const cita = { ...consulta, ...hora };
  const hayLugares = lugaresQueQuedan(cita) >= personas;
  // Con una mesa escogida se busca sólo ésa; si no, la más justa.
  const mesa = pedida === undefined
    ? mesaPara(cita, zonaId ?? undefined)
    : mesaPara({ ...cita, plano: { ...plano, mesas: [pedida] } }, pedida.zona);
  if (hayLugares && mesa !== null) return { mesa, laEligio: pedida !== undefined };
  const ganada = pedida !== undefined && hayLugares;
  return { porque: ganada ? 'ganada' : 'lleno', parecidas: parecidasA(consulta, hora, lugar) };
}

const nombreDeZona = ({ zonas }: PlanoDeReservas, zonaId: string): string => zonas.find(({ id }) => id === zonaId)?.nombre ?? '';
export const nombreDeMesa = (plano: PlanoDeReservas, { nombre, zona }: MesaDelPlano): string =>
  [/^\d+$/.test(nombre) ? `Mesa ${nombre}` : nombre, nombreDeZona(plano, zona)].filter((texto) => texto !== '').join(', ');

/** Otra mesa a esa hora, las horas de junto y otro día. Tres, y ninguna obliga a empezar de nuevo. */
export function parecidasA(consulta: Consulta, { dia, min }: HoraDePared, lugar: LugarPedido): readonly CitaParecida[] {
  const { ajustes, plano } = consulta;
  const zona = lugar === null ? undefined : 'zona' in lugar ? lugar.zona : plano.mesas.find(({ id }) => id === lugar.mesa)?.zona;
  const cita = (otroDia: string, otroMin: number): readonly CitaParecida[] => {
    const hora = { dia: otroDia, min: otroMin };
    const esa = { ...consulta, ...hora };
    if (porqueNoEsHora(ajustes, consulta, hora) !== null || cuantoHay(esa) === 'no') return [];
    if (ajustes.elige === 'asignan') return [{ ...hora, lugar: null, nombre: '' }];
    const mesa = (zona === undefined ? null : mesaPara(esa, zona)) ?? mesaPara(esa);
    if (mesa === null) return [];
    return ajustes.elige === 'mapa'
      ? [{ ...hora, lugar: { mesa: mesa.id }, nombre: nombreDeMesa(plano, mesa) }]
      : [{ ...hora, lugar: { zona: mesa.zona }, nombre: nombreDeZona(plano, mesa.zona) }];
  };
  const pasos = Array.from({ length: 8 }, (_, lugarDe) => (lugarDe + 1) * ajustes.cada);
  const deJunto = pasos.flatMap((paso) => [...cita(dia, min - paso), ...cita(dia, min + paso)]).slice(0, 2);
  const otroDia = Array.from({ length: DIAS_PARECIDOS }, (_, cuantos) => cita(sumaDias(dia, cuantos + 1), min)).flat();
  return [...cita(dia, min), ...deJunto, ...otroDia].slice(0, 3);
}

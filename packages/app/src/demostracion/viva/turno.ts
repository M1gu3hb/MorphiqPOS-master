import type { repoDemostracion } from '@morphiqpos/data';

/**
 * De quién es el turno de mover la demostración. Es de la pantalla que dio la última vuelta, hasta un rato después de la que
 * sigue; si se cierra, el turno se le pasa solo y lo toma otra.
 */
type Marcha = Pick<repoDemostracion.Marcha, 'pantalla' | 'turnoHasta' | 'siguienteEn'>;

/** Sin moverse más de esto, se pone al día por juegos de renglones y no paso por paso. */
const HUECO_MS = 10 * 60_000;

/** Lo que se le espera a la pantalla que lo lleva después de la hora de su vuelta. */
export const GRACIA_MS = 20_000;

export const esDeOtra = ({ pantalla, turnoHasta }: Marcha, quien: string, ahora: Date): boolean =>
  pantalla !== null && pantalla !== quien && turnoHasta !== null && turnoHasta > ahora;

export const seAtraso = ({ hechoHasta }: Pick<repoDemostracion.Marcha, 'hechoHasta'>, ahora: Date): boolean =>
  hechoHasta === null || ahora.getTime() - hechoHasta.getTime() > HUECO_MS;

export const yaEsHora = ({ siguienteEn }: Marcha, ahora: Date): boolean => siguienteEn === null || siguienteEn <= ahora;

export const leToca = (marcha: Marcha, quien: string, ahora: Date): boolean => yaEsHora(marcha, ahora) && !esDeOtra(marcha, quien, ahora);

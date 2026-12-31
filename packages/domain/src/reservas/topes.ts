/** Hasta dónde se llega al reservar en línea. La página usa los mismos; aquí es donde cuentan. */

const MINUTO = 60_000;
const HORA = 60 * MINUTO;

export const TOPES_RESERVA = {
  /** Lo que se guarda la mesa mientras paga. */
  apartado: 10 * MINUTO,
  /** Lo que tiene el restaurante para contestar. */
  contestar: 4 * HORA,
  /** Lo que tiene quien reservó para pagar cuando ya lo aceptaron. */
  pagarYaAceptada: 12 * HORA,
  /** Ni contestar ni pagar pueden pasar de esto antes de la hora de la reserva. */
  aTiempo: HORA,
  vivasPorTelefono: 2,
  /** Por teléfono, desde el aparato que sea. */
  nuevasPorTelefonoDia: 4,
  /** En México muchos teléfonos salen a internet con la misma dirección. Aquí ya se comprobó el suyo. */
  nuevasPorRedHora: 30,
  /** Por aparato, con el teléfono que sea. Sólo cuenta si nadie comprobó el teléfono. */
  nuevasPorAparatoDia: 4,
  /** Lo mismo, entre todos los que apartan en ese negocio. */
  nuevasSinComprobarHora: 60,
  /** Por red en un día. Sólo cuenta si nadie comprobó el teléfono. */
  nuevasPorRedDia: 60,
  /** Cuántas veces puede una red pedir que se aparte, se cambie o se cancele en diez minutos, cada cosa aparte. Cuenta salga o no. */
  intentosPorRed: 60,
  /** Pasado, las que siguen las contesta el restaurante aunque confirme solo. */
  nuevasPorNegocioDiezMin: 30,
  cambiosPorReserva: 4,
  /** Cuántos días después de la reserva la sigue abriendo su llave. */
  llaveDias: 30,
  nombre: 60,
  respuesta: 140,
  personas: 20,
  montoMaximo: 1_000_000,
} as const;

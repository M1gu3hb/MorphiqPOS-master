// HASTA DÓNDE SE LLEGA. Los mismos números van en el servidor (`firmas/RL.ts`), que los vuelve a revisar todos.

const MINUTO = 60_000
const HORA = 60 * MINUTO
export const DIA_ENTERO = 24 * HORA
export const TOPES = {
  codigo: { cifras: 6, dura: 10 * MINUTO, intentos: 5, otroEn: 30_000, porTelefonoHora: 3, porTelefonoDia: 6, porAparatoDia: 6, porRedHora: 20, porNegocioHora: 100, /** Cada código es un mensaje que el negocio paga. */ porNegocioDia: 300 },
  /** Mientras paga. */
  apartado: 10 * MINUTO,
  /** Lo que tiene el restaurante para contestar, y quien reservó para pagar cuando ya lo aceptaron. */
  contestar: 4 * HORA,
  pagarYaAceptada: 12 * HORA,
  /** Ni contestar ni pagar puede pasar de esto antes de la hora de la reserva. */
  aTiempo: HORA,
  vivasPorTelefono: 2,
  /** Por teléfono y no por aparato: comprobarlo otra vez no empieza la cuenta de nuevo. */
  nuevasPorTelefonoDia: 4,
  /** En México muchos teléfonos salen a internet con la misma dirección. Aquí ya se comprobó el suyo. */
  nuevasPorRedHora: 30,
  /** Pasado, las que sigan las contesta el restaurante aunque confirme solo. */
  nuevasPorNegocioDiezMin: 30,
  cambiosPorReserva: 4,
  nombre: 60,
  respuesta: 140,
  personas: 20,
  /** En centavos: diez mil pesos. */
  montoMaximo: 1_000_000,
  /** Lo que un aparato recuerda que su teléfono ya se comprobó. */
  aparato: 30 * DIA_ENTERO,
} as const

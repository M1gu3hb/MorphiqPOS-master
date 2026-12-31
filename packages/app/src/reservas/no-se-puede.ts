import { CODIGOS_ERROR, ErrorDominio, type PorqueNoReserva } from '@morphiqpos/contracts';

/** Lo que se le dice a quien atiende. La pantalla puede poner su frase con `porque`. */
const DICE: Readonly<Record<PorqueNoReserva, string>> = {
  'no-esta': 'Esa reserva ya no está.',
  'ya-no-se-puede': 'Esa reserva ya cambió. Mira cómo quedó.',
  'otro-dia': 'Esa reserva no es de hoy.',
  temprano: 'Todavía puede llegar.',
  'sin-mesa': 'Primero ponle una mesa.',
  ocupada: 'Esa mesa ya está ocupada a esa hora.',
  'mesas-juntas': 'Su mesa está junta con otra: primero sepáralas.',
  'sin-direccion': 'Falta la dirección de la página.',
  'sin-pagina': 'Falta la dirección de internet donde se abre la página. La pone quien instala el sistema.',
  'sin-mensajes': 'Falta quien mande los mensajes.',
  'sin-cobro': 'Falta con quién cobrar los anticipos.',
};

export const noReserva = (porque: PorqueNoReserva): ErrorDominio =>
  new ErrorDominio(CODIGOS_ERROR.RESERVA_EN_LINEA, DICE[porque], { porque });

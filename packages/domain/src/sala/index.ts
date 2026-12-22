export {
  IMAN,
  LADO_CORTO_MAXIMO,
  LADO_LARGO_MAXIMO,
  TOLERANCIA_DE_CONTACTO,
  atraer,
  distanciaEntre,
  grupoDe,
  medidasDeMesa,
  revisarUnion,
  seTocan,
  type Medidas,
  type MesaEnPlano,
} from './union.ts';
export {
  DISTANCIA_DE_LLAMADO,
  ESTIRON_MAXIMO,
  INCLINACION_MAXIMA,
  formaDeLaUnion,
  vecinaQueLlama,
  type Figura,
  type FormaDeLaUnion,
  type Llamado,
  type MesaConForma,
} from './forma-de-la-union.ts';
export {
  repartirPoolPorPuntos,
  repartirPropinaPorTramos,
  type BeneficiarioDePool,
  type ParteDelPool,
  type ParteDeTramo,
  type TramoDeAtencion,
} from './propina-repartida.ts';
export {
  ESTADOS_ESPERA,
  esTransicionDeEsperaValida,
  estimarEspera,
  type ColaDeEspera,
  type EstadoEspera,
} from './espera.ts';
export {
  comoEstaLaMesa,
  exigirMesaDisponible,
  minutosPara,
  moverReserva,
  sePuedeSentar,
  type MesaDeSala,
  type Reserva,
} from './reserva.ts';
export { sacarDeServicio } from './fuera-de-servicio.ts';

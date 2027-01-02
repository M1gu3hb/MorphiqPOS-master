export { repartirAnticipo, type AnticipoPuesto, type AnticipoRepartido } from './anticipo.ts';
export {
  calcularTotales,
  impuestoDe,
  type LineaValorada,
  type ReglaImpuesto,
  type TotalesOrden,
} from './totales.ts';
export {
  desglosarIva,
  type BloqueDeTasa,
  type DesgloseDeIva,
  type ImporteConTasa,
} from './impuesto-mixto.ts';
export {
  evaluarDescuento,
  porQueSeQuitaElDescuento,
  puedeAutorizar,
  repartirDescuento,
  type PorqueSeQuita,
  type SolicitudDeDescuento,
  type TopeDePuesto,
  type VeredictoDescuento,
} from './descuento.ts';
export {
  calcularDivision,
  consumoPorPersona,
  repartirElPago,
  repartirLoDevuelto,
  repartirOtraVez,
  unidadesRepartibles,
  type DivisionCalculada,
  type LineaDivisible,
  type ParteDelPago,
  type ParteSinTerminar,
  type ParticionCalculada,
  type ParticionPedida,
  type TomaDeLinea,
} from './division.ts';
export {
  exigirCuentaCubierta,
  exigirTotalVigente,
  repartirAbono,
  repartirPagos,
  type MetodoDePago,
  type PagoEntrante,
  type PagoValidado,
} from './pagos.ts';
export {
  lasQueFaltan,
  loInvitado,
  loQueQueda,
  loQueVale,
  porDondeRegresa,
  propinaYaEntregadaDe,
  type LoQueSeRegresa,
  type PagoPorRegresar,
  type ParteDeRenglon,
  type RenglonVendido,
} from './devolver.ts';
export {
  MOTIVOS_ANULACION,
  elConsumoSePerdio,
  etiquetaDelMotivoDeAnulacion,
  partirLineaParaAnular,
  type LineaPartida,
  type MotivoAnulacion,
  type PorcionDeLinea,
} from './anulacion.ts';
export {
  ESTADOS_DEL_COSTO,
  costoDeLaVentaEsDesconocido,
  type EstadoDelCosto,
} from './costo-de-la-venta.ts';
export {
  SERIE_DE_CORTES,
  SERIE_DE_CUENTAS,
  SERIE_DE_DEVOLUCIONES,
  entenderElFolio,
  folioVisible,
  prefijoDeFolio,
  type FolioEntendido,
} from './folio-visible.ts';
export {
  COPIAS_MAXIMAS,
  LARGO_DEL_MENSAJE,
  PAPELES,
  PAPEL_DE_FABRICA,
  RENGLONES_DEL_PAPEL,
  leerAjustesDelPapel,
  renglonesQueSalen,
  type AjustesDelPapel,
  type Papel,
  type RenglonDelPapel,
} from './campos-del-papel.ts';
export { entenderBusqueda, loQueLleva, type Busqueda, type Pedazo } from './buscar.ts';
export { MARCA_PARA_LLEVAR, esParaLlevar, notaParaLlevar } from './para-llevar-en-la-cuenta.ts';
export {
  DIGITOS_MAXIMOS_DEL_TELEFONO,
  DIGITOS_MINIMOS_DEL_TELEFONO,
  LARGO_MAXIMO_DEL_TELEFONO,
  normalizarTelefonoDelPedido,
  type TelefonoDelPedido,
} from './telefono-del-pedido.ts';
export {
  MOTIVOS_DE_CORTESIA,
  darCortesia,
  importeACobrar,
  valorDeLasCortesias,
  type Cortesia,
  type RenglonDeLaCuenta,
} from './cortesia.ts';

/**
 * Las tablas de la base. ARCHIVO GENERADO por `node scripts/motor-tipos.mjs`: no se edita a mano.
 *
 * `Generated<T>` marca las columnas con valor por omisión: opcionales al insertar, siempre presentes al
 * leer.
 */
import type { Generated } from 'kysely';

export interface Almacenes {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  nombre: string;
  principal: Generated<boolean>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  tipo: Generated<string>;
}

export interface AnticiposCita {
  id: Generated<string>;
  organizacion_id: string;
  cita_id: string;
  cliente_id: string | null;
  monto_centavos: bigint;
  metodo: string;
  estado: Generated<string>;
  movimiento_caja_id: string | null;
  sesion_caja_id: string | null;
  orden_id: string | null;
  recibido_en: Generated<Date>;
  recibido_por: string | null;
  resuelto_en: Date | null;
  motivo_resolucion: string | null;
  created_at: Generated<Date>;
}

export interface AplicacionesPago {
  pago_id: string;
  documento_id: string;
  monto_centavos: bigint;
}

export interface Auditoria {
  id: Generated<bigint>;
  organizacion_id: string;
  identidad_id: string | null;
  terminal_id: string | null;
  accion: string;
  entidad: string;
  entidad_id: string | null;
  payload: Generated<unknown>;
  ip: string | null;
  correlation_id: string | null;
  created_at: Generated<Date>;
}

export interface AutorizacionesDescuento {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  orden_id: string | null;
  solicita_empleo_id: string;
  autoriza_empleo_id: string;
  autoriza_rol: string;
  descuento_centavos: bigint;
  tope_centavos: bigint;
  motivo: string;
  created_at: Generated<Date>;
  cliente_id: string | null;
  vence_en: Date | null;
  base_centavos: bigint | null;
  tope_bp: number | null;
}

export interface AutorizadosCuenta {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  obra_id: string | null;
  nombre: string;
  telefono: string | null;
  identificacion: string | null;
  foto_url: string | null;
  tope_por_salida_centavos: bigint | null;
  activo: Generated<boolean>;
  dado_de_baja_en: Date | null;
  alta_por: string | null;
  created_at: Generated<Date>;
}

export interface BitacoraSincronizacion {
  id: Generated<string>;
  organizacion_id: string;
  tipo_registro: string;
  registro_id: string;
  destino: string;
  estado: Generated<string>;
  intentos: Generated<number>;
  ultimo_intento_en: Date | null;
  mensaje_error: string | null;
  archivo_url: string | null;
  pestana_hoja: string | null;
  payload: unknown;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface BloqueosAgenda {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  profesional_id: string | null;
  rango: string;
  motivo: string;
  nota: string | null;
  created_at: Generated<Date>;
  creado_por: string | null;
}

export interface Caducidades {
  id: Generated<string>;
  organizacion_id: string;
  almacen_id: string;
  producto_id: string;
  caduca_el: string;
  cantidad: string;
  consumida: Generated<string>;
  compra_id: string | null;
  registrada_en: Generated<Date>;
  registrada_por: string | null;
}

export interface Cajas {
  organizacion_id: string;
  sucursal_id: string;
  lugar: number;
  nombre: string | null;
  color: string | null;
  orden: number | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  fondo_fijo_centavos: bigint | null;
}

export interface CambiosDeBilletes {
  id: Generated<string>;
  organizacion_id: string;
  sesion_caja_id: string;
  billetes: unknown;
  empleado_id: string;
  creado_en: Date;
}

export interface CarritoMesaLineas {
  id: Generated<string>;
  organizacion_id: string;
  mesa_id: string;
  dispositivo_huella: string;
  producto_id: string;
  cantidad: string;
  notas: Generated<string>;
  created_at: Generated<Date>;
}

export interface CarritosMesa {
  organizacion_id: string;
  mesa_id: string;
  ronda: Generated<number>;
  enviado_en: Date | null;
  enviado_por_huella: string | null;
}

export interface Categorias {
  id: Generated<string>;
  organizacion_id: string;
  tipo: Generated<string>;
  nombre: string;
  color: string | null;
  icono: string | null;
  orden: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  descripcion: string | null;
  estacion_preparacion_id: string | null;
  estacion_nombre: string | null;
  estacion_color: string | null;
  quitada: unknown;
}

export interface CategoriasDeGasto {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface CitaRecursos {
  id: Generated<string>;
  organizacion_id: string;
  cita_servicio_id: string;
  recurso_id: string;
  rango: string;
  created_at: Generated<Date>;
}

export interface CitaServicios {
  id: Generated<string>;
  organizacion_id: string;
  cita_id: string;
  servicio_id: string;
  profesional_id: string;
  precio_centavos: bigint;
  rango_activo: string;
  rango_ocupacion: string;
  estado: Generated<string>;
  cerrado_en: Date | null;
  orden_linea_id: string | null;
  created_at: Generated<Date>;
}

export interface Citas {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  folio: string;
  cliente_id: string | null;
  origen: string;
  estado: Generated<string>;
  agendada_para: Date;
  llego_en: Date | null;
  inicio_real: Date | null;
  fin_real: Date | null;
  orden_id: string | null;
  cita_origen_id: string | null;
  es_rehacer: Generated<boolean>;
  es_cortesia: Generated<boolean>;
  motivo_cancelacion: string | null;
  no_llego_marcado_en: Date | null;
  no_llego_marcado_por: string | null;
  notas: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Clientes {
  id: Generated<string>;
  organizacion_id: string;
  persona_id: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  notas: string | null;
  total_visitas: Generated<number>;
  total_consumido_centavos: Generated<bigint>;
  ultima_visita: Date | null;
  saldo_pendiente_centavos: Generated<bigint>;
  limite_credito_centavos: Generated<bigint>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  dia_pago_semana: number | null;
  fiado_activo: Generated<boolean>;
  fiado_desde: string | null;
  tipo: Generated<string>;
  dias_plazo: Generated<number>;
  bloqueado_por_mora: Generated<boolean>;
  genero: string | null;
  whatsapp: string | null;
  acepta_recordatorios: Generated<boolean>;
  primera_visita: string | null;
  profesional_habitual_id: string | null;
  como_se_llama: string | null;
  bloqueado_en: Date | null;
  bloqueado_por: string | null;
  motivo_bloqueo: string | null;
  rfc: string | null;
  regimen_fiscal: string | null;
  uso_cfdi: string | null;
  codigo_postal: string | null;
  dia_pago: number | null;
  direccion: string | null;
  notas_cobranza: string | null;
}

export interface CobrosRenta {
  id: Generated<string>;
  organizacion_id: string;
  renta_id: string;
  profesional_id: string;
  periodo: string;
  monto_centavos: bigint;
  metodo: string;
  movimiento_caja_id: string | null;
  sesion_caja_id: string | null;
  cobrado_en: Generated<Date>;
  cobrado_por: string | null;
  created_at: Generated<Date>;
}

export interface CodigosImpresos {
  tanda_id: string;
  organizacion_id: string;
  mesa_id: string;
  llave: string;
  nombre: string;
}

export interface CodigosTandas {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  empleado_id: string | null;
  diseno: unknown;
  anulada_en: Date | null;
  created_at: Generated<Date>;
}

export interface ComandaItems {
  id: Generated<string>;
  organizacion_id: string;
  comanda_id: string;
  orden_linea_id: string | null;
  producto_id: string | null;
  producto_nombre: string;
  cantidad: string;
  notas: string | null;
  estado: Generated<string>;
  tipo_venta: string | null;
  unidad_variable: string | null;
  cantidad_variable: string | null;
  nombre_porcion: string | null;
  cantidad_porciones: string | null;
  orden_visual: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  iniciado_en: Date | null;
  listo_en: Date | null;
  minutos_estimados: number | null;
  cancelacion_vista_en: Date | null;
  cancelacion_vista_por: string | null;
  para_llevar: Generated<boolean>;
}

export interface Comandas {
  id: Generated<string>;
  organizacion_id: string;
  orden_id: string;
  mesa_id: string | null;
  estacion_preparacion_id: string | null;
  area: string | null;
  estado: Generated<string>;
  iniciada_en: Date | null;
  lista_en: Date | null;
  entregada_en: Date | null;
  empleado_responsable_id: string | null;
  notas: string | null;
  estacion_nombre: string | null;
  estacion_color: string | null;
  origen: Generated<string>;
  notas_alergias: string | null;
  celebracion_especial: Generated<boolean>;
  tipo_celebracion: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  marchada_en: Date | null;
  cobrado_en: Date | null;
  llamados: Generated<number>;
  sucursal_id: string | null;
  ronda: number | null;
}

export interface ComandosEjecutados {
  id: Generated<string>;
  organizacion_id: string;
  comando: string;
  idempotency_key: string;
  huella_entrada: string;
  identidad_id: string | null;
  correlation_id: string;
  respuesta: unknown;
  reintentos: Generated<number>;
  completado_en: Date | null;
  created_at: Generated<Date>;
}

export interface ComisionesCausadas {
  id: Generated<string>;
  organizacion_id: string;
  orden_linea_id: string | null;
  cita_servicio_id: string | null;
  profesional_id: string;
  regla_id: string;
  regla_version: number;
  tipo: string;
  base_centavos: bigint;
  tasa_bp: number;
  monto_centavos: bigint;
  material_descontado_centavos: Generated<bigint>;
  contrapartida_de_id: string | null;
  motivo: string | null;
  liquidacion_id: string | null;
  causada_en: Generated<Date>;
}

export interface Comisionistas {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  tipo: string;
  modelo: string;
  comision_bp: Generated<number>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface CompraLineas {
  id: Generated<string>;
  organizacion_id: string;
  compra_id: string;
  insumo_id: string;
  insumo_nombre: string;
  cantidad_capturada: string;
  unidad_capturada: string;
  equivalencia: Generated<string>;
  cantidad: string;
  costo_total_centavos: bigint;
  caduca_el: string | null;
  notas: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  clave_proveedor: string | null;
  presentacion_id: string | null;
}

export interface Compras {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  proveedor_id: string | null;
  proveedor_nombre: Generated<string>;
  fecha: Generated<string>;
  total_centavos: Generated<bigint>;
  metodo_pago: string | null;
  factura_folio: string | null;
  notas: string | null;
  empleado_id: string | null;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  operacion_id: string | null;
  descuento_centavos: Generated<bigint>;
  vence_en: string | null;
  foto: string | null;
}

export interface Configuracion {
  id: Generated<string>;
  organizacion_id: string;
  valores: Generated<unknown>;
  version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Consentimientos {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  alcance: string;
  texto: string;
  otorgado_en: Generated<Date>;
  revocado_en: Date | null;
  recogido_por: string | null;
}

export interface ConsumosInternos {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  almacen_id: string;
  tipo: string;
  orden_id: string | null;
  producto_id: string | null;
  producto_nombre: string;
  cantidad: string;
  unidad: string;
  costo_centavos: bigint;
  motivo: string;
  empleado_id: string;
  created_at: Generated<Date>;
}

export interface ConteosDeInsumo {
  operacion_id: string;
  organizacion_id: string;
  sucursal_id: string;
  insumo_id: string;
  empleado_id: string;
  contado_en: Date;
  conto: string;
  debia: string;
  partes: Generated<unknown>;
  costo_exacto_dmc: bigint | null;
}

export interface ConteosDenominacion {
  id: Generated<string>;
  organizacion_id: string;
  sesion_caja_id: string;
  momento: string;
  denominacion_centavos: bigint;
  piezas: number;
  contado_en: Generated<Date>;
  contado_por: string | null;
}

export interface CortesCorregidos {
  id: Generated<string>;
  organizacion_id: string;
  sesion_caja_id: string;
  cerrada_en: Date;
  empleado_cierra_id: string;
  efectivo_esperado_centavos: bigint;
  efectivo_contado_centavos: bigint;
  efectivo_retirado_centavos: bigint;
  piezas: Generated<unknown>;
  reabierta_en: Generated<Date>;
  empleado_reabre_id: string;
  autoriza_id: string;
  motivo: string;
}

export interface CortesMaterial {
  id: Generated<string>;
  organizacion_id: string;
  orden_linea_id: string;
  producto_id: string;
  pieza_abierta_id: string | null;
  medida_entregada_base: bigint;
  merma_base: Generated<bigint>;
  movimiento_venta_id: string;
  movimiento_merma_id: string | null;
  pieza_resultante_id: string | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface CortesTurno {
  id: Generated<string>;
  organizacion_id: string;
  sesion_caja_id: string;
  serie: Generated<string>;
  folio: bigint;
  rango_inicio: Date;
  cortado_en: Generated<Date>;
  empleado_id: string;
  efectivo_contado_centavos: bigint;
  efectivo_retirado_centavos: Generated<bigint>;
  notas: string | null;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  citas_agendadas: Generated<number>;
  citas_atendidas: Generated<number>;
  citas_no_llegaron: Generated<number>;
  minutos_ocupados: Generated<number>;
  minutos_disponibles: Generated<number>;
  propinas_por_entregar_centavos: Generated<bigint>;
  anticipos_vivos_centavos: Generated<bigint>;
  rentas_cobradas_centavos: Generated<bigint>;
}

export interface CotizacionEventos {
  id: Generated<string>;
  organizacion_id: string;
  cotizacion_id: string;
  tipo: string;
  medio: string | null;
  nota: string | null;
  ocurrio_en: Generated<Date>;
  empleado_id: string | null;
}

export interface CotizacionLineas {
  id: Generated<string>;
  organizacion_id: string;
  cotizacion_id: string;
  orden_visual: Generated<number>;
  producto_id: string | null;
  descripcion: string;
  cantidad: string;
  unidad: string;
  precio_unitario_centavos: bigint;
  total_centavos: bigint;
  surtida: Generated<string>;
  created_at: Generated<Date>;
}

export interface Cotizaciones {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  folio: string;
  version: Generated<number>;
  version_anterior_id: string | null;
  vigente: Generated<boolean>;
  cliente_id: string | null;
  obra_id: string | null;
  nombre_libre: string | null;
  correo_libre: string | null;
  telefono_libre: string | null;
  estado: Generated<string>;
  vence_el: string;
  subtotal_centavos: Generated<bigint>;
  descuento_centavos: Generated<bigint>;
  impuestos_centavos: Generated<bigint>;
  total_centavos: Generated<bigint>;
  orden_id: string | null;
  motivo_cierre: string | null;
  competidor: string | null;
  creada_en: Generated<Date>;
  creada_por: string | null;
  enviada_en: Date | null;
  aprobada_en: Date | null;
  cerrada_en: Date | null;
  updated_at: Generated<Date>;
}

export interface CredencialesPin {
  id: Generated<string>;
  identidad_id: string;
  pin_hash: string;
  algoritmo: Generated<string>;
  intentos_fallidos: Generated<number>;
  bloqueada_hasta: Date | null;
  rotada_en: Generated<Date>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  pin_cifrado: string | null;
  huella: string | null;
  huella_de: string | null;
}

export interface CuotasArchivos {
  organizacion_id: string;
  bytes_usados: Generated<bigint>;
  updated_at: Generated<Date>;
}

export interface Demostracion {
  organizacion_id: string;
  pareja_id: string;
  es_viva: boolean;
}

export interface DemostracionCuentas {
  orden_id: string;
  organizacion_id: string;
  sigue: string | null;
  toca_en: Date | null;
  huella: Generated<string>;
  plan: Generated<unknown>;
}

export interface DemostracionMarcha {
  organizacion_id: string;
  ritmo: Generated<string>;
  pantalla: string | null;
  turno_hasta: Date | null;
  siguiente_en: Date | null;
  llega_en: Date | null;
  hecho_hasta: Date | null;
  terminal_id: string | null;
  detenido: string | null;
}

export interface DepositosEnvase {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  envase_producto_id: string;
  cliente_id: string | null;
  orden_id: string | null;
  tipo: string;
  piezas: number;
  monto_centavos: bigint;
  sesion_caja_id: string | null;
  movimiento_caja_id: string | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface Devoluciones {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  orden_id: string;
  sesion_caja_id: string | null;
  empleado_id: string;
  metodo: string;
  monto_centavos: bigint;
  motivo: string;
  regresa_al_inventario: Generated<boolean>;
  created_at: Generated<Date>;
  documento_credito_id: string | null;
  propina_centavos: Generated<bigint>;
  propina_entregada_centavos: Generated<bigint>;
  pago_id: string | null;
  autoriza_id: string | null;
  de_pago_id: string | null;
  operacion_id: string | null;
  en_parte: Generated<boolean>;
  terminal_en: Date | null;
  terminal_por: string | null;
  corte_id: string | null;
  billetes: unknown;
}

export interface DevolucionesLineas {
  id: Generated<string>;
  organizacion_id: string;
  devolucion_id: string;
  orden_linea_id: string;
  cantidad: string;
  monto_centavos: bigint;
  created_at: Generated<Date>;
}

export interface DispositivosMesa {
  organizacion_id: string;
  mesa_id: string;
  dispositivo_huella: string;
  visto_en: Generated<Date>;
}

export interface DocumentosCredito {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  cliente_id: string;
  origen_tipo: string;
  origen_id: string | null;
  folio: string;
  emitido_en: Generated<Date>;
  vence_en: Date;
  importe_centavos: bigint;
  saldo_centavos: bigint;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface DocumentosPorPagar {
  id: Generated<string>;
  organizacion_id: string;
  proveedor_id: string;
  folio_proveedor: string;
  compra_id: string | null;
  emitido_en: Generated<Date>;
  vence_en: Date;
  importe_centavos: bigint;
  saldo_centavos: bigint;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface Empleos {
  id: Generated<string>;
  persona_id: string;
  organizacion_id: string;
  sucursal_id: string | null;
  rol: string;
  vigente_desde: Generated<string>;
  vigente_hasta: string | null;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  color: string | null;
  estacion_preparacion_id: string | null;
  ve_todas_las_estaciones: Generated<boolean>;
}

export interface EnlacesPublicos {
  enlace: string;
  organizacion_id: string;
  sucursal_id: string;
  empleado_id: string;
  elegido_en: Generated<Date>;
}

export interface Equivalencias {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  equivalente_id: string;
  tipo: string;
  nota: string | null;
  bidireccional: Generated<boolean>;
  declarado_por: string | null;
  declarado_en: Generated<Date>;
  created_at: Generated<Date>;
}

export interface EsquemaPropinaPuntos {
  esquema_id: string;
  puesto: string;
  puntos: string;
}

export interface EsquemasPropina {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  nombre: string;
  vigente_desde: string;
  vigente_hasta: string | null;
  activo: Generated<boolean>;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface EstacionesPreparacion {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  descripcion: string | null;
  color: Generated<string>;
  icono: string | null;
  orden: Generated<number>;
  activa: Generated<boolean>;
  es_general: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface EventosMesa {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  mesa_id: string;
  orden_id: string | null;
  estado_anterior: string | null;
  estado_nuevo: string;
  personas: number | null;
  empleado_id: string | null;
  ocurrido_en: Generated<Date>;
}

export interface Existencias {
  organizacion_id: string;
  almacen_id: string;
  insumo_id: string;
  cantidad: Generated<string>;
  actualizado_en: Generated<Date>;
  unidad_medida: string | null;
}

export interface ExpedientesBelleza {
  cliente_id: string;
  organizacion_id: string;
  alergias: Generated<string>;
  antecedentes: Generated<string>;
  como_llego: Generated<string>;
  que_busca: Generated<string>;
  tipo_cabello: string | null;
  porcentaje_canas: number | null;
  ultimo_alisado_en: string | null;
  frecuencia_dias: number | null;
  abierto_en: Generated<Date>;
  abierto_por: string | null;
  updated_at: Generated<Date>;
}

export interface FidelidadCaras {
  organizacion_id: string;
  cara: unknown;
  version: Generated<number>;
  empleado_id: string;
  updated_at: Generated<Date>;
}

export interface FidelidadLecturas {
  id: Generated<string>;
  organizacion_id: string;
  tarjeta_id: string;
  empleado_id: string;
  paso: bigint | null;
  vence_en: Date;
  canje_id: string | null;
  created_at: Generated<Date>;
}

export interface FidelidadMovimientos {
  id: Generated<string>;
  orden: Generated<bigint>;
  organizacion_id: string;
  sucursal_id: string;
  tarjeta_id: string;
  que: string;
  de: string;
  cuanto: number;
  grupo_id: string;
  sobre_id: string | null;
  cuenta_id: string | null;
  consumo_centavos: bigint | null;
  regla: unknown;
  premio: unknown;
  motivo: string | null;
  como: string | null;
  empleado_id: string | null;
  autoriza_id: string | null;
  dia: string;
  created_at: Generated<Date>;
  cobrado_centavos: bigint | null;
  vino_de: string | null;
}

export interface FidelidadPases {
  cuenta_id: string;
  empleado_id: string;
  organizacion_id: string;
  created_at: Generated<Date>;
}

export interface FidelidadProgramas {
  organizacion_id: string;
  programa: unknown;
  caduca_desde: Date | null;
  version: Generated<number>;
  empleado_id: string;
  updated_at: Generated<Date>;
  guarda_desde: Date | null;
}

export interface FidelidadTarjetas {
  id: Generated<string>;
  organizacion_id: string;
  llave: string | null;
  nombre: string | null;
  telefono: string | null;
  empleado_id: string | null;
  paso: bigint | null;
  created_at: Generated<Date>;
  borrada_en: Date | null;
  aviso: string | null;
}

export interface FidelidadUsados {
  cosa_id: string;
  organizacion_id: string;
  movimiento_id: string;
}

export interface Folios {
  organizacion_id: string;
  sucursal_id: string;
  serie: string;
  siguiente: Generated<bigint>;
}

export interface FormulasAplicadas {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  cita_servicio_id: string | null;
  servicio_id: string | null;
  profesional_id: string | null;
  formula: unknown;
  minutos_procesado: number | null;
  resultado: string | null;
  aplicada_en: Generated<Date>;
  created_at: Generated<Date>;
}

export interface FotosExpediente {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  cita_servicio_id: string | null;
  momento: string;
  archivo_url: string;
  consentimiento_id: string | null;
  tomada_en: Generated<Date>;
  tomada_por: string | null;
}

export interface GarantiasProveedor {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  proveedor_id: string;
  producto_id: string;
  orden_id: string | null;
  cliente_id: string | null;
  piezas: number;
  costo_unitario_centavos: bigint;
  falla: string;
  estado: Generated<string>;
  recibida_en: Generated<Date>;
  enviada_en: Date | null;
  folio_proveedor: string | null;
  resuelta_en: Date | null;
  resolucion: string | null;
  repuesta_al_cliente: Generated<boolean>;
  empleado_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Gastos {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  sesion_caja_id: string | null;
  plantilla_gasto_id: string | null;
  fecha: Generated<string>;
  categoria: string;
  descripcion: string;
  monto_centavos: bigint;
  metodo_pago: string;
  es_recurrente: Generated<boolean>;
  empleado_id: string | null;
  notas: string | null;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  operacion_id: string | null;
  categoria_id: string | null;
  fijo_id: string | null;
  vence_en: string | null;
  foto: string | null;
}

export interface GastosFijos {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  concepto: string;
  categoria_id: string | null;
  ultimo_centavos: bigint | null;
  cada: string;
  dia: number;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface HorariosProfesional {
  id: Generated<string>;
  organizacion_id: string;
  profesional_id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  vigente_desde: string;
  vigente_hasta: string | null;
  created_at: Generated<Date>;
}

export interface Identidades {
  id: Generated<string>;
  persona_id: string;
  auth_user_id: string | null;
  correo: string | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Imagenes {
  id: Generated<string>;
  organizacion_id: string;
  uso: string;
  direccion: string;
  archivos: string[];
  bytes: number;
  creada_en: Date;
  subida_en: Date | null;
  suelta_desde: Date | null;
  quitada_en: Date | null;
}

export interface InsumoPresentaciones {
  id: Generated<string>;
  organizacion_id: string;
  insumo_id: string;
  nombre: string;
  trae: string;
  activa: Generated<boolean>;
  usada_en: Date | null;
  created_at: Generated<Date>;
}

export interface Insumos {
  id: Generated<string>;
  organizacion_id: string;
  categoria_id: string | null;
  producto_id: string | null;
  nombre: string;
  unidad_base: Generated<string>;
  costo_unitario_centavos: Generated<bigint>;
  stock_minimo: Generated<string>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  unidad_compra_default: string | null;
  cantidad_por_compra_default: string | null;
  costo_compra_default_centavos: Generated<bigint>;
  stock_critico: Generated<string>;
  proveedor_id: string | null;
  notas: string | null;
  tipo_insumo: Generated<string>;
  capacidad_contenedor_ml: string | null;
  porciones_por_contenedor: string | null;
  ml_por_porcion: string | null;
  nombre_porcion: string | null;
  dias_frescura_optima: number | null;
  lote_abierto_id: string | null;
  unidad_captura_preferida: string | null;
  zona_id: string | null;
  costo_exacto_dmc: Generated<bigint>;
  version: Generated<number>;
  lleva_cuenta: Generated<boolean>;
  gratis: Generated<boolean>;
  unido_a: string | null;
}

export interface LealtadMovimientos {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  cliente_id: string;
  tipo: string;
  sellos: number;
  orden_id: string | null;
  producto_id: string | null;
  costo_centavos: bigint | null;
  motivo: string | null;
  empleado_id: string;
  created_at: Generated<Date>;
}

export interface LealtadSaldos {
  organizacion_id: string;
  cliente_id: string;
  sellos: Generated<number>;
  canjes_totales: Generated<number>;
  actualizado_en: Generated<Date>;
}

export interface LimiteTasa {
  clave: string;
  ventana_en: Generated<Date>;
  intentos: Generated<number>;
}

export interface Lineas {
  id: Generated<string>;
  organizacion_id: string;
  padre_id: string | null;
  nombre: string;
  esquema_atributos: Generated<unknown>;
  orden: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface LineasListaTrabajo {
  id: Generated<string>;
  organizacion_id: string;
  lista_id: string;
  orden_visual: Generated<number>;
  texto_pedido: string;
  producto_id: string | null;
  cantidad: string | null;
  unidad: string | null;
  surtida: Generated<string>;
  orden_linea_id: string | null;
  sin_existencia: Generated<boolean>;
  nota: string | null;
  created_at: Generated<Date>;
}

export interface LiquidacionPropinaBeneficiarios {
  id: Generated<string>;
  liquidacion_id: string;
  empleado_id: string;
  puesto: string;
  puntos: string;
  monto_centavos: bigint;
}

export interface Liquidaciones {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  profesional_id: string;
  periodo_desde: string;
  periodo_hasta: string;
  comision_centavos: Generated<bigint>;
  propina_centavos: Generated<bigint>;
  material_cargado_centavos: Generated<bigint>;
  renta_centavos: Generated<bigint>;
  cobrado_por_ella_centavos: Generated<bigint>;
  anticipos_centavos: Generated<bigint>;
  total_centavos: bigint;
  movimiento_caja_id: string | null;
  pagada_en: Date | null;
  pagada_por: string | null;
  comprobante_url: string | null;
  created_at: Generated<Date>;
}

export interface LiquidacionesPropina {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  serie: Generated<string>;
  folio: bigint;
  liquidada_en: Generated<Date>;
  rango_inicio: Date;
  rango_fin: Date;
  rango_tipo: Generated<string>;
  empleado_id: string | null;
  total_centavos: Generated<bigint>;
  empleado_liquida_id: string;
  notas: string | null;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  esquema_id: string | null;
  formula_snapshot: unknown;
  reparto_base: string | null;
  sesion_caja_id: string | null;
  entregada_en_sesion_caja_id: string | null;
}

export interface ListaEspera {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  nombre: string;
  telefono: string | null;
  personas: number;
  estado: Generated<string>;
  mesa_id: string | null;
  orden_id: string | null;
  espera_estimada_minutos: number | null;
  creada_en: Generated<Date>;
  avisada_en: Date | null;
  sentada_en: Date | null;
  notas: string | null;
  empleado_id: string | null;
}

export interface ListaEsperaCitas {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  cliente_id: string;
  servicio_id: string | null;
  profesional_id: string | null;
  ventana: string;
  flexible_de_dia: Generated<boolean>;
  prioridad: Generated<number>;
  estado: Generated<string>;
  avisada_en: Date | null;
  cita_id: string | null;
  nota: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ListasTrabajo {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  folio: string;
  titulo: string;
  cliente_id: string | null;
  obra_id: string | null;
  nombre_libre: string | null;
  telefono_libre: string | null;
  estado: Generated<string>;
  orden_id: string | null;
  capturada_en: Generated<Date>;
  capturada_por: string | null;
  cerrada_en: Date | null;
  nota: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface LlamadosPedido {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  comanda_id: string;
  medio: string;
  numero_llamado: number;
  empleado_id: string;
  ocurrido_en: Generated<Date>;
}

export interface LotesGrano {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  insumo_id: string;
  fecha_tueste: string;
  compra_linea_id: string | null;
  abierto_en: Date | null;
  agotado_en: Date | null;
  gramos_recibidos: string;
  empleado_id: string;
  created_at: Generated<Date>;
}

export interface MenuQrSecciones {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  descripcion: string | null;
  imagen_url: string | null;
  orden: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface MapasDeSiempre {
  sucursal_id: string;
  organizacion_id: string;
  mapa: unknown;
  empleado_id: string;
  guardado_en: Generated<Date>;
}

export interface Mesas {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  zona_id: string | null;
  numero: number;
  nombre: string | null;
  capacidad: Generated<number>;
  forma: Generated<string>;
  tamano: Generated<string>;
  posicion_x: Generated<number>;
  posicion_y: Generated<number>;
  orden: Generated<number>;
  estado: Generated<string>;
  orden_activa_id: string | null;
  personas_actuales: Generated<number>;
  cliente_temporal: string | null;
  notas_alergias: string | null;
  celebracion_especial: Generated<boolean>;
  tipo_celebracion: string | null;
  qr_token: Generated<string | null>;
  qr_activa: Generated<boolean>;
  empleado_asignado_id: string | null;
  empleado_atiende_id: string | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  ocupada_desde: Date | null;
  unida_a_mesa_id: string | null;
  acomodo: unknown;
  qr_anterior: string | null;
  qr_cambiada_en: Date | null;
}

export interface MesasFueraDeServicio {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  mesa_id: string;
  motivo: string;
  empleado_id: string;
  desde: Generated<Date>;
  hasta: Date | null;
  empleado_regresa_id: string | null;
}

export interface ModificadorOpciones {
  id: Generated<string>;
  modificador_id: string;
  nombre: string;
  precio_extra_centavos: Generated<bigint>;
  orden: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  insumo_sustituto_id: string | null;
  factor_cantidad: Generated<string>;
  delta_precio_centavos: Generated<bigint>;
  agotada_hasta: Date | null;
}

export interface Modificadores {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  obligatorio: Generated<boolean>;
  tipo: Generated<string>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  minimo_elecciones: number | null;
  maximo_elecciones: number | null;
  version: Generated<number>;
  quitado_en: Date | null;
}

export interface MotivosMerma {
  clave: string;
  etiqueta: string;
  giro: string | null;
  imputable: Generated<boolean>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface MovimientosCaja {
  id: Generated<string>;
  sesion_caja_id: string;
  organizacion_id: string;
  tipo: string;
  monto_centavos: bigint;
  referencia_tipo: string | null;
  referencia_id: string | null;
  empleado_id: string | null;
  motivo: string | null;
  created_at: Generated<Date>;
  categoria: string | null;
  deshace_id: string | null;
  autoriza_id: string | null;
  billetes: unknown;
}

export interface MovimientosCuenta {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  tipo: string;
  orden_origen_id: string;
  orden_destino_id: string | null;
  mesa_origen_id: string | null;
  mesa_destino_id: string | null;
  lineas: unknown;
  motivo: string | null;
  empleado_id: string;
  created_at: Generated<Date>;
}

export interface MovimientosPropina {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  profesional_id: string;
  orden_id: string | null;
  cita_servicio_id: string | null;
  tipo: string;
  monto_centavos: bigint;
  medio: string;
  liquidacion_id: string | null;
  movimiento_caja_id: string | null;
  entregada_en: Date | null;
  entregada_por: string | null;
  nota: string | null;
  created_at: Generated<Date>;
}

export interface MovimientosStock {
  id: Generated<string>;
  organizacion_id: string;
  almacen_id: string;
  insumo_id: string;
  tipo: string;
  cantidad: string;
  unidad: string;
  costo_unitario_centavos: Generated<bigint>;
  referencia_tipo: string | null;
  referencia_id: string | null;
  empleado_id: string | null;
  motivo: string | null;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  sesion_caja_id: string | null;
  nota: string | null;
  costo_exacto_dmc: Generated<bigint>;
  operacion_id: string | null;
  ocurrio_en: Date | null;
  renglon_id: string | null;
}

export interface NoShows {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  cita_id: string;
  profesional_id: string | null;
  ocurrio_en: Date;
  valor_perdido_centavos: Generated<bigint>;
  anticipo_id: string | null;
  anticipo_retenido: Generated<boolean>;
  marcado_por: string | null;
  nota: string | null;
  created_at: Generated<Date>;
}

export interface NotasMostrador {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  orden_id: string;
  folio: string;
  estado: Generated<string>;
  cliente_id: string | null;
  nombre_libre: string | null;
  telefono_libre: string | null;
  mostradorista_id: string | null;
  armada_en: Generated<Date>;
  aparta_hasta: Date | null;
  entregada_en: Date | null;
  cerrada_en: Date | null;
  nota: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Obras {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  nombre: string;
  direccion: string | null;
  estado: Generated<string>;
  limite_centavos: bigint | null;
  abierta_en: Generated<Date>;
  cerrada_en: Date | null;
}

export interface OpcionGasta {
  opcion_id: string;
  insumo_id: string;
  organizacion_id: string;
  cantidad: string;
}

export interface Operaciones {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  tipo: string;
  empleado_id: string;
  autoriza_id: string | null;
  hecha_en: Date;
  created_at: Generated<Date>;
  motivo: string | null;
  nota: string | null;
  detalle: Generated<unknown>;
  deshace_id: string | null;
  orden_id: string | null;
}

export interface Operaciones {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  tipo: string;
  empleado_id: string;
  autoriza_id: string | null;
  hecha_en: Date;
  created_at: Generated<Date>;
  motivo: string | null;
  nota: string | null;
  detalle: Generated<unknown>;
  deshace_id: string | null;
}

export interface OperacionesComision {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  comisionista_id: string;
  orden_id: string | null;
  tipo: string;
  monto_ajeno_centavos: Generated<bigint>;
  comision_centavos: Generated<bigint>;
  comision_bp_aplicada: number;
  referencia: string | null;
  telefono: string | null;
  sesion_caja_id: string | null;
  movimiento_caja_id: string | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface OrdenLineaModificadores {
  id: Generated<string>;
  orden_linea_id: string;
  modificador_id: string | null;
  modificador_nombre: string;
  opcion_id: string | null;
  opcion_nombre: string;
  precio_extra_centavos: Generated<bigint>;
  created_at: Generated<Date>;
  delta_precio_centavos: Generated<bigint>;
}

export interface OrdenLineas {
  id: Generated<string>;
  orden_id: string;
  organizacion_id: string;
  producto_id: string | null;
  producto_nombre: string;
  sku: string | null;
  codigo_barras: string | null;
  cantidad: string;
  unidad: Generated<string>;
  precio_unitario_centavos: bigint;
  costo_unitario_centavos: Generated<bigint>;
  descuento_centavos: Generated<bigint>;
  subtotal_centavos: bigint;
  total_centavos: bigint;
  utilidad_centavos: Generated<bigint>;
  es_mayoreo: Generated<boolean>;
  tipo_venta: Generated<string>;
  cantidad_variable: string | null;
  unidad_variable: string | null;
  nombre_porcion: string | null;
  cantidad_porciones: string | null;
  notas: string | null;
  orden_visual: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  estado_preparacion: Generated<string>;
  area_preparacion_snapshot: string | null;
  cantidad_base_consumo: string | null;
  insumo_base_id: string | null;
  insumo_base_nombre: string | null;
  precio_por_unidad_centavos: bigint | null;
  ml_por_porcion: string | null;
  anulada_en: Date | null;
  motivo_anulacion: string | null;
  empleado_anula_id: string | null;
  marcha_estado: Generated<string>;
  tiempo_servicio: number | null;
  opciones: unknown;
  combo_id: string | null;
  tipo_linea: Generated<string>;
  profesional_id: string | null;
  cita_servicio_id: string | null;
  material_centavos: Generated<bigint>;
  mesa_origen_numero: number | null;
  cortesia_motivo: string | null;
  cortesia_autoriza_id: string | null;
  cortesia_en: Date | null;
  portal_renglon_id: string | null;
  medida_id: string | null;
  para_llevar: Generated<boolean>;
  gasto: unknown;
  gasto_regresado: Generated<boolean>;
}

export interface Ordenes {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  terminal_id: string | null;
  sesion_caja_id: string | null;
  serie: Generated<string>;
  folio: bigint | null;
  estrategia_captura: Generated<string>;
  estrategia_cumplimiento: Generated<string>;
  estado: Generated<string>;
  cliente_id: string | null;
  empleado_atiende_id: string | null;
  empleado_cobra_id: string | null;
  subtotal_centavos: Generated<bigint>;
  descuento_centavos: Generated<bigint>;
  impuestos_centavos: Generated<bigint>;
  total_centavos: Generated<bigint>;
  costo_total_centavos: Generated<bigint>;
  utilidad_centavos: Generated<bigint>;
  margen_bp: Generated<number>;
  notas: string | null;
  motivo_cancelacion: string | null;
  cancelada_por: string | null;
  cancelada_en: Date | null;
  idempotency_key: string | null;
  version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  cerrada_en: Date | null;
  mesa_id: string | null;
  personas: Generated<number>;
  cliente_nombre: string | null;
  notas_alergias: string | null;
  celebracion_especial: Generated<boolean>;
  tipo_celebracion: string | null;
  codigo_caja: string | null;
  propina_puntos_base: Generated<number>;
  propina_tipo: string | null;
  propina_origen: string | null;
  propina_liquidacion_id: string | null;
  propina_liquidada_en: Date | null;
  satisfaccion_score: number | null;
  satisfaccion_emoji: string | null;
  satisfaccion_comentario: string | null;
  satisfaccion_en: Date | null;
  orden_padre_id: string | null;
  division_indice: number | null;
  union_id: string | null;
  canal: Generated<string>;
  nombre_pedido: string | null;
  metodo_credito: Generated<boolean>;
  cobrada_en: Date | null;
  codigo_espera: string | null;
  obra_id: string | null;
  autorizado_id: string | null;
  mostradorista_id: string | null;
  cita_id: string | null;
  cuenta_destino_transferencia: string | null;
  precuentas_impresas: Generated<number>;
  precuenta_impresa_en: Date | null;
  numero_pedido: number | null;
  dia_del_pedido: string | null;
  telefono_pedido: string | null;
  descuento_tipo: string | null;
  descuento_valor: bigint | null;
  descuento_motivo: string | null;
  descuento_pide_id: string | null;
  descuento_autoriza_id: string | null;
  iva_bp: number | null;
  iva_incluido: boolean | null;
  prometida_para: Date | null;
  descuento_tope_bp: number | null;
  descuento_tope_centavos: bigint | null;
  descuento_quitado: unknown;
}

export interface OrganizacionModulos {
  organizacion_id: string;
  modulo: string;
  activo: boolean;
  motivo: string | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Organizaciones {
  id: Generated<string>;
  nombre: string;
  slug: string;
  paquete: Generated<string>;
  moneda: Generated<string>;
  zona_horaria: Generated<string>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  giro: Generated<string>;
}

export interface Pagos {
  id: Generated<string>;
  orden_id: string;
  organizacion_id: string;
  sesion_caja_id: string | null;
  metodo: string;
  monto_centavos: bigint;
  propina_centavos: Generated<bigint>;
  recibido_centavos: bigint | null;
  cambio_centavos: Generated<bigint>;
  referencia: string | null;
  estado: Generated<string>;
  idempotency_key: string | null;
  created_at: Generated<Date>;
  parte: number | null;
  propina_entregada_en: Date | null;
  empleado_cobra_id: string | null;
  empleado_atiende_id: string | null;
  propina_cocina_pct: number | null;
  billetes: unknown;
}

export interface PagosAProveedor {
  id: Generated<string>;
  organizacion_id: string;
  proveedor_id: string;
  documento_id: string | null;
  monto_centavos: bigint;
  metodo: string;
  referencia: string | null;
  sesion_caja_id: string | null;
  empleado_id: string;
  created_at: Generated<Date>;
}

export interface PagosCredito {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  cliente_id: string;
  monto_centavos: bigint;
  metodo: string;
  referencia: string | null;
  movimiento_caja_id: string | null;
  sesion_caja_id: string | null;
  a_cuenta_centavos: Generated<bigint>;
  empleado_id: string;
  created_at: Generated<Date>;
  confirmado: Generated<boolean>;
  confirmado_en: Date | null;
  confirmado_por: string | null;
  recibido_en: Date | null;
}

export interface PagosDePapeles {
  id: Generated<string>;
  organizacion_id: string;
  operacion_id: string;
  compra_id: string | null;
  gasto_id: string | null;
  forma: string;
  centavos: bigint;
  movimiento_caja_id: string | null;
  referencia: string | null;
  quien: string | null;
  created_at: Generated<Date>;
  sin_caja: Generated<boolean>;
}

export interface PaquetesVendidos {
  id: Generated<string>;
  organizacion_id: string;
  cliente_id: string;
  producto_id: string;
  orden_id: string | null;
  sesiones_totales: number;
  sesiones_usadas: Generated<number>;
  precio_centavos: bigint;
  vendido_en: Generated<Date>;
  vence_en: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PartesCuenta {
  orden_id: string;
  indice: number;
  organizacion_id: string;
  total_centavos: bigint;
  pagada_en: Date | null;
}

export interface PasivosTerceros {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  naturaleza: string;
  titular_tipo: string;
  titular_id: string | null;
  monto_centavos: bigint;
  referencia_tipo: string | null;
  referencia_id: string | null;
  movimiento_caja_id: string | null;
  sesion_caja_id: string | null;
  motivo: string | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface PedidosAnticipados {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  orden_id: string;
  nombre: string;
  telefono: string | null;
  hora_prometida: Date;
  estado: Generated<string>;
  encolado_en: Date | null;
  entregado_en: Date | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface Personas {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  apellidos: string | null;
  telefono: string | null;
  correo: string | null;
  notas: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PiezasAbiertas {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  almacen_id: string;
  folio: string;
  medida_restante_base: bigint;
  estado: Generated<string>;
  precio_remate_centavos: bigint | null;
  ubicacion_id: string | null;
  abierta_en: Generated<Date>;
  cerrada_en: Date | null;
  movimiento_cierre_id: string | null;
}

export interface Pisos {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  nombre: string;
  orden: Generated<number>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PlantillasCompra {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  proveedor_nombre: string | null;
  lineas: Generated<unknown>;
  activa: Generated<boolean>;
  notas: string | null;
  ultimo_uso_en: Date | null;
  veces_usada: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PlantillasGasto {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  categoria: Generated<string>;
  monto_sugerido_centavos: Generated<bigint>;
  metodo_pago: Generated<string>;
  periodicidad: Generated<string>;
  dia_pago_sugerido: number | null;
  notas: string | null;
  activa: Generated<boolean>;
  ultimo_uso_en: Date | null;
  veces_usada: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PortalIntentos {
  lugar_id: string;
  intento: string;
  huella: string | null;
  created_at: Generated<Date>;
}

export interface PortalLugares {
  id: Generated<string>;
  organizacion_id: string;
  visita_id: string;
  llave_huella: string;
  numero: number;
  silla: Generated<number>;
  nombre: string | null;
  alergia: string | null;
  calificacion: number | null;
  comentario: string | null;
  calificada_en: Date | null;
  toco_en: Generated<Date>;
  salio_en: Date | null;
  gestos: Generated<number>;
  created_at: Generated<Date>;
}

export interface PortalRenglones {
  id: Generated<string>;
  organizacion_id: string;
  visita_id: string;
  lugar_id: string;
  ronda_id: string | null;
  producto_id: string;
  cantidad: number;
  opciones: Generated<unknown>;
  nota: string | null;
  precio_centavos: bigint;
  created_at: Generated<Date>;
}

export interface PortalRondas {
  id: Generated<string>;
  organizacion_id: string;
  visita_id: string;
  lugar_id: string | null;
  pidio_en: Generated<Date>;
  en_cuenta_en: Date | null;
}

export interface PortalVisitas {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  mesa_id: string;
  orden_id: string | null;
  llama_en: Date | null;
  cuenta_en: Date | null;
  propina_modo: string | null;
  propina_valor: number | null;
  atendida_en: Date | null;
  empleado_atendio_id: string | null;
  dice_que: string | null;
  dice_platillos: unknown;
  dice_en: Date | null;
  cerrada_en: Date | null;
  created_at: Generated<Date>;
}

export interface PreciosCambiados {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  medida_id: string | null;
  operacion_id: string | null;
  antes_centavos: bigint;
  ahora_centavos: bigint;
  created_at: Generated<Date>;
}

export interface PreparacionRenglones {
  id: Generated<string>;
  organizacion_id: string;
  preparacion_id: string;
  insumo_id: string | null;
  lleva_id: string | null;
  cantidad: string;
  merma_bp: Generated<number>;
  orden: Generated<number>;
}

export interface Preparaciones {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  unidad_base: string;
  rinde: string;
  activa: Generated<boolean>;
  version: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PresenciasTurno {
  id: Generated<string>;
  organizacion_id: string;
  sesion_caja_id: string;
  empleado_id: string;
  entro_en: Date;
  salio_en: Date | null;
  minutos: number | null;
  origen: Generated<string>;
  ajustada_por: string | null;
  motivo_ajuste: string | null;
  created_at: Generated<Date>;
}

export interface ProductoAtributos {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  clave: string;
  valor_texto: string | null;
  valor_normalizado: bigint | null;
  valor_original: string;
  created_at: Generated<Date>;
}

export interface ProductoMedidas {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  nombre: string;
  precio_centavos: bigint;
  receta_pb: Generated<number>;
  orden: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface ProductoModificadores {
  producto_id: string;
  modificador_id: string;
  orden: Generated<number>;
  organizacion_id: string;
}

export interface ProductoPresentaciones {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  nombre: string;
  factor: string;
  codigo_barras: string | null;
  sku: string | null;
  precio_venta_centavos: bigint | null;
  es_base: Generated<boolean>;
  es_compra_default: Generated<boolean>;
  es_venta_default: Generated<boolean>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  factor_por_peso_mg: bigint | null;
}

export interface Productos {
  id: Generated<string>;
  organizacion_id: string;
  categoria_id: string | null;
  nombre: string;
  descripcion: string | null;
  imagen_url: string | null;
  sku: string | null;
  codigo_barras: string | null;
  marca: string | null;
  precio_venta_centavos: Generated<bigint>;
  costo_unitario_centavos: Generated<bigint>;
  precio_mayoreo_centavos: bigint | null;
  cantidad_minima_mayoreo: string | null;
  tipo_venta: Generated<string>;
  unidad_venta: Generated<string>;
  unidad_variable: string | null;
  precio_por_unidad_variable_centavos: bigint | null;
  cantidad_minima_variable: string | null;
  cantidad_maxima_variable: string | null;
  incremento_variable: string | null;
  capacidad_contenedor_ml: string | null;
  porciones_por_contenedor: string | null;
  ml_por_porcion: string | null;
  nombre_porcion: string | null;
  precio_por_porcion_centavos: bigint | null;
  estrategia_consumo: Generated<string>;
  permite_venta_sin_stock: Generated<boolean>;
  stock_minimo: Generated<string>;
  visible_en_pos: Generated<boolean>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  insumo_base_id: string | null;
  utilidad_unitaria_centavos: bigint | null;
  margen_bp: bigint | null;
  area_preparacion: Generated<string>;
  visible_en_menu_digital: Generated<boolean>;
  visible_para_llevar: boolean | null;
  minutos_preparacion: number | null;
  notas: string | null;
  presets_variable: unknown;
  presets_porcion: unknown;
  tiempo_servicio_default: number | null;
  familia: Generated<string>;
  gramaje_shot: string | null;
  sellos_otorga: Generated<number>;
  presentacion_venta_id: string | null;
  controla_caducidad: Generated<boolean>;
  dias_alerta_caducidad: number | null;
  envase_producto_id: string | null;
  envases_por_unidad: number | null;
  tasa_iva_bp: Generated<number>;
  regimen_ieps: string | null;
  litros_por_unidad: string | null;
  linea_id: string | null;
  es_alta_rotacion: Generated<boolean>;
  requiere_serie: Generated<boolean>;
  ubicacion_id: string | null;
  foto_mostrador_url: string | null;
  es_continuo: Generated<boolean>;
  tipo_corte: string | null;
  merma_corte_default_base: Generated<bigint>;
  umbral_retazo_base: Generated<bigint>;
  peso_por_pieza_mg: bigint | null;
  tolerancia_peso_pct: Generated<string>;
  peso_calibrado_en: Date | null;
  peso_calibrado_por: string | null;
  destino: Generated<string>;
  factor_apertura: string | null;
  unidad_cabina: string | null;
  agotado_hasta: Date | null;
  solo_presets_variable: Generated<boolean>;
  fondo_tarjeta: string | null;
  orden_en_categoria: number | null;
  receta_rinde: Generated<string>;
  receta_version: Generated<number>;
  version: Generated<number>;
  estacion_preparacion_id: string | null;
  marcas: Generated<string[]>;
}

export interface Profesionales {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  empleo_id: string | null;
  nombre_completo: string;
  nombre_corto: string;
  foto_url: string | null;
  tipo_relacion: string;
  nivel: Generated<string>;
  color_agenda: string;
  regla_comision_id: string | null;
  activo: Generated<boolean>;
  orden_agenda: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface PropinasEntregadas {
  id: Generated<string>;
  organizacion_id: string;
  pago_id: string;
  movimiento_id: string | null;
  monto_centavos: bigint;
  creada_en: Generated<Date>;
  para: string | null;
}

export interface Proveedores {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  whatsapp: string | null;
  correo: string | null;
  direccion: string | null;
  notas: string | null;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  dia_visita: Generated<number[]>;
  frecuencia: Generated<string>;
  dias_credito: Generated<number>;
  acepta_canje: Generated<boolean>;
  monto_minimo_pedido_centavos: Generated<bigint>;
  dias_entrega: Generated<number>;
  acepta_garantias: Generated<boolean>;
  contacto_garantias: string | null;
  version: Generated<number>;
}

export interface RecetaPreparaciones {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  preparacion_id: string;
  cantidad: string;
  cantidad_capturada: string;
  merma_bp: Generated<number>;
  aplica_canal: string[] | null;
  orden: Generated<number>;
}

export interface Recetas {
  id: Generated<string>;
  organizacion_id: string;
  producto_id: string;
  insumo_id: string;
  cantidad: string;
  unidad: string;
  merma_bp: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  cantidad_capturada: string | null;
  unidad_capturada: string | null;
  activa: Generated<boolean>;
  notas: string | null;
  aplica_canal: string[] | null;
  sustituible_por_grupo_id: string | null;
  orden: Generated<number>;
}

export interface Recursos {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  nombre: string;
  tipo: string;
  capacidad: Generated<number>;
  activo: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface RecursosServicio {
  servicio_id: string;
  tipo_recurso: string;
  tramo: string;
  minutos: number | null;
}

export interface Redondeos {
  id: Generated<string>;
  organizacion_id: string;
  orden_id: string;
  tipo: string;
  importe_centavos: bigint;
  producto_especie_id: string | null;
  movimiento_stock_id: string | null;
  movimiento_caja_id: string | null;
  sesion_caja_id: string;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface RegimenesIeps {
  id: Generated<string>;
  clave: string;
  descripcion: string;
  cuota_centavos_por_litro: bigint | null;
  tasa_bp: number | null;
  vigente_desde: string;
  vigente_hasta: string | null;
  created_at: Generated<Date>;
}

export interface ReglasComision {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  version: Generated<number>;
  esquema: string;
  tasa_servicio_bp: Generated<number>;
  tasa_producto_bp: Generated<number>;
  tasa_venta_paquete_bp: Generated<number>;
  base: Generated<string>;
  sobre_iva: Generated<boolean>;
  material: Generated<string>;
  reparto: Generated<string>;
  rehacer_paga: Generated<boolean>;
  anticipo_perdido_paga: Generated<boolean>;
  escalones: unknown;
  tasa_cliente_casa_bp: number | null;
  tasa_cliente_propia_bp: number | null;
  vigente_desde: string;
  vigente_hasta: string | null;
  created_at: Generated<Date>;
  creada_por: string | null;
}

export interface RelevosAtencion {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  orden_id: string;
  empleado_id: string;
  desde: Date;
  hasta: Date | null;
  consumo_inicio_centavos: Generated<bigint>;
  consumo_fin_centavos: bigint | null;
  empleado_releva_id: string | null;
  created_at: Generated<Date>;
}

export interface Remisiones {
  id: Generated<string>;
  organizacion_id: string;
  orden_id: string;
  folio: string;
  cliente_id: string;
  obra_id: string | null;
  autorizado_id: string | null;
  nombre_firmante: string;
  autorizado_estaba_en_lista: boolean;
  firma_url: string | null;
  importe_centavos: bigint;
  saldo_documento_centavos: bigint;
  entregada_en: Generated<Date>;
  entregada_por: string | null;
}

export interface RentasEstacion {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  profesional_id: string;
  recurso_id: string | null;
  monto_centavos: bigint;
  periodicidad: string;
  dia_de_cobro: number;
  vigente_desde: string;
  vigente_hasta: string | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface RentasHerramienta {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  producto_id: string;
  cliente_id: string | null;
  nombre_libre: string | null;
  telefono_libre: string | null;
  piezas: number;
  tarifa_centavos: bigint;
  unidad_tarifa: string;
  deposito_centavos: Generated<bigint>;
  estado: Generated<string>;
  salio_en: Generated<Date>;
  compromiso_retorno: Date;
  volvio_en: Date | null;
  cobro_centavos: bigint | null;
  deposito_devuelto_centavos: bigint | null;
  danos: string | null;
  orden_id: string | null;
  empleado_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ReservasAjustes {
  sucursal_id: string;
  organizacion_id: string;
  estado: Generated<string>;
  publicada_en: Date | null;
  ajustes: unknown;
  version: Generated<number>;
  empleado_id: string;
  updated_at: Generated<Date>;
}

export interface ReservasAnticipos {
  reserva_id: string;
  organizacion_id: string;
  sucursal_id: string;
  orden_id: string | null;
  centavos: number;
  puesto_en: Date;
  usado_centavos: number | null;
  cerrado_en: Date | null;
  resuelto_en: Date | null;
  resolvio_id: string | null;
  nota: string | null;
}

export interface ReservasAvisosPago {
  organizacion_id: string;
  evento: string;
  referencia: string | null;
  suyo: string;
  que: string;
  centavos: number;
  recibido_en: Date;
  aplicado_en: Date | null;
}

export interface ReservasLinea {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  folio: string;
  estado: string;
  dia: string;
  desde: number;
  hasta: number;
  inicia: Date;
  personas: number;
  zona_id: string | null;
  mesa_id: string | null;
  la_eligio: Generated<boolean>;
  persona_id: string;
  nombre: string | null;
  telefono: string | null;
  respuestas: Generated<unknown>;
  pide: unknown;
  cancela: unknown;
  vence_en: Date | null;
  cambios: Generated<number>;
  vuelta: Generated<number>;
  intento_huella: string;
  cambio_huella: string | null;
  aviso: string;
  cuenta_id: string | null;
  sentada_en: string | null;
  ya_estaban: Generated<boolean>;
  creada_en: Generated<Date>;
  borrada_en: Date | null;
}

export interface ReservasMesa {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  mesa_id: string;
  dia: string;
  hora: string;
  nombre: string;
  personas: number;
  estado: Generated<string>;
  empleado_id: string;
  creada_en: Generated<Date>;
  cerrada_en: Date | null;
}

export interface ReservasOcupa {
  mesa_id: string;
  dia: string;
  cuarto: number;
  organizacion_id: string;
  reserva_id: string;
}

export interface ReservasPagos {
  id: Generated<string>;
  organizacion_id: string;
  reserva_id: string;
  tipo: string;
  con: string;
  centavos: number;
  llego_centavos: number | null;
  estado: Generated<string>;
  falta: string | null;
  suyo: string | null;
  corte_id: string | null;
  creado_en: Generated<Date>;
  cambiado_en: Generated<Date>;
}

export interface ReservasPersonas {
  id: Generated<string>;
  organizacion_id: string;
  telefono_huella: string;
  visitas: Generated<number>;
  faltas: Generated<number>;
  ultima_en: Generated<Date>;
  bloqueada_en: Date | null;
  bloqueada_por: string | null;
  bloqueada_sucursal_id: string | null;
}

export interface ResumenesDeCorte {
  id: Generated<bigint>;
  organizacion_id: string;
  sucursal_id: string;
  dia: string;
  sesion_caja_id: string | null;
  cajas: number;
  venta_centavos: bigint;
  efectivo_centavos: bigint;
  tarjeta_centavos: bigint;
  transferencia_centavos: bigint;
  anticipo_centavos: bigint;
  propina_centavos: bigint;
  diferencia_centavos: bigint;
  motivo: string | null;
  pendiente: unknown;
  empleado_id: string;
  creado_en: Date;
}

export interface SaldosComisionista {
  organizacion_id: string;
  comisionista_id: string;
  saldo_centavos: Generated<bigint>;
  comision_acumulada_centavos: Generated<bigint>;
  ultima_entrega_en: Date | null;
  actualizado_en: Generated<Date>;
}

export interface SeccionesCerradas {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  zona_id: string;
  empleado_id: string;
  desde: Generated<Date>;
  hasta: Date | null;
  empleado_abre_id: string | null;
}

export interface Servicios {
  producto_id: string;
  organizacion_id: string;
  duracion_activa_1_min: number;
  duracion_pasiva_min: Generated<number>;
  duracion_activa_2_min: Generated<number>;
  duracion_cierre_min: Generated<number>;
  pasivo_intercalable: Generated<boolean>;
  requiere_estacion: Generated<boolean>;
  formula_base: unknown;
  regla_comision_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface ServiciosMostrador {
  id: Generated<string>;
  organizacion_id: string;
  orden_linea_id: string;
  tipo: string;
  mano_obra_centavos: bigint;
  parametros: Generated<unknown>;
  consumos: Generated<unknown>;
  empleado_id: string | null;
  created_at: Generated<Date>;
}

export interface ServiciosProfesional {
  servicio_id: string;
  profesional_id: string;
  organizacion_id: string;
  precio_centavos: bigint | null;
  factor_duracion_bp: Generated<number>;
  created_at: Generated<Date>;
}

export interface Sesiones {
  sid: string;
  organizacion_id: string;
  empleo_id: string;
  creada_en: Generated<Date>;
  expira_en: Date;
  revocada_en: Date | null;
  terminal_id: string | null;
}

export interface SesionesCaja {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  terminal_id: string;
  empleado_abre_id: string;
  empleado_cierra_id: string | null;
  abierta_en: Generated<Date>;
  cerrada_en: Date | null;
  estado: Generated<string>;
  fondo_inicial_centavos: Generated<bigint>;
  efectivo_contado_centavos: bigint | null;
  efectivo_retirado_centavos: bigint | null;
  notas_cierre: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  serie: Generated<string>;
  folio: bigint | null;
  fondo_esperado_centavos: Generated<bigint>;
  notas_apertura: string | null;
  fondo_monedas_centavos: Generated<bigint>;
  fondo_chicos_centavos: Generated<bigint>;
  fondo_grandes_centavos: Generated<bigint>;
  bote_contado_centavos: bigint | null;
  turno: string | null;
  efectivo_esperado_centavos: bigint | null;
  diferencia_centavos: bigint | null;
  saldo_recargas_apertura_centavos: Generated<bigint>;
  saldo_recargas_cierre_centavos: bigint | null;
  lugar: number | null;
  dia_de_trabajo: string | null;
  viene_de_id: string | null;
  nombre_de_caja: string | null;
  primer_conteo_centavos: bigint | null;
  primer_conteo_esperado_centavos: bigint | null;
  primer_conteo_en: Date | null;
  fondo_del_equipo_centavos: bigint | null;
  del_equipo_centavos: bigint | null;
  falta_para_el_fondo_centavos: bigint | null;
  billetes: unknown;
}

export interface SesionesPaquete {
  id: Generated<string>;
  organizacion_id: string;
  paquete_id: string;
  cita_servicio_id: string | null;
  numero: number;
  consumida_en: Generated<Date>;
  consumida_por: string | null;
}

export interface SolicitudesQr {
  id: Generated<string>;
  organizacion_id: string;
  mesa_id: string;
  orden_id: string | null;
  tipo: string;
  estado: Generated<string>;
  atendida_en: Date | null;
  resuelta_en: Date | null;
  empleado_atiende_id: string | null;
  empleado_destino_id: string | null;
  ruteo_modo: Generated<string>;
  origen: Generated<string>;
  token_mesa: string | null;
  notas: string | null;
  subtotal_consumo_centavos: bigint | null;
  propina_sugerida_centavos: bigint | null;
  propina_sugerida_bp: number | null;
  propina_tipo: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Sucursales {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  cajas_simultaneas: Generated<number>;
}

export interface TelefonosDeCocina {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  estacion_id: string;
  codigo_huella: string;
  codigo_vence_en: Date;
  llave_huella: string | null;
  aparato: string | null;
  conectado_en: Date | null;
  dia: string | null;
  visto_en: Date | null;
  desconectado_en: Date | null;
  empleado_conecto_id: string | null;
  created_at: Generated<Date>;
}

export interface TelefonosDeCocinaIntentos {
  telefono_id: string;
  intento: string;
  created_at: Generated<Date>;
}

export interface TelefonoAparatos {
  id: Generated<string>;
  organizacion_id: string;
  llave_huella: string;
  telefono: string | null;
  vence_en: Date;
  olvidado_en: Date | null;
  created_at: Generated<Date>;
}

export interface TelefonoCodigos {
  id: Generated<string>;
  organizacion_id: string;
  telefono_huella: string;
  telefono: string | null;
  codigo_huella: string;
  intentos: Generated<number>;
  intento_huella: string;
  termina: string;
  vence_en: Date;
  usado_en: Date | null;
  muerto_en: Date | null;
  created_at: Generated<Date>;
}

export interface Terminales {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  nombre: string;
  device_token_hash: string | null;
  codigo_enrolamiento_hash: string | null;
  codigo_expira_en: Date | null;
  enrolada_en: Date | null;
  ultima_actividad: Date | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  tipo: string | null;
  sistema: string | null;
  conectado: unknown;
  sin_mandar: Generated<number>;
  lugar_de_caja: number | null;
  prueba_de: string | null;
  prueba_pedida_en: Date | null;
  version: Generated<number>;
}

export interface TomaConteos {
  id: Generated<string>;
  toma_id: string;
  insumo_id: string;
  esperado: string;
  contado: string;
  unidad: string;
  contado_en: Generated<Date>;
  empleado_id: string | null;
  capturas: Generated<unknown>;
  movimiento_ajuste_id: string | null;
}

export interface TomasInventario {
  id: Generated<string>;
  organizacion_id: string;
  almacen_id: string;
  estado: Generated<string>;
  iniciada_en: Generated<Date>;
  cerrada_en: Date | null;
  empleado_id: string | null;
  zona_id: string | null;
}

export interface TopesDescuento {
  organizacion_id: string;
  rol: string;
  tope_centavos: Generated<bigint>;
  tope_bp: Generated<number>;
  actualizado_en: Generated<Date>;
  empleado_id: string | null;
}

export interface TraspasoLineas {
  id: Generated<string>;
  traspaso_id: string;
  insumo_id: string;
  cantidad: string;
  unidad: string;
  cantidad_recibida: string | null;
}

export interface Traspasos {
  id: Generated<string>;
  organizacion_id: string;
  almacen_origen: string;
  almacen_destino: string;
  estado: Generated<string>;
  motivo: string | null;
  empleado_id: string | null;
  enviado_en: Date | null;
  recibido_en: Date | null;
  created_at: Generated<Date>;
}

export interface Ubicaciones {
  id: Generated<string>;
  organizacion_id: string;
  almacen_id: string;
  codigo: string;
  descripcion: string | null;
  zona_id: string | null;
  orden_recorrido: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
}

export interface UnionMesaMiembros {
  union_id: string;
  mesa_id: string;
  orden_absorbida_id: string | null;
  union_abierta: Generated<boolean>;
  posicion_x_original: number | null;
  posicion_y_original: number | null;
}

export interface UnionesMesa {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string;
  mesa_principal_id: string;
  orden_id: string | null;
  abierta_en: Generated<Date>;
  cerrada_en: Date | null;
  empleado_id: string;
  empleado_cierra_id: string | null;
  principal_x_original: number | null;
  principal_y_original: number | null;
}

export interface ValuacionLineas {
  valuacion_id: string;
  insumo_id: string;
  cantidad: string;
  costo_unitario_centavos: bigint;
  valor_centavos: bigint;
  costo_exacto_dmc: Generated<bigint>;
}

export interface ValuacionesInventario {
  id: Generated<string>;
  organizacion_id: string;
  almacen_id: string | null;
  metodo: string;
  tomada_en: Generated<Date>;
  valor_centavos: bigint;
  articulos: number;
  empleado_id: string | null;
}

export interface VocabularioNegocio {
  organizacion_id: string;
  entidad: string;
  singular: string;
  plural: string;
  genero: string;
  empleado_id: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Zonas {
  id: Generated<string>;
  organizacion_id: string;
  nombre: string;
  orden: Generated<number>;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  sucursal_id: string | null;
  piso_id: string | null;
}

export interface ZonasAnaquel {
  id: Generated<string>;
  organizacion_id: string;
  sucursal_id: string | null;
  nombre: string;
  orden: Generated<number>;
  dias_entre_conteos: Generated<number>;
  ultimo_conteo_en: Date | null;
  activa: Generated<boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Esquema {
  almacenes: Almacenes;
  anticipos_cita: AnticiposCita;
  aplicaciones_pago: AplicacionesPago;
  auditoria: Auditoria;
  autorizaciones_descuento: AutorizacionesDescuento;
  autorizados_cuenta: AutorizadosCuenta;
  bitacora_sincronizacion: BitacoraSincronizacion;
  bloqueos_agenda: BloqueosAgenda;
  caducidades: Caducidades;
  cajas: Cajas;
  cambios_de_billetes: CambiosDeBilletes;
  carrito_mesa_lineas: CarritoMesaLineas;
  carritos_mesa: CarritosMesa;
  categorias: Categorias;
  categorias_de_gasto: CategoriasDeGasto;
  cita_recursos: CitaRecursos;
  cita_servicios: CitaServicios;
  citas: Citas;
  clientes: Clientes;
  cobros_renta: CobrosRenta;
  codigos_impresos: CodigosImpresos;
  codigos_tandas: CodigosTandas;
  comanda_items: ComandaItems;
  comandas: Comandas;
  comandos_ejecutados: ComandosEjecutados;
  comisiones_causadas: ComisionesCausadas;
  comisionistas: Comisionistas;
  compra_lineas: CompraLineas;
  compras: Compras;
  configuracion: Configuracion;
  consentimientos: Consentimientos;
  consumos_internos: ConsumosInternos;
  conteos_de_insumo: ConteosDeInsumo;
  conteos_denominacion: ConteosDenominacion;
  cortes_corregidos: CortesCorregidos;
  cortes_material: CortesMaterial;
  cortes_turno: CortesTurno;
  cotizacion_eventos: CotizacionEventos;
  cotizacion_lineas: CotizacionLineas;
  cotizaciones: Cotizaciones;
  credenciales_pin: CredencialesPin;
  cuotas_archivos: CuotasArchivos;
  demostracion: Demostracion;
  demostracion_cuentas: DemostracionCuentas;
  demostracion_marcha: DemostracionMarcha;
  depositos_envase: DepositosEnvase;
  devoluciones: Devoluciones;
  devoluciones_lineas: DevolucionesLineas;
  dispositivos_mesa: DispositivosMesa;
  documentos_credito: DocumentosCredito;
  documentos_por_pagar: DocumentosPorPagar;
  empleos: Empleos;
  enlaces_publicos: EnlacesPublicos;
  equivalencias: Equivalencias;
  esquema_propina_puntos: EsquemaPropinaPuntos;
  esquemas_propina: EsquemasPropina;
  estaciones_preparacion: EstacionesPreparacion;
  eventos_mesa: EventosMesa;
  existencias: Existencias;
  expedientes_belleza: ExpedientesBelleza;
  fidelidad_caras: FidelidadCaras;
  fidelidad_lecturas: FidelidadLecturas;
  fidelidad_movimientos: FidelidadMovimientos;
  fidelidad_pases: FidelidadPases;
  fidelidad_programas: FidelidadProgramas;
  fidelidad_tarjetas: FidelidadTarjetas;
  fidelidad_usados: FidelidadUsados;
  folios: Folios;
  formulas_aplicadas: FormulasAplicadas;
  fotos_expediente: FotosExpediente;
  garantias_proveedor: GarantiasProveedor;
  gastos: Gastos;
  gastos_fijos: GastosFijos;
  horarios_profesional: HorariosProfesional;
  identidades: Identidades;
  imagenes: Imagenes;
  insumo_presentaciones: InsumoPresentaciones;
  insumos: Insumos;
  lealtad_movimientos: LealtadMovimientos;
  lealtad_saldos: LealtadSaldos;
  limite_tasa: LimiteTasa;
  lineas: Lineas;
  lineas_lista_trabajo: LineasListaTrabajo;
  liquidacion_propina_beneficiarios: LiquidacionPropinaBeneficiarios;
  liquidaciones: Liquidaciones;
  liquidaciones_propina: LiquidacionesPropina;
  lista_espera: ListaEspera;
  lista_espera_citas: ListaEsperaCitas;
  listas_trabajo: ListasTrabajo;
  llamados_pedido: LlamadosPedido;
  lotes_grano: LotesGrano;
  menu_qr_secciones: MenuQrSecciones;
  mapas_de_siempre: MapasDeSiempre;
  mesas: Mesas;
  mesas_fuera_de_servicio: MesasFueraDeServicio;
  modificador_opciones: ModificadorOpciones;
  modificadores: Modificadores;
  motivos_merma: MotivosMerma;
  movimientos_caja: MovimientosCaja;
  movimientos_cuenta: MovimientosCuenta;
  movimientos_propina: MovimientosPropina;
  movimientos_stock: MovimientosStock;
  no_shows: NoShows;
  notas_mostrador: NotasMostrador;
  obras: Obras;
  opcion_gasta: OpcionGasta;
  operaciones: Operaciones;
  operaciones_comision: OperacionesComision;
  orden_linea_modificadores: OrdenLineaModificadores;
  orden_lineas: OrdenLineas;
  ordenes: Ordenes;
  organizacion_modulos: OrganizacionModulos;
  organizaciones: Organizaciones;
  pagos: Pagos;
  pagos_a_proveedor: PagosAProveedor;
  pagos_credito: PagosCredito;
  pagos_de_papeles: PagosDePapeles;
  paquetes_vendidos: PaquetesVendidos;
  partes_cuenta: PartesCuenta;
  pasivos_terceros: PasivosTerceros;
  pedidos_anticipados: PedidosAnticipados;
  personas: Personas;
  piezas_abiertas: PiezasAbiertas;
  pisos: Pisos;
  plantillas_compra: PlantillasCompra;
  plantillas_gasto: PlantillasGasto;
  portal_intentos: PortalIntentos;
  portal_lugares: PortalLugares;
  portal_renglones: PortalRenglones;
  portal_rondas: PortalRondas;
  portal_visitas: PortalVisitas;
  precios_cambiados: PreciosCambiados;
  preparacion_renglones: PreparacionRenglones;
  preparaciones: Preparaciones;
  presencias_turno: PresenciasTurno;
  producto_atributos: ProductoAtributos;
  producto_medidas: ProductoMedidas;
  producto_modificadores: ProductoModificadores;
  producto_presentaciones: ProductoPresentaciones;
  productos: Productos;
  profesionales: Profesionales;
  propinas_entregadas: PropinasEntregadas;
  proveedores: Proveedores;
  receta_preparaciones: RecetaPreparaciones;
  recetas: Recetas;
  recursos: Recursos;
  recursos_servicio: RecursosServicio;
  redondeos: Redondeos;
  regimenes_ieps: RegimenesIeps;
  reglas_comision: ReglasComision;
  relevos_atencion: RelevosAtencion;
  remisiones: Remisiones;
  rentas_estacion: RentasEstacion;
  rentas_herramienta: RentasHerramienta;
  reservas_ajustes: ReservasAjustes;
  reservas_anticipos: ReservasAnticipos;
  reservas_avisos_pago: ReservasAvisosPago;
  reservas_linea: ReservasLinea;
  reservas_mesa: ReservasMesa;
  reservas_ocupa: ReservasOcupa;
  reservas_pagos: ReservasPagos;
  reservas_personas: ReservasPersonas;
  resumenes_de_corte: ResumenesDeCorte;
  saldos_comisionista: SaldosComisionista;
  secciones_cerradas: SeccionesCerradas;
  servicios: Servicios;
  servicios_mostrador: ServiciosMostrador;
  servicios_profesional: ServiciosProfesional;
  sesiones: Sesiones;
  sesiones_caja: SesionesCaja;
  sesiones_paquete: SesionesPaquete;
  solicitudes_qr: SolicitudesQr;
  sucursales: Sucursales;
  telefonos_de_cocina: TelefonosDeCocina;
  telefonos_de_cocina_intentos: TelefonosDeCocinaIntentos;
  telefono_aparatos: TelefonoAparatos;
  telefono_codigos: TelefonoCodigos;
  terminales: Terminales;
  toma_conteos: TomaConteos;
  tomas_inventario: TomasInventario;
  topes_descuento: TopesDescuento;
  traspaso_lineas: TraspasoLineas;
  traspasos: Traspasos;
  ubicaciones: Ubicaciones;
  union_mesa_miembros: UnionMesaMiembros;
  uniones_mesa: UnionesMesa;
  valuacion_lineas: ValuacionLineas;
  valuaciones_inventario: ValuacionesInventario;
  vocabulario_negocio: VocabularioNegocio;
  zonas: Zonas;
  zonas_anaquel: ZonasAnaquel;
}

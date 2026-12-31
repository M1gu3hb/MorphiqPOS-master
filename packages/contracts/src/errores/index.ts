/**
 * Errores tipados del dominio.
 *
 * `04-ARQUITECTURA §3` — "Errores tipados: `ErrorDominio` con codigo estable,
 * nunca strings libres."
 *
 * El codigo es lo que viaja: a la interfaz para traducir el mensaje, a la
 * auditoria para poder contar cuantas veces pasa, y a las pruebas para afirmar
 * *que* fallo y no solo *que* fallo algo. Un `throw new Error('total invalido')`
 * no sirve para ninguna de las tres cosas.
 */

/** Codigos estables. Nunca se renombra uno: se marca obsoleto y se agrega otro. */
export const CODIGOS_ERROR = {
  // --- catálogo e inventario ---
  CANTIDAD_INVALIDA: 'CANTIDAD_INVALIDA',
  UNIDAD_INCOMPATIBLE: 'UNIDAD_INCOMPATIBLE',
  CATALOGO_INVALIDO: 'CATALOGO_INVALIDO',
  /** DP-9.1 · Un platillo nuevo sin área y sin de dónde aprenderla: alguien la elige. */
  AREA_DE_PREPARACION_REQUERIDA: 'AREA_DE_PREPARACION_REQUERIDA',
  INVENTARIO_INVALIDO: 'INVENTARIO_INVALIDO',
  STOCK_INSUFICIENTE: 'STOCK_INSUFICIENTE',
  CONFIGURACION_INVALIDA: 'CONFIGURACION_INVALIDA',
  CONFIGURACION_CONFLICTO: 'CONFIGURACION_CONFLICTO',
  // --- dinero ---
  /** Se intento construir un importe que no es un entero de centavos. */
  DINERO_NO_ENTERO: 'DINERO_NO_ENTERO',
  /** El texto recibido no representa un importe. */
  DINERO_TEXTO_INVALIDO: 'DINERO_TEXTO_INVALIDO',
  /** Se pidio repartir en un numero de partes que no es un entero positivo. */
  DINERO_PARTES_INVALIDAS: 'DINERO_PARTES_INVALIDAS',
  /** Se pidio un redondeo con divisor cero. */
  DINERO_DIVISOR_CERO: 'DINERO_DIVISOR_CERO',
  /** Los puntos base de un porcentaje no son un entero. */
  DINERO_PORCENTAJE_INVALIDO: 'DINERO_PORCENTAJE_INVALIDO',
  /** Un importe que no puede ser negativo llegó negativo: sumarlo bajaría la cuenta sin decirlo. */
  IMPORTE_INVALIDO: 'IMPORTE_INVALIDO',

  // --- venta y caja (F1.1 carril A) ---
  /** No hay terminal enrolada: sin ella no se puede vender ni abrir caja. */
  VENTA_SIN_TERMINAL: 'VENTA_SIN_TERMINAL',
  /** El producto no existe, esta archivado, o es de otra organizacion. */
  PRODUCTO_NO_ENCONTRADO: 'PRODUCTO_NO_ENCONTRADO',
  /** DP-15 · El platillo está marcado agotado del día: hoy no entra a ninguna cuenta. */
  PRODUCTO_AGOTADO: 'PRODUCTO_AGOTADO',
  /**
   * DP-18 · M6 · Una opción que resta dejaría el platillo en $0 o menos: se rechaza al guardar el
   * grupo, al asignarlo y, si el precio del platillo bajó después, al vender.
   */
  OPCION_DEJA_SIN_PRECIO: 'OPCION_DEJA_SIN_PRECIO',
  ORDEN_NO_ENCONTRADA: 'ORDEN_NO_ENCONTRADA',
  /** La orden ya se cobro o se cancelo. R14: no hay `update` libre de estado. */
  ORDEN_NO_EDITABLE: 'ORDEN_NO_EDITABLE',
  ORDEN_VACIA: 'ORDEN_VACIA',
  /**
   * DP-25 · Pedir la cuenta con platillos que no se han entregado. NO es un fallo: es el aviso que
   * el servidor da ANTES de pedirla, con la lista por estación en `datos.pendientes`. Se pide de
   * todos modos reenviando la confirmación explícita (`aunConPendientes`).
   */
  CUENTA_CON_PENDIENTES: 'CUENTA_CON_PENDIENTES',
  /**
   * F-321 · La división de una cuenta no reparte exactamente lo que había.
   *
   * Código propio y no `ORDEN_NO_EDITABLE` porque la cuenta SÍ es editable: lo
   * que está mal es el reparto —sobran o faltan unidades, o las partes no suman
   * la madre—. La pantalla necesita distinguirlos: uno se corrige cambiando el
   * reparto, el otro no se corrige.
   */
  DIVISION_NO_CUADRA: 'DIVISION_NO_CUADRA',
  LINEA_NO_ENCONTRADA: 'LINEA_NO_ENCONTRADA',
  /** Lo que suman los pagos no es lo que cuesta la orden. */
  PAGO_NO_CUADRA: 'PAGO_NO_CUADRA',
  /** El cliente no dio suficiente efectivo para el importe de ese renglon. */
  EFECTIVO_INSUFICIENTE: 'EFECTIVO_INSUFICIENTE',
  /** El total que traia la pantalla ya no es el vigente. */
  TOTAL_DESACTUALIZADO: 'TOTAL_DESACTUALIZADO',
  CAJA_CERRADA: 'CAJA_CERRADA',
  CAJA_YA_ABIERTA: 'CAJA_YA_ABIERTA',
  /** DP-26 · La caja se abrió en otro día de trabajo: no cobra hasta hacer su corte. */
  CAJA_PENDIENTE_DE_CORTE: 'CAJA_PENDIENTE_DE_CORTE',
  /**
   * DP-15.1 · Ese tipo de movimiento del cajón no es de este rol (la cajera sólo saca retiros;
   * el gasto, el depósito y el ajuste son de gerencia, administración y dueño).
   */
  MOVIMIENTO_NO_PERMITIDO: 'MOVIMIENTO_NO_PERMITIDO',
  /** El corte no existe, o es de otra organización, que se ve igual. */
  CORTE_NO_ENCONTRADO: 'CORTE_NO_ENCONTRADO',
  /**
   * Se intentó eliminar un corte al que todavía apunta algo.
   *
   * Ventas, pagos, movimientos que no son la apertura, gastos, cortes de turno
   * o liquidaciones de propina. El mensaje dice QUÉ y CUÁNTO: «ese corte tiene
   * 34 ventas registradas». Sin este código el comando reutilizaba
   * `MESA_NO_LIBERABLE`, cuya regla es la misma pero cuyo nombre habla de mesas,
   * y `auditoria.datos.regla` guardaba un código que mentía sobre lo ocurrido.
   */
  CORTE_NO_ELIMINABLE: 'CORTE_NO_ELIMINABLE',

  // --- restaurante: mesas, comandas y preparación (F1-02 E6) ---
  /** La mesa no existe, está dada de baja, o es de otra organización. */
  MESA_NO_ENCONTRADA: 'MESA_NO_ENCONTRADA',
  /**
   * Ya hay una venta viva en esa mesa.
   *
   * Lo impone la base con `ordenes_una_activa_por_mesa` (F1-04 §35.5). El
   * código existe para que ese 23505 llegue al mesero como «esa mesa ya está
   * abierta» y no como un 500 sin explicación.
   */
  MESA_YA_ABIERTA: 'MESA_YA_ABIERTA',
  /**
   * DP-25 · Parte 9 · Crear o editar una mesa con el número de otra mesa activa.
   * Lo impone `mesas_numero_unico` (183); ese 23505 se traduce en vez de dejarlo en 500.
   */
  MESA_NUMERO_REPETIDO: 'MESA_NUMERO_REPETIDO',
  /** Se intentó liberar una mesa cuya venta todavía no se ha cobrado. */
  MESA_NO_LIBERABLE: 'MESA_NO_LIBERABLE',
  /** La mesa no tiene gente, pero no se puede apartar: está reservada, fuera de servicio, o no caben. */
  MESA_NO_DISPONIBLE: 'MESA_NO_DISPONIBLE',
  /** Ese grupo ya no está en la lista de espera: se sentó, se fue o es de otro día. */
  GRUPO_YA_NO_ESPERA: 'GRUPO_YA_NO_ESPERA',
  /** DP-9.6 · Las mesas de la unión no quedaron pegadas, son de otra zona, o son medio salón. */
  UNION_DE_MESAS_INVALIDA: 'UNION_DE_MESAS_INVALIDA',
  /** DP-9.6 · Liberar la principal de una unión pide decidir: ¿separar o dejarlas unidas? */
  MESA_UNIDA_SIN_DECISION: 'MESA_UNIDA_SIN_DECISION',
  /** DP-15.1 · La zona no existe o es de otro negocio (se ven igual). */
  ZONA_NO_ENCONTRADA: 'ZONA_NO_ENCONTRADA',
  /** DP-15.1 · No se desactiva una zona con mesas ocupadas, con cuenta abierta o unidas. */
  ZONA_CON_MESAS_OCUPADAS: 'ZONA_CON_MESAS_OCUPADAS',
  /** DP-15.1 · Reactivar la zona chocaría con otra zona activa o con el número de una mesa. */
  ZONA_NO_REACTIVABLE: 'ZONA_NO_REACTIVABLE',
  COMANDA_NO_ENCONTRADA: 'COMANDA_NO_ENCONTRADA',
  /** El estado pedido no sigue a la tabla de transiciones, o retrocede. */
  TRANSICION_INVALIDA: 'TRANSICION_INVALIDA',
  /** No hay estación de preparación a la que mandar la comanda, ni general. */
  ESTACION_NO_ENCONTRADA: 'ESTACION_NO_ENCONTRADA',
  /**
   * El código del teléfono de una estación de cocina ya no sirve (DP-9.4): firma mala, de otro
   * negocio, de otro día, revocado por uno más nuevo o de una estación apagada. Un solo código
   * para todo, a propósito: quien prueba códigos no aprende qué falló.
   */
  TELEFONO_DE_COCINA_INVALIDO: 'TELEFONO_DE_COCINA_INVALIDO',
  /** Un cocinero con estación fija quiso conectar el teléfono de otra (DP-9.4). */
  ESTACION_AJENA: 'ESTACION_AJENA',
  /**
   * Se intentó crear una segunda estación GENERAL.
   *
   * Sólo puede haber una: es a donde van las comandas que no encuentran
   * estación propia (regla 10). Lo impone el índice único parcial
   * `estaciones_una_general` de la migración 046; este código existe para que
   * ese 23505 llegue al cocinero como una frase.
   */
  ESTACION_YA_EXISTE: 'ESTACION_YA_EXISTE',
  /** Un cambio a la cocina que no se puede: quitar la general, una estación de más, minutos al revés. */
  CAMBIO_DE_COCINA_INVALIDO: 'CAMBIO_DE_COCINA_INVALIDO',

  // --- restaurante: compras, gastos y propinas (F1-02 E4-5 y E6-7) ---
  PROVEEDOR_NO_ENCONTRADO: 'PROVEEDOR_NO_ENCONTRADO',
  /** La compra no existe, o es de otra organización. */
  COMPRA_NO_ENCONTRADA: 'COMPRA_NO_ENCONTRADA',
  /**
   * La compra no se puede registrar tal como viene.
   *
   * Cubre la línea sin equivalencia —sin ella, «3 cajas» no se puede auditar
   * seis meses después (F1-04 §23.1)— y la conversión que no cuadra.
   */
  COMPRA_INVALIDA: 'COMPRA_INVALIDA',
  GASTO_INVALIDO: 'GASTO_INVALIDO',
  PLANTILLA_NO_ENCONTRADA: 'PLANTILLA_NO_ENCONTRADA',
  /** Se intentó liquidar una propina que ya está liquidada. */
  PROPINA_YA_LIQUIDADA: 'PROPINA_YA_LIQUIDADA',
  /**
   * DP-21 · Esa pantalla no elige la propina en este negocio (Configuración → Ventas y cobro →
   * Propinas: «¿Quién puede elegir la propina?»).
   */
  PROPINA_NO_PERMITIDA: 'PROPINA_NO_PERMITIDA',
  /** El rango no tiene propinas pendientes, o está al revés. */
  LIQUIDACION_INVALIDA: 'LIQUIDACION_INVALIDA',

  // --- portal QR público (F1-02 E7) ---
  /** El token de la mesa no existe, está desactivado, o caducó. */
  QR_TOKEN_INVALIDO: 'QR_TOKEN_INVALIDO',
  /** El portal está apagado para este negocio. */
  QR_PORTAL_CERRADO: 'QR_PORTAL_CERRADO',
  /** Ya hay una solicitud pendiente de ese tipo en esa mesa (D-17). */
  QR_SOLICITUD_DUPLICADA: 'QR_SOLICITUD_DUPLICADA',
  /** Demasiadas peticiones desde el mismo código en poco tiempo. */
  QR_DEMASIADAS_PETICIONES: 'QR_DEMASIADAS_PETICIONES',
  /** DP-9.5 · Mesa de dos o más: el envío del carrito compartido pide «¿Ya pidieron todos?». */
  QR_CARRITO_SIN_CONFIRMAR: 'QR_CARRITO_SIN_CONFIRMAR',
  /** DP-9.5 · Cada quien quita lo suyo: esa línea la agregó otro teléfono (o ya no está). */
  QR_LINEA_AJENA: 'QR_LINEA_AJENA',
  /** DP-9.5 · El carrito de la mesa llegó a su tope de líneas. */
  QR_CARRITO_LLENO: 'QR_CARRITO_LLENO',
  /** DP-12.2 · Sólo el mesero manda a cocina: el comensal lo llama para confirmar. */
  QR_SOLO_EL_MESERO_ENVIA: 'QR_SOLO_EL_MESERO_ENVIA',
  /** DP-12.2 · Los comensales envían, pero la mesa está cerrada y no la pueden abrir. */
  QR_PIDE_QUE_TE_ATIENDAN: 'QR_PIDE_QUE_TE_ATIENDAN',
  /** DP-12.2 · No hay nada en el carrito que confirmar. */
  QR_CARRITO_VACIO: 'QR_CARRITO_VACIO',
  /** DP-12.2 · El mesero envía el carrito de una mesa sin cuenta: primero se abre. */
  CARRITO_SIN_CUENTA: 'CARRITO_SIN_CUENTA',
  /** DP-12.2 · Esa línea ya no está en el carrito de la mesa (otro la quitó o ya salió). */
  CARRITO_LINEA_NO_ENCONTRADA: 'CARRITO_LINEA_NO_ENCONTRADA',
  /** DP-13.3 · El id del teléfono no lo firmó el servidor: la pantalla pide uno y reintenta. */
  QR_TELEFONO_NO_RECONOCIDO: 'QR_TELEFONO_NO_RECONOCIDO',
  /** DP-13.3 · La cuenta ya se pidió: el comensal no envía, su mesero lo revisa (un estado, no un fallo). */
  QR_CUENTA_PEDIDA: 'QR_CUENTA_PEDIDA',
  /** DP-13.3 · El mesero quiere enviar a una cuenta ya pedida sin reabrirla expresamente. */
  CARRITO_CUENTA_PEDIDA: 'CARRITO_CUENTA_PEDIDA',
  /** DP-13.3 · La cuenta pedida ya tiene pagos: no se reabre para mandarle más platillos. */
  CARRITO_CUENTA_CON_PAGOS: 'CARRITO_CUENTA_CON_PAGOS',
  PEDIDO_YA_SALIO: 'PEDIDO_YA_SALIO',
  /** El portal no se enciende sin nada que enseñar. */
  PORTAL_SIN_CARTA: 'PORTAL_SIN_CARTA',
  /**
   * El aviso no existe, o es de otra organización, que se ve igual.
   *
   * Es el lado del PERSONAL: `restaurante.atender_solicitud`.
   */
  SOLICITUD_NO_ENCONTRADA: 'SOLICITUD_NO_ENCONTRADA',

  // --- mantenimiento destructivo (F1-02 E10-4) ---
  /**
   * La confirmación no coincide.
   *
   * Se compara contra el NOMBRE DEL NEGOCIO leído en el servidor, no contra una
   * constante impresa en la pantalla.
   */
  MANTENIMIENTO_NO_CONFIRMADO: 'MANTENIMIENTO_NO_CONFIRMADO',

  // --- accesos (C-05, C-06) ---
  /** El empleado o la terminal no existen DENTRO de la organizacion de quien pide. */
  ACCESO_NO_ENCONTRADO: 'ACCESO_NO_ENCONTRADO',
  /**
   * Se intentó dar de alta —o modificar— a alguien de un puesto que quien
   * manda no puede repartir.
   *
   * Es la guarda contra la escalada: sin ella, un administrador se crea un
   * usuario `dueno`, entra con él y ya no hay nada por encima suyo. Que la
   * pantalla no ofrezca ese puesto no cuenta: el botón se salta con la consola.
   */
  PUESTO_NO_OTORGABLE: 'PUESTO_NO_OTORGABLE',
  /** El puesto que llegó no es ninguno de los siete del sistema. */
  PUESTO_INVALIDO: 'PUESTO_INVALIDO',
  /** DP-14.2 · El negocio apagó los descuentos (Configuración → Descuentos). */
  DESCUENTOS_APAGADOS: 'DESCUENTOS_APAGADOS',
  /** El descuento es de cero, negativo o mayor que la cuenta. */
  DESCUENTO_INVALIDO: 'DESCUENTO_INVALIDO',
  /**
   * DP-14.2 · La autorización con PIN ya se usó: sirve para UN descuento, y otro necesita que
   * el supervisor teclee su PIN otra vez.
   */
  AUTORIZACION_USADA: 'AUTORIZACION_USADA',

  /** DP-14.6 · Un platillo con un grupo de opciones obligatorio llegó sin su elección. */
  OPCION_OBLIGATORIA: 'OPCION_OBLIGATORIA',
  /** DP-14.6 · La elección trae una opción o un grupo que no es del platillo, o repetida. */
  OPCION_NO_VALIDA: 'OPCION_NO_VALIDA',
  /** DP-14 · ronda 2 · Otra terminal de la sucursal ya se llama así (Configuración → Caja). */
  TERMINAL_NOMBRE_REPETIDO: 'TERMINAL_NOMBRE_REPETIDO',
  /** DP-14 · ronda 2 · Esa terminal no es de esta sucursal (o no existe). */
  TERMINAL_NO_ENCONTRADA: 'TERMINAL_NO_ENCONTRADA',

  // --- la tarjeta de cliente frecuente ---
  /** No se pudo sumar, canjear o leer. Cuál de todas, en `datos.porque`. */
  FIDELIDAD: 'FIDELIDAD',

  // --- las páginas de los clientes ---
  /** Esa dirección ya es, o fue, de otra sucursal o de otro negocio. */
  ENLACE_OCUPADO: 'ENLACE_OCUPADO',
  /** No se pudo hacer eso con una reserva en línea, o con sus ajustes. Por qué, en `datos.porque`. */
  RESERVA_EN_LINEA: 'RESERVA_EN_LINEA',

  // --- lo que pide un porqué ---
  /** Falta decir por qué: cancelar, dar una cortesía, mover el cajón, sacar una mesa de servicio. */
  MOTIVO_OBLIGATORIO: 'MOTIVO_OBLIGATORIO',

  // --- clientes ---
  /** No existe, se borró, se unió a otro o es de otro negocio: se ven igual. */
  CLIENTE_NO_ENCONTRADO: 'CLIENTE_NO_ENCONTRADO',
  /** Ese teléfono ya es de otro cliente. Se usa el que está, se unen o se dejan los dos: lo decide quien lo pide. */
  CLIENTE_YA_ESTA: 'CLIENTE_YA_ESTA',

  // --- entrar ---
  /** Ese PIN ya lo usa otra persona del negocio: aquí se entra sólo con el PIN. */
  PIN_REPETIDO: 'PIN_REPETIDO',
  /** Son cifras seguidas o la misma cuatro veces. */
  PIN_QUE_SE_ADIVINA: 'PIN_QUE_SE_ADIVINA',
  /** No hay copia de ese PIN: hay que ponerle otro. */
  PIN_QUE_NO_SE_VE: 'PIN_QUE_NO_SE_VE',
  /** Ya hay alguien trabajando con ese nombre. */
  NOMBRE_DE_PERSONA_REPETIDO: 'NOMBRE_DE_PERSONA_REPETIDO',
  /** Tiene una caja abierta: primero su corte. */
  PERSONA_CON_CAJA_ABIERTA: 'PERSONA_CON_CAJA_ABIERTA',
  /** Alguien cambió otra cosa después, ya pasó una hora, o llevó PIN. */
  CAMBIO_QUE_NO_SE_DESHACE: 'CAMBIO_QUE_NO_SE_DESHACE',
  /** Lo que se pide lleva el PIN de gerencia y no llegó. */
  PIN_DE_GERENCIA_REQUERIDO: 'PIN_DE_GERENCIA_REQUERIDO',
  /** El PIN que llegó no es de alguien que pueda autorizarlo. */
  PIN_DE_GERENCIA_INVALIDO: 'PIN_DE_GERENCIA_INVALIDO',

  // --- cobrar ---
  /** Hay varias cajas abiertas y el aparato no tiene la suya: hay que decir en cuál se cobra. */
  CAJA_SIN_ELEGIR: 'CAJA_SIN_ELEGIR',
  /** Quien cuenta a ciegas todavía no abre esa venta: cuánto fue se pide aparte, y queda anotado quién lo vio. */
  VENTA_POR_ABRIR: 'VENTA_POR_ABRIR',
  /** La cuenta está dividida y se pidió cobrar una parte que no existe o que ya se cobró. */
  PARTE_NO_DISPONIBLE: 'PARTE_NO_DISPONIBLE',

  // --- andamiaje de pruebas ---
  /** Se pidio interrumpir despues de un paso que no existe (inyeccion de fallos). */
  PASO_INEXISTENTE: 'PASO_INEXISTENTE',
} as const;

export type CodigoError = (typeof CODIGOS_ERROR)[keyof typeof CODIGOS_ERROR];

/** Datos adicionales del error. Nunca lleva secretos ni datos de cliente (R31). */
export type DetallesError = Readonly<Record<string, string | number | boolean | null>>;

/**
 * Error de una regla de negocio o de una precondicion violada.
 *
 * No se usa para fallos de infraestructura (red caida, disco lleno): esos son
 * excepciones normales y suben tal cual.
 */
export class ErrorDominio extends Error {
  readonly codigo: CodigoError;
  readonly detalles: DetallesError;

  constructor(codigo: CodigoError, mensaje: string, detalles: DetallesError = {}) {
    super(mensaje);
    this.name = 'ErrorDominio';
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

/** Estrecha un `unknown` de un `catch` a `ErrorDominio` (R12). */
export function esErrorDominio(valor: unknown): valor is ErrorDominio {
  return valor instanceof ErrorDominio;
}

import type { SonidosDeFamilia } from '../mapa'

// LA FAMILIA «LANZAMIENTO»: los efectos del video con que se presentó el punto de venta, hechos aquí en síntesis (carpeta
// `lanzamiento/`). Las campanas están en re mayor, para que un turno entero suene a lo mismo.
//
// El vocabulario:
//   · lo que se toca cien veces es de menos de una décima: tics, yema y gotitas; nada de golpes ni de aire largo;
//   · lo que se abre sube y lo que se cierra baja, con la misma gota; encender encaja y apagar suelta;
//   · lo que viaja (mandar, mover, limpiar) lleva aire; lo que llega se asienta;
//   · los golpes graves y las subidas son de los hitos: entrar al turno, abrir la caja, cobrar y cerrar.
// El `volume` de cada uno lo deja tan fuerte como el mismo momento en las otras tres (medido: pruebas/sonidos.test.mjs).

export const LANZAMIENTO: SonidosDeFamilia = {
  toque: { receta: 'yema', afinado: { variation: 0.1, volume: 1 }, otros: ['yema', 'tic', 'punto'] },
  abrir: { receta: 'gotita', afinado: { volume: -3 }, otros: ['gotita', 'pop', 'soplo'] },
  cerrar: { receta: 'gotitaAbajo', afinado: { volume: -6 }, otros: ['gotitaAbajo', 'popAbajo', 'soploAbajo'] },
  opcion: { receta: 'punto', afinado: { pitch: -5, variation: 0.04, volume: 2 }, otros: ['punto', 'yema', 'gotita'] },
  pantalla: { receta: 'soplo', afinado: { variation: 0.06, volume: -1 }, otros: ['soplo', 'soploAbajo', 'roce'] },
  tecla: { receta: 'tic', afinado: { variation: 0.08, volume: 1 }, otros: ['tic', 'yema', 'punto'] },
  borrar: { receta: 'ticGrave', afinado: { variation: 0.05, volume: 1 }, otros: ['ticGrave', 'popAbajo', 'gotitaAbajo'] },
  encender: { receta: 'encaje', afinado: { volume: 2 }, otros: ['encaje', 'dosVidrios', 'pop'] },
  apagar: { receta: 'suelta', afinado: { volume: 2 }, otros: ['suelta', 'dosVidriosAbajo', 'popAbajo'] },
  cantidad: { receta: 'gotita', afinado: { pitch: -5, variation: 0.05, volume: -1 }, otros: ['gotita', 'tic', 'punto'] },
  paso: { receta: 'tic', afinado: { pitch: 5, variation: 0.1, volume: -3 }, otros: ['tic', 'punto', 'gotita'] },
  claro: { receta: 'destello', afinado: { volume: -4 }, otros: ['destello', 'dosVidrios', 'brisa'] },
  oscuro: { receta: 'anochece', afinado: { volume: -5 }, otros: ['anochece', 'dosVidriosAbajo', 'desvanece'] },

  // Los dígitos del PIN suben de tono (lo pide la pantalla) hasta el despegue.
  pin: { receta: 'punto', afinado: { volume: -1 }, otros: ['punto', 'tic', 'gotita'] },
  pinMal: { receta: 'negado', afinado: {}, otros: ['negado', 'choque', 'falla'] },
  entrar: { receta: 'despegue', afinado: { volume: 1 }, otros: ['despegue', 'iman', 'logro'] },
  salir: { receta: 'desvanece', afinado: { volume: -2 }, otros: ['desvanece', 'brisa', 'anochece'] },
  autorizado: { receta: 'dosVidrios', afinado: { volume: 1 }, otros: ['dosVidrios', 'encaje', 'bienvenida'] },

  agregar: { receta: 'pop', afinado: { variation: 0.05, volume: 3 }, otros: ['pop', 'gota', 'gotita'] },
  quitar: { receta: 'popAbajo', afinado: {}, otros: ['popAbajo', 'suelta', 'gotitaAbajo'] },
  enviar: { receta: 'despacho', afinado: {}, otros: ['despacho', 'latigazo', 'latigazoGrave'] },
  llego: { receta: 'llegada', afinado: { volume: -5 }, otros: ['llegada', 'vidrio', 'pulso'] },
  listaServir: { receta: 'pase', afinado: {}, otros: ['pase', 'timbre', 'logro'] },
  cancelado: { receta: 'dosVidriosAbajo', afinado: { pitch: -3, volume: -1 }, otros: ['dosVidriosAbajo', 'caida', 'desvanece'] },

  abrirMesa: { receta: 'bienvenida', afinado: {}, otros: ['bienvenida', 'gota', 'dosVidrios'] },
  unir: { receta: 'junta', afinado: { volume: -1 }, otros: ['junta', 'encaje', 'iman'] },
  separar: { receta: 'separa', afinado: { volume: 1 }, otros: ['separa', 'estiron', 'suelta'] },
  servida: { receta: 'asienta', afinado: {}, otros: ['asienta', 'llegada', 'pop'] },
  cuentaLlevada: { receta: 'arrastre', afinado: { pitch: 5, volume: -2 }, otros: ['arrastre', 'papel', 'latigazo'] },
  atendida: { receta: 'vidrio', afinado: { volume: -4 }, otros: ['vidrio', 'punto', 'dosVidrios'] },
  limpia: { receta: 'limpio', afinado: { volume: -1 }, otros: ['limpio', 'destello', 'soplo'] },
  fueraDeServicio: { receta: 'suelta', afinado: { pitch: -5 }, otros: ['suelta', 'popAbajo', 'falla'] },
  enServicio: { receta: 'encaje', afinado: { pitch: 2, volume: 1 }, otros: ['encaje', 'bienvenida', 'pop'] },
  entraTurno: { receta: 'bienvenida', afinado: { pitch: 5, volume: -4 }, otros: ['bienvenida', 'dosVidrios', 'llegada'] },
  reserva: { receta: 'gota', afinado: { volume: -1 }, otros: ['gota', 'encaje', 'avance'] },
  mudanza: { receta: 'arrastre', afinado: { volume: -4 }, otros: ['arrastre', 'latigazo', 'roce'] },

  // En la cocina hay ruido: lo que entra y lo que sale lleva campanas arriba de mil.
  comandaNueva: { receta: 'alerta', afinado: { volume: 1 }, otros: ['alerta', 'timbre', 'golpeGrave'] },
  empezar: { receta: 'asienta', afinado: { pitch: -3 }, otros: ['asienta', 'pulso', 'encaje'] },
  tachar: { receta: 'tilde', afinado: { variation: 0.04 }, otros: ['tilde', 'pop', 'punto'] },
  comandaLista: { receta: 'logro', afinado: { volume: -3 }, otros: ['logro', 'pase', 'dosVidrios'] },
  agotado: { receta: 'falla', afinado: { volume: -4 }, otros: ['falla', 'caida', 'suelta'] },

  cobro: { receta: 'cobrado', afinado: { volume: -2 }, otros: ['cobrado', 'logro', 'golpeFinal'] },
  ticket: { receta: 'papel', afinado: {}, otros: ['papel', 'datos', 'roce'] },
  enviado: { receta: 'despacho', afinado: { pitch: 4, volume: -7 }, otros: ['despacho', 'soplo', 'vidrio'] },
  descuento: { receta: 'rebaja', afinado: { volume: -1 }, otros: ['rebaja', 'dosVidriosAbajo', 'gota'] },

  turnoAbierto: { receta: 'apertura', afinado: { volume: -1 }, otros: ['apertura', 'iman', 'subida'] },
  movimiento: { receta: 'conteo', afinado: { volume: -2 }, otros: ['conteo', 'gota', 'datos'] },
  pasoCierre: { receta: 'avance', afinado: { volume: -2 }, otros: ['avance', 'encaje', 'punto'] },
  turnoCerrado: { receta: 'cierre', afinado: { volume: -2 }, otros: ['cierre', 'golpeFinal', 'marea'] },

  llamada: { receta: 'timbre', afinado: { volume: -2 }, otros: ['timbre', 'alerta', 'pase'] },
  atencion: { receta: 'aviso', afinado: { volume: -3 }, otros: ['aviso', 'vidrio', 'barrido'] },
  guardado: { receta: 'dosVidrios', afinado: { volume: -2 }, otros: ['dosVidrios', 'encaje', 'gotita'] },
  deshacer: { receta: 'rebobina', afinado: { volume: -2 }, otros: ['rebobina', 'soploAbajo', 'gotitaAbajo'] },
  error: { receta: 'choque', afinado: {}, otros: ['choque', 'negado', 'falla'] },
}

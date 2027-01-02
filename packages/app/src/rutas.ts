import { cerrarSesionDeAparato, fijarAparato, olvidarAparato } from './aparatos/cambiar.ts';
import { contarLoMio } from './aparatos/lo-mio.ts';
import { pedirPrueba } from './aparatos/probar.ts';
import { verAparatos, verMiAparato } from './aparatos/ver.ts';
import { fijarAvisos, verAvisos } from './avisos/configurar.ts';
import { abrirCaja } from './caja/abrir.ts';
import {
  agregarCaja,
  cambiarCaja,
  fijarFondo,
  ordenarCajas,
  quitarCaja,
  verCajasDelNegocio,
} from './caja/cajas-del-negocio.ts';
import { cambiarBilletes } from './caja/cambiar-billetes.ts';
import { cerrarCaja, reabrirCaja } from './caja/cerrar.ts';
import { deshacerMovimiento, moverCaja } from './caja/mover.ts';
import { contarCaja } from './caja/contar.ts';
import { arreglarTerminal, verCorteCompleto } from './caja/corte-completo.ts';
import { verResumenes } from './caja/resumen.ts';
import { verDia } from './caja/dia.ts';
import { darPropina, entregarPropinas, verPropinas } from './caja/propinas.ts';
import { fijarReglas } from './caja/reglas.ts';
import { devolverCaja, traerCaja } from './caja/traer.ts';
import { verCaja } from './caja/ver.ts';
import { agotar } from './carta/agotar.ts';
import { fijarFotosDeLaCarta } from './carta/fotos.ts';
import { guardarGrupo } from './carta/grupos.ts';
import { ordenarCarta } from './carta/ordenar.ts';
import { archivarPlatillo, crearPlatillo, guardarPlatillo, volverPlatillo } from './carta/platillos.ts';
import { cambiarPrecios } from './carta/precios.ts';
import { quitarGrupo, volverGrupo } from './carta/quitar-grupo.ts';
import { quitarSeccion, volverSeccion } from './carta/quitar-seccion.ts';
import { guardarSeccion, ordenarSecciones } from './carta/secciones.ts';
import { verCartaParaEditar, verFichaDePlatillo } from './carta/ver.ts';
import { anadirCliente, borrarCliente, corregirCliente, unirClientes } from './clientes/cambiar.ts';
import { ponerCliente, ponerClienteNuevo } from './clientes/en-la-cuenta.ts';
import { verCliente, verClientes } from './clientes/ver.ts';
import { conectarTelefono, desconectarTelefono, verTelefonos } from './cocina/conectar-telefono.ts';
import { fijarCocina, verAjustesDeCocina } from './cocina/configurar.ts';
import { moverPlatillos, regresarPlatillos, verCancelacion } from './cocina/mover.ts';
import {
  rutaCocinaDelTelefono,
  rutaEntrarComoCocina,
  rutaTocarDelTelefono,
} from './cocina/telefono.ts';
import { canjear } from './fidelidad/canjear.ts';
import { guardarCara, verCara } from './fidelidad/cara.ts';
import { borrarTarjeta, ponerDelEquipo } from './fidelidad/de-quien-es.ts';
import { hacerTarjeta } from './fidelidad/de-su-ficha.ts';
import { deshacerDeTarjeta } from './fidelidad/deshacer.ts';
import { rutaLeerTarjeta } from './fidelidad/leer.ts';
import { rutaHacerPase } from './fidelidad/pase.ts';
import { cambiarEnlace, rutaEnlaceDeTarjeta, rutaTarjetaPorEnlace } from './fidelidad/por-enlace.ts';
import { usarPremioEnCuenta } from './fidelidad/premio-en-cuenta.ts';
import { guardarPrograma, rutaEnServicio, verPrograma } from './fidelidad/programa.ts';
import { sumar, sumarAMano, verCuentasPorSumar } from './fidelidad/sumar.ts';
import { buscarTarjeta, verComoVa, verRegistro, verTarjeta } from './fidelidad/ver.ts';
import { verCocina } from './cocina/ver.ts';
import type { Ruta } from './http/puerta.ts';
import { dejarEnCeros } from './datos/en-ceros.ts';
import { sacarDatos } from './datos/sacar.ts';
import { traerCarta } from './datos/traer.ts';
import { verDatos } from './datos/ver.ts';
import { RUTAS_DE_DEMOSTRACION } from './demostracion/viva/rutas.ts';
import { rutaDeComando } from './http/ruta.ts';
import { verSucursales } from './identidad/elegir-sucursal.ts';
import { rutaElegirSucursal, rutaEntrar, rutaSalir, rutaSesion } from './identidad/rutas.ts';
import {
  archivarGastoFijo,
  guardarCategoriaDeGasto,
  guardarGastoFijo,
  registrarGasto,
  verCategoriasDeGasto,
  verGastosFijos,
} from './compras/gastos.ts';
import { moverVencimiento, pagar, verPorPagar } from './compras/por-pagar.ts';
import { archivarProveedor, guardarProveedor, verProveedor, verProveedores } from './compras/proveedores.ts';
import { registrarCompra } from './compras/registrar.ts';
import { verComprasYGastos, verNotaPropuesta } from './compras/ver.ts';
import { rutaSubirImagen } from './imagenes/subir.ts';
import { verIntento } from './intento.ts';
import { anotarConteo, explicarDiferencia, verPorContar, verResumenDelConteo } from './inventario/contar.ts';
import { deshacerOperacion } from './inventario/deshacer.ts';
import { archivarInsumo, guardarInsumo } from './inventario/insumos.ts';
import { registrarConsumo, registrarEntrada, registrarMerma, verMotivos } from './inventario/mermar.ts';
import { verMovimientos } from './inventario/movimientos.ts';
import { verPorAtender } from './inventario/por-atender.ts';
import { unirInsumos, verUnidos } from './inventario/unir.ts';
import { verInventario } from './inventario/ver.ts';
import { cerrarSeccion } from './mapa/cerrar-seccion.ts';
import { marcarDeSiempre, volverAlDeSiempre } from './mapa/de-siempre.ts';
import { guardarMapa } from './mapa/guardar.ts';
import { verMapa } from './mapa/ver.ts';
import { abrirMesa } from './mesas/abrir.ts';
import { verEquipo } from './mesas/equipo.ts';
import { anotarEnEspera, quitarDeEspera, regresarALaEspera, sentarDeEspera, verEspera } from './mesas/espera.ts';
import { cambiarDeMesa, pasarMesa } from './mesas/mover.ts';
import {
  cancelarReserva,
  moverReserva,
  regresarAServicio,
  reservarMesa,
  sacarDeServicio,
} from './mesas/reservas.ts';
import { sacarDelGrupo } from './mesas/sacar-del-grupo.ts';
import { liberarMesa, mesaPorLimpiar } from './mesas/soltar.ts';
import { separarMesas, unirMesas } from './mesas/unir.ts';
import { guardarHorario } from './negocio/horario.ts';
import { rutaGuardarNegocio, rutaNegocio } from './negocio/rutas.ts';
import { cancelarRenglon } from './orden/cancelar.ts';
import { enviarACocina } from './orden/enviar.ts';
import { guardarRenglones } from './orden/guardar.ts';
import { regresarRenglon } from './orden/regresar.ts';
import { verCarta } from './orden/ver-carta.ts';
import { entregarParaLlevar } from './para-llevar/entregar.ts';
import { abrirParaLlevar, cambiarParaLlevar, descartarParaLlevar } from './para-llevar/tomar.ts';
import { verParaLlevar } from './para-llevar/ver.ts';
import { bajaDePersona } from './personas/irse.ts';
import { deshacerPersona } from './personas/deshacer.ts';
import { ponerNombre, ponerPuesto } from './personas/cambiar.ts';
import { rutaAnadirPersona, rutaDarPin, rutaPersonas, rutaRegresarPersona, rutaVerPin } from './personas/rutas.ts';
import { atenderMesa } from './portal/atender.ts';
import {
  anotarImpresos,
  cambiarCodigo,
  fijarDisenoDeCodigos,
  noSalieron,
  regresarCodigo,
  verCodigos,
} from './portal/codigos.ts';
import { fijarPortal, verPortal } from './portal/configurar.ts';
import { mandarLoQuePidieron } from './portal/mandar.ts';
import { sacarTelefonos } from './portal/sacar.ts';
import {
  rutaCartaDelComensal,
  rutaGestoDelComensal,
  rutaMesaDelComensal,
  rutaSentarse,
} from './portal/rutas.ts';
import { ponerEnlace, verEnlace } from './publico/enlace.ts';
import { rutaPulso } from './pulso/pulso.ts';
import { ponerCosto } from './recetas/costo.ts';
import { guardarPreparacion, guardarReceta } from './recetas/guardar.ts';
import { recetasPorEscribir, verPreparaciones, verReceta } from './recetas/ver.ts';
import { RUTAS_DE_RESERVAS } from './reservas/rutas.ts';
import { verSalon } from './salon/ver-salon.ts';
import { abrirVenta } from './ventas/abrir.ts';
import { corregirPago } from './ventas/corregir.ts';
import { devolverVenta } from './ventas/devolver.ts';
import { verReporte } from './ventas/reporte.ts';
import { terminalRegresada } from './ventas/terminal.ts';
import { verVenta } from './ventas/ver-venta.ts';
import { abrirElCajon, anotarImpresion } from './registros/del-aparato.ts';
import { exportarRegistros } from './registros/exportar.ts';
import { verRegistros } from './registros/ver-registros.ts';
import { verVentas } from './ventas/ver-ventas.ts';
import { fijarAjustesDeVenta, verAjustesDeVenta } from './venta/ajustes-de-venta.ts';
import { cancelarCobro } from './venta/cancelar-cobro.ts';
import { cobrar } from './venta/cobrar.ts';
import { ponerCortesia } from './venta/cortesia.ts';
import { descontar } from './venta/descuento.ts';
import { devolverPago } from './venta/devolver-pago.ts';
import { dividirCuenta } from './venta/dividir.ts';
import { llevarCuenta, pedirCuenta } from './venta/pedir-cuenta.ts';
import { regresarDescuento } from './venta/regresar-descuento.ts';
import { nombrarCuenta } from './venta/nombrar.ts';
import { tarjetaEnTerminal } from './venta/tarjeta-en-terminal.ts';
import { tarjetaNoPaso } from './venta/tarjeta-no-paso.ts';
import { verCuenta } from './venta/ver-cuenta.ts';

/** Todo lo que se le puede pedir al motor por HTTP. Lo que no está aquí contesta 404. */
export const RUTAS: Readonly<Record<string, Ruta>> = {
  entrar: rutaEntrar,
  salir: rutaSalir,
  sesion: rutaSesion,
  sucursales: rutaDeComando(verSucursales),
  'elegir-sucursal': rutaElegirSucursal,
  intento: rutaDeComando(verIntento),
  // Lo que una pantalla abierta pregunta sola, junto.
  pulso: rutaPulso,

  mesas: rutaDeComando(verSalon),
  mapa: rutaDeComando(verMapa),
  'guardar-mapa': rutaDeComando(guardarMapa),
  'cerrar-seccion': rutaDeComando(cerrarSeccion),
  'marcar-mapa-de-siempre': rutaDeComando(marcarDeSiempre),
  'volver-al-mapa-de-siempre': rutaDeComando(volverAlDeSiempre),
  negocio: rutaNegocio,
  'guardar-negocio': rutaGuardarNegocio,
  'subir-imagen': rutaSubirImagen,
  'guardar-horario': rutaDeComando(guardarHorario),
  equipo: rutaDeComando(verEquipo),
  'abrir-mesa': rutaDeComando(abrirMesa),
  'liberar-mesa': rutaDeComando(liberarMesa),
  'mesa-por-limpiar': rutaDeComando(mesaPorLimpiar),
  'unir-mesas': rutaDeComando(unirMesas),
  'separar-mesas': rutaDeComando(separarMesas),
  'sacar-del-grupo': rutaDeComando(sacarDelGrupo),
  'cambiar-mesa': rutaDeComando(cambiarDeMesa),
  'pasar-mesa': rutaDeComando(pasarMesa),
  'reservar-mesa': rutaDeComando(reservarMesa),
  'mover-reserva': rutaDeComando(moverReserva),
  'cancelar-reserva': rutaDeComando(cancelarReserva),
  'mesa-fuera': rutaDeComando(sacarDeServicio),
  'mesa-en-servicio': rutaDeComando(regresarAServicio),
  'lista-de-espera': rutaDeComando(verEspera),
  'anotar-en-espera': rutaDeComando(anotarEnEspera),
  'sentar-de-espera': rutaDeComando(sentarDeEspera),
  'quitar-de-espera': rutaDeComando(quitarDeEspera),
  'regresar-a-la-espera': rutaDeComando(regresarALaEspera),

  carta: rutaDeComando(verCarta),
  cuenta: rutaDeComando(verCuenta),
  'guardar-renglones': rutaDeComando(guardarRenglones),
  'enviar-cocina': rutaDeComando(enviarACocina),
  'cancelar-renglon': rutaDeComando(cancelarRenglon),
  'regresar-renglon': rutaDeComando(regresarRenglon),
  'pedir-cuenta': rutaDeComando(pedirCuenta),
  'llevar-cuenta': rutaDeComando(llevarCuenta),

  'para-llevar': rutaDeComando(verParaLlevar),
  'abrir-para-llevar': rutaDeComando(abrirParaLlevar),
  'cambiar-para-llevar': rutaDeComando(cambiarParaLlevar),
  'descartar-para-llevar': rutaDeComando(descartarParaLlevar),
  'entregar-para-llevar': rutaDeComando(entregarParaLlevar),

  descuento: rutaDeComando(descontar),
  'regresar-descuento': rutaDeComando(regresarDescuento),
  cortesia: rutaDeComando(ponerCortesia),
  'dividir-cuenta': rutaDeComando(dividirCuenta),
  cobrar: rutaDeComando(cobrar),
  'nombrar-cuenta': rutaDeComando(nombrarCuenta),
  'cliente-de-la-cuenta': rutaDeComando(ponerCliente),
  'cliente-nuevo-en-la-cuenta': rutaDeComando(ponerClienteNuevo),
  'tarjeta-en-terminal': rutaDeComando(tarjetaEnTerminal),
  'tarjeta-no-paso': rutaDeComando(tarjetaNoPaso),
  'cancelar-cobro': rutaDeComando(cancelarCobro),
  'devolver-pago': rutaDeComando(devolverPago),

  ventas: rutaDeComando(verVentas),
  venta: rutaDeComando(verVenta),
  'abrir-venta': rutaDeComando(abrirVenta),
  'devolver-venta': rutaDeComando(devolverVenta),
  'terminal-regresada': rutaDeComando(terminalRegresada),
  'corregir-pago': rutaDeComando(corregirPago),

  aparatos: rutaDeComando(verAparatos),
  'fijar-aparato': rutaDeComando(fijarAparato),
  'cerrar-sesion-de-aparato': rutaDeComando(cerrarSesionDeAparato),
  'olvidar-aparato': rutaDeComando(olvidarAparato),
  'pide-prueba': rutaDeComando(pedirPrueba),
  'mi-aparato': rutaDeComando(verMiAparato),
  'cuento-lo-mio': rutaDeComando(contarLoMio),

  datos: rutaDeComando(verDatos),
  'sacar-datos': rutaDeComando(sacarDatos),
  'traer-carta': rutaDeComando(traerCarta),
  'dejar-en-ceros': rutaDeComando(dejarEnCeros),

  personas: rutaPersonas,
  'anadir-persona': rutaAnadirPersona,
  'nombrar-persona': rutaDeComando(ponerNombre),
  'poner-puesto': rutaDeComando(ponerPuesto),
  'dar-pin': rutaDarPin,
  'ver-pin': rutaVerPin,
  'baja-de-persona': rutaDeComando(bajaDePersona),
  'regresar-persona': rutaRegresarPersona,
  'deshacer-persona': rutaDeComando(deshacerPersona),

  registros: rutaDeComando(verRegistros),
  'exportar-registros': rutaDeComando(exportarRegistros),
  'abrir-cajon': rutaDeComando(abrirElCajon),
  'anotar-impresion': rutaDeComando(anotarImpresion),

  reporte: rutaDeComando(verReporte),
  'por-atender': rutaDeComando(verPorAtender),
  'ajustes-de-venta': rutaDeComando(verAjustesDeVenta),
  'fijar-ajustes-de-venta': rutaDeComando(fijarAjustesDeVenta),

  caja: rutaDeComando(verCaja),
  'abrir-caja': rutaDeComando(abrirCaja),
  'traer-caja': rutaDeComando(traerCaja),
  'devolver-caja': rutaDeComando(devolverCaja),
  'mover-caja': rutaDeComando(moverCaja),
  'cambiar-billetes': rutaDeComando(cambiarBilletes),
  'deshacer-movimiento': rutaDeComando(deshacerMovimiento),
  'cerrar-caja': rutaDeComando(cerrarCaja),
  'contar-caja': rutaDeComando(contarCaja),
  'corte-completo': rutaDeComando(verCorteCompleto),
  dia: rutaDeComando(verDia),
  resumenes: rutaDeComando(verResumenes),
  'arreglar-terminal': rutaDeComando(arreglarTerminal),
  'reabrir-caja': rutaDeComando(reabrirCaja),
  propinas: rutaDeComando(verPropinas),
  'entregar-propinas': rutaDeComando(entregarPropinas),
  'dar-propina': rutaDeComando(darPropina),

  cajas: rutaDeComando(verCajasDelNegocio),
  'agregar-caja': rutaDeComando(agregarCaja),
  'cambiar-caja': rutaDeComando(cambiarCaja),
  'ordenar-cajas': rutaDeComando(ordenarCajas),
  'quitar-caja': rutaDeComando(quitarCaja),
  'fijar-fondo': rutaDeComando(fijarFondo),
  'fijar-reglas-de-caja': rutaDeComando(fijarReglas),


  cocina: rutaDeComando(verCocina),
  'ajustes-de-avisos': rutaDeComando(verAvisos),
  'fijar-avisos': rutaDeComando(fijarAvisos),
  'ajustes-de-cocina': rutaDeComando(verAjustesDeCocina),
  'fijar-cocina': rutaDeComando(fijarCocina),
  'telefonos-de-cocina': rutaDeComando(verTelefonos),
  'conectar-telefono': rutaDeComando(conectarTelefono),
  'desconectar-telefono': rutaDeComando(desconectarTelefono),
  'mover-platillos': rutaDeComando(moverPlatillos),
  'regresar-platillos': rutaDeComando(regresarPlatillos),
  'cancelacion-vista': rutaDeComando(verCancelacion),

  'mandar-lo-que-pidieron': rutaDeComando(mandarLoQuePidieron),
  'atender-mesa': rutaDeComando(atenderMesa),
  'sacar-telefonos': rutaDeComando(sacarTelefonos),

  'portal-del-negocio': rutaDeComando(verPortal),
  'fijar-portal': rutaDeComando(fijarPortal),
  codigos: rutaDeComando(verCodigos),
  'fijar-diseno-de-codigos': rutaDeComando(fijarDisenoDeCodigos),
  'cambiar-codigo': rutaDeComando(cambiarCodigo),
  'regresar-codigo': rutaDeComando(regresarCodigo),
  'codigos-impresos': rutaDeComando(anotarImpresos),
  'codigos-no-salieron': rutaDeComando(noSalieron),

  // Sin PIN: son del teléfono de un cliente.
  sentarse: rutaSentarse,
  'mesa-del-comensal': rutaMesaDelComensal,
  'carta-del-comensal': rutaCartaDelComensal,
  'gesto-del-comensal': rutaGestoDelComensal,
  'tarjeta-por-enlace': rutaTarjetaPorEnlace,
  // Sin PIN: el teléfono de una estación de cocina.
  'entrar-como-cocina': rutaEntrarComoCocina,
  'cocina-del-telefono': rutaCocinaDelTelefono,
  'tocar-en-cocina': rutaTocarDelTelefono,

  inventario: rutaDeComando(verInventario),
  'movimientos-de-insumo': rutaDeComando(verMovimientos),
  'insumos-unidos': rutaDeComando(verUnidos),
  'guardar-insumo': rutaDeComando(guardarInsumo),
  'archivar-insumo': rutaDeComando(archivarInsumo),
  'unir-insumos': rutaDeComando(unirInsumos),
  'poner-costo': rutaDeComando(ponerCosto),
  'por-contar': rutaDeComando(verPorContar),
  'anotar-conteo': rutaDeComando(anotarConteo),
  'explicar-diferencia': rutaDeComando(explicarDiferencia),
  'resumen-del-conteo': rutaDeComando(verResumenDelConteo),
  'motivos-de-merma': rutaDeComando(verMotivos),
  'registrar-merma': rutaDeComando(registrarMerma),
  'registrar-consumo': rutaDeComando(registrarConsumo),
  'registrar-entrada': rutaDeComando(registrarEntrada),
  'deshacer-operacion': rutaDeComando(deshacerOperacion),

  'compras-y-gastos': rutaDeComando(verComprasYGastos),
  'nota-propuesta': rutaDeComando(verNotaPropuesta),
  'registrar-compra': rutaDeComando(registrarCompra),
  'registrar-gasto': rutaDeComando(registrarGasto),
  'categorias-de-gasto': rutaDeComando(verCategoriasDeGasto),
  'guardar-categoria-de-gasto': rutaDeComando(guardarCategoriaDeGasto),
  'gastos-fijos': rutaDeComando(verGastosFijos),
  'guardar-gasto-fijo': rutaDeComando(guardarGastoFijo),
  'archivar-gasto-fijo': rutaDeComando(archivarGastoFijo),
  'por-pagar': rutaDeComando(verPorPagar),
  pagar: rutaDeComando(pagar),
  'mover-vencimiento': rutaDeComando(moverVencimiento),
  proveedores: rutaDeComando(verProveedores),
  proveedor: rutaDeComando(verProveedor),
  'guardar-proveedor': rutaDeComando(guardarProveedor),
  'archivar-proveedor': rutaDeComando(archivarProveedor),

  receta: rutaDeComando(verReceta),
  'recetas-por-escribir': rutaDeComando(recetasPorEscribir),
  'guardar-receta': rutaDeComando(guardarReceta),
  preparaciones: rutaDeComando(verPreparaciones),
  'guardar-preparacion': rutaDeComando(guardarPreparacion),

  'carta-para-editar': rutaDeComando(verCartaParaEditar),
  'ficha-de-platillo': rutaDeComando(verFichaDePlatillo),
  'crear-platillo': rutaDeComando(crearPlatillo),
  'guardar-platillo': rutaDeComando(guardarPlatillo),
  'archivar-platillo': rutaDeComando(archivarPlatillo),
  'volver-platillo': rutaDeComando(volverPlatillo),
  'ordenar-carta': rutaDeComando(ordenarCarta),
  'cambiar-precios': rutaDeComando(cambiarPrecios),
  'guardar-grupo': rutaDeComando(guardarGrupo),
  'quitar-grupo': rutaDeComando(quitarGrupo),
  'volver-grupo': rutaDeComando(volverGrupo),
  'guardar-seccion': rutaDeComando(guardarSeccion),
  'ordenar-secciones': rutaDeComando(ordenarSecciones),
  'quitar-seccion': rutaDeComando(quitarSeccion),
  'volver-seccion': rutaDeComando(volverSeccion),
  'fijar-fotos-de-la-carta': rutaDeComando(fijarFotosDeLaCarta),
  agotar: rutaDeComando(agotar),

  'programa-de-tarjeta': rutaDeComando(verPrograma),
  'guardar-programa-de-tarjeta': rutaDeComando(guardarPrograma),
  'tarjeta-en-servicio': rutaEnServicio,
  'leer-tarjeta': rutaLeerTarjeta,
  'buscar-tarjeta': rutaDeComando(buscarTarjeta),
  'hacer-tarjeta': rutaDeComando(hacerTarjeta),
  tarjeta: rutaDeComando(verTarjeta),
  'cuentas-por-sumar': rutaDeComando(verCuentasPorSumar),
  'sumar-a-tarjeta': rutaDeComando(sumar),
  'sumar-a-mano': rutaDeComando(sumarAMano),
  'canjear-premio': rutaDeComando(canjear),
  'premio-en-la-cuenta': rutaDeComando(usarPremioEnCuenta),
  'enlace-de-tarjeta': rutaEnlaceDeTarjeta,
  'cambiar-enlace-de-tarjeta': rutaDeComando(cambiarEnlace),
  'deshacer-de-tarjeta': rutaDeComando(deshacerDeTarjeta),
  'registro-de-tarjetas': rutaDeComando(verRegistro),
  'como-va-la-tarjeta': rutaDeComando(verComoVa),
  'borrar-tarjeta': rutaDeComando(borrarTarjeta),

  clientes: rutaDeComando(verClientes),
  cliente: rutaDeComando(verCliente),
  'anadir-cliente': rutaDeComando(anadirCliente),
  'corregir-cliente': rutaDeComando(corregirCliente),
  'unir-clientes': rutaDeComando(unirClientes),
  'borrar-cliente': rutaDeComando(borrarCliente),
  'tarjeta-del-equipo': rutaDeComando(ponerDelEquipo),
  'cara-de-tarjeta': rutaDeComando(verCara),
  'guardar-cara-de-tarjeta': rutaDeComando(guardarCara),
  'pase-del-ticket': rutaHacerPase,
  'enlace-publico': rutaDeComando(verEnlace),
  'poner-enlace-publico': rutaDeComando(ponerEnlace),

  ...RUTAS_DE_RESERVAS,
  ...RUTAS_DE_DEMOSTRACION,
};

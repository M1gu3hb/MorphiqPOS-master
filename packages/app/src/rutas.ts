import { abrirCaja } from './caja/abrir.ts';
import {
  agregarCaja,
  cambiarCaja,
  fijarFondo,
  ordenarCajas,
  quitarCaja,
  verCajasDelNegocio,
} from './caja/cajas-del-negocio.ts';
import { cerrarCaja, reabrirCaja } from './caja/cerrar.ts';
import { deshacerMovimiento, moverCaja } from './caja/mover.ts';
import { contarCaja } from './caja/contar.ts';
import { arreglarTerminal, verCorteCompleto } from './caja/corte-completo.ts';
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
import { verCartaParaEditar, verFichaDePlatillo } from './carta/ver.ts';
import { canjear } from './fidelidad/canjear.ts';
import { guardarCara, verCara } from './fidelidad/cara.ts';
import { borrarTarjeta, ponerDelEquipo } from './fidelidad/de-quien-es.ts';
import { deshacerDeTarjeta } from './fidelidad/deshacer.ts';
import { rutaLeerTarjeta } from './fidelidad/leer.ts';
import { rutaHacerPase } from './fidelidad/pase.ts';
import { guardarPrograma, verEnServicio, verPrograma } from './fidelidad/programa.ts';
import { sumar, sumarAMano, verCuentasPorSumar } from './fidelidad/sumar.ts';
import { buscarTarjeta, verComoVa, verRegistro, verTarjeta } from './fidelidad/ver.ts';
import { moverPlatillos, regresarPlatillos } from './cocina/mover.ts';
import { verCocina } from './cocina/ver.ts';
import type { Ruta } from './http/puerta.ts';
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
import { verIntento } from './intento.ts';
import { anotarConteo, explicarDiferencia, verPorContar, verResumenDelConteo } from './inventario/contar.ts';
import { deshacerOperacion } from './inventario/deshacer.ts';
import { archivarInsumo, guardarInsumo } from './inventario/insumos.ts';
import { registrarConsumo, registrarEntrada, registrarMerma, verMotivos } from './inventario/mermar.ts';
import { verMovimientos } from './inventario/movimientos.ts';
import { unirInsumos, verUnidos } from './inventario/unir.ts';
import { verInventario } from './inventario/ver.ts';
import { guardarMapa } from './mapa/guardar.ts';
import { verMapa } from './mapa/ver.ts';
import { abrirMesa } from './mesas/abrir.ts';
import { verEquipo } from './mesas/equipo.ts';
import { cambiarDeMesa, pasarMesa } from './mesas/mover.ts';
import {
  cancelarReserva,
  moverReserva,
  regresarAServicio,
  reservarMesa,
  sacarDeServicio,
} from './mesas/reservas.ts';
import { liberarMesa, mesaPorLimpiar } from './mesas/soltar.ts';
import { separarMesas, unirMesas } from './mesas/unir.ts';
import { cancelarRenglon } from './orden/cancelar.ts';
import { enviarACocina } from './orden/enviar.ts';
import { guardarRenglones } from './orden/guardar.ts';
import { verCarta } from './orden/ver-carta.ts';
import { entregarParaLlevar } from './para-llevar/entregar.ts';
import { abrirParaLlevar, cambiarParaLlevar, descartarParaLlevar } from './para-llevar/tomar.ts';
import { verParaLlevar } from './para-llevar/ver.ts';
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
import { ponerCosto } from './recetas/costo.ts';
import { guardarPreparacion, guardarReceta } from './recetas/guardar.ts';
import { recetasPorEscribir, verPreparaciones, verReceta } from './recetas/ver.ts';
import { RUTAS_DE_RESERVAS } from './reservas/rutas.ts';
import { verSalon } from './salon/ver-salon.ts';
import { fijarAjustesDeVenta, verAjustesDeVenta } from './venta/ajustes-de-venta.ts';
import { cancelarCobro } from './venta/cancelar-cobro.ts';
import { cobrar } from './venta/cobrar.ts';
import { ponerCortesia } from './venta/cortesia.ts';
import { descontar } from './venta/descuento.ts';
import { devolverPago } from './venta/devolver-pago.ts';
import { dividirCuenta } from './venta/dividir.ts';
import { llevarCuenta, pedirCuenta } from './venta/pedir-cuenta.ts';
import { verCuenta } from './venta/ver-cuenta.ts';

/** Todo lo que se le puede pedir al motor por HTTP. Lo que no está aquí contesta 404. */
export const RUTAS: Readonly<Record<string, Ruta>> = {
  entrar: rutaEntrar,
  salir: rutaSalir,
  sesion: rutaSesion,
  sucursales: rutaDeComando(verSucursales),
  'elegir-sucursal': rutaElegirSucursal,
  intento: rutaDeComando(verIntento),

  mesas: rutaDeComando(verSalon),
  mapa: rutaDeComando(verMapa),
  'guardar-mapa': rutaDeComando(guardarMapa),
  equipo: rutaDeComando(verEquipo),
  'abrir-mesa': rutaDeComando(abrirMesa),
  'liberar-mesa': rutaDeComando(liberarMesa),
  'mesa-por-limpiar': rutaDeComando(mesaPorLimpiar),
  'unir-mesas': rutaDeComando(unirMesas),
  'separar-mesas': rutaDeComando(separarMesas),
  'cambiar-mesa': rutaDeComando(cambiarDeMesa),
  'pasar-mesa': rutaDeComando(pasarMesa),
  'reservar-mesa': rutaDeComando(reservarMesa),
  'mover-reserva': rutaDeComando(moverReserva),
  'cancelar-reserva': rutaDeComando(cancelarReserva),
  'mesa-fuera': rutaDeComando(sacarDeServicio),
  'mesa-en-servicio': rutaDeComando(regresarAServicio),

  carta: rutaDeComando(verCarta),
  cuenta: rutaDeComando(verCuenta),
  'guardar-renglones': rutaDeComando(guardarRenglones),
  'enviar-cocina': rutaDeComando(enviarACocina),
  'cancelar-renglon': rutaDeComando(cancelarRenglon),
  'pedir-cuenta': rutaDeComando(pedirCuenta),
  'llevar-cuenta': rutaDeComando(llevarCuenta),

  'para-llevar': rutaDeComando(verParaLlevar),
  'abrir-para-llevar': rutaDeComando(abrirParaLlevar),
  'cambiar-para-llevar': rutaDeComando(cambiarParaLlevar),
  'descartar-para-llevar': rutaDeComando(descartarParaLlevar),
  'entregar-para-llevar': rutaDeComando(entregarParaLlevar),

  descuento: rutaDeComando(descontar),
  cortesia: rutaDeComando(ponerCortesia),
  'dividir-cuenta': rutaDeComando(dividirCuenta),
  cobrar: rutaDeComando(cobrar),
  'cancelar-cobro': rutaDeComando(cancelarCobro),
  'devolver-pago': rutaDeComando(devolverPago),

  'ajustes-de-venta': rutaDeComando(verAjustesDeVenta),
  'fijar-ajustes-de-venta': rutaDeComando(fijarAjustesDeVenta),

  caja: rutaDeComando(verCaja),
  'abrir-caja': rutaDeComando(abrirCaja),
  'traer-caja': rutaDeComando(traerCaja),
  'devolver-caja': rutaDeComando(devolverCaja),
  'mover-caja': rutaDeComando(moverCaja),
  'deshacer-movimiento': rutaDeComando(deshacerMovimiento),
  'cerrar-caja': rutaDeComando(cerrarCaja),
  'contar-caja': rutaDeComando(contarCaja),
  'corte-completo': rutaDeComando(verCorteCompleto),
  dia: rutaDeComando(verDia),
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
  'mover-platillos': rutaDeComando(moverPlatillos),
  'regresar-platillos': rutaDeComando(regresarPlatillos),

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
  'fijar-fotos-de-la-carta': rutaDeComando(fijarFotosDeLaCarta),
  agotar: rutaDeComando(agotar),

  'programa-de-tarjeta': rutaDeComando(verPrograma),
  'guardar-programa-de-tarjeta': rutaDeComando(guardarPrograma),
  'tarjeta-en-servicio': rutaDeComando(verEnServicio),
  'leer-tarjeta': rutaLeerTarjeta,
  'buscar-tarjeta': rutaDeComando(buscarTarjeta),
  tarjeta: rutaDeComando(verTarjeta),
  'cuentas-por-sumar': rutaDeComando(verCuentasPorSumar),
  'sumar-a-tarjeta': rutaDeComando(sumar),
  'sumar-a-mano': rutaDeComando(sumarAMano),
  'canjear-premio': rutaDeComando(canjear),
  'deshacer-de-tarjeta': rutaDeComando(deshacerDeTarjeta),
  'registro-de-tarjetas': rutaDeComando(verRegistro),
  'como-va-la-tarjeta': rutaDeComando(verComoVa),
  'borrar-tarjeta': rutaDeComando(borrarTarjeta),
  'tarjeta-del-equipo': rutaDeComando(ponerDelEquipo),
  'cara-de-tarjeta': rutaDeComando(verCara),
  'guardar-cara-de-tarjeta': rutaDeComando(guardarCara),
  'pase-del-ticket': rutaHacerPase,
  'enlace-publico': rutaDeComando(verEnlace),
  'poner-enlace-publico': rutaDeComando(ponerEnlace),

  ...RUTAS_DE_RESERVAS,
};

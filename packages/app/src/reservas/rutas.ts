import { obtenerDb, repoIdentidad } from '@morphiqpos/data';

import type { Llamada, Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import { SIN_PROVEEDORES } from '../publico/proveedores.ts';
import { resolverAnticipo, verAnticiposPorResolver } from './anticipos.ts';
import {
  aceptar, avisar, cancelarDesdeElLibro, cobrarGarantia, levantar, noLlego, ponerMesa, rechazar, reintentarDinero, sentar, siLlego,
} from './atender.ts';
import { bloquear, configurarCon, desbloquear, dondeSeAbre, pausar, verAjustesDeReservas, verBloqueados } from './configurar.ts';
import { ponerAlCorriente } from './dinero.ts';
import { cuentaDeDias, verLibro } from './libro.ts';

/** Lo del punto de venta. Las de la página de los clientes están en `publico/rutas.ts`: es otra puerta. */

const configurar = (llamada: Llamada) => configurarCon(SIN_PROVEEDORES, dondeSeAbre(llamada.entorno));

/** Ya guardado, se le pide al proveedor que lo mueva. Si no contesta, queda escrito y se le vuelve a pedir en la siguiente. */
const moviendoElDinero = (ruta: Ruta): Ruta => async (llamada) => {
  const salida = await ruta(llamada);
  const { entorno, correlationId } = llamada;
  const organizacionId = salida.resultado.ok ? await repoIdentidad.negocioPorSlug(obtenerDb(), entorno.organizacion) : null;
  if (organizacionId !== null) await ponerAlCorriente(SIN_PROVEEDORES.cobrar, { organizacionId, correlationId, ahora: new Date() });
  return salida;
};

export const RUTAS_DE_RESERVAS: Readonly<Record<string, Ruta>> = {
  'reservas-libro': rutaDeComando(verLibro),
  'reservas-cuenta-dias': rutaDeComando(cuentaDeDias),
  'reservas-aceptar': rutaDeComando(aceptar),
  'reservas-rechazar': moviendoElDinero(rutaDeComando(rechazar)),
  'reservas-cancelar': moviendoElDinero(rutaDeComando(cancelarDesdeElLibro)),
  'reservas-cobrar-garantia': moviendoElDinero(rutaDeComando(cobrarGarantia)),
  'reservas-reintentar-dinero': moviendoElDinero(rutaDeComando(reintentarDinero)),
  'reservas-anticipos': rutaDeComando(verAnticiposPorResolver),
  'reservas-resolver-anticipo': rutaDeComando(resolverAnticipo),
  'reservas-poner-mesa': rutaDeComando(ponerMesa),
  'reservas-sentar': rutaDeComando(sentar),
  'reservas-levantar': rutaDeComando(levantar),
  'reservas-no-llego': rutaDeComando(noLlego),
  'reservas-si-llego': rutaDeComando(siLlego),
  'reservas-avisar': rutaDeComando(avisar),
  'reservas-ajustes': (llamada) => rutaDeComando(verAjustesDeReservas(dondeSeAbre(llamada.entorno), SIN_PROVEEDORES))(llamada),
  'reservas-guardar-ajustes': (llamada) => rutaDeComando(configurar(llamada).guardarAjustes)(llamada),
  'reservas-publicar': (llamada) => rutaDeComando(configurar(llamada).publicar)(llamada),
  'reservas-pausar': rutaDeComando(pausar),
  'reservas-bloquear': rutaDeComando(bloquear),
  'reservas-desbloquear': rutaDeComando(desbloquear),
  'reservas-bloqueados': rutaDeComando(verBloqueados),
};

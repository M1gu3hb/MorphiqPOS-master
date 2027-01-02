import type { Ruta } from '../../http/puerta.ts';
import { rutaDeComando } from '../../http/ruta.ts';
import { rutaCambiarDeNegocio } from './cambiar.ts';
import { reiniciarVentas, verPorReiniciar } from './reiniciar.ts';
import { cambiarRitmo } from './ritmo.ts';
import { verDemostracion } from './ver.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** El modo automático. Todas revisan en el servidor que el negocio sea de demostración. */
export const RUTAS_DE_DEMOSTRACION: Readonly<Record<string, Ruta>> = {
  demostracion: rutaDeComando(verDemostracion),
  'demostracion-vuelta': rutaDeComando(vueltaDeDemostracion),
  'demostracion-ritmo': rutaDeComando(cambiarRitmo),
  'demostracion-por-reiniciar': rutaDeComando(verPorReiniciar),
  'demostracion-reiniciar': rutaDeComando(reiniciarVentas),
  'demostracion-cambiar': rutaCambiarDeNegocio,
};

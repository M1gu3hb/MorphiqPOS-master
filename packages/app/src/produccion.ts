import { modulosActivos, PAQUETE_RESTAURANTE } from '@morphiqpos/contracts';
import { conTransaccion, repoComandos, type Transaccion } from '@morphiqpos/data';

import { crearComando } from './comando.ts';
import type { RepositorioComandos } from './repositorio.ts';
import { fueraDeLaSucursal } from './sucursal/fuera.ts';

/** El envoltorio enlazado a Postgres de verdad. */
export const repositorio: RepositorioComandos<Transaccion> = {
  async leerPerfil(tx, organizacionId) {
    const perfil = await repoComandos.leerPerfil(tx, organizacionId);
    if (perfil === null) return null;
    return {
      esRestaurante: perfil.paquete === PAQUETE_RESTAURANTE,
      modulos: modulosActivos(perfil.perillas),
    };
  },
  fueraDeLaSucursal,
  reclamarClave: repoComandos.reclamarClave,
  leerEjecucion: repoComandos.leerEjecucion,
  completarEjecucion: repoComandos.completarEjecucion,
  registrarReintento: (organizacionId, comando, clave) =>
    conTransaccion((tx) => repoComandos.registrarReintento(tx, organizacionId, comando, clave)),
  escribirAuditoria: (tx, fila) =>
    tx === null
      ? conTransaccion((propia) => repoComandos.escribirAuditoria(propia, fila))
      : repoComandos.escribirAuditoria(tx, fila),
};

export const comando = crearComando<Transaccion>({ repositorio, conTransaccion });

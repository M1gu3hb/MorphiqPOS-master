import type { AccionDelPulso, Ambito, Resultado } from '@morphiqpos/contracts';
import type { Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import { verAparatos, verMiAparato } from '../aparatos/ver.ts';
import { verAvisos } from '../avisos/configurar.ts';
import { verCorteCompleto } from '../caja/corte-completo.ts';
import { verPropinas } from '../caja/propinas.ts';
import { verCaja } from '../caja/ver.ts';
import { verCartaParaEditar, verFichaDePlatillo, versionParaEditar } from '../carta/ver.ts';
import { verCocina } from '../cocina/ver.ts';
import type { PeticionComando } from '../comando.ts';
import { verGastosFijos } from '../compras/gastos.ts';
import { verPorPagar } from '../compras/por-pagar.ts';
import { verProveedor, verProveedores } from '../compras/proveedores.ts';
import { verComprasYGastos } from '../compras/ver.ts';
import { verDatos } from '../datos/ver.ts';
import type { DefinicionComando } from '../definicion.ts';
import { verDemostracion } from '../demostracion/viva/ver.ts';
import { verMotivos } from '../inventario/mermar.ts';
import { verMovimientos } from '../inventario/movimientos.ts';
import { verPorAtender } from '../inventario/por-atender.ts';
import { verInventario } from '../inventario/ver.ts';
import { verEquipo } from '../mesas/equipo.ts';
import { verEspera } from '../mesas/espera.ts';
import { verNegocio } from '../negocio/datos.ts';
import { verCarta, versionDeLaCarta } from '../orden/ver-carta.ts';
import { verParaLlevar } from '../para-llevar/ver.ts';
import { verCodigos } from '../portal/codigos.ts';
import { verPortal } from '../portal/configurar.ts';
import { comando } from '../produccion.ts';
import { verPreparaciones, verReceta } from '../recetas/ver.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { verBloqueados } from '../reservas/configurar.ts';
import { cuentaDeDias, verLibro } from '../reservas/libro.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { verAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { marcaDelReporte, verReporte, versionDelReporte } from '../ventas/reporte.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { verVentas } from '../ventas/ver-ventas.ts';

type Corre<S> = (peticion: Pick<PeticionComando, 'ambito' | 'entrada' | 'correlationId' | 'pimienta'>) => Promise<Resultado<S>>;
export interface Lectura {
  readonly corre: Corre<unknown>;
  /**
   * Sólo su versión, para la que pesa y casi nunca cambia: así no se lee entera en cada vuelta. Con el mismo permiso. Nula si de
   * eso no hay: entonces sale de leerla.
   */
  readonly version?: Corre<string | null>;
  /**
   * Una marca que cuesta una sola consulta, para la que hay que ver en cada vuelta: si es la de la vez pasada, sigue igual y ni su
   * versión se pregunta. Con ella no sale ningún dato: para eso siempre se pasa por el envoltorio. Nula si a esa persona no le toca
   * o de eso no hay: entonces todo va como siempre.
   */
  readonly marca?: (ambito: Ambito, cuerpo: Readonly<Record<string, unknown>>) => Promise<string | null>;
}

/** Corre por el envoltorio de siempre: el puesto, el módulo, la sucursal y la entrada se revisan igual que pedida sola. */
const lectura = <E extends ZodType, S>(definicion: DefinicionComando<Transaccion, E, S>) => {
  const { escribe, tope, pideGerencia } = definicion;
  return {
    definicion: { escribe, tope, pideGerencia },
    corre: (peticion) => comando(definicion, peticion),
  } satisfies Lectura & { readonly definicion: object };
};

/** Lo que una pantalla abierta pide sola. Sólo lecturas, y sólo las que además se pueden pedir por su cuenta en `rutas.ts`. */
export const LECTURAS = {
  mesas: lectura(verSalon),
  equipo: lectura(verEquipo),
  'lista-de-espera': lectura(verEspera),
  cocina: lectura(verCocina),
  caja: lectura(verCaja),
  'corte-completo': lectura(verCorteCompleto),
  propinas: lectura(verPropinas),
  carta: { ...lectura(verCarta), version: lectura(versionDeLaCarta).corre },
  cuenta: lectura(verCuenta),
  'para-llevar': lectura(verParaLlevar),
  'ajustes-de-venta': lectura(verAjustesDeVenta),
  'ajustes-de-avisos': lectura(verAvisos),
  negocio: lectura(verNegocio),
  ventas: lectura(verVentas),
  venta: lectura(verVenta),
  reporte: { ...lectura(verReporte), version: lectura(versionDelReporte).corre, marca: marcaDelReporte },
  registros: lectura(verRegistros),
  'mi-aparato': lectura(verMiAparato),
  aparatos: lectura(verAparatos),
  datos: lectura(verDatos),
  'portal-del-negocio': lectura(verPortal),
  codigos: lectura(verCodigos),
  'carta-para-editar': { ...lectura(verCartaParaEditar), version: lectura(versionParaEditar).corre },
  'ficha-de-platillo': { ...lectura(verFichaDePlatillo), version: lectura(versionParaEditar).corre },
  receta: lectura(verReceta),
  preparaciones: lectura(verPreparaciones),
  inventario: lectura(verInventario),
  'movimientos-de-insumo': lectura(verMovimientos),
  'por-atender': lectura(verPorAtender),
  'motivos-de-merma': lectura(verMotivos),
  'compras-y-gastos': lectura(verComprasYGastos),
  'gastos-fijos': lectura(verGastosFijos),
  'por-pagar': lectura(verPorPagar),
  proveedores: lectura(verProveedores),
  proveedor: lectura(verProveedor),
  'reservas-libro': lectura(verLibro),
  'reservas-cuenta-dias': lectura(cuentaDeDias),
  'reservas-bloqueados': lectura(verBloqueados),
  demostracion: lectura(verDemostracion),
} satisfies Readonly<Record<AccionDelPulso, Lectura>>;

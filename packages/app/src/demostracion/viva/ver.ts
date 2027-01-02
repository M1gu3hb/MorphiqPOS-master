import { ROLES, type DemostracionEnPantalla, type DetenidaPor } from '@morphiqpos/contracts';
import { repoDemostracion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../../definicion.ts';
import { id } from '../../entradas.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { exigirDemostracion, ritmoDe } from './candado.ts';
import { leToca, seAtraso } from './turno.ts';

const POR_QUE: readonly DetenidaPor[] = ['sin_caja', 'sin_carta', 'sin_equipo', 'sin_mesas'];

/** Cuál está activa y si a esta pantalla le toca moverla. Va dentro del pulso: es una lectura más, no otra llamada. */
export const verDemostracion = definirComando({
  nombre: 'demostracion.ver',
  entidad: 'demostracion',
  escribe: false,
  roles: ROLES,
  entrada: z.object({ pantalla: id }),
  ejecutar: async (ctx: Contexto, { pantalla }): Promise<DemostracionEnPantalla> => {
    const { tx, ahora, ambito } = ctx;
    const { esViva, parejaId } = await exigirDemostracion(ctx);
    // El ritmo es de la que se mueve sola: su pareja lo enseña igual, y ahí no mueve nada.
    const marcha = await repoDemostracion.leerMarcha(tx, esViva ? ambito.organizacionId : parejaId);
    const ritmo = ritmoDe(marcha?.ritmo ?? '');
    if (!esViva || marcha === null) return { lado: esViva ? 'viva' : 'mano', ritmo, toca: false, seAtrasa: false, detenida: null };
    return {
      lado: 'viva',
      ritmo,
      toca: leToca(marcha, pantalla, ahora) && !(await repoDemostracion.vendeDeVerdad(tx, [ambito.organizacionId])),
      seAtrasa: seAtraso(marcha, ahora),
      detenida: POR_QUE.find((uno) => uno === marcha.detenido) ?? null,
    };
  },
});

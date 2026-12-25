import type { MesaQueQueda, SeccionCerrada } from '@morphiqpos/contracts';
import { repoMapa, repoReservasEnLinea, repoSala, repoSalon, repoSecciones } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { zonaDesconocida } from './reglas.ts';

type Mesa = repoSalon.SalonGuardado['mesas'][number];

/** Las de esa sección que siguen en uso, o que alguien espera hoy. */
function lasQueQuedan(todas: readonly Mesa[], zonaId: string): readonly MesaQueQueda[] {
  return todas
    .filter((mesa) => mesa.zonaId === zonaId)
    .flatMap((mesa): readonly MesaQueQueda[] => {
      const { id: mesaId, numero, nombre, estado, reserva, enLinea = [] } = mesa;
      // Las unidas también dicen que tienen gente, aunque la cuenta sea de otra.
      if (estado !== 'libre' && estado !== 'limpieza') return [{ mesaId, numero, nombre, porque: 'gente', hora: null }];
      const espera = reserva ?? enLinea[0];
      return espera === undefined ? [] : [{ mesaId, numero, nombre, porque: 'reserva', hora: espera.hora }];
    });
}

/**
 * Cierra una sección, o la abre. Cerrada no recibe a nadie más: ni sentarlo, ni reservarle, ni pasarlo ahí. Lo que ya está
 * sigue, y se contesta cuáles son. Dos veces es lo mismo que una. Es del turno, no del mapa: también lo hace la gerencia.
 */
export const cerrarSeccion = definirComando({
  nombre: 'mapa.cerrar_seccion',
  entidad: 'zona',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'mesas',
  entrada: z.object({ zonaId: id, cerrada: z.boolean() }),
  ejecutar: async (ctx: Contexto, { zonaId, cerrada }): Promise<SeccionCerrada> => {
    const { tx, ambito, ahora } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    const { hoy } = await leerAjustes(tx, donde.organizacionId, ahora);
    const leer = () => repoSalon.leerSalon(tx, donde.organizacionId, donde.sucursalId, hoy, { conVacias: true, ahora });

    // Quien está reservando o sentando ahí en este momento, primero termina.
    await repoReservasEnLinea.apartarDias(tx, donde.sucursalId, [hoy]);
    await repoMapa.apartarMapa(tx, donde);
    const suyas = (await leer()).mesas.filter((mesa) => mesa.zonaId === zonaId).map((mesa) => mesa.id);
    if (suyas.length > 0) await repoSala.bloquearMesas(tx, donde.organizacionId, suyas);
    const { zonas, mesas } = await leer();
    const zona = zonas.find((una) => una.id === zonaId);
    if (zona === undefined) throw zonaDesconocida();

    const cambiar = cerrada ? repoSecciones.cerrar : repoSecciones.abrir;
    const cambio = await cambiar(tx, { ...donde, zonaId, empleadoId: ambito.empleoId, ahora });
    const quedan = cerrada ? lasQueQuedan(mesas, zonaId) : [];
    ctx.auditar({
      entidadId: zonaId,
      payload: { seccion: zona.nombre, cerrada, yaEstaba: !cambio, quedan: quedan.map(({ numero }) => numero) },
    });
    return { cerrada, quedan };
  },
});

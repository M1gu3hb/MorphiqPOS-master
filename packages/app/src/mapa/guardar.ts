import type { MapaGuardado } from '@morphiqpos/contracts';
import { repoMapa, repoSala } from '@morphiqpos/data';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { exigirQueAtiendan } from '../mesas/de-fijo.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { paraElViejo } from './acomodo.ts';
import { entradaDelMapa, type EntradaDelMapa } from './entrada.ts';
import { escribirMapa, exigirElMismo, exigirNumerosLibres, resumen, revisarBajas } from './escribir.ts';
import { comoQueda } from './reglas.ts';
import { leerMapa } from './ver.ts';

const porEscribir = (mesa: NonNullable<EntradaDelMapa['mesas']>[number]) => ({ ...mesa, ...paraElViejo(mesa) });

/**
 * Guarda todo lo que cambió en el mapa, o nada.
 *
 * Es uno solo porque un gesto toca varias cosas: añadir una mesa recorre a las de junto, y sacar una sección
 * a su piso se lleva sus mesas.
 */
export const guardarMapa = definirComando({
  nombre: 'mapa.guardar',
  entidad: 'sucursal',
  escribe: true,
  roles: DE_LA_DIRECCION,
  modulo: 'mesas',
  entrada: entradaDelMapa,
  ejecutar: async (ctx: Contexto, { version, ...cambios }): Promise<MapaGuardado> => {
    const { tx, ambito } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    const { pisos = [], zonas = [], mesas = [], quitar = {} } = cambios;
    const seQuitan = quitar.mesas ?? [];

    await repoMapa.apartarMapa(tx, donde);
    const tocadas = [...mesas.map((mesa) => mesa.id), ...seQuitan];
    if (tocadas.length > 0) await repoSala.bloquearMesas(tx, donde.organizacionId, tocadas);
    const antes = await leerMapa(ctx, donde.sucursalId);
    exigirElMismo(antes, version);
    const queda = comoQueda(antes.salon, cambios);
    await revisarBajas(ctx, antes, seQuitan);
    await exigirNumerosLibres(ctx, donde, mesas);
    await exigirQueAtiendan(tx, donde, mesas.map((mesa) => mesa.deFijoId));

    // Si se movieron los pisos, cada sección se queda anotada en el suyo aunque nadie la haya tocado.
    const conPisos = pisos.length > 0 || (quitar.pisos ?? []).length > 0;
    await escribirMapa(ctx, donde, antes.salon, {
      pisos,
      zonas: conPisos ? queda.zonas : zonas,
      mesas: mesas.map(porEscribir),
      quitar,
      visibles: antes.salon.zonas.map((zona) => zona.id),
    });

    ctx.auditar({ entidadId: donde.sucursalId, payload: resumen(antes.salon, cambios) });
    const despues = await leerMapa(ctx, donde.sucursalId);
    return { version: despues.version, siguienteNumero: despues.siguienteNumero };
  },
});

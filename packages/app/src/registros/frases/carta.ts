import type { Frases, Hilo, ParaEscribir } from '../frase.ts';
import { conSigno, junto } from '../frase.ts';
import { campo, dinero, esCierto, lista, numero, texto } from '../leer-rastro.ts';

/** Lo que se cambia en la carta. No toca lo que ya se vendió. */

const elPlatillo = ({ n }: ParaEscribir, id: string | null) => n.de('producto', id)?.nombre ?? 'un platillo';
const suHilo = (id: string | null, nombre: string): readonly (Hilo | null)[] => [
  id === null ? null : { tipo: 'producto', id, nombre },
];

/** «1 platillo pasó», «3 platillos pasaron». */
const losPlatillos = (cuantos: number, uno = '', varios = '') =>
  (cuantos === 1 ? `1 platillo ${uno}` : `${String(cuantos)} platillos ${varios}`).trimEnd();

/** Lo que se mandó cambiar del platillo. */
const loCambiado = (p: unknown): object => {
  const cambio = campo(p, 'cambio');
  return typeof cambio === 'object' && cambio !== null ? cambio : {};
};

/** «5 % más», «$10.00 menos». */
function cuantoCambia({ p }: ParaEscribir): string | null {
  const porCiento = numero(p, 'por.puntosBase');
  const centavos = dinero(p, 'por.centavos');
  if (porCiento !== null) return `${String(Math.abs(porCiento) / 100)} % ${porCiento < 0 ? 'menos' : 'más'}`;
  if (centavos === null) return null;
  return `${conSigno(centavos < 0n ? -centavos : centavos) ?? ''} ${centavos < 0n ? 'menos' : 'más'}`;
}

export const FRASES_DE_LA_CARTA: Frases = {
  'carta.agotar': (una) => {
    const { p, n, rastro } = una;
    const id = rastro.entidadId;
    const esOpcion = texto(p, 'tipo') === 'opcion';
    const nombre = esOpcion ? (n.de('opcion', id)?.nombre ?? 'una opción') : elPlatillo(una, id);
    const tambien = lista(p, 'tambien').length;
    return {
      familia: 'ajuste',
      que: 'agotado',
      dice: esCierto(p, 'agotado') ? `marcó agotado: ${nombre}` : `marcó que ya hay: ${nombre}`,
      detalle: tambien === 0 ? null : `Con eso se ${tambien === 1 ? 'agotó 1 platillo' : `agotaron ${String(tambien)} platillos`}`,
      hilos: esOpcion ? [] : suHilo(id, nombre),
    };
  },
  'carta.crear_platillo': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'un platillo';
    return {
      familia: 'ajuste',
      que: 'platillo',
      dice: `agregó ${nombre} a la carta`,
      detalle: conSigno(dinero(p, 'precioCentavos')),
      hilos: suHilo(rastro.entidadId, nombre),
    };
  },
  'carta.guardar_platillo': (una) => {
    const { p, rastro } = una;
    const nombre = elPlatillo(una, rastro.entidadId);
    const [antes, ahora] = [dinero(p, 'precioAntes'), dinero(p, 'precioAhora')];
    const hilos = suHilo(rastro.entidadId, nombre);
    if (antes === null || ahora === null || antes === ahora) {
      const [cual, otro] = Object.keys(loCambiado(p));
      if (cual === 'foto' && otro === undefined) {
        return { familia: 'ajuste', que: 'platillo', dice: `${texto(p, 'cambio.foto') === null ? 'quitó' : 'cambió'} la foto de ${nombre}`, hilos };
      }
      return { familia: 'ajuste', que: 'platillo', dice: `cambió ${nombre} en la carta`, hilos };
    }
    const detalle = `De ${conSigno(antes) ?? ''} a ${conSigno(ahora) ?? ''}`;
    return { familia: 'ajuste', que: 'precio', dice: `cambió el precio de ${nombre}`, detalle, hilos };
  },
  'carta.archivar_platillo': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'un platillo';
    return { familia: 'ajuste', que: 'platillo', dice: `quitó ${nombre} de la carta`, hilos: suHilo(rastro.entidadId, nombre) };
  },
  'carta.volver_platillo': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'un platillo';
    return { familia: 'ajuste', que: 'platillo', dice: `regresó ${nombre} a la carta`, hilos: suHilo(rastro.entidadId, nombre) };
  },
  'carta.cambiar_precios': (una) => {
    const { p, rastro } = una;
    // Sólo miró cómo quedarían.
    if (esCierto(p, 'soloVer')) return null;
    const cuantos = lista(p, 'precios').length;
    return {
      familia: 'ajuste',
      que: 'precio',
      dice: cuantos === 1 ? 'cambió el precio de 1 platillo' : `cambió los precios de ${cuantos === 0 ? 'la carta' : `${String(cuantos)} platillos`}`,
      detalle: cuantoCambia(una),
      hizo: `operacion:${rastro.entidadId ?? ''}`,
    };
  },
  'carta.traer': ({ p, rastro }) => {
    const cuantos = (camino: string, unos: string, varios: string) => {
      const suma = numero(p, camino) ?? 0;
      return suma > 0 && `${String(suma)} ${suma === 1 ? unos : varios}`;
    };
    return {
      familia: 'ajuste',
      que: 'platillo',
      dice: 'trajo una carta de un archivo',
      detalle: junto(cuantos('nuevos', 'nuevo', 'nuevos'), cuantos('cambiaron', 'cambió de precio', 'cambiaron de precio')),
      hizo: `operacion:${rastro.entidadId ?? ''}`,
    };
  },
  'carta.guardar_grupo': ({ p }) => {
    const nombre = texto(p, 'despues.nombre') ?? 'opciones';
    const dice = texto(p, 'antes.nombre') === null ? `agregó el grupo ${nombre}` : `cambió el grupo ${nombre}`;
    return { familia: 'ajuste', que: 'grupo_de_opciones', dice };
  },
  'carta.ordenar': ({ n, rastro }) => {
    const parte = n.de('seccion', rastro.entidadId)?.nombre ?? 'una parte';
    return { familia: 'ajuste', que: 'orden_de_la_carta', dice: `acomodó ${parte} en la carta` };
  },
  'carta.guardar_seccion': ({ p }) => {
    const [antes, nombre] = [texto(p, 'antes'), texto(p, 'despues') ?? 'nueva'];
    const dice = antes === null ? `agregó la sección ${nombre} a la carta` : `cambió el nombre de la sección ${antes} a ${nombre}`;
    return { familia: 'ajuste', que: 'seccion_de_la_carta', dice };
  },
  'carta.ordenar_secciones': () => ({ familia: 'ajuste', que: 'orden_de_la_carta', dice: 'acomodó las secciones de la carta' }),
  'carta.quitar_seccion': ({ p }) => {
    const dice = `quitó la sección ${texto(p, 'nombre') ?? 'de la carta'}`;
    const a = texto(p, 'pasaronA');
    const detalle = a === null ? null : `${losPlatillos(lista(p, 'platillos').length, 'pasó', 'pasaron')} a ${a}`;
    return { familia: 'ajuste', que: 'seccion_de_la_carta', dice, detalle };
  },
  'carta.volver_seccion': ({ p }) => {
    const cuantos = lista(p, 'platillos').length;
    return {
      familia: 'ajuste',
      que: 'seccion_de_la_carta',
      dice: `regresó la sección ${texto(p, 'nombre') ?? 'quitada'} a la carta`,
      detalle: cuantos === 0 ? null : `Con ${losPlatillos(cuantos)}`,
    };
  },
  'carta.quitar_grupo': ({ p }) => {
    const cuantos = lista(p, 'loUsaban').length;
    return {
      familia: 'ajuste',
      que: 'grupo_de_opciones',
      dice: `quitó el grupo ${texto(p, 'nombre') ?? 'de opciones'}`,
      detalle: cuantos === 0 ? null : `${losPlatillos(cuantos, 'dejó', 'dejaron')} de preguntarlo`,
    };
  },
  'carta.volver_grupo': ({ p }) => ({
    familia: 'ajuste',
    que: 'grupo_de_opciones',
    dice: `regresó el grupo ${texto(p, 'nombre') ?? 'de opciones'}`,
  }),
  'carta.fijar_fotos': () => ({ familia: 'ajuste', que: 'fotos_de_la_carta', dice: 'cambió cómo se ven las fotos de la carta' }),
};

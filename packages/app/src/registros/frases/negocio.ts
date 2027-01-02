import { LO_QUE_SE_SACA } from '@morphiqpos/contracts';

import type { Frases } from '../frase.ts';
import { junto, lasMesas } from '../frase.ts';
import { campo, esCierto, lista, numero, numeros, texto, unId } from '../leer-rastro.ts';

/** Quién entró y salió, los aparatos, y lo que se le cambió al negocio. */

const ajuste = (que: string, dice: string) => ({ familia: 'ajuste', que, dice }) as const;
const cuantas = (p: unknown, camino: string) => lista(p, camino).length;

const PUESTOS: Readonly<Record<string, string>> = {
  dueno: 'dueño',
  administrador: 'administración',
  gerente: 'gerencia',
  cajero: 'caja',
  mesero: 'mesas',
  cocina: 'cocina',
  almacen: 'almacén',
};
/** De quién fue el cambio: su nombre de hoy, o el que tenía si ya no está. */
const aQuien = ({ p, rastro, n }: Parameters<Frases[string]>[0], campoDelNombre = 'nombre') => {
  const id = rastro.entidadId;
  const nombre = n.de('empleo', id)?.nombre ?? texto(p, campoDelNombre) ?? 'alguien';
  return { nombre, hilos: id === null ? [] : [{ tipo: 'persona' as const, id, nombre }] };
};
const enSuPuesto = (p: unknown, camino: string) => PUESTOS[texto(p, camino) ?? ''] ?? 'otro puesto';

const DESHIZO: Readonly<Record<string, string>> = {
  'persona.anadir': 'deshizo haber añadido a',
  'persona.nombrar': 'deshizo el nombre nuevo de',
  'persona.cambiar_puesto': 'deshizo el puesto nuevo de',
  'persona.dar_de_baja': 'deshizo la baja de',
  'persona.regresar': 'deshizo el regreso de',
};

const PAPELES: Readonly<Record<string, string>> = {
  cuenta: 'la cuenta',
  ticket: 'el ticket',
  comanda: 'la comanda',
  corte: 'el corte',
};

export const FRASES_DE_PERSONAS: Frases = {
  'sesion.entrar': ({ p, rastro, n }) => {
    const donde = n.de('aparato', rastro.aparatoId);
    const detalle = esCierto(p, 'aparatoNuevo') ? 'Es la primera vez en este aparato' : null;
    const hilos = donde === null ? [] : [{ tipo: 'aparato' as const, id: donde.id, nombre: donde.nombre }];
    return { familia: 'persona', que: 'entrada', dice: `entró en ${donde?.nombre ?? 'un aparato'}`, detalle, hilos };
  },
  'sesion.salir': ({ rastro, n }) => {
    const donde = n.de('aparato', rastro.aparatoId);
    const hilos = donde === null ? [] : [{ tipo: 'aparato' as const, id: donde.id, nombre: donde.nombre }];
    return { familia: 'persona', que: 'salida', dice: `salió de ${donde?.nombre ?? 'un aparato'}`, hilos };
  },
  'sesion.frenar': ({ p, rastro, n }) => {
    const donde = n.de('aparato', rastro.aparatoId);
    const espera = numero(p, 'esperaSegundos');
    return {
      familia: 'persona',
      que: 'pin_fallido',
      dice: rastro.identidadId === null ? 'Varios PIN equivocados seguidos' : 'puso varios PIN equivocados seguidos',
      detalle: junto(donde?.nombre, espera !== null && `Se le hizo esperar ${String(Math.ceil(espera / 60))} min`),
      hilos: donde === null ? [] : [{ tipo: 'aparato', id: donde.id, nombre: donde.nombre }],
      ojo: 'Varios PIN equivocados seguidos',
    };
  },
  'sesion.elegir_sucursal': ({ rastro, n }) => {
    const donde = n.de('aparato', rastro.aparatoId);
    const hilos = donde === null ? [] : [{ tipo: 'aparato' as const, id: donde.id, nombre: donde.nombre }];
    return { familia: 'persona', que: 'aparato', dice: 'dio de alta un aparato en esta sucursal', detalle: donde?.nombre ?? null, hilos };
  },
  'cocina.conectar_telefono': ({ p, n }) => ({
    familia: 'persona',
    que: 'aparato',
    dice: `conectó un teléfono a ${n.de('estacion', unId(p, 'estacionId'))?.nombre ?? 'una estación'}`,
  }),
  'cocina.desconectar_telefono': ({ p, n }) => ({
    familia: 'persona',
    que: 'aparato',
    dice: `desconectó el teléfono de ${n.de('estacion', unId(p, 'estacionId'))?.nombre ?? 'una estación'}`,
  }),
  'cocina.entro_telefono': ({ p, n }) => ({
    familia: 'persona',
    que: 'aparato',
    dice: `Entró un teléfono a ${n.de('estacion', unId(p, 'estacionId'))?.nombre ?? 'una estación'}`,
  }),
  'persona.anadir': (una) => {
    const { nombre, hilos } = aQuien(una);
    return { familia: 'persona', que: 'persona_nueva', dice: `añadió a ${nombre}`, detalle: `En ${enSuPuesto(una.p, 'puesto')}`, hilos };
  },
  'persona.nombrar': (una) => {
    const { hilos } = aQuien(una);
    const [antes, nombre] = [texto(una.p, 'antes') ?? 'alguien', texto(una.p, 'nombre') ?? 'otro nombre'];
    return { familia: 'persona', que: 'persona', dice: `le puso ${nombre} a ${antes}`, hilos };
  },
  'persona.cambiar_puesto': (una) => {
    const { nombre, hilos } = aQuien(una);
    const [de, a] = [enSuPuesto(una.p, 'antes'), enSuPuesto(una.p, 'puesto')];
    if (de === a) return null;
    return { familia: 'persona', que: 'puesto', dice: `pasó a ${nombre} de ${de} a ${a}`, hilos };
  },
  'persona.dar_pin': (una) => {
    const { nombre, hilos } = aQuien(una);
    const suyo = una.rastro.entidadId !== null && unId(una.p, 'empleoId') === una.rastro.entidadId;
    return { familia: 'persona', que: 'pin', dice: suyo ? 'cambió su PIN' : `le dio otro PIN a ${nombre}`, hilos };
  },
  'persona.ver_pin': (una) => {
    const { nombre, hilos } = aQuien(una);
    return { familia: 'persona', que: 'pin_visto', dice: `vio el PIN de ${nombre}`, hilos };
  },
  'persona.dar_de_baja': (una) => {
    const { nombre, hilos } = aQuien(una);
    const mesas = cuantas(una.p, 'mesas');
    const detalle = mesas === 0 ? null : `Quedaron sin nadie ${String(mesas)} ${mesas === 1 ? 'mesa' : 'mesas'}`;
    return { familia: 'persona', que: 'baja', dice: `dio de baja a ${nombre}`, detalle, hilos };
  },
  'persona.regresar': (una) => {
    const { nombre, hilos } = aQuien(una);
    return { familia: 'persona', que: 'persona_nueva', dice: `regresó a ${nombre} al equipo`, detalle: `En ${enSuPuesto(una.p, 'puesto')}`, hilos };
  },
  'persona.deshacer': (una) => {
    const { nombre, hilos } = aQuien(una);
    return { familia: 'persona', que: 'persona', dice: `${DESHIZO[texto(una.p, 'que') ?? ''] ?? 'deshizo un cambio de'} ${nombre}`, hilos };
  },
  'registros.exportar': ({ p }) => ({
    familia: 'persona',
    que: 'exportado',
    dice: 'sacó los registros a una hoja de cálculo',
    detalle: junto(`Del ${texto(p, 'dia') ?? '—'} al ${texto(p, 'hasta') ?? '—'}`),
  }),
  'datos.sacar': ({ p }) => ({
    familia: 'persona',
    que: 'exportado',
    dice: 'sacó datos del negocio a un archivo',
    detalle: junto(
      ...LO_QUE_SE_SACA.map((cual) => {
        const cuantos = numero(p, `cuantos.${cual}`);
        return cuantos !== null && `${String(cuantos)} ${cual === 'carta' ? 'de la carta' : cual}`;
      }),
    ),
    ojo: numero(p, 'cuantos.clientes') === null ? null : 'Se llevó los teléfonos de los clientes',
  }),
  'datos.dejar_en_ceros': ({ p }) => ({
    familia: 'ajuste',
    que: 'en_ceros',
    dice: 'dejó el negocio en ceros',
    detalle: `Se fueron ${String(numero(p, 'habia.ventas') ?? 0)} ventas y ${String(numero(p, 'habia.cortes') ?? 0)} cortes. Quedó un respaldo`,
    ojo: 'Se borró lo vendido',
  }),
  'aparato.fijar': ({ p, rastro }) => {
    const [antes, nombre] = [texto(p, 'antes') ?? 'un aparato', texto(p, 'nombre') ?? 'otro nombre'];
    const caja = texto(p, 'caja');
    const suCaja = 'lugar' in p && (caja === null ? 'Ya no le toca ninguna caja' : `Le toca ${caja}`);
    if (antes === nombre && suCaja === false) return null;
    const dice = antes === nombre ? `cambió la caja de ${nombre}` : `le puso ${nombre} a ${antes}`;
    return { familia: 'ajuste', que: 'aparato', dice, detalle: junto(suCaja), hilos: elAparato(rastro.entidadId, nombre) };
  },
  'aparato.cerrar_sesion': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'otro aparato';
    const caja = texto(p, 'cajaAbierta');
    const detalle = caja === null ? null : `Se quedó abierta ${caja}`;
    return { familia: 'persona', que: 'aparato', dice: `cerró la sesión de ${nombre}`, detalle, hilos: elAparato(rastro.entidadId, nombre) };
  },
  'aparato.olvidar': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'un aparato';
    return { familia: 'ajuste', que: 'aparato', dice: `olvidó el aparato ${nombre}`, hilos: elAparato(rastro.entidadId, nombre) };
  },
  'aparato.probar': ({ p, rastro }) => {
    const nombre = texto(p, 'nombre') ?? 'otro aparato';
    const esCajon = texto(p, 'que') === 'cajon';
    const dice = `pidió probar ${esCajon ? 'el cajón' : 'la impresora'} de ${nombre}`;
    return {
      familia: esCajon ? 'caja' : 'ajuste',
      que: 'aparato',
      dice,
      ojo: esCajon ? 'Se pidió abrirlo sin una venta' : null,
      hilos: elAparato(rastro.entidadId, nombre),
    };
  },
  'aparato.imprimir': ({ p, rastro, n }) => {
    const id = unId(p, 'cuentaId');
    const cuenta = n.de('cuenta', id);
    const que = PAPELES[texto(p, 'papel') ?? ''] ?? 'un papel';
    const de = cuenta === null ? '' : ` (${cuenta.nombre})`;
    const donde = n.de('aparato', rastro.aparatoId)?.nombre ?? null;
    const hilos = id === null ? [] : [{ tipo: 'cuenta' as const, id, nombre: cuenta?.nombre ?? 'Cuenta' }];
    return esCierto(p, 'salio')
      ? { familia: 'venta', que: 'impresion', dice: `imprimió ${que}${de}`, detalle: donde, hilos }
      : {
          familia: 'venta',
          que: 'impresion_fallida',
          dice: `quiso imprimir ${que}${de} y no salió`,
          detalle: donde,
          motivo: texto(p, 'motivo'),
          hilos,
          ojo: 'No salió el papel',
        };
  },
};

const QUE_SE_MOVIO = [
  ['nuevas', 'puso'],
  ['cambiadas', 'movió'],
  ['quitadas', 'quitó'],
] as const;

const elAparato = (id: string | null, nombre: string) =>
  id === null ? [] : [{ tipo: 'aparato' as const, id, nombre }];

/** Qué le pasó al mapa, por sus mesas. Nulo si no cambió nada. */
const queLePasoAlMapa = (p: unknown, dice: string) => {
  const partes = QUE_SE_MOVIO.flatMap(([cuales, verbo]) => {
    const mesas = numeros(p, `mesas.${cuales}`);
    return mesas.length === 0 ? [] : [`${verbo} ${mesas.length > 4 ? `${String(mesas.length)} mesas` : lasMesas(mesas)}`];
  });
  const otras = QUE_SE_MOVIO.reduce((suma, [cuales]) => suma + cuantas(p, `secciones.${cuales}`) + cuantas(p, `pisos.${cuales}`), 0);
  if (partes.length === 0 && otras === 0) return null;
  return { ...ajuste('mapa', dice), detalle: junto(...partes, otras > 0 && 'También secciones o pisos') };
};

const MOTIVOS_PARA = [
  ['cancelar', 'para cancelar'],
  ['descuento', 'para descontar'],
  ['cortesia', 'para invitar'],
] as const;

/** Cuando sólo se cambió una cosa del negocio, se dice cuál. */
const DEL_NEGOCIO: Readonly<Record<string, string>> = {
  metaDiaCentavos: 'cambió la meta del día',
  apariencia: 'cambió cómo se ve el punto de venta',
  logo: 'cambió el logo del negocio',
};

export const FRASES_DEL_NEGOCIO: Frases = {
  'mapa.guardar': ({ p }) => queLePasoAlMapa(p, 'cambió el mapa de mesas'),
  'mapa.volver_al_de_siempre': ({ p }) => queLePasoAlMapa(p, 'regresó al mapa de siempre'),
  'mapa.marcar_de_siempre': () => ajuste('mapa', 'dejó este mapa como el de siempre'),
  'mapa.cerrar_seccion': ({ p }) => {
    if (esCierto(p, 'yaEstaba')) return null;
    const cual = texto(p, 'seccion') ?? 'una sección';
    const quedan = numeros(p, 'quedan');
    return {
      ...ajuste('seccion', `${esCierto(p, 'cerrada') ? 'cerró' : 'abrió'} ${cual}`),
      detalle: quedan.length === 0 ? null : `Se quedaron ${lasMesas(quedan)}`,
    };
  },
  'negocio.guardar': ({ p }) => {
    const cambio = lista(p, 'cambio');
    const solo = cambio.length === 1 ? cambio[0] : undefined;
    return ajuste('negocio', DEL_NEGOCIO[typeof solo === 'string' ? solo : ''] ?? 'cambió los datos del negocio');
  },
  'negocio.guardar_horario': () => ajuste('horario', 'cambió el horario del negocio'),
  'mesa.sacar_de_servicio': ({ p }) =>
    esCierto(p, 'yaEstaba')
      ? null
      : { ...ajuste('mesa_fuera', `sacó de servicio ${lasMesas(numero(p, 'mesa') === null ? [] : [Number(numero(p, 'mesa'))])}`), motivo: texto(p, 'motivo') },
  'mesa.regresar_a_servicio': ({ p }) =>
    esCierto(p, 'yaEstaba')
      ? null
      : ajuste('mesa_fuera', `regresó a servicio ${lasMesas(numero(p, 'mesa') === null ? [] : [Number(numero(p, 'mesa'))])}`),
  'cocina.fijar_ajustes': () => ajuste('cocina', 'cambió cómo trabaja la cocina'),
  'avisos.fijar_ajustes': ({ p }) =>
    ajuste('avisos', cuantas(p, 'reglas') > 0 ? 'cambió a quién se le avisa' : 'cambió cómo suena el negocio'),
  'venta.fijar_ajustes': ({ p }) => {
    const para = MOTIVOS_PARA.flatMap(([cual, dice]) => (campo(p, `entrada.motivos.${cual}`) === undefined ? [] : [dice]));
    const solo = para.length > 0 && Object.keys(Object(campo(p, 'entrada'))).length === 1;
    return {
      ...ajuste('venta', solo ? `cambió los motivos ${para.join(' y ')}` : 'cambió cómo se cobra'),
      detalle: campo(p, 'entrada.iva') === undefined ? null : 'Incluye el IVA',
    };
  },
  'portal.fijar_ajustes': () => ajuste('portal', 'cambió el portal de las mesas'),
  'portal.fijar_diseno_de_codigos': () => ajuste('codigos', 'cambió cómo se ven los códigos de las mesas'),
  'portal.cambiar_codigo': ({ rastro, n }) => ajuste('codigos', `cambió el código de ${laMesaDe(n.de('mesa', rastro.entidadId))}`),
  'portal.regresar_codigo': ({ rastro, n }) => ajuste('codigos', `regresó el código de antes a ${laMesaDe(n.de('mesa', rastro.entidadId))}`),
  'portal.anotar_impresos': ({ p }) => ajuste('codigos', `imprimió ${String(cuantas(p, 'mesas'))} códigos de mesa`),
  'portal.no_salieron': () => ajuste('codigos', 'dijo que unos códigos no se imprimieron'),
};

function laMesaDe(mesa: { readonly nombre: string } | null): string {
  return mesa === null ? 'una mesa' : mesa.nombre.replace(/^Mesa /, 'la mesa ');
}

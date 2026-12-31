import { CODIGOS_ERROR, ErrorDominio, LO_QUE_SE_SACA, type DatosSacados, type LoQueSeSaca, type TablaParaExcel } from '@morphiqpos/contracts';
import { repoClientes, repoListaDeVentas, repoPlatillos } from '@morphiqpos/data';
import { entenderBusqueda, folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_ADMINISTRACION } from './ver.ts';

/** Lo más que cabe en una respuesta. Si hay más no se recorta: se dice. */
const TOPE = 20_000;
const sonMuchos = (cuales: string) =>
  new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_CONFLICTO, `Son más de 20,000 ${cuales}. Sácalas por mes desde Ventas.`);

const pesos = (centavos: bigint | number): string => {
  const todo = BigInt(centavos);
  return `${String(todo / 100n)}.${String(todo % 100n).padStart(2, '0')}`;
};

async function laCarta({ tx, ambito, ahora }: Contexto): Promise<TablaParaExcel> {
  const { organizacionId } = ambito;
  const secciones = new Map((await repoPlatillos.leerSecciones(tx, organizacionId)).map((una) => [una.id, una.nombre]));
  const platillos = (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora)).filter((uno) => uno.activo);
  return [
    ['Nombre', 'Sección', 'Precio', 'Descripción'],
    ...platillos.map((uno) => [uno.nombre, secciones.get(uno.seccionId) ?? '', pesos(uno.precioCentavos), uno.descripcion ?? '']),
  ];
}

async function losClientes({ tx, ambito }: Contexto): Promise<TablaParaExcel> {
  const clientes = await repoClientes.clientesParaSacar(tx, ambito.organizacionId, TOPE + 1);
  if (clientes.length > TOPE) throw sonMuchos('clientes');
  return [
    ['Nombre', 'Teléfono', 'Correo', 'Visitas', 'Ha gastado'],
    ...clientes.map((uno) => [uno.nombre, uno.telefono ?? '', uno.correo ?? '', uno.visitas, pesos(uno.gastadoCentavos)]),
  ];
}

const COMO_QUEDO = { cobrada: 'Cobrada', parte: 'Devuelta en parte', devuelta: 'Devuelta', cancelada: 'Cancelada' } as const;

/** Un renglón por venta, de la más nueva a la más vieja. Las que siguen abiertas todavía no son ventas. */
async function lasVentas(ctx: Contexto): Promise<TablaParaExcel> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { zona, horaCambio, prefijo } = await leerAjustes(tx, organizacionId, ahora);
  const { ventas } = await repoListaDeVentas.leerVentas(tx, {
    organizacionId,
    sucursalId: sucursalDe(ambito),
    deEmpleadoId: null,
    dia: null,
    zona,
    horaCambio,
    estado: null,
    cajaId: null,
    busca: entenderBusqueda(''),
    despuesDe: null,
    cuantas: TOPE,
  });
  if (ventas.length > TOPE) throw sonMuchos('ventas');
  const enSuZona = new Intl.DateTimeFormat('sv-SE', { timeZone: zona, dateStyle: 'short', timeStyle: 'short' });
  return [
    ['Ticket', 'Día', 'Hora', 'Dónde', 'Cómo se pagó', 'Total', 'Propina', 'Devuelto', 'Cómo quedó', 'Atendió', 'Cobró'],
    ...ventas.flatMap((una) => {
      if (una.estado === 'abierta') return [];
      const [dia = '', hora = ''] = enSuZona.format(new Date(una.cuando)).split(' ');
      const donde = una.paraLlevar === null ? `Mesa ${una.mesas.join(' y ')}` : `Para llevar ${String(una.paraLlevar.numero)}`;
      const devuelto = BigInt(una.devueltoCentavos) + BigInt(una.propinaDevueltaCentavos);
      return [
        [
          folioVisible(una.serie, una.folio, prefijo), dia, hora, donde, una.metodos.join(' y '), pesos(una.totalCentavos),
          pesos(una.propinaCentavos), pesos(devuelto), COMO_QUEDO[una.estado], una.atiende ?? '', una.cobro ?? '',
        ],
      ];
    }),
  ];
}

const TABLAS: Readonly<Record<LoQueSeSaca, (ctx: Contexto) => Promise<TablaParaExcel>>> = {
  carta: laCarta,
  clientes: losClientes,
  ventas: lasVentas,
};

/** Las tablas que se descargan. Va como lo que escribe porque deja rastro: quién se llevó qué. */
export const sacarDatos = definirComando({
  nombre: 'datos.sacar',
  entidad: 'organizacion',
  escribe: true,
  roles: DE_ADMINISTRACION,
  entrada: z.object({ que: z.array(z.enum(LO_QUE_SE_SACA)).min(1).max(LO_QUE_SE_SACA.length) }),
  // Teléfonos y correos no se copian a otra tabla. Un reintento contesta sin nada: se vuelve a pedir.
  seGuarda: (): DatosSacados => ({}),
  ejecutar: async (ctx: Contexto, { que }): Promise<DatosSacados> => {
    const tablas = new Map<LoQueSeSaca, TablaParaExcel>();
    for (const cual of new Set(que)) tablas.set(cual, await TABLAS[cual](ctx));
    // Sin contar los títulos.
    const cuantos = Object.fromEntries([...tablas].map(([cual, filas]) => [cual, filas.length - 1]));
    ctx.auditar({ entidadId: ctx.ambito.organizacionId, payload: { cuantos } });
    return Object.fromEntries(tablas);
  },
});

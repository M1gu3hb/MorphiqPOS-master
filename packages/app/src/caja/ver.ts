import { CODIGOS_ERROR, colorDeCaja, ErrorDominio, type CajasEnPantalla } from '@morphiqpos/contracts';
import { repoCajas, repoCajasDelNegocio } from '@morphiqpos/data';
import { cuentaACiegas } from '@morphiqpos/domain/caja';
import { folioVisible } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA, DEL_PISO } from '../mesas/roles.ts';
import { cajaEnPantalla } from './corte.ts';
import { cajasPosibles, esperaSuCorte } from './elegir.ts';

/**
 * La caja de este aparato, o la que se pida, y cuáles hay abiertas y libres. Quien sólo atiende mesas ve
 * si hay una abierta, no cuánto trae.
 */
export async function cajasEnPantalla(ctx: Contexto, cajaId?: string): Promise<CajasEnPantalla> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId, terminalId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const veImportes = DE_LA_CAJA.includes(ambito.rol);
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  const fondoFijoCentavos = ajustes.fondoFijo === null ? null : aNumero(ajustes.fondoFijo);
  const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
  const libres = (await repoCajas.cajasLibres(tx, organizacionId, sucursalId, { para: terminalId })).map(
    ({ lugar, nombre, color, dejadoCentavos, delEquipoCentavos, fondoFijoCentavos: suyo }) => ({
      lugar,
      nombre,
      color: colorDeCaja(color),
      abreConCentavos: suyo === null ? fondoFijoCentavos : aNumero(suyo),
      dejadoCentavos: veImportes && dejadoCentavos !== null ? aNumero(dejadoCentavos) : null,
      delEquipoCentavos: veImportes ? aNumero(delEquipoCentavos) : null,
    }),
  );
  const orden = (await repoCajasDelNegocio.leerCajasDelNegocio(tx, organizacionId, sucursalId))
    .filter((una) => una.activa)
    .map((una) => una.lugar);
  // Contando a ciegas, el fondo es parte de lo que debe haber.
  const veElFondo = veImportes && !(ajustes.reglas.aCiegas && cuentaACiegas(ambito.rol));
  const lista = abiertas.map((caja) => ({
    id: caja.id,
    lugar: caja.lugar,
    nombre: caja.nombre,
    color: colorDeCaja(caja.color),
    abrio: caja.abrio,
    abiertaEn: caja.abiertaEn.toISOString(),
    esDeOtroDia: esperaSuCorte(caja, ahora, ajustes),
    esTuya: caja.terminalId === terminalId,
    aparatoId: caja.terminalId,
    aparato: caja.aparato,
    vieneDe: caja.vieneDe,
    fondoCentavos: veElFondo ? aNumero(caja.fondoCentavos) : null,
  }));
  if (!veImportes) {
    return { caja: null, abiertas: lista, libres, orden, fondoFijoCentavos, reglas: null, ultimoCorte: null };
  }

  const posibles = cajasPosibles(ctx, ajustes, abiertas);
  const caja =
    cajaId === undefined
      ? posibles.length === 1
        ? posibles[0]
        : undefined
      : await repoCajas.leerCaja(tx, organizacionId, cajaId);
  if (caja === null) {
    throw new ErrorDominio(CODIGOS_ERROR.CORTE_NO_ENCONTRADO, 'Ese corte no existe.');
  }
  const ultimo =
    terminalId === null ? null : await repoCajas.ultimoCorte(tx, organizacionId, terminalId);
  return {
    caja: caja === undefined ? null : await cajaEnPantalla(ctx, caja, ajustes),
    abiertas: lista,
    libres,
    orden,
    fondoFijoCentavos,
    reglas: ajustes.reglas,
    ultimoCorte:
      ultimo?.cierre == null
        ? null
        : {
            cajaId: ultimo.id,
            folio: folioVisible(ultimo.serie, ultimo.folio, ajustes.prefijo),
            cerradaEn: ultimo.cierre.cerradaEn.toISOString(),
            dejadoCentavos: aNumero(
              ultimo.cierre.contadoCentavos -
                ultimo.cierre.retiradoCentavos -
                ultimo.cierre.seQuedaDelEquipoCentavos,
            ),
            delEquipoCentavos: aNumero(ultimo.cierre.seQuedaDelEquipoCentavos),
          },
  };
}

export const verCaja = definirComando({
  nombre: 'caja.ver',
  entidad: 'sesion_caja',
  escribe: false,
  roles: DEL_PISO,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({ cajaId: id.optional() }),
  ejecutar: (ctx: Contexto, { cajaId }) => cajasEnPantalla(ctx, cajaId),
});

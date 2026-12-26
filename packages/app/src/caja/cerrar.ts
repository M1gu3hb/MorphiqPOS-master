import {
  CODIGOS_ERROR,
  ErrorDominio,
  type CajaCerrada,
  type CajaEnPantalla,
} from '@morphiqpos/contracts';
import { repoCajas, repoCuentas, repoDevoluciones, repoPropinas, repoReservasPagos } from '@morphiqpos/data';
import {
  autorizaEnLaCaja,
  cerrarCaja as conConteo,
  exigirCajaAbierta,
  exigirQueSePuedaReabrir,
  motivoDelCierre,
  permisoEnLaCaja,
  revisarCuentasAlCerrar,
} from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id, motivoEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import { siCabeOtraCaja } from './abrir.ts';
import { cajaEnPantalla, corteDe, propinaDelCajon, seCuentaACiegas } from './corte.ts';
import { diaQueSeCerro } from './dia.ts';
import {
  cajasPosibles,
  comoCajaDelTurno,
  elegirCaja,
  esperaSuCorte,
  exigirCaja,
  exigirSiEsAjena,
} from './elegir.ts';
import { conteoEntrada } from './entradas.ts';
import { guardarResumenes } from './resumen.ts';

/** Hace el corte y cierra. Con diferencia también se cierra, diciendo por qué: queda anotada. */
export const cerrarCaja = definirComando({
  nombre: 'caja.cerrar',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({
    cajaId: id.optional(),
    ...conteoEntrada,
    /** El que se quiere dejar. Si no alcanza, se queda lo que haya. */
    fondoDeMananaCentavos: centavosEntrada,
    /** Por qué falta o sobra: uno de `MOTIVOS_DE_DIFERENCIA` u otro. Si no cuadra, sin esto no cierra. */
    motivo: motivoEntrada.optional(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CajaCerrada> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, terminalId } = ambito;
    exigirPermiso(ctx, permisoEnLaCaja(ambito.rol, 'cerrar'));
    const sucursalId = sucursalDe(ambito);
    const ajustes = await leerAjustes(tx, organizacionId, ahora);

    // Antes que las cajas: quien cambia una reserva aparta primero a su persona.
    const seQueda = await repoReservasPagos.apartarLoQueSeQueda(tx, { organizacionId, sucursalId });
    // La propina que se aparta es de lo que se debe: otra caja puede estar entregándola.
    await repoPropinas.apartarPropinas(tx, organizacionId, { sucursalId });
    // Todas las abiertas: si dos cierran a la vez, una de las dos es la última y tiene que saberlo.
    const vistas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
    const ids = vistas.map((caja) => caja.id);
    await repoCajas.apartarCajas(tx, organizacionId, ids, 'mover');
    const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
    // Con la de ayer y la de hoy en el mismo aparato no se adivina: el conteo es de un cajón.
    const suyas = abiertas.filter((una) => una.terminalId === terminalId);
    const posibles = suyas.length > 1 ? suyas : cajasPosibles(ctx, ajustes, abiertas);
    const caja =
      elegirCaja(abiertas, posibles, entrada.cajaId) ??
      (entrada.cajaId === undefined
        ? null
        : await repoCajas.leerCaja(tx, organizacionId, entrada.cajaId));
    exigirCajaAbierta(caja && comoCajaDelTurno(caja));
    const suya = exigirCaja(caja);
    exigirSiEsAjena(ctx, suya);

    const sinCobrar = await repoCajas.cuentasSinCobrar(tx, organizacionId, sucursalId);
    const aviso = revisarCuentasAlCerrar(sinCobrar, {
      // La que espera su corte no cobra: no cuenta como la que se queda a cobrar las mesas.
      otrasAbiertas: abiertas.filter(
        (una) => una.id !== suya.id && !esperaSuCorte(una, ahora, ajustes),
      ).length,
      esDeOtroDia: esperaSuCorte(suya, ahora, ajustes),
    });
    const { esperadoCentavos } = await corteDe(ctx, suya);
    const cierre = conConteo(
      esperadoCentavos,
      entrada,
      entrada.fondoDeMananaCentavos,
      await propinaDelCajon(ctx, suya),
    );
    const aCiegas = await seCuentaACiegas(ctx, suya, ajustes);
    const motivo = motivoDelCierre(cierre.diferenciaCentavos, entrada.motivo, aCiegas);
    // Una caja reabierta conserva su folio: es el mismo corte, corregido.
    const folio =
      suya.folio ?? (await repoCuentas.tomarFolio(tx, organizacionId, sucursalId, suya.serie));
    await repoCajas.cerrar(tx, organizacionId, suya.id, {
      ...cierre,
      motivo,
      folio,
      empleadoId: empleoId,
      ahora,
    });
    const piezas = (entrada.piezas ?? []).map((una) => ({
      denominacionCentavos: BigInt(una.denominacionCentavos),
      piezas: una.piezas,
    }));
    await repoCajas.guardarPiezas(tx, organizacionId, suya.id, piezas, empleoId, ahora);
    await repoReservasPagos.anotarCorte(tx, organizacionId, seQueda.map(({ pagoId }) => pagoId), suya.id);
    const devueltoSinCaja = await repoDevoluciones.anotarCorte(tx, { organizacionId, sucursalId }, suya.id);
    ctx.auditar({
      entidadId: suya.id,
      payload: {
        folio: String(folio),
        esperadoCentavos: String(cierre.esperadoCentavos),
        contadoCentavos: String(cierre.contadoCentavos),
        diferenciaCentavos: String(cierre.diferenciaCentavos),
        motivo,
        delEquipoCentavos: String(cierre.delEquipoCentavos),
        faltaAlEquipoCentavos: String(cierre.faltaAlEquipoCentavos),
        retiradoCentavos: String(cierre.retiradoCentavos),
        mesasSinCobrar: sinCobrar.mesas,
        paraLlevarSinCobrar: sinCobrar.paraLlevar,
        anticiposQueSeQuedanCentavos: seQueda.reduce((suma, { centavos }) => suma + centavos, 0),
        devueltoSinCajaCentavos: String(devueltoSinCaja),
      },
    });
    const cerrada = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, suya.id));
    const enPantalla = await cajaEnPantalla(ctx, cerrada, ajustes);
    const dia = await diaQueSeCerro(ctx, cerrada, ajustes);
    await guardarResumenes(ctx, cerrada, { corte: enPantalla, dia }, ajustes);
    return { caja: enPantalla, aviso, faltaAlEquipoCentavos: aNumero(cierre.faltaAlEquipoCentavos), dia };
  },
});

/** Abre otra vez una caja ya cerrada para corregir su corte. El cierre anterior se conserva. */
export const reabrirCaja = definirComando({
  nombre: 'caja.reabrir',
  entidad: 'sesion_caja',
  escribe: true,
  roles: DE_LA_CAJA,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
  entrada: z.object({ cajaId: id, motivo: motivoEntrada }),
  ejecutar: async (ctx: Contexto, { cajaId, motivo }): Promise<CajaEnPantalla> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const autorizaId = exigirPermiso(ctx, permisoEnLaCaja(rol, 'reabrir'), (puesto) =>
      autorizaEnLaCaja(puesto, 'reabrir'),
    );
    await repoCajas.apartarCajas(tx, organizacionId, [cajaId], 'mover');
    const caja = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, cajaId));
    const { cierre } = caja;
    exigirQueSePuedaReabrir({
      cerradaEn: cierre?.cerradaEn ?? null,
      seAbrioOtraDespues: await repoCajas.seAbrioOtraDespues(tx, organizacionId, caja),
      motivo,
    });
    if (cierre === null) throw new Error('La regla dejó reabrir una caja abierta.');
    const { esperadoCentavos } = await corteDe(ctx, caja);
    await siCabeOtraCaja(ctx, caja.terminalId, async () =>
      repoCajas.reabrir(tx, {
        organizacionId,
        cajaId,
        cierre: {
          ...cierre,
          cerroId: cierre.cerroId ?? caja.abrioId,
          esperadoCentavos: cierre.esperadoCentavos ?? esperadoCentavos,
        },
        piezas: await repoCajas.leerPiezas(tx, organizacionId, cajaId),
        empleadoId: empleoId,
        autorizaId,
        motivo,
        ahora,
      }),
    );
    ctx.auditar({
      entidadId: cajaId,
      // Al reabrir, la caja suelta el motivo de su cierre: aquí se queda.
      payload: {
        motivo,
        contadoCentavos: String(cierre.contadoCentavos),
        motivoDelCierre: cierre.motivo,
      },
    });
    const abierta = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, cajaId));
    // Se mira hasta aquí: al reabrirla la base ya apartó la sucursal, y nadie la puede estar quitando.
    if (abierta.quitada) {
      throw new ErrorDominio(
        CODIGOS_ERROR.TRANSICION_INVALIDA,
        `«${abierta.nombre}» ya no está entre las cajas del negocio: su corte se queda como está.`,
      );
    }
    return cajaEnPantalla(ctx, abierta, await leerAjustes(tx, organizacionId, ahora));
  },
});

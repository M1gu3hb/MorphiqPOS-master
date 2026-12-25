import { CODIGOS_ERROR, ErrorDominio, type VentaEntera } from '@morphiqpos/contracts';
import { repoCajas, repoCobros, repoCuentas, repoPropinas, repoVentaEntera } from '@morphiqpos/data';
import { exigirEfectivo } from '@morphiqpos/domain/caja';
import { z } from 'zod';

import { corteDe } from '../caja/corte.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, enPesos, id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { anotar } from '../inventario/operacion.ts';
import { apartarCuenta, cuentaNoEncontrada, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { exigirComoSeCobra } from '../venta/cobrar.ts';
import { exigirVersion, noSePuede, versionEntrada } from './entrada.ts';
import type { DetalleDeCorreccion } from './historia.ts';
import { comoSeCorrige } from './se-corrige.ts';
import { ventaEntera } from './venta-entera.ts';

/** Se anotó en efectivo y fue con tarjeta, o la propina quedó mal. El total de la cuenta no se toca. */

/** El cambio de ese billete, si todavía alcanza. Si ya no se sabe con cuánto pagó, no se inventa. */
function conEseBillete(
  metodo: string,
  { metodo: antes, montoCentavos, recibidoCentavos }: repoCobros.PagoCobrado,
  propinaCentavos: bigint,
) {
  const cambio = recibidoCentavos === null ? -1n : recibidoCentavos - montoCentavos - propinaCentavos;
  return metodo === 'efectivo' && antes === 'efectivo' && cambio >= 0n
    ? { recibidoCentavos, cambioCentavos: cambio }
    : { recibidoCentavos: null, cambioCentavos: 0n };
}

export const corregirPago = definirComando({
  nombre: 'ventas.corregir_pago',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({
    cuentaId: id,
    pagoId: id,
    version: versionEntrada,
    metodo: z.enum(['efectivo', 'tarjeta', 'transferencia']),
    propinaCentavos: centavosEntrada,
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<VentaEntera> => {
    const { tx, ambito } = ctx;
    const { organizacionId, rol } = ambito;
    const { cuentaId, pagoId, metodo } = entrada;
    const propinaCentavos = BigInt(entrada.propinaCentavos);
    await repoPropinas.apartarPropinas(tx, organizacionId, { cuentaId });
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const vendido = await repoVentaEntera.leerVendido(tx, organizacionId, cuentaId);
    if (vendido === undefined) throw cuentaNoEncontrada();
    exigirVersion(vendido.version, entrada.version);
    exigirComoSeCobra(ajustes, rol, [{ metodo, propinaCentavos: entrada.propinaCentavos }]);

    const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
    const pago = vigentes.find((uno) => uno.id === pagoId);
    if (pago === undefined) throw noSePuede('Ese pago ya no está en la venta.');
    const caja = await apartarSuCaja(ctx, pago);
    const { como, no } = comoSeCorrige(ctx, cuenta.estado, pago, caja);
    if (caja === null || no !== null) throw noSePuede(no ?? 'Ese pago no se corrige.');
    const autorizaId = exigirPermiso(ctx, como === 'toque' ? 'libre' : 'con_pin');
    if (pago.metodo === metodo && pago.propinaCentavos === propinaCentavos) {
      throw noSePuede('Así está anotado ya.');
    }
    if (pago.montoCentavos + propinaCentavos === 0n) {
      throw noSePuede('Ese pago fue sólo propina: para quitarla, devuélvela.');
    }
    const donde = { organizacionId, sucursalId: cuenta.sucursalId };
    const entregada = (await repoPropinas.yaEntregadas(tx, donde, cuentaId, ctx.ahora)).get(pagoId) ?? 0n;
    if (propinaCentavos < entregada) {
      throw new ErrorDominio(
        CODIGOS_ERROR.PROPINA_YA_LIQUIDADA,
        `De esa propina ya se le entregaron ${enPesos(entregada)} al equipo.`,
      );
    }
    const enBilletes = (forma: string, propina: bigint) =>
      forma === 'efectivo' ? pago.montoCentavos + propina : 0n;
    const { esperadoCentavos } = await corteDe(ctx, caja);
    exigirEfectivo(
      enBilletes(pago.metodo, pago.propinaCentavos) - enBilletes(metodo, propinaCentavos),
      esperadoCentavos,
    );

    await repoCobros.corregirPago(tx, organizacionId, pagoId, {
      metodo,
      propinaCentavos,
      ...conEseBillete(metodo, pago, propinaCentavos),
      seDebeOtraVez: propinaCentavos > entregada,
      otraForma: metodo !== pago.metodo,
    });
    const detalle: DetalleDeCorreccion = {
      pagoId,
      antes: { metodo: pago.metodo, propina: aNumero(pago.propinaCentavos) },
      despues: { metodo, propina: entrada.propinaCentavos },
    };
    await anotar(ctx, 'correccion', { cuentaId, detalle });
    await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, {}, ctx.ahora);
    ctx.auditar({ entidadId: cuentaId, payload: { ...detalle, cajaId: caja.id, autorizaId } });
    return ventaEntera(ctx, cuentaId, ajustes, 'todas');
  },
});

/** Vuelta a leer ya apartada: si alguien la cerró mientras tanto, aquí se ve cerrada. */
async function apartarSuCaja({ tx, ambito }: Contexto, { cajaId }: repoCobros.PagoCobrado) {
  if (cajaId === null) return null;
  await repoCajas.apartarCajas(tx, ambito.organizacionId, [cajaId], 'mover');
  return repoCajas.leerCaja(tx, ambito.organizacionId, cajaId);
}

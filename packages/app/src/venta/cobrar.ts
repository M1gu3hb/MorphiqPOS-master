import { CODIGOS_ERROR, ErrorDominio, type CobroHecho, type FormaDePago } from '@morphiqpos/contracts';
import { repoCobros, repoCocina, repoCuentas, repoRenglones } from '@morphiqpos/data';
import { billetesDelPago, exigirCajaDeHoy } from '@morphiqpos/domain/caja';
import { cuentaPorCobrar, estadoAlCobrar } from '@morphiqpos/domain/cocina';
import {
  exigirCuentaCubierta,
  exigirTotalVigente,
  repartirAbono,
  repartirPagos,
} from '@morphiqpos/domain/venta';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { siSeAnota, sinLoQueNoSeAnota } from '../caja/billetes.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from '../caja/elegir.ts';
import { billetesEntrada } from '../caja/entradas.ts';
import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { elNegocioNo } from '../fallos.ts';
import { sumarAlCobrar } from '../fidelidad/al-cobrar.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { vaciarMesas } from '../mesas/soltar.ts';
import { mandarLoNuevo } from '../orden/enviar.ts';
import { anticipoDe, usarAnticipo } from './anticipo.ts';
import { exigirCuentaCobrable } from './pedir-cuenta.ts';
import { exigirQuienCobra } from './quien-cobra.ts';
import { sumaDe } from './recalcular.ts';
import { exigirQueNoSeDijoQueNo, referenciaEntrada } from './tarjeta-no-paso.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

/** Qué parte se cobra, o nula si va entera. */
function parteACobrar(
  partes: readonly repoCuentas.ParteDeCuenta[],
  indice: number | undefined,
): repoCuentas.ParteDeCuenta | null {
  if (partes.length === 0 && indice === undefined) return null;
  const parte = partes.find((una) => una.indice === indice);
  if (parte !== undefined && parte.pagadaEn === null) return parte;
  throw new ErrorDominio(
    CODIGOS_ERROR.PARTE_NO_DISPONIBLE,
    parte !== undefined
      ? 'Esa parte ya se pagó.'
      : partes.length === 0
        ? 'La cuenta ya no está dividida: revísala antes de cobrar.'
        : 'La cuenta está dividida: di qué parte se paga.',
  );
}

/** Que el negocio deje cobrar así: a ese puesto, con eso y con propina. */
export function exigirComoSeCobra(
  ajustes: Ajustes,
  rol: string,
  pagos: readonly { readonly metodo: FormaDePago; readonly propinaCentavos?: number | undefined }[],
): void {
  exigirQuienCobra(ajustes, rol);
  const { venta } = ajustes;
  const apagada = pagos.find(({ metodo }) => !venta.formasDePago.includes(metodo));
  if (apagada !== undefined) throw elNegocioNo(`Este negocio no cobra con ${apagada.metodo}.`);
  if (!venta.propina.activa && pagos.some(({ propinaCentavos = 0 }) => propinaCentavos > 0)) {
    throw new ErrorDominio(CODIGOS_ERROR.PROPINA_NO_PERMITIDA, 'En este negocio no se cobra propina.');
  }
}

const pago = z.strictObject({
  metodo: z.enum(['efectivo', 'tarjeta', 'transferencia']),
  /** De la cuenta, sin la propina. */
  montoCentavos: centavosEntrada,
  propinaCentavos: centavosEntrada.optional(),
  /** El billete que dieron, en efectivo. */
  recibidoCentavos: centavosEntrada.optional(),
  /** Cuáles dieron (`entran`) y cuáles se dieron de cambio (`salen`), si el negocio los anota. */
  billetes: billetesEntrada,
  referencia: referenciaEntrada.optional(),
});

/**
 * Cobra una cuenta o una de sus partes, o un abono de ellas. Con todo pagado, la mesa queda por limpiar. El mesero
 * también cobra, a su nombre, si el negocio no lo dejó sólo en la caja.
 */
export const cobrar = definirComando({
  nombre: 'cuenta.cobrar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', cajaId: 'sesiones_caja' },
  entrada: z.object({
    cuentaId: id,
    /** Lo que la pantalla dijo que faltaba, sin propina. Si ya no es eso, no se cobra. */
    totalCentavos: centavosEntrada,
    /** Vacío sólo si no hay nada que pagar: todo fue cortesía. */
    pagos: z.array(pago).max(10),
    parte: z.number().int().min(1).optional(),
    /** Se paga sólo algo de lo que falta: se guarda ya, y la cuenta sigue abierta. */
    abono: z.literal(true).optional(),
    cajaId: id.optional(),
  }),
  yaPaso: ({ cuentaId, pagos }) => {
    const porFuera = pagos.filter((uno) => uno.metodo !== 'efectivo');
    if (porFuera.length === 0) return null;
    const cobradoSinAplicar = porFuera.map(({ recibidoCentavos: _billete, billetes: _cuales, ...uno }) => uno);
    return {
      entidadId: cuentaId,
      payload: { cobradoSinAplicar },
      aviso: 'Lo que ya cobró la terminal quedó anotado.',
    };
  },
  ejecutar: async (ctx: Contexto, entrada): Promise<CobroHecho> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const { cuentaId, abono = false } = entrada;
    const apartadaLaCuenta = await apartarCuenta(ctx, cuentaId);
    const { cuenta, mesas, ajustes } = apartadaLaCuenta;
    exigirComoSeCobra(ajustes, rol, entrada.pagos);
    if (!cuentaPorCobrar(cuenta.estado)) {
      throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
    }
    await exigirQueNoSeDijoQueNo(ctx, cuentaId, entrada.pagos);
    // La caja va antes que las existencias, como al comprar: si no, se detienen una a la otra.
    const apartada = await apartarCaja(
      ctx,
      ajustes,
      cuenta.sucursalId,
      entrada.cajaId,
      'cobrar',
    );
    exigirCajaDeHoy(apartada && comoCajaDelTurno(apartada), ahora, ajustes);

    // Quien paga antes de llevárselo: o queda pagado y sale a cocina, o ninguna de las dos.
    const esperaACocina = cuenta.paraLlevar && abono;
    // Con dinero que ya entró no se le regresa por algo que se acabó: la venta se guarda, y lo que falte se arregla después.
    const yaPagaron = cuenta.estado === 'parcialmente_pagada' || entrada.pagos.some(({ metodo }) => metodo !== 'efectivo');
    if (cuenta.paraLlevar && !abono) await mandarLoNuevo(ctx, apartadaLaCuenta, undefined, yaPagaron);
    const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
    exigirCuentaCobrable(renglones, esperaACocina);
    const partes = await repoCuentas.leerPartes(tx, organizacionId, cuentaId);
    const parte = parteACobrar(partes, entrada.parte);
    const vigentes = await repoCobros.pagosVigentes(tx, organizacionId, cuentaId);
    const anticipo = await anticipoDe(ctx, cuentaId, cuenta.totalCentavos - sumaDe(vigentes));
    const falta =
      parte === null
        ? cuenta.totalCentavos - sumaDe(vigentes) - anticipo.usadoCentavos
        : parte.totalCentavos - sumaDe(vigentes.filter((uno) => uno.parte === parte.indice));
    exigirTotalVigente(falta, entrada.totalCentavos);
    const pagos = (abono ? repartirAbono : repartirPagos)(entrada.pagos, falta).map((uno, i) => ({
      ...uno,
      billetes: billetesDelPago(siSeAnota(ajustes, entrada.pagos[i]?.billetes), uno),
    }));
    const terminada = !abono && partes.every((una) => una === parte || una.pagadaEn !== null);
    if (terminada) {
      const deAhora = pagos.reduce((suma, uno) => suma + uno.montoCentavos, 0n);
      exigirCuentaCubierta(cuenta.totalCentavos, sumaDe(vigentes) + anticipo.usadoCentavos + deAhora);
    }

    const caja = exigirCaja(apartada);
    const tomarFolio = async () =>
      cuenta.folio ??
      (await repoCuentas.tomarFolio(tx, organizacionId, cuenta.sucursalId, cuenta.serie));

    await ctx.paso('guardar_pagos', () =>
      repoCobros.guardarPagos(
        tx,
        {
          organizacionId,
          cuentaId,
          cajaId: caja.id,
          parte: parte?.indice ?? null,
          cobraId: empleoId,
          // En uno para llevar nadie atendió una mesa: a quién se le da lo decide gerencia.
          atiendeId: cuenta.paraLlevar ? null : cuenta.atiendeId,
          cocinaPct: ajustes.reglas.cocina,
          ahora,
        },
        pagos,
      ),
    );
    if (parte !== null && !abono) {
      await repoCobros.marcarParte(tx, organizacionId, cuentaId, parte.indice, ahora);
    }
    let folio = cuenta.folio;
    let tarjeta: CobroHecho['tarjeta'];
    if (terminada) {
      folio = await tomarFolio();
      await ctx.paso('usar_anticipo', () => usarAnticipo(ctx, cuenta, caja.id, anticipo));
      // Lo de para llevar espera listo a que se lo den a su dueño.
      if (!cuenta.paraLlevar) await servirLoListo(ctx, cuentaId);
      await repoCobros.cerrarCobrada(tx, {
        organizacionId,
        cuentaId,
        cajaId: caja.id,
        folio,
        cobraId: empleoId,
        totalCentavos: cuenta.totalCentavos,
        ahora,
      });
      await vaciarMesas(ctx, mesas, 'limpieza');
      tarjeta = await sumarAlCobrar(ctx, cuenta);
    } else if (pagos.length > 0) {
      // Una parte de $0 no es un pago: mientras nadie pague, la cuenta sigue abierta y se puede dividir de
      // otra forma.
      folio = await tomarFolio();
      const cambio = { estado: 'parcialmente_pagada', folio };
      await repoCuentas.escribirCuenta(tx, organizacionId, cuentaId, cambio, ahora);
    }

    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        folio: folio === null ? null : String(folio),
        cajaId: caja.id,
        parte: parte?.indice ?? null,
        abono,
        totalCentavos: String(falta),
        ...(anticipo.puestos.length > 0 && {
          anticipoCentavos: String(anticipo.usadoCentavos),
          sobraCentavos: String(anticipo.sobraCentavos),
        }),
        pagos: pagos.map(({ metodo, montoCentavos, propinaCentavos }) => ({
          metodo,
          montoCentavos: String(montoCentavos),
          propinaCentavos: String(propinaCentavos),
        })),
        terminada,
        ...sinLoQueNoSeAnota(ajustes, entrada),
      },
    });
    return {
      cuenta: await cuentaEnPantalla(ctx, cuentaId, ajustes),
      cambioCentavos: aNumero(pagos.reduce((suma, uno) => suma + uno.cambioCentavos, 0n)),
      terminada,
      ...(tarjeta !== undefined && { tarjeta }),
    };
  },
});

/** Lo que estaba listo se da por servido; lo que sigue en el fuego, la cocina lo termina. */
async function servirLoListo(ctx: Contexto, cuentaId: string): Promise<void> {
  const { organizacionId } = ctx.ambito;
  const platillos = await repoCocina.platillosDeLaCuenta(ctx.tx, organizacionId, cuentaId);
  const servidos = platillos.filter(
    ({ estado }) => estado !== 'entregado' && estadoAlCobrar(estado) === 'entregado',
  );
  if (servidos.length === 0) return;
  const ids = servidos.map((platillo) => platillo.id);
  await repoCocina.escribirPlatillos(ctx.tx, organizacionId, ids, 'entregado', ctx.ahora);
  // Las mesas no: esta cuenta se está yendo de ellas.
  await ponerAlDia(ctx, cuentaId, []);
}

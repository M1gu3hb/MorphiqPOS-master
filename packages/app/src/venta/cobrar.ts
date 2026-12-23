import { CODIGOS_ERROR, ErrorDominio, type CobroHecho, type FormaDePago } from '@morphiqpos/contracts';
import { repoCobros, repoCocina, repoCuentas, repoRenglones } from '@morphiqpos/data';
import { exigirCajaDeHoy } from '@morphiqpos/domain/caja';
import { cuentaAbierta, estadoAlCobrar } from '@morphiqpos/domain/cocina';
import { exigirTotalVigente, repartirPagos } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { apartarCaja, comoCajaDelTurno, exigirCaja } from '../caja/elegir.ts';
import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { elNegocioNo } from '../fallos.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DE_LA_CAJA, DEL_PISO } from '../mesas/roles.ts';
import { vaciarMesas } from '../mesas/soltar.ts';
import { mandarLoNuevo } from '../orden/enviar.ts';
import { exigirCuentaCobrable } from './pedir-cuenta.ts';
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
function exigirComoSeCobra(
  { venta }: Ajustes,
  rol: string,
  pagos: readonly { readonly metodo: FormaDePago; readonly propinaCentavos?: number | undefined }[],
): void {
  if (venta.cobran === 'caja' && !DE_LA_CAJA.some((uno) => uno === rol)) {
    throw elNegocioNo('Aquí sólo cobra la caja.');
  }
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
  referencia: z.string().trim().min(1).max(80).optional(),
});

/**
 * Cobra una cuenta o una de sus partes. Con todo pagado, la mesa queda por limpiar. El mesero también cobra,
 * a su nombre, si el negocio no lo dejó sólo en la caja.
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
    /** Lo que la pantalla le enseñó al cliente, sin propina. Si ya no es eso, no se cobra. */
    totalCentavos: centavosEntrada,
    /** Vacío sólo si no hay nada que pagar: todo fue cortesía. */
    pagos: z.array(pago).max(10),
    parte: z.number().int().min(1).optional(),
    cajaId: id.optional(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CobroHecho> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId, rol } = ambito;
    const { cuentaId } = entrada;
    const apartadaLaCuenta = await apartarCuenta(ctx, cuentaId);
    const { cuenta, mesas, ajustes } = apartadaLaCuenta;
    exigirComoSeCobra(ajustes, rol, entrada.pagos);
    if (!cuentaAbierta(cuenta.estado) && cuenta.estado !== 'parcialmente_pagada') {
      throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
    }
    // Quien paga antes de llevárselo: o hay cobro y sale a cocina, o ninguna de las dos.
    if (cuenta.paraLlevar) await mandarLoNuevo(ctx, apartadaLaCuenta);
    exigirCuentaCobrable(await repoRenglones.leerRenglones(tx, organizacionId, cuentaId));
    const partes = await repoCuentas.leerPartes(tx, organizacionId, cuentaId);
    const parte = parteACobrar(partes, entrada.parte);
    const total = parte?.totalCentavos ?? cuenta.totalCentavos;
    exigirTotalVigente(total, entrada.totalCentavos);
    const pagos = repartirPagos(entrada.pagos, total);

    const apartada = await apartarCaja(
      ctx,
      ajustes,
      cuenta.sucursalId,
      entrada.cajaId,
      'cobrar',
    );
    exigirCajaDeHoy(apartada && comoCajaDelTurno(apartada), ahora, ajustes);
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
          ahora,
        },
        pagos,
      ),
    );
    if (parte !== null) {
      await repoCobros.pagarParte(tx, organizacionId, cuentaId, parte.indice, ahora);
    }
    const terminada = partes.every((una) => una === parte || una.pagadaEn !== null);
    let folio = cuenta.folio;
    if (terminada) {
      folio = await tomarFolio();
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
        totalCentavos: String(total),
        pagos: pagos.map(({ metodo, montoCentavos, propinaCentavos }) => ({
          metodo,
          montoCentavos: String(montoCentavos),
          propinaCentavos: String(propinaCentavos),
        })),
        terminada,
      },
    });
    return {
      cuenta: await cuentaEnPantalla(ctx, cuentaId, ajustes),
      cambioCentavos: aNumero(pagos.reduce((suma, uno) => suma + uno.cambioCentavos, 0n)),
      terminada,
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

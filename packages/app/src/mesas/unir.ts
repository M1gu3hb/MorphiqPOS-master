import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoAnticipos, repoCocina, repoCuentas, repoRenglones, repoSala } from '@morphiqpos/data';
import { cuentaAbierta } from '@morphiqpos/domain/cocina';
import { exigirMesaDisponible } from '@morphiqpos/domain/sala';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { seguirLaCuenta } from '../portal/seguir.ts';
import { hoyEnLinea } from '../reservas/estorba.ts';
import { recalcularCuenta } from '../venta/recalcular.ts';
import {
  apartarMesas,
  comoDeSala,
  grupoDe,
  principalDe,
  quien,
  type Apartado,
  type Contexto,
} from './apartar.ts';
import { dejarANombreDe } from './atiende.ts';
import { DEL_PISO } from './roles.ts';

type Mesa = repoSala.MesaApartada;

export interface MesasUnidas {
  readonly mesaId: string;
  readonly cuentaId: string;
  /** Una traía un descuento que no vale para lo que quedó junto: hay que avisarlo. */
  readonly descuentoQuitado: string | null;
}

const invalida = (mensaje: string) =>
  new ErrorDominio(CODIGOS_ERROR.UNION_DE_MESAS_INVALIDA, mensaje);

const conConsumo = ({ cuentas }: Pick<Apartado, 'cuentas'>) =>
  cuentas.filter((cuenta) => cuenta.subtotalCentavos > 0n);

/**
 * Qué mesa manda: la del grupo que ya existe; si no, la primera con consumo; si no, la primera con cuenta; si
 * no, la primera que se tocó. Y qué cuenta se queda: la primera con consumo, porque trae su descuento.
 */
function elegir({ mesas, cuentas }: Apartado, pedidas: readonly string[]) {
  const primeras = [...new Set(pedidas.map((mesaId) => principalDe(mesas, mesaId)))];
  if (primeras.length < 2) throw invalida('Esas mesas ya están unidas.');
  if (new Set(primeras.map((mesa) => mesa.sucursalId)).size > 1) {
    throw invalida('Esas mesas son de sucursales distintas.');
  }
  const grupos = primeras.filter((mesa) => grupoDe(mesas, mesa).length > 1);
  if (grupos.length > 1) throw invalida('Las dos ya están unidas a otras: separa un grupo primero.');
  const consumen = conConsumo({ cuentas }).map((cuenta) => cuenta.id);
  const consume = (mesa: Mesa) => mesa.cuentaId !== null && consumen.includes(mesa.cuentaId);
  const principal =
    grupos[0] ??
    primeras.find(consume) ??
    primeras.find((mesa) => mesa.cuentaId !== null) ??
    primeras[0];
  if (principal === undefined) throw invalida('Falta decir qué mesas se unen.');
  const nuevas = primeras.filter((mesa) => mesa.id !== principal.id);
  const conCuenta = [principal, ...nuevas].filter((mesa) => mesa.cuentaId !== null);
  const suya = conCuenta.find(consume) ?? conCuenta[0];
  const queda = cuentas.find((cuenta) => cuenta.id === suya?.cuentaId);
  if (queda === undefined) throw invalida('Están libres. Abre una primero.');
  return { principal, nuevas, queda };
}

/** Dos cuentas juntas ya no se separan: sin un sí expreso no pasa nada. Lo invitado y lo que dejó de anticipo también cuentan. */
async function exigirUnSi({ tx, ambito }: Contexto, principal: Mesa, nuevas: readonly Mesa[]): Promise<void> {
  if (principal.cuentaId === null) return;
  for (const { id: suma, cuentaId } of nuevas) {
    if (cuentaId === null) continue;
    const renglones = await repoRenglones.leerRenglones(tx, ambito.organizacionId, cuentaId);
    const pidio = renglones.some((renglon) => !renglon.anulada);
    const anticipos = pidio ? [] : await repoAnticipos.leerAnticipos(tx, ambito.organizacionId, cuentaId);
    if (!pidio && anticipos.every((anticipo) => anticipo.usadoCentavos !== null)) continue;
    throw new ErrorDominio(
      CODIGOS_ERROR.UNION_DE_MESAS_INVALIDA,
      pidio
        ? 'Las dos ya tienen cuenta. Confirma si se juntan.'
        : 'Una dejó anticipo. Confirma si se juntan: pasa a la cuenta que queda.',
      { queda: principal.id, suma },
    );
  }
}

/**
 * Junta mesas en una sola cuenta, que se ve en la principal. Una por lo menos ya está abierta; si varias traen algo
 * pedido, `juntarCuentas` dice que sí se juntan. No exige que estén pegadas: eso lo sabe quien está en el salón.
 */
export const unirMesas = definirComando({
  nombre: 'mesa.unir',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { 'mesas[]': 'mesas' },
  /** `juntarCuentas`: las dos ya pidieron, o una dejó anticipo, y alguien dijo que sí. `aunqueReservada`: alguien la reservó en línea y se decidió unirla. */
  entrada: z.object({
    mesas: z.array(id).min(2).max(12),
    juntarCuentas: z.boolean().default(false),
    aunqueReservada: z.literal(true).optional(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<MesasUnidas> => {
    const { tx } = ctx;
    const { organizacionId } = ctx.ambito;
    const [unaMesa] = entrada.mesas;
    const enLinea = entrada.aunqueReservada === true || unaMesa === undefined ? null : await hoyEnLinea(ctx, unaMesa);
    const apartado = await apartarMesas(ctx, entrada.mesas);
    const { principal, nuevas, queda } = elegir(apartado, entrada.mesas);
    for (const mesa of [principal, ...nuevas]) {
      if (mesa.cuentaId !== null) continue;
      exigirMesaDisponible(comoDeSala(mesa), 0, apartado.ajustes.hoy);
      enLinea?.(mesa.id, { personas: personasDe(apartado) });
    }
    // A una que ya se empezó a cobrar se le suman mesas vacías. Juntarle otra cuenta cambiaría lo que le falta.
    const enCobro = apartado.cuentas.some((cuenta) => !cuentaAbierta(cuenta.estado));
    if (enCobro && nuevas.some((mesa) => mesa.cuentaId !== null)) {
      throw new ErrorDominio(
        CODIGOS_ERROR.ORDEN_NO_EDITABLE,
        'Una de esas cuentas ya se está cobrando: termina de cobrarla.',
      );
    }
    if (!entrada.juntarCuentas) await exigirUnSi(ctx, principal, nuevas);

    const unionId =
      (await repoSala.unionAbierta(tx, organizacionId, principal.id)) ??
      (await repoSala.abrirUnion(tx, principal, queda.id, quien(ctx)));
    await repoSala.ponerCuentaALaUnion(tx, organizacionId, unionId, queda.id);

    const base = apartado.mesas.find((mesa) => mesa.cuentaId === queda.id);
    // La que no es de nadie, junta con la de alguien, es de ese alguien: si no, perdería su mesa y su propina por unirlas.
    const deAlguien =
      queda.atiendeId === null ? ([principal, ...nuevas].find((mesa) => mesa.cuentaId !== null && mesa.atiendeId !== null)?.atiendeId ?? null) : null;
    const lugar = {
      ocupadaDesde: base?.ocupadaDesde ?? null,
      atiendeId: deAlguien ?? base?.atiendeId ?? null,
      estado: base?.estado ?? principal.estado,
    };
    await ctx.paso('juntar_mesas', async () => {
      // Primero se sueltan las otras: una cuenta no puede estar en dos mesas ni un instante.
      for (const mesa of nuevas) {
        const absorbida = mesa.cuentaId === queda.id ? null : mesa.cuentaId;
        await repoSala.sumarALaUnion(tx, unionId, mesa.id, absorbida);
        await repoSala.escribirMesa(
          tx,
          mesa,
          { ...lugar, cuentaId: null, personas: 0, unidaA: principal.id },
          quien(ctx),
        );
      }
      for (const mesa of grupoDe(apartado.mesas, principal)) {
        const manda = mesa.id === principal.id;
        await repoSala.escribirMesa(
          tx,
          mesa,
          {
            ...lugar,
            cuentaId: manda ? queda.id : null,
            personas: manda ? personasDe(apartado) : 0,
          },
          quien(ctx),
        );
      }
    });

    const descuentoQuitado = enCobro
      ? null
      : await juntarCuentas(ctx, apartado, { principal, unionId, queda, nuevas });
    if (enCobro) {
      await repoCuentas.escribirCuenta(tx, organizacionId, queda.id, { union_id: unionId }, ctx.ahora);
    }
    // Sus mesas ya quedaron a su nombre al juntarlas.
    if (deAlguien !== null) await dejarANombreDe(ctx, { cuenta: queda, mesas: [] }, deAlguien);
    await seguirLaCuenta(ctx, apartado.ajustes, {
      cuentas: apartado.cuentas.map((cuenta) => cuenta.id),
      mesas: apartado.mesas.map((mesa) => mesa.id),
      hacia: { cuentaId: queda.id, mesaId: principal.id, sucursalId: principal.sucursalId },
      dice: 'juntas',
    });
    ctx.auditar({
      entidadId: principal.id,
      payload: {
        principal: principal.numero,
        mesas: nuevas.map((mesa) => mesa.numero),
        cuentaId: queda.id,
        descuentoQuitado,
        iva: ivaDistinto(apartado, queda),
      },
    });
    const dejaLaSuya = principal.cuentaId !== null && principal.cuentaId !== queda.id;
    await repoSala.anotarMovimiento(
      tx,
      {
        sucursalId: principal.sucursalId,
        tipo: 'union',
        cuentaId: queda.id,
        mesaDestinoId: principal.id,
        lineas: [...(dejaLaSuya ? [principal] : []), ...nuevas].map((mesa) => ({
          mesa: mesa.numero,
          orden_absorbida_id: mesa.cuentaId === queda.id ? null : mesa.cuentaId,
          personas: mesa.personas,
        })),
      },
      quien(ctx),
    );
    return { mesaId: principal.id, cuentaId: queda.id, descuentoQuitado };
  },
});

/** Con qué IVA se quedó y cuál traían las otras, si no era el mismo. Manda el de la cuenta que se queda. */
function ivaDistinto({ cuentas, ajustes }: Apartado, queda: repoCuentas.CuentaApartada) {
  const suyo = ({ iva }: repoCuentas.CuentaApartada) => {
    const { tasaPuntosBase, incluidoEnPrecio } = iva ?? ajustes.impuestoSinAnotar;
    return { puntosBase: tasaPuntosBase, incluido: incluidoEnPrecio };
  };
  const manda = suyo(queda);
  const otras = cuentas
    .map((cuenta) => ({ cuentaId: cuenta.id, ...suyo(cuenta) }))
    .filter(({ puntosBase, incluido }) => puntosBase !== manda.puntosBase || incluido !== manda.incluido);
  return otras.length === 0 ? null : { queda: manda, otras };
}

const personasDe = ({ cuentas }: Apartado): number =>
  cuentas.reduce((suma, cuenta) => suma + cuenta.personas, 0);

/** Pasa lo de las otras cuentas a la que se queda. Devuelve por qué se quitó el descuento, si se quitó. */
async function juntarCuentas(
  ctx: Contexto,
  apartado: Apartado,
  { principal, unionId, queda, nuevas }: {
    readonly principal: Mesa;
    readonly unionId: string;
    readonly queda: repoCuentas.CuentaApartada;
    readonly nuevas: readonly Mesa[];
  },
): Promise<string | null> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const otras = apartado.cuentas.filter((cuenta) => cuenta.id !== queda.id);
  for (const { id: cuentaId } of otras) {
    const mesaNumero = nuevas.find((mesa) => mesa.cuentaId === cuentaId)?.numero ?? principal.numero;
    await repoCuentas.absorberCuenta(
      tx,
      organizacionId,
      { id: cuentaId, mesaNumero },
      { id: queda.id, mesaId: principal.id, unionId },
      ahora,
    );
    await repoAnticipos.pasarAnticipos(tx, organizacionId, cuentaId, queda.id);
  }
  // Un descuento se autorizó para lo de una cuenta: no pasa a lo de otra, ni vale para lo de las dos.
  const seMezclan = conConsumo(apartado).length > 1;
  const sePierde = (seMezclan ? apartado.cuentas : otras).some((cuenta) => cuenta.descuento !== null);
  // Una sola pidió la cuenta: juntas, todavía no.
  const pedida = apartado.cuentas.every((cuenta) => cuenta.estado === 'cuenta_solicitada');
  const enviada = apartado.cuentas.some((cuenta) => cuenta.estado !== 'borrador');
  const estado = pedida ? 'cuenta_solicitada' : enviada ? 'confirmada' : 'borrador';
  await repoCuentas.escribirCuenta(
    tx,
    organizacionId,
    queda.id,
    { estado, mesa_id: principal.id, personas: personasDe(apartado), union_id: unionId },
    ahora,
  );
  await repoCocina.cambiarDeMesa(tx, organizacionId, queda.id, principal.id, ahora);
  const { descuentoQuitado } = await recalcularCuenta(
    ctx,
    queda,
    apartado.ajustes,
    seMezclan ? null : undefined,
  );

  const mesas = await repoSala.leerMesas(tx, organizacionId, [principal.id], apartado.ajustes.hoy);
  const base = principalDe(mesas, principal.id).estado;
  await ponerAlDia(ctx, queda.id, mesas, base === 'cuenta_solicitada' && !pedida ? 'ocupada' : base);
  if (!sePierde) return descuentoQuitado;
  return seMezclan
    ? 'Se juntaron dos cuentas: vuelve a poner el descuento.'
    : 'Una de las cuentas se quedó sin consumo y su descuento ya no vale: si va, vuelve a ponerlo.';
}

/** Separa un grupo. La cuenta se queda entera en la principal; las demás quedan libres. */
export const separarMesas = definirComando({
  nombre: 'mesa.separar',
  entidad: 'mesa',
  escribe: true,
  roles: DEL_PISO,
  modulo: 'mesas',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ mesaId: id }),
  ejecutar: async (ctx: Contexto, { mesaId }): Promise<{ readonly mesaId: string }> => {
    const { tx } = ctx;
    const { mesas } = await apartarMesas(ctx, [mesaId]);
    const principal = principalDe(mesas, mesaId);
    const otras = grupoDe(mesas, principal).filter((mesa) => mesa.id !== principal.id);
    if (otras.length > 0) {
      await repoSala.cerrarUnion(tx, principal.id, quien(ctx));
      for (const mesa of otras) {
        await repoSala.escribirMesa(
          tx,
          mesa,
          { estado: 'libre', cuentaId: null, personas: 0, ocupadaDesde: null, atiendeId: null, unidaA: null },
          quien(ctx),
        );
      }
      if (principal.cuentaId !== null) {
        await repoSala.anotarMovimiento(
          tx,
          {
            sucursalId: principal.sucursalId,
            tipo: 'separacion',
            cuentaId: principal.cuentaId,
            mesaOrigenId: principal.id,
            lineas: otras.map((mesa) => ({ mesa: mesa.numero })),
          },
          quien(ctx),
        );
      }
    }
    ctx.auditar({
      entidadId: principal.id,
      payload: { principal: principal.numero, mesas: otras.map((mesa) => mesa.numero) },
    });
    return { mesaId: principal.id };
  },
});

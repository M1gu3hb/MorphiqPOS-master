import type { EstadoDeReserva } from '@morphiqpos/contracts';
import { repoAnticipos, repoCuentas, repoRenglones, repoReservasEnLinea, repoSala } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { alCobrarla, alReintentar, alSoltarla, cuentaDe, estadoDe, estaViva, plazo, TOPES_RESERVA, type Queda } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { abrirPara } from '../mesas/abrir.ts';
import { apartarMesas, principalDe, type Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { soltar } from '../mesas/soltar.ts';
import { leerCasa, leerPlano, mesaLibre, zonaGuardada, type Casa } from './casa.ts';
import { ponerPagos } from './dinero.ts';
import { noReserva } from './no-se-puede.ts';

/** Lo que el restaurante hace con una reserva en línea. Faltar es algo que dice una persona, nunca el sistema. */

const COMUN = { entidad: 'reserva_en_linea', escribe: true, roles: DEL_PISO, modulo: 'mesas' } as const;
const cual = z.object({ id });

interface EnLaMano {
  readonly casa: Casa;
  readonly reserva: repoReservasEnLinea.ReservaGuardada;
  readonly estado: EstadoDeReserva;
}

/** La reserva con su persona y su día apartados: mientras, nadie más la cambia ni aparta ese día. */
async function tomar({ tx, ambito, ahora }: Contexto, reservaId: string): Promise<EnLaMano> {
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const reserva = await repoReservasEnLinea.tomarReserva(tx, organizacionId, reservaId);
  if (reserva?.sucursalId !== sucursalId) throw noReserva('no-esta');
  await repoReservasEnLinea.apartarDias(tx, sucursalId, [reserva.dia]);
  const casa = await leerCasa(tx, { organizacionId, sucursalId }, ahora);
  const { guardaDias } = casa.ajustes;
  await repoReservasEnLinea.olvidarViejas(tx, casa.donde, { hoy: casa.negocio.hoy, guardaDias, ahora });
  return { casa, reserva, estado: estadoDe(reserva, ahora) };
}

const exigir = (si: boolean, porque: Parameters<typeof noReserva>[0] = 'ya-no-se-puede'): void => {
  if (!si) throw noReserva(porque);
};

/** El teléfono y el nombre no van en el rastro. */
const auditar = (ctx: Contexto, { reserva: { id: entidadId, dia, min, personas } }: EnLaMano, mas: Readonly<Record<string, unknown>> = {}) =>
  ctx.auditar({ entidadId, payload: { dia, min, personas, ...mas } });

export const aceptar = definirComando({
  ...COMUN,
  nombre: 'reservas.aceptar',
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }): Promise<{ readonly estado: EstadoDeReserva }> => {
    const mano = await tomar(ctx, reservaId);
    const { casa, reserva } = mano;
    exigir(mano.estado === 'por-contestar');
    // Si se le pide dinero, todavía falta: se le guarda la mesa mientras paga.
    const falta = !cuentaDe(reserva.pide, reserva.pagos).cubierta;
    const estado = falta ? 'por-pagar' : 'confirmada';
    const vence = falta ? plazo(reserva, casa.negocio.zona, ctx.ahora, TOPES_RESERVA.pagarYaAceptada) : null;
    await repoReservasEnLinea.ponerEstadoDeReserva(ctx.tx, ctx.ambito.organizacionId, reservaId, { estado, vence });
    auditar(ctx, mano, { estado });
    return { estado };
  },
});

async function cerrar(ctx: Contexto, reservaId: string, estado: 'rechazada' | 'cancelada', desde: readonly EstadoDeReserva[]) {
  const mano = await tomar(ctx, reservaId);
  exigir(desde.includes(mano.estado));
  const { organizacionId, rol } = ctx.ambito;
  // La suelta el restaurante: se devuelve completo a cualquier hora. Devolver dinero lo autoriza gerencia, como un retiro.
  const quedan = alSoltarla(mano.reserva.pagos, false);
  const devuelve = quedan.some((uno) => uno.estado === 'por-devolver');
  const autoriza = devuelve ? exigirPermiso(ctx, esDeGerencia(rol) ? 'libre' : 'con_pin') : undefined;
  await ponerPagos(ctx.tx, organizacionId, quedan, ctx.ahora);
  await repoReservasEnLinea.ponerEstadoDeReserva(ctx.tx, organizacionId, reservaId, { estado });
  await repoReservasEnLinea.soltarMesa(ctx.tx, organizacionId, reservaId);
  auditar(ctx, mano, { estado, autoriza });
  return { estado };
}

export const rechazar = definirComando({
  ...COMUN,
  nombre: 'reservas.rechazar',
  pideGerencia: true,
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) => cerrar(ctx, reservaId, 'rechazada', ['por-contestar']),
});

/** La cancela el restaurante. */
export const cancelarDesdeElLibro = definirComando({
  ...COMUN,
  nombre: 'reservas.cancelar',
  pideGerencia: true,
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) =>
    cerrar(ctx, reservaId, 'cancelada', ['por-contestar', 'por-pagar', 'confirmada']),
});

/** Cualquier mesa de la sucursal, también las que no se dan en línea. Cuántos caben lo decide quien la pone. */
export const ponerMesa = definirComando({
  ...COMUN,
  nombre: 'reservas.poner_mesa',
  sucursal: { mesaId: 'mesas' },
  entrada: z.object({ id, mesaId: id }),
  ejecutar: async (ctx: Contexto, { id: reservaId, mesaId }) => {
    const { tx, ahora, ambito } = ctx;
    const { organizacionId } = ambito;
    const mano = await tomar(ctx, reservaId);
    const { casa, reserva } = mano;
    exigir(estaViva(reserva, ahora) && mano.estado !== 'sentada');
    const mesa = (await leerPlano(tx, casa)).mesas.find((una) => una.id === mesaId);
    if (mesa === undefined || !(await mesaLibre(tx, casa, reserva, mesaId))) throw noReserva('ocupada');
    const { dia, min, hasta } = reserva;
    await repoReservasEnLinea.soltarVencidas(tx, casa.donde, dia, ahora);
    await repoReservasEnLinea.soltarMesa(tx, organizacionId, reservaId);
    exigir(await repoReservasEnLinea.ocuparMesa(tx, organizacionId, { reservaId, mesaId, dia, min, hasta }), 'ocupada');
    await repoReservasEnLinea.ponerMesa(tx, organizacionId, reservaId, { mesaId, zonaId: zonaGuardada(mesa.zona) });
    auditar(ctx, mano, { de: reserva.mesaId, a: mesaId });
    return { mesaId };
  },
});

const SIN_COBRAR: readonly string[] = [
  'borrador', 'confirmada', 'en_preparacion', 'lista', 'cuenta_solicitada', 'suspendida', 'cancelada',
];

/** La cuenta de quienes ya están en esa mesa. Una que ya se está cobrando no se toca. */
async function laQueYaTienen(ctx: Contexto, mesaId: string) {
  const { mesas, cuentas } = await apartarMesas(ctx, [mesaId]);
  const { id: principalId, cuentaId, numero } = principalDe(mesas, mesaId);
  const cuenta = cuentas.find((una) => una.id === cuentaId);
  if (cuenta === undefined || !SIN_COBRAR.includes(cuenta.estado)) throw noReserva('ya-no-se-puede');
  return { cuentaId: cuenta.id, mesaId: principalId, mesas: [numero] };
}

/** En una que no era la suya, libre a esa hora: su mesa se queda para quien siga. */
async function abrirEnOtra(ctx: Contexto, { casa, reserva }: EnLaMano, mesaId: string) {
  if (!(await mesaLibre(ctx.tx, casa, reserva, mesaId))) throw noReserva('ocupada');
  return abrirPara(ctx, { mesaId, personas: reserva.personas, nombre: reserva.nombre });
}

/** Llegaron: se abre su mesa, con su cuenta a su nombre. O son los que ya estaban sentados, y se queda en esa cuenta. */
export const sentar = definirComando({
  ...COMUN,
  nombre: 'reservas.sentar',
  sucursal: { mesaId: 'mesas' },
  /** `mesaId`: en otra que no era la suya. `ya`: ya están ahí, con su cuenta abierta. */
  entrada: z.object({ id, mesaId: id.optional(), ya: z.literal(true).optional() }),
  ejecutar: async (ctx: Contexto, { id: reservaId, mesaId: enCual, ya }) => {
    const { tx, ahora, ambito } = ctx;
    const { organizacionId } = ambito;
    const mano = await tomar(ctx, reservaId);
    const { mesaId: suya, dia, personas, nombre, personaId, pide, pagos } = mano.reserva;
    exigir(mano.estado === 'confirmada');
    exigir(dia === mano.casa.negocio.hoy, 'otro-dia');
    const mesaId = enCual ?? suya;
    if (mesaId === null) throw noReserva('sin-mesa');
    const abrir = () => (mesaId === suya ? abrirPara(ctx, { mesaId, personas, nombre, yaEraSuya: true }) : abrirEnOtra(ctx, mano, mesaId));
    const abierta = ya === true ? await laQueYaTienen(ctx, mesaId) : await abrir();
    const { cuentaId } = abierta;
    const { neto: anticipoCentavos } = cuentaDe(pide, pagos);
    if (anticipoCentavos > 0) {
      const suyo = { ...mano.casa.donde, reservaId, cuentaId, centavos: anticipoCentavos, ahora };
      exigir(await repoAnticipos.ponerAnticipo(tx, suyo));
      // Si ya habían dividido, era sin contar con él.
      if (ya === true) await repoCuentas.guardarPartes(tx, organizacionId, cuentaId, []);
    }
    await repoReservasEnLinea.ponerEstadoDeReserva(tx, organizacionId, reservaId, {
      estado: 'sentada', cuentaId, sentadaEn: mesaId === suya ? null : mesaId, yaEstaban: ya === true,
    });
    await repoReservasEnLinea.soltarMesa(tx, organizacionId, reservaId);
    await repoReservasEnLinea.contarEnPersona(tx, organizacionId, personaId, { visitas: 1, ahora });
    auditar(ctx, mano, { cuentaId, mesas: abierta.mesas, anticipoCentavos, ya });
    return { cuentaId, mesaId: abierta.mesaId, anticipoCentavos };
  },
});

/** Vuelve a esperarse en su mesa. Si otra reserva ya la tomó, se queda sin mesa; quien está sentado ahora no se la quita. */
async function volverAEsperar(ctx: Contexto, mano: EnLaMano): Promise<{ readonly mesaId: string | null }> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { casa, reserva } = mano;
  const { id: reservaId, mesaId, zonaId, dia, min, hasta } = reserva;
  await repoReservasEnLinea.soltarVencidas(tx, casa.donde, dia, ahora);
  const sigue =
    mesaId !== null &&
    (await mesaLibre(tx, casa, reserva, mesaId, true)) &&
    (await repoReservasEnLinea.ocuparMesa(tx, organizacionId, { reservaId, mesaId, dia, min, hasta }));
  if (!sigue) await repoReservasEnLinea.ponerMesa(tx, organizacionId, reservaId, { mesaId: null, zonaId });
  await repoReservasEnLinea.ponerEstadoDeReserva(tx, organizacionId, reservaId, { estado: 'confirmada', cuentaId: null });
  return { mesaId: sigue ? mesaId : null };
}

/**
 * La cuenta donde está lo suyo, apartada. Mientras sus mesas sigan juntas no se sabe qué es de quién: primero se separan. Ya
 * separadas, su dinero está en la que se quedó con todo.
 */
async function dondeEstaLoSuyo({ tx, ambito: { organizacionId } }: Contexto, cuentaId: string): Promise<string> {
  await repoCuentas.apartarCuentas(tx, organizacionId, [cuentaId]);
  exigir(!(await repoCuentas.sigueJunta(tx, organizacionId, cuentaId)), 'mesas-juntas');
  const quedo = await repoCuentas.dondeQuedo(tx, organizacionId, cuentaId);
  if (quedo === null) throw noReserva('ya-no-se-puede');
  const [cuenta] = await repoCuentas.apartarCuentas(tx, organizacionId, [quedo]);
  exigir(cuenta !== undefined && SIN_COBRAR.includes(cuenta.estado));
  return quedo;
}

/** No eran ellos. Si la cuenta sigue vacía, su mesa queda libre; si ya pidieron, se queda para quien está ahí. */
export const levantar = definirComando({
  ...COMUN,
  nombre: 'reservas.levantar',
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const mano = await tomar(ctx, reservaId);
    const { cuentaId, dia, personaId, pide, pagos, yaEstaban } = mano.reserva;
    if (mano.estado !== 'sentada' || cuentaId === null) throw noReserva('ya-no-se-puede');
    exigir(dia === mano.casa.negocio.hoy, 'otro-dia');
    const quedo = await dondeEstaLoSuyo(ctx, cuentaId);
    const pidieron = (await repoRenglones.leerRenglones(tx, organizacionId, cuentaId)).some((una) => !una.anulada);
    const [suMesa] = await repoSala.mesasDeLaCuenta(tx, organizacionId, cuentaId);
    // Su anticipo se va con ella. Si ya habían dividido, era contando con él.
    exigir((await repoAnticipos.quitarAnticipo(tx, organizacionId, reservaId)) || cuentaDe(pide, pagos).neto === 0);
    await repoCuentas.guardarPartes(tx, organizacionId, quedo, []);
    if (!pidieron && !yaEstaban && suMesa !== undefined) await soltar(ctx, suMesa, 'libre');
    await repoReservasEnLinea.contarEnPersona(tx, organizacionId, personaId, { visitas: -1, ahora });
    const { mesaId } = await volverAEsperar(ctx, mano);
    auditar(ctx, mano, { cuentaId, pidieron, mesaId });
    return { mesaId };
  },
});

export const noLlego = definirComando({
  ...COMUN,
  nombre: 'reservas.no_llego',
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const mano = await tomar(ctx, reservaId);
    const { casa, reserva } = mano;
    exigir(mano.estado === 'confirmada');
    exigir(ahora.getTime() >= reserva.inicia.getTime() + casa.ajustes.tolerancia * 60_000, 'temprano');
    await repoReservasEnLinea.ponerEstadoDeReserva(tx, organizacionId, reservaId, { estado: 'no-llego' });
    await repoReservasEnLinea.soltarMesa(tx, organizacionId, reservaId);
    await repoReservasEnLinea.contarEnPersona(tx, organizacionId, reserva.personaId, { faltas: 1, ahora });
    auditar(ctx, mano);
    return { estado: 'no-llego' as const };
  },
});

/** Se marcó por error, o llegó tarde. */
export const siLlego = definirComando({
  ...COMUN,
  nombre: 'reservas.si_llego',
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) => {
    const { tx, ambito, ahora } = ctx;
    const mano = await tomar(ctx, reservaId);
    exigir(mano.estado === 'no-llego');
    // Ya salió en un corte como dinero que se queda: en su cuenta contaría dos veces.
    exigir(!mano.reserva.pagos.some(({ enCorte }) => enCorte));
    // Ya se le cobró por no venir: deshacerlo es devolverle, y eso se hace aparte.
    exigir(!mano.reserva.pagos.some(({ estado, falta }) => ['por-cobrar', 'cobrado'].includes(estado) || falta === 'cobrar'));
    exigir(mano.reserva.dia === mano.casa.negocio.hoy, 'otro-dia');
    await repoReservasEnLinea.contarEnPersona(tx, ambito.organizacionId, mano.reserva.personaId, { faltas: -1, ahora });
    const { mesaId } = await volverAEsperar(ctx, mano);
    auditar(ctx, mano, { mesaId });
    return { mesaId };
  },
});

/** Lo escribe; al proveedor se le pide al terminar, ya fuera de la transacción (`rutas.ts`). */
async function moverSusPagos(ctx: Contexto, reservaId: string, cuales: (mano: EnLaMano) => readonly Queda[]): Promise<{ readonly movidos: number }> {
  const autoriza = exigirPermiso(ctx, esDeGerencia(ctx.ambito.rol) ? 'libre' : 'con_pin');
  const mano = await tomar(ctx, reservaId);
  const quedan = cuales(mano);
  exigir(quedan.length > 0);
  await ponerPagos(ctx.tx, ctx.ambito.organizacionId, quedan, ctx.ahora);
  auditar(ctx, mano, { quedan, autoriza });
  return { movidos: quedan.length };
}

/** A quien no llegó, la garantía que dejó y nada más. Una vez. */
export const cobrarGarantia = definirComando({
  ...COMUN,
  nombre: 'reservas.cobrar_garantia',
  pideGerencia: true,
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) =>
    moverSusPagos(ctx, reservaId, ({ estado, reserva }) => (estado === 'no-llego' ? alCobrarla(reserva.pagos) : [])),
});

/** Le vuelve a pedir al proveedor lo que no pudo, y regresa lo que llegó por otro monto y lo de la que se venció ya pagada. */
export const reintentarDinero = definirComando({
  ...COMUN,
  nombre: 'reservas.reintentar_dinero',
  pideGerencia: true,
  entrada: cual,
  ejecutar: async (ctx: Contexto, { id: reservaId }) => moverSusPagos(ctx, reservaId, ({ reserva, estado }) => alReintentar(reserva.pagos, estado === 'vencida')),
});

/** Quien está en la puerta avisa sin ver el número: lo manda el servidor. Falta contratar con quién. */
export const avisar = definirComando({
  ...COMUN,
  nombre: 'reservas.avisar',
  entrada: z.object({ id, que: z.string().min(1).max(40) }),
  ejecutar: async (ctx: Contexto, { id: reservaId }): Promise<never> => {
    await tomar(ctx, reservaId);
    throw noReserva('sin-mensajes');
  },
});

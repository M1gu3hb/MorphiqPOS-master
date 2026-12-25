import { TOPES_DEL_PORTAL, type RespuestaDelPortal } from '@morphiqpos/contracts';
import { repoPortal } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { sillaLibre, valeDesde } from '@morphiqpos/domain/portal';

import { ajustesDelPortal, anotar, correr, type EnElPortal, type Telefono } from './correr.ts';
import { FORMA_DEL_CODIGO } from './entrada.ts';
import { nuevaLlave } from './llave.ts';
import { sinLugar, verMesa } from './mesa.ts';

export interface Sentado extends RespuestaDelPortal {
  /** La de su lugar, para su cookie. Nula si no estrenó ninguno: el que tenía, o ninguno. */
  readonly llave: string | null;
}

/**
 * Leer el código de una mesa: lo único que le da lugar a un teléfono. El que ya estaba en esa cuenta regresa al suyo; los
 * demás estrenan uno, y dejan de ver la mesa donde estuvieran.
 *
 * Una mesa sin abrir también sienta gente: la estrena el primero, y su cuenta la recoge al abrirse (`seguir.ts`).
 */
export function sentarse(telefono: Telefono, codigo: string): Promise<Sentado> {
  return correr(telefono, (ctx) => sentar(ctx, telefono.huella, codigo));
}

const nadie = (parada: Parameters<typeof sinLugar>[0], nombre?: string): Sentado => ({
  no: null,
  mesa: sinLugar(parada, nombre),
  llave: null,
});

async function sentar(ctx: EnElPortal, huella: string | null, codigo: string): Promise<Sentado> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { portal } = await ajustesDelPortal(ctx);
  if (!portal.encendido) return nadie('apagado');
  const mesa = FORMA_DEL_CODIGO.test(codigo)
    ? await repoPortal.mesaDelCodigo(tx, organizacionId, codigo)
    : null;
  // No existe, se dio de baja o le cambiaron el código: no se dice cuál.
  if (mesa === null) return nadie('codigo-viejo');

  const suyo =
    huella === null ? null : await repoPortal.lugarDe(tx, organizacionId, huella, valeDesde(ahora));
  if (huella !== null && suyo !== null && (await sigueAhi(ctx, suyo, mesa))) {
    return { no: null, mesa: await verMesa(ctx, huella), llave: null };
  }
  // Ya pagaron y falta limpiarla: el que llega espera a que sea suya.
  if (mesa.cuentaId === null && mesa.estado === 'limpieza') return nadie('pagada', mesa.nombre);

  const visita = await laVisitaDe(ctx, mesa);
  const lugares = await repoPortal.leerLugares(tx, visita.id);
  const siguen = lugares.filter(({ salio }) => !salio);
  if (siguen.length >= TOPES_DEL_PORTAL.telefonos) {
    return { no: 'mesa-llena', mesa: sinLugar(null, mesa.nombre), llave: null };
  }
  const nueva = nuevaLlave();
  const numero = Math.max(0, ...lugares.map((lugar) => lugar.numero)) + 1;
  const lugarId = await repoPortal.sentar(tx, {
    organizacionId,
    visitaId: visita.id,
    huella: nueva.huella,
    numero,
    silla: sillaLibre(
      siguen.map(({ silla }) => silla),
      mesa.sillas,
    ),
    ahora,
  });
  await anotar(ctx, 'sentarse', { lugarId, ...mesa }, { numero });
  return { no: null, mesa: await verMesa(ctx, nueva.huella), llave: nueva.llave };
}

/** ¿El código que leyó es el de la mesa donde ya está? Si es así, sigue siendo él mismo. */
async function sigueAhi(
  { tx, ambito, ahora }: EnElPortal,
  { lugarId, visita, estadoDeLaCuenta }: repoPortal.LugarConSuVisita,
  mesa: repoPortal.MesaDelCodigo,
): Promise<boolean> {
  if (visita.cerradaEn !== null) return false;
  if (visita.cuentaId === null) {
    if (visita.mesaId !== mesa.mesaId || mesa.cuentaId !== null) return false;
    const [suya] = await repoPortal.apartarVisitasDe(tx, ambito.organizacionId, {
      cuentas: [],
      mesas: [mesa.mesaId],
    });
    if (suya === undefined) return false;
    await repoPortal.vencer(tx, suya.id, valeDesde(ahora), ahora);
    const lugares = await repoPortal.leerLugares(tx, suya.id);
    if (!lugares.some((lugar) => lugar.id === lugarId)) return false;
  } else if (visita.cuentaId !== mesa.cuentaId) {
    // Ya pagaron y su mesa sigue sin limpiar: regresa a decir cómo estuvo.
    const pagoAqui = estadoDeLaCuenta === 'pagada' && visita.mesaId === mesa.mesaId;
    return pagoAqui && mesa.cuentaId === null && mesa.estado === 'limpieza';
  } else if (estadoDeLaCuenta === null || !cuentaPorCobrar(estadoDeLaCuenta)) return false;
  await repoPortal.escribirLugar(tx, lugarId, { toco_en: ahora });
  return true;
}

/** La visita de esa mesa, apartada y sin quien ya no está. Si no hay, se abre. */
async function laVisitaDe(
  { tx, ambito, ahora }: EnElPortal,
  mesa: repoPortal.MesaDelCodigo,
): Promise<repoPortal.Visita> {
  const { organizacionId } = ambito;
  const { cuentaId, mesaId } = mesa;
  await repoPortal.abrirVisita(tx, organizacionId, mesa, ahora);
  const suyas = await repoPortal.apartarVisitasDe(
    tx,
    organizacionId,
    cuentaId === null ? { cuentas: [], mesas: [mesaId] } : { cuentas: [cuentaId], mesas: [] },
  );
  const [visita] = suyas;
  if (visita === undefined) throw new Error('La visita que se acaba de abrir no está.');
  if (cuentaId === null) await repoPortal.vencer(tx, visita.id, valeDesde(ahora), ahora);
  return visita;
}

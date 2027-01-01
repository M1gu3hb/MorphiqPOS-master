import type { LoQueCambio } from '@morphiqpos/contracts';
import { repoCarta, repoCuentas, repoPortal } from '@morphiqpos/data';
import { sillaLibre, valeDesde } from '@morphiqpos/domain/portal';

import type { Ajustes } from '../ajustes.ts';
import { apartarParaPedir } from '../caja/elegir.ts';
import { Cruce } from '../fallos.ts';
import { cuentaNoEncontrada, type EnServicio } from '../mesas/apartar.ts';
import { esperaAparte } from './aparte.ts';
import { ponerEnLaCuenta } from './en-la-cuenta.ts';

/**
 * La gente del portal sigue a su cuenta. UNA sola función, que se llama al abrir una mesa, al cambiarla y al unirla, con las
 * cuentas y las mesas ya apartadas: así, moverlas nunca deja a un teléfono viendo lo de otros.
 *
 * Nadie pierde su nombre, su alergia ni lo que llevaba. Lo que pidieron con la mesa sin abrir entra a la comanda sin
 * mandarse, al precio de cuando lo pidieron: lo que esperó a que abrieran lo confirma el mesero.
 */
export interface Mudanza {
  /** Las que se juntan o se mueven. */
  readonly cuentas: readonly string[];
  /** Las mesas donde puede haber gente esperando a que le abran. */
  readonly mesas: readonly string[];
  readonly hacia: {
    /** Nula: son mesas sin abrir que se unen. */
    readonly cuentaId: string | null;
    readonly mesaId: string;
    readonly sucursalId: string;
  };
  /** Qué se le dice a quien lo note. */
  readonly dice: Extract<LoQueCambio['que'], 'mudada' | 'juntas'> | null;
}

export async function seguirLaCuenta(
  ctx: EnServicio,
  ajustes: Ajustes,
  { cuentas, mesas, hacia, dice }: Mudanza,
): Promise<void> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  // La caja se aparta antes que las visitas, así que hay que saber desde aquí si hará falta.
  const conCaja =
    hacia.cuentaId !== null &&
    (await repoPortal.hayEsperando(tx, organizacionId, mesas, valeDesde(ahora)));
  if (conCaja) await apartarParaPedir(ctx, ajustes, hacia.sucursalId);

  const visitas = await lasQueSiguen(ctx, cuentas, mesas);
  const queda = visitas.find(({ cuentaId }) => cuentaId === hacia.cuentaId) ?? visitas[0];
  if (queda === undefined) return;
  const otras = visitas.filter((visita) => visita !== queda);
  // Lo que esperaba a que abrieran. Lo que espera aparte en una cuenta ya pedida no entra por moverla.
  const esperaban: string[] = [];
  for (const { id, cuentaId } of visitas) {
    if (cuentaId === null) esperaban.push(...(await repoPortal.rondasEsperando(tx, id)));
  }
  for (const otra of otras) await sentarlosCon(ctx, otra, queda, hacia.mesaId);

  const { cuentaId, mesaId } = hacia;
  await repoPortal.escribirVisita(tx, queda.id, {
    orden_id: cuentaId,
    mesa_id: mesaId,
    llama_en: queda.llamaEn ?? otras.find(({ llamaEn }) => llamaEn !== null)?.llamaEn ?? null,
  });
  const seNota = otras.length > 0 || queda.cuentaId !== cuentaId || queda.mesaId !== mesaId;
  if (dice !== null && seNota) await repoPortal.decirle(tx, queda.id, dice, ahora);
  if (cuentaId === null || esperaban.length === 0) return;
  // Pidieron entre que se miró y se apartó su visita: falta la caja, y ya no toca apartarla.
  if (!conCaja) throw new Cruce('La mesa pidió en este instante. Vuelve a intentarlo.');
  const [cuenta] = await repoCuentas.apartarCuentas(tx, organizacionId, [cuentaId]);
  if (cuenta === undefined) throw cuentaNoEncontrada();
  // La cuenta a la que llegan ya se pidió: lo suyo también espera aparte.
  if (await esperaAparte(ctx, cuenta)) return;
  const renglones = (await repoPortal.leerRenglonesDelPortal(tx, queda.id)).filter(
    ({ rondaId }) => rondaId !== null && esperaban.includes(rondaId),
  );
  await entrar(ctx, { cuenta, ajustes }, queda.id, esperaban, renglones);
}

/** Apartadas, y ya sin quien dejó de tocar su teléfono. La que se quedó sin nadie se cierra. */
async function lasQueSiguen(
  { tx, ambito, ahora }: EnServicio,
  cuentas: readonly string[],
  mesas: readonly string[],
): Promise<readonly repoPortal.Visita[]> {
  const visitas = await repoPortal.apartarVisitasDe(tx, ambito.organizacionId, { cuentas, mesas });
  const siguen: repoPortal.Visita[] = [];
  for (const visita of visitas) {
    const quedan =
      visita.cuentaId !== null ||
      (await repoPortal.vencer(tx, visita.id, valeDesde(ahora), ahora)) > 0;
    if (quedan) siguen.push(visita);
    else await repoPortal.escribirVisita(tx, visita.id, { cerrada_en: ahora });
  }
  return siguen;
}

/** Los de una mesa toman número y silla en la otra, después de los que ya estaban. */
async function sentarlosCon(
  { tx, ahora }: EnServicio,
  de: repoPortal.Visita,
  a: repoPortal.Visita,
  mesaId: string,
): Promise<void> {
  const estan = await repoPortal.leerLugares(tx, a.id);
  const llegan = await repoPortal.leerLugares(tx, de.id);
  const sillas = await repoPortal.sillasDe(tx, mesaId);
  const primero = Math.max(0, ...estan.map(({ numero }) => numero)) + 1;
  const ocupadas = estan.filter(({ salio }) => !salio).map(({ silla }) => silla);
  const nuevos = llegan.map(({ id, salio }, i) => {
    const silla = salio ? -1 : sillaLibre(ocupadas, sillas);
    ocupadas.push(silla);
    return { id, numero: primero + i, silla };
  });
  await repoPortal.pasarVisita(tx, de.id, a.id, nuevos, ahora);
}

/** Entra a la comanda, sin mandarse, lo que esperaba fuera de ella: al precio de cuando lo pidieron. */
export async function entrar(
  ctx: EnServicio,
  { cuenta, ajustes }: { readonly cuenta: repoCuentas.CuentaApartada; readonly ajustes: Ajustes },
  visitaId: string,
  rondas: readonly string[],
  renglones: readonly repoPortal.RenglonDelPortal[],
): Promise<void> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const platillos = new Map(
    (
      await repoCarta.leerPlatillos(
        tx,
        organizacionId,
        renglones.map(({ productoId }) => productoId),
        ahora,
      )
    ).map((platillo) => [platillo.id, platillo]),
  );
  await ponerEnLaCuenta(
    ctx,
    cuenta,
    ajustes,
    await repoPortal.leerLugares(tx, visitaId),
    renglones.flatMap((renglon) => {
      const platillo = platillos.get(renglon.productoId);
      if (platillo === undefined) return [];
      const { opciones: elegidas, precioCentavos } = renglon;
      return [{ renglon, platillo, elegidas, precioCentavos }];
    }),
  );
  await repoPortal.rondasEnCuenta(tx, rondas, ahora);
  const yaNoEstan = renglones.map(({ productoId }) => productoId).filter((id) => !platillos.has(id));
  if (yaNoEstan.length > 0) await repoPortal.decirle(tx, visitaId, 'acabo', ahora, yaNoEstan);
}

/** Se liberó o se mandó a limpiar una mesa que nadie abrió: quien esperaba tiene que leer otra vez el código. */
export async function cerrarLosQueEsperan(
  { tx, ambito, ahora }: EnServicio,
  mesas: readonly string[],
): Promise<void> {
  const visitas = await repoPortal.apartarVisitasDe(tx, ambito.organizacionId, { cuentas: [], mesas });
  for (const { id } of visitas) await repoPortal.escribirVisita(tx, id, { cerrada_en: ahora });
  await repoPortal.olvidar(
    tx,
    visitas.map(({ id }) => id),
  );
}

/** Se cobraron o se cancelaron esas cuentas: de su gente ya sólo falta que diga cómo estuvo. */
export async function seAcaboSuVisita(
  { tx, ambito }: EnServicio,
  cuentas: readonly string[],
): Promise<void> {
  const visitas = await repoPortal.apartarVisitasDe(tx, ambito.organizacionId, { cuentas, mesas: [] });
  await repoPortal.olvidar(
    tx,
    visitas.map(({ id }) => id),
  );
}

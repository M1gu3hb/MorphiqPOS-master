import { repoCocina, repoSala } from '@morphiqpos/data';
import { estadoDeLaComanda, mesaSegunLaCocina } from '@morphiqpos/domain/cocina';

import { quien, type EnServicio } from '../mesas/apartar.ts';

/**
 * Pone la cocina al día después de mover un platillo: su comanda, su renglón y las mesas de la cuenta se
 * calculan otra vez de TODOS sus platillos. Se llama con la cuenta apartada.
 *
 * `desde`: el estado de las mesas del que se parte, si no es el que tienen.
 */
export async function ponerAlDia(
  ctx: EnServicio,
  cuentaId: string,
  mesas: readonly repoSala.MesaApartada[],
  desde?: string,
): Promise<void> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const platillos = await repoCocina.platillosDeLaCuenta(tx, organizacionId, cuentaId);

  for (const [comandaId, suyos] of agrupar(platillos, 'comandaId')) {
    const estado = estadoDeLaComanda(suyos.map((p) => p.estado)) ?? 'pendiente';
    await repoCocina.escribirComanda(tx, organizacionId, comandaId, estado, ahora);
  }
  const porRenglon = agrupar(platillos, 'renglonId');
  await repoCocina.escribirRenglones(
    tx,
    organizacionId,
    [...porRenglon].flatMap(([id, suyos]) => {
      const estado = estadoDeLaComanda(suyos.map((p) => p.estado));
      return id === null || estado === null ? [] : [{ id, estado }];
    }),
    ahora,
  );

  const estados = platillos.map((p) => p.estado);
  for (const mesa of mesas) {
    // Sin nada pedido todavía, la mesa sigue esperando a que le tomen la orden.
    const parte = desde ?? mesa.estado;
    const estado = estados.length === 0 ? parte : mesaSegunLaCocina(parte, estados);
    await repoSala.escribirMesa(tx, mesa, { estado }, quien(ctx));
  }
}

type Platillo = repoCocina.PlatilloEnCocina;

function agrupar<C extends 'comandaId' | 'renglonId'>(
  platillos: readonly Platillo[],
  por: C,
): ReadonlyMap<Platillo[C], readonly Platillo[]> {
  const grupos = new Map<Platillo[C], Platillo[]>();
  for (const platillo of platillos) {
    grupos.set(platillo[por], [...(grupos.get(platillo[por]) ?? []), platillo]);
  }
  return grupos;
}

import { modulosActivos, ROLES, type DetenidaPor, type VueltaDeDemostracion } from '@morphiqpos/contracts';
import {
  repoCarta,
  repoComandos,
  repoCuentas,
  repoDemostracion,
  repoIdentidad,
  repoParaLlevar,
  repoSala,
} from '@morphiqpos/data';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';
import { z } from 'zod';

import { leerAjustes } from '../../ajustes.ts';
import { definirComando } from '../../definicion.ts';
import { id } from '../../entradas.ts';
import { Rechazo } from '../../fallos.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { areasDe } from '../../orden/enviar.ts';
import { azarDe } from './azar.ts';
import { cajaDeHoy, cortarLaDeAntes, lasDeAntes, laSuyaDe, resurtir } from './caja.ts';
import { exigirViva, ritmoDe, yaVendeDeVerdad } from './candado.ts';
import { sinDetenerLasDemas, siSePuede, type Vuelta } from './como.ts';
import { darElPaso, dejarParaLuego, entender, sentar, tomarParaLlevar, type EnMarcha } from './pasos.ts';
import { dondeSentar, llegaLaSiguiente, pedibles, planearCuenta, type CartaDeHoy, type QueSePuede } from './plan.ts';
import { repartir } from './quienes.ts';
import { rellenar } from './relleno.ts';
import { esDeOtra, GRACIA_MS, seAtraso, yaEsHora } from './turno.ts';

/**
 * Una vuelta del modo automático: la única acción que lo mueve. La manda la pantalla que tiene el turno, cuando el pulso le dice
 * que ya toca; en una sola llamada hace todo lo pendiente. Con las pantallas cerradas no corre nada.
 */

const SEGUNDO = 1_000;
const MINUTO = 60 * SEGUNDO;
const DIA = 24 * 60 * MINUTO;

/** Lo menos que pasa entre dos vueltas, y lo más. */
const CADA_CUANTO = { demo: 18 * SEGUNDO, real: 45 * SEGUNDO } as const;
const A_LO_MAS = 5 * MINUTO;
/** Si no puede seguir, cuándo vuelve a ver. */
const DETENIDA = MINUTO;
/** Lo que iba a pasar hace más de esto se anota a su hora; lo demás, en este momento. */
const VA_TARDE = MINUTO;
const PASOS = { enVivo: 8, alPonerseAlDia: 24 } as const;
const SEMANAS_DE_HISTORIA = 5;
const POR_PODAR = 300;
const PARA_LLEVAR = 0.2;

type Hecho = Omit<VueltaDeDemostracion, 'deOtra'>;
const NADA: Hecho = { pasos: 0, rellenadas: 0, sigue: false, detenida: null };

export const vueltaDeDemostracion = definirComando({
  nombre: 'demostracion.vuelta',
  entidad: 'demostracion',
  escribe: true,
  roles: ROLES,
  entrada: z.object({ pantalla: id }),
  ejecutar: async (ctx: Contexto, { pantalla }): Promise<VueltaDeDemostracion> => {
    await exigirViva(ctx);
    const { organizacionId } = ctx.ambito;
    // Apartada: dos pantallas a la vez pasan una detrás de la otra, y la segunda ya ve la hora de la siguiente.
    const marcha = await repoDemostracion.leerMarcha(ctx.tx, organizacionId, true);
    // Le acaban de quitar la marca: ya no es de demostración.
    if (marcha === null) throw new Rechazo('SIN_PERMISO', 'denegado');
    if (await repoDemostracion.vendeDeVerdad(ctx.tx, [organizacionId])) throw yaVendeDeVerdad();
    const deOtra = esDeOtra(marcha, pantalla, ctx.ahora);
    const hecho = deOtra || !yaEsHora(marcha, ctx.ahora) ? NADA : await darLaVuelta(ctx, marcha, pantalla);
    ctx.auditar({ entidadId: organizacionId, payload: { deOtra, ...hecho } });
    return { deOtra, ...hecho };
  },
});

async function darLaVuelta(ctx: Contexto, marcha: repoDemostracion.Marcha, pantalla: string): Promise<Hecho> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const quedar = (siguienteEn: Date, cambio: Parameters<typeof repoDemostracion.escribirMarcha>[2]) =>
    repoDemostracion.escribirMarcha(tx, organizacionId, {
      pantalla,
      siguiente_en: siguienteEn,
      turno_hasta: new Date(Math.max(siguienteEn.getTime(), ahora.getTime()) + GRACIA_MS),
      ...cambio,
    });
  const detener = async (detenida: DetenidaPor, hecho: Hecho = NADA): Promise<Hecho> => {
    await quedar(new Date(ahora.getTime() + DETENIDA), { detenido: detenida });
    return { ...hecho, detenida };
  };

  const lista = await prepararse(ctx, marcha);
  if (typeof lista === 'string') return detener(lista);
  const { vuelta } = lista;
  const ritmo = ritmoDe(marcha.ritmo);
  const hueco = seAtraso(marcha, ahora);
  await olvidarLoViejo(vuelta, marcha.hechoHasta);

  const { pasos, sinCaja, faltan } = await lasQueTocan(vuelta, marcha, hueco ? PASOS.alPonerseAlDia : PASOS.enVivo);
  if (sinCaja) return detener('sin_caja', { ...NADA, pasos });

  if (hueco) {
    // Lo que se quedó a medias termina primero; luego, lo que faltó.
    if (faltan) {
      await quedar(ahora, { detenido: null });
      return { ...NADA, pasos, sigue: true };
    }
    const loMasViejo = new Date(ahora.getTime() - SEMANAS_DE_HISTORIA * 7 * DIA);
    const desde = marcha.hechoHasta === null || marcha.hechoHasta < loMasViejo ? loMasViejo : marcha.hechoHasta;
    const { carta, salon, puede } = await lista.leerCarta();
    if (carta.orden.length === 0) return detener('sin_carta', { ...NADA, pasos });
    const { hechoHasta, cuentas: rellenadas, detenida } = await rellenar(vuelta, { desde, carta, salon, puede });
    await repoDemostracion.escribirMarcha(tx, organizacionId, { hecho_hasta: hechoHasta });
    if (detenida !== null) return detener(detenida, { ...NADA, pasos, rellenadas });
    // La siguiente ya es en vivo, o lo que falte de historia: en los dos casos, de una vez.
    await quedar(ahora, { detenido: null, llega_en: null });
    return { ...NADA, pasos, rellenadas, sigue: true };
  }

  for (const caja of await lasDeAntes(vuelta)) await cortarLaDeAntes(vuelta, caja);
  const caja = await cajaDeHoy(vuelta);
  if (caja === null) return detener('sin_caja', { ...NADA, pasos });
  const llegada = await quienLlega(lista, marcha, caja.id);
  if (caja.empieza || pasos > 0 || llegada.llego) await resurtir(vuelta, ahora);
  const { proximaEn } = await repoDemostracion.loQueVa(tx, organizacionId);
  const toca = Math.min(proximaEn?.getTime() ?? Infinity, llegada.siguienteEn.getTime());
  const siguiente = Math.min(Math.max(toca, ahora.getTime() + CADA_CUANTO[ritmo]), ahora.getTime() + A_LO_MAS);
  await quedar(new Date(siguiente), { detenido: llegada.detenida, llega_en: llegada.siguienteEn, hecho_hasta: ahora });
  return { ...NADA, pasos: pasos + (llegada.llego ? 1 : 0), detenida: llegada.detenida };
}

interface Lista {
  readonly vuelta: Vuelta;
  readonly leerCarta: () => Promise<{
    readonly carta: CartaDeHoy;
    readonly salon: readonly repoDemostracion.MesaDelSalon[];
    readonly puede: QueSePuede;
  }>;
}

/** Con quién y dónde. Si al negocio le falta algo para vender, dice qué. */
async function prepararse(ctx: Contexto, marcha: repoDemostracion.Marcha): Promise<Lista | DetenidaPor> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const perfil = await repoComandos.leerPerfil(tx, organizacionId);
  if (perfil === null) return 'sin_mesas';
  const modulos = modulosActivos(perfil.perillas);
  if (!modulos.has('mesas') || !modulos.has('cocina')) return 'sin_mesas';
  const [sucursal] = await repoIdentidad.sucursalesDe(tx, organizacionId);
  if (sucursal === undefined) return 'sin_mesas';
  const quienes = repartir(await repoDemostracion.equipo(tx, organizacionId, sucursal.id, ahora));
  if (quienes === null) return 'sin_equipo';
  let { terminalId } = marcha;
  if (terminalId === null) {
    terminalId = await repoDemostracion.crearAparato(tx, organizacionId, sucursal.id);
    await repoDemostracion.escribirMarcha(tx, organizacionId, { terminal_id: terminalId });
  }
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  const vuelta: Vuelta = { ctx, sucursalId: sucursal.id, terminalId, quienes, ajustes };
  return { vuelta, leerCarta: () => leerCarta(vuelta) };
}

async function leerCarta(vuelta: Vuelta): ReturnType<Lista['leerCarta']> {
  const { ctx, sucursalId, ajustes } = vuelta;
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const ids = await repoDemostracion.loQueSeVende(tx, organizacionId);
  const estaciones = await repoCarta.estacionesDe(tx, organizacionId, ids);
  // Sin estación que lo prepare no se puede mandar.
  const deDonde = async (donde: 'orden' | 'llevar') =>
    pedibles(await repoCarta.leerPlatillos(tx, organizacionId, ids, ahora, donde)).filter(
      (platillo) => areasDe(platillo.area).length === 0 || estaciones.has(platillo.id),
    );
  const { formasDePago, propina, descuentosActivos: descuentos } = ajustes.venta;
  return {
    carta: { orden: await deDonde('orden'), llevar: await deDonde('llevar') },
    salon: await repoDemostracion.mesasDelSalon(tx, organizacionId, sucursalId, ajustes.hoy),
    puede: { formasDePago, propina: propina.activa, descuentos },
  };
}

/** Al empezar un día quita lo de hace más de cinco semanas. Lo que no quepa en una vuelta sigue en la siguiente. */
async function olvidarLoViejo({ ctx, ajustes }: Vuelta, hechoHasta: Date | null): Promise<void> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  if (hechoHasta === null || diaDeTrabajo(hechoHasta, ajustes) === ajustes.hoy) return;
  const antes = (dias: number) => new Date(ahora.getTime() - dias * DIA);
  await repoDemostracion.podar(tx, organizacionId, antes(SEMANAS_DE_HISTORIA * 7), POR_PODAR);
  await repoDemostracion.olvidarVueltas(tx, organizacionId, 'demostracion.vuelta', antes(2));
}

interface LoQueSeMovio {
  readonly pasos: number;
  readonly sinCaja: boolean;
  /** Quedan pasos vencidos: no cupieron. */
  readonly faltan: boolean;
}

/** Lo vencido, de lo más atrasado a lo más nuevo. La cuenta que alguien tocó se suelta: ya es suya. */
async function lasQueTocan(vuelta: Vuelta, { ritmo }: repoDemostracion.Marcha, tope: number): Promise<LoQueSeMovio> {
  const { ctx } = vuelta;
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  let pasos = 0;
  while (pasos < tope) {
    const tocan = await repoDemostracion.porTocar(tx, organizacionId, ahora, tope - pasos);
    if (tocan.length === 0) return { pasos, sinCaja: false, faltan: false };
    const intactas = await lasQueNadieToco(vuelta, tocan);
    for (const cuenta of intactas) {
      const donde = await dondeYCuando(vuelta, cuenta);
      if (donde === null) return { pasos, sinCaja: true, faltan: true };
      const sePudo = await sinDetenerLasDemas(ctx, () => darElPaso(vuelta, cuenta, { ritmo: ritmoDe(ritmo), ...donde }));
      if (!sePudo) await dejarParaLuego(vuelta, cuenta);
    }
    pasos += tocan.length;
  }
  const quedan = await repoDemostracion.porTocar(tx, organizacionId, ahora, 1);
  return { pasos, sinCaja: false, faltan: quedan.length > 0 };
}

async function lasQueNadieToco(vuelta: Vuelta, tocan: readonly repoDemostracion.CuentaQueToca[]): Promise<readonly EnMarcha[]> {
  const { tx, ambito } = vuelta.ctx;
  const { organizacionId } = ambito;
  const cuentas = tocan.map((una) => ({ una, enMarcha: entender(una) }));
  // Todas juntas y en orden, para no esperarse con quien trabaja a mano.
  await repoCuentas.apartarCuentas(tx, organizacionId, tocan.map(({ cuentaId }) => cuentaId));
  const mesas = cuentas.flatMap(({ enMarcha }) => enMarcha?.mesaId ?? []);
  if (mesas.length > 0) await repoSala.bloquearMesas(tx, organizacionId, mesas);
  const huellas = await repoDemostracion.huellasDe(tx, organizacionId, tocan.map(({ cuentaId }) => cuentaId));
  const intactas: EnMarcha[] = [];
  for (const { una, enMarcha } of cuentas) {
    if (enMarcha !== null && huellas.get(una.cuentaId) === una.huella) intactas.push(enMarcha);
    else await repoDemostracion.soltarCuenta(tx, organizacionId, una.cuentaId);
  }
  return intactas;
}

/** Lo que se quedó a medias al cerrar la pantalla se anota a su hora, en la caja de ese día si sigue abierta. */
async function dondeYCuando(vuelta: Vuelta, { tocaEn }: EnMarcha): Promise<{ readonly cajaId: string; readonly en: Date } | null> {
  const { ctx, ajustes } = vuelta;
  const { ahora } = ctx;
  if (ahora.getTime() - tocaEn.getTime() > VA_TARDE) {
    const suya = await laSuyaDe(vuelta, diaDeTrabajo(tocaEn, ajustes) ?? ajustes.hoy);
    if (suya !== null && suya.abiertaEn <= tocaEn) return { cajaId: suya.id, en: tocaEn };
  }
  const caja = await cajaDeHoy(vuelta);
  return caja && { cajaId: caja.id, en: ahora };
}

interface Llegada {
  readonly siguienteEn: Date;
  readonly llego: boolean;
  readonly detenida: DetenidaPor | null;
}

/** A lo más una cuenta nueva por vuelta. */
async function quienLlega({ vuelta, leerCarta: leer }: Lista, marcha: repoDemostracion.Marcha, cajaId: string): Promise<Llegada> {
  const { ctx, ajustes } = vuelta;
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  if (marcha.llegaEn !== null && marcha.llegaEn > ahora) return { siguienteEn: marcha.llegaEn, llego: false, detenida: null };
  const ritmo = ritmoDe(marcha.ritmo);
  const azar = azarDe(`${organizacionId} ${ahora.toISOString()}`);
  const { zona, horaCambio, hoy } = ajustes;
  const empiezaElDia = await repoParaLlevar.instanteDe(tx, { zona, horaCambio, dia: hoy, hora: horaCambio });
  const deHoy = await repoDemostracion.cuantasDesde(tx, organizacionId, empiezaElDia);
  const { mesas } = await repoDemostracion.loQueVa(tx, organizacionId);
  const siguienteEn = new Date(ahora.getTime() + llegaLaSiguiente(azar, ritmo, { deHoy, mesas }));

  const { carta, salon, puede } = await leer();
  if (carta.orden.length === 0) return { siguienteEn, llego: false, detenida: 'sin_carta' };
  if (salon.length === 0) return { siguienteEn, llego: false, detenida: 'sin_mesas' };
  const aLlevar = carta.llevar.length > 0 && azar.si(PARA_LLEVAR);
  const mesa = aLlevar ? null : dondeSentar(azar, salon, mesas);
  if (!aLlevar && mesa === null) return { siguienteEn, llego: false, detenida: null };
  const clase = mesa === null ? 'llevar' : 'mesa';
  const plan = planearCuenta(azar, mesa === null ? carta.llevar : carta.orden, { clase, capacidad: mesa?.capacidad ?? 1, puede });
  const llego = await siSePuede(tx, () =>
    mesa === null ? tomarParaLlevar(vuelta, azar, plan, { ritmo, cajaId }) : sentar(vuelta, azar, mesa, plan, ritmo),
  );
  return { siguienteEn, llego, detenida: null };
}

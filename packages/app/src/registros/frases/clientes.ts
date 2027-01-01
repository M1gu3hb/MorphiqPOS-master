import type { Escribir, Frase, Frases } from '../frase.ts';
import { junto, laCuenta, lasMesas } from '../frase.ts';
import { dinero, esCierto, lista, numero, numeros, texto, unId } from '../leer-rastro.ts';

/** Las tarjetas de cliente y las reservas en línea. El nombre y el teléfono del cliente nunca se dicen aquí. */

const ajuste = (que: string, dice: string) => ({ familia: 'ajuste', que, dice }) as const;

/** «2, y quedan 7»: sellos o puntos, según el programa. */
const comoQueda = (p: unknown): string | null => {
  const [cuanto, saldo] = [numero(p, 'cuanto'), numero(p, 'saldo')];
  return junto(cuanto !== null && `Fueron ${String(Math.abs(cuanto))}`, saldo !== null && `Quedaron ${String(saldo)}`);
};
const enSuTarjeta =
  (que: string, dice: string, ojo: string | null = null): Escribir =>
  (una) => {
    const { hilo } = laCuenta(una, unId(una.p, 'entrada.cuentaId'));
    const movimiento = unId(una.p, 'movimiento');
    return {
      familia: 'venta',
      que,
      dice,
      detalle: comoQueda(una.p),
      motivo: texto(una.p, 'entrada.motivo'),
      hilos: [hilo],
      ojo: esCierto(una.p, 'enLaSuya') ? 'Fue en su propia tarjeta' : ojo,
      hizo: movimiento === null ? null : `tarjeta:${movimiento}`,
    };
  };

export const FRASES_DE_TARJETAS: Frases = {
  'fidelidad.hacer': () => ajuste('tarjeta_hecha', 'le hizo su tarjeta a un cliente'),
  'fidelidad.sumar': enSuTarjeta('tarjeta_sumada', 'sumó una cuenta a una tarjeta de cliente'),
  'fidelidad.sumar_a_mano': enSuTarjeta('tarjeta_a_mano', 'sumó a mano a una tarjeta de cliente', 'Sin una cuenta'),
  'fidelidad.canjear': enSuTarjeta('premio', 'entregó un premio de la tarjeta de cliente'),
  'fidelidad.premio_en_cuenta': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const valor = dinero(una.p, 'valorCentavos');
    const [producto, premio] = [texto(una.p, 'producto'), texto(una.p, 'premio')];
    return {
      familia: 'venta',
      que: 'premio',
      dice: `usó un premio de la tarjeta en ${dicha}`,
      detalle: junto(producto !== null && `No se cobró ${producto}`, comoQueda(una.p)),
      motivo: premio === null ? null : `Premio: ${premio}`,
      centavos: valor === null ? null : -valor,
      hilos: [hilo],
      ojo: junto(esCierto(una.p, 'enLaSuya') && 'Fue en su propia tarjeta', esCierto(una.p, 'otroPlatillo') && 'No era el platillo del premio'),
    };
  },
  'fidelidad.deshacer': (una) => {
    const deshizo = unId(una.p, 'deshace');
    const frase = enSuTarjeta('tarjeta_deshecha', 'deshizo lo último de una tarjeta de cliente')(una);
    if (frase === null) return null;
    const hecho = { ...frase, hizo: null, deshace: deshizo === null ? null : `tarjeta:${deshizo}` };
    const cuentaId = unId(una.p, 'cuentaId');
    if (cuentaId === null) return hecho;
    // El premio que se había usado en una cuenta que después se devolvió.
    const { hilo, dicha } = laCuenta(una, cuentaId);
    const premio = texto(una.p, 'premio');
    return {
      ...hecho,
      que: 'premio_regresado',
      dice: `regresó a la tarjeta el premio de ${dicha}`,
      motivo: premio === null ? null : `Premio: ${premio}`,
      hilos: [hilo],
    };
  },
  'fidelidad.borrar_tarjeta': () => ajuste('tarjeta_borrada', 'borró una tarjeta de cliente'),
  'fidelidad.cambiar_enlace': () => ajuste('tarjeta_enlace', 'cambió el enlace de la tarjeta de un cliente'),
  'fidelidad.del_equipo': () => ajuste('tarjeta_del_equipo', 'dijo que una tarjeta es de alguien del equipo'),
  'fidelidad.guardar': () => ajuste('tarjetas', 'cambió el programa de clientes'),
  'fidelidad.guardar_cara': () => ajuste('tarjetas', 'cambió cómo se ve la tarjeta de cliente'),
};

const QUE_SE_CORRIGE: Readonly<Record<string, string>> = { nombre: 'El nombre', telefono: 'El teléfono', notas: 'La nota' };
const susCuentas = (p: unknown, como: string): string | null => {
  const cuentas = numero(p, 'cuentas');
  if (cuentas === null || cuentas === 0) return null;
  return cuentas === 1 ? `1 cuenta quedó ${como}` : `${String(cuentas)} cuentas quedaron ${como}`;
};

/** Lo que llevaba su tarjeta, si pasó a otro número o a otra tarjeta. */
const loDeSuTarjeta = (p: unknown): string | null => {
  const [saldo, premios] = [numero(p, 'tarjeta.saldo'), numero(p, 'tarjeta.premios')];
  if (saldo === null || premios === null) return null;
  const sinUsar = premios === 0 ? '' : premios === 1 ? ' y 1 premio sin usar' : ` y ${String(premios)} premios sin usar`;
  return `Pasó lo de su tarjeta: ${String(saldo)}${sinUsar}`;
};

/** La lista de clientes: qué se hizo con una ficha, sin decir de quién es. */
export const FRASES_DE_LA_LISTA: Frases = {
  'cliente.anadir': () => ajuste('cliente', 'dio de alta a un cliente'),
  'cuenta.cliente_nuevo': (una) => {
    const { hilo, dicha } = laCuenta(una, unId(una.p, 'entrada.cuentaId'));
    return { ...ajuste('cliente', `dio de alta al cliente de ${dicha}`), hilos: [hilo] };
  },
  'cliente.corregir': ({ p }) => {
    const cuales = lista(p, 'cambio').flatMap((uno) => QUE_SE_CORRIGE[String(uno)] ?? []);
    return cuales.length === 0 ? null : { ...ajuste('cliente', 'corrigió la ficha de un cliente'), detalle: junto(...cuales, loDeSuTarjeta(p)) };
  },
  'cliente.unir': ({ p }) => ({
    ...ajuste('cliente', 'unió dos fichas del mismo cliente'),
    detalle: junto(susCuentas(p, 'en la que se conservó'), loDeSuTarjeta(p)),
  }),
  'cliente.borrar': ({ p }) => ({ ...ajuste('cliente_borrado', 'borró a un cliente'), detalle: susCuentas(p, 'sin nombre') }),
};

const DIA_EN_MINUTOS = 24 * 60;
/** «la reserva del 26/12 a las 20:30». Pasada la medianoche sigue siendo de la misma noche. */
function laReserva(p: unknown): string {
  const [, mes, dia] = /^\d{4}-(\d\d)-(\d\d)$/.exec(texto(p, 'dia') ?? '') ?? [];
  const min = numero(p, 'min');
  if (mes === undefined || dia === undefined || min === null) return 'una reserva en línea';
  const [hora, minuto] = [Math.floor((min % DIA_EN_MINUTOS) / 60), min % 60].map((uno) => String(uno).padStart(2, '0'));
  return `la reserva del ${dia}/${mes} a las ${hora ?? ''}:${minuto ?? ''}`;
}
const cuantos = (p: unknown): string | null => {
  const personas = numero(p, 'personas');
  if (personas === null) return null;
  return personas === 1 ? '1 persona' : `${String(personas)} personas`;
};
const conReserva =
  (que: string, dice: (cual: string) => string, mas: Partial<Frase> = {}): Escribir =>
  ({ p }) => ({ familia: 'venta', que, dice: dice(laReserva(p)), detalle: cuantos(p), ...mas });

export const FRASES_DE_RESERVAS: Frases = {
  'reservas.aceptar': conReserva('reserva', (cual) => `aceptó ${cual}`),
  'reservas.rechazar': conReserva('reserva_cancelada', (cual) => `rechazó ${cual}`, { familia: 'cancelacion' }),
  'reservas.cancelar': conReserva('reserva_cancelada', (cual) => `canceló ${cual}`, { familia: 'cancelacion' }),
  'reservas.poner_mesa': conReserva('reserva', (cual) => `le cambió la mesa a ${cual}`),
  'reservas.sentar': (una) => {
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    const dice = `sentó a los de ${laReserva(una.p)} en ${lasMesas(numeros(una.p, 'mesas'))}`;
    return { familia: 'venta', que: 'mesa_abierta', dice, detalle: cuantos(una.p), hilos: [hilo] };
  },
  'reservas.levantar': (una) => {
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    const dice = `levantó a los de ${laReserva(una.p)}: no eran ellos`;
    return { familia: 'venta', que: 'reserva', dice, detalle: cuantos(una.p), hilos: [hilo] };
  },
  'reservas.no_llego': conReserva('reserva', (cual) => `dijo que no llegaron los de ${cual}`),
  'reservas.si_llego': conReserva('reserva', (cual) => `corrigió: sí llegaron los de ${cual}`),
  'reservas.cobrar_garantia': conReserva('reserva_dinero', (cual) => `cobró la garantía de ${cual}`, { familia: 'caja', ojo: 'No llegaron' }),
  'reservas.reintentar_dinero': conReserva('reserva_dinero', (cual) => `volvió a pedir el dinero de ${cual}`, { familia: 'caja' }),
  'reservas.resolver_anticipo': ({ p }) => ({
    familia: 'caja',
    que: 'reserva_dinero',
    dice: 'resolvió lo que sobró de un anticipo',
    motivo: texto(p, 'nota'),
    centavos: dinero(p, 'sobraCentavos'),
  }),
  'reservas.guardar_ajustes': () => ajuste('reservas', 'cambió las reservas en línea'),
  'reservas.publicar': ({ p }) =>
    ajuste('reservas', texto(p, 'a') === 'apagada' ? 'apagó las reservas en línea' : 'publicó las reservas en línea'),
  'reservas.pausar': ({ p }) =>
    ajuste('reservas', texto(p, 'a') === 'pausada' ? 'pausó las reservas en línea' : 'volvió a abrir las reservas en línea'),
  'reservas.bloquear': () => ajuste('reservas', 'bloqueó un teléfono para reservar en línea'),
  'reservas.desbloquear': ({ p }) => (esCierto(p, 'estaba') ? ajuste('reservas', 'le quitó el bloqueo a un teléfono') : null),
  'publico.poner_enlace': () => ajuste('enlace', 'cambió el enlace de las páginas del negocio'),
  'portal.sacar_telefonos': (una) => {
    const { hilo, dicha } = laCuenta(una, unId(una.p, 'cuentaId'));
    return { familia: 'venta', que: 'telefonos', dice: `sacó los teléfonos de ${dicha}`, hilos: [hilo] };
  },
};

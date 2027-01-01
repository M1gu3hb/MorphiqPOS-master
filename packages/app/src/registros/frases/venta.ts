import type { Frases } from '../frase.ts';
import { comoPago, conSigno, junto, laCaja, laCuenta, lasMesas, platillos } from '../frase.ts';
import { campo, dinero, esCierto, ids, lista, numero, numeros, sumaDe, texto, unId } from '../leer-rastro.ts';

/** Las mesas, lo que se pide y lo que se cobra. */

const CIEN = 100;
/** «10 %», o cuánto. */
function descuento(p: unknown, camino: string): string | null {
  const valor = dinero(p, `${camino}.valor`);
  if (valor === null) return null;
  return texto(p, `${camino}.tipo`) === 'porcentaje' ? `${String(Number(valor) / CIEN)} %` : conSigno(valor);
}

function cuantasPersonas(p: unknown, camino = 'personas'): string | null {
  const personas = numero(p, camino);
  return personas === null ? null : `${String(personas)} ${personas === 1 ? 'persona' : 'personas'}`;
}

const pagosDe = (p: unknown, camino: string) =>
  lista(p, camino).map((pago) => ({
    metodo: texto(pago, 'metodo'),
    monto: dinero(pago, 'montoCentavos'),
    propina: dinero(pago, 'propinaCentavos'),
  }));

export const FRASES_DE_VENTA: Frases = {
  'mesa.abrir': (una) => {
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    return {
      familia: 'venta',
      que: 'mesa_abierta',
      dice: `abrió ${lasMesas(numeros(una.p, 'mesas'))}`,
      detalle: cuantasPersonas(una.p, 'entrada.personas'),
      hilos: [hilo],
    };
  },
  'mesa.cambiar': (una) => {
    const de = numero(una.p, 'de');
    const a = numero(una.p, 'a');
    if (de === null || a === null || de === a) return null;
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    return { familia: 'venta', que: 'mesa_cambiada', dice: `pasó la mesa ${String(de)} a la ${String(a)}`, hilos: [hilo] };
  },
  'mesa.unir': (una) => {
    const juntas = [numero(una.p, 'principal'), ...numeros(una.p, 'mesas')].filter((uno) => uno !== null);
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    return { familia: 'venta', que: 'mesas_unidas', dice: `juntó ${lasMesas(juntas)}`, hilos: [hilo] };
  },
  'mesa.separar': ({ p }) => {
    const principal = numero(p, 'principal');
    const de = principal === null ? '' : ` de la ${String(principal)}`;
    return { familia: 'venta', que: 'mesas_separadas', dice: `separó ${lasMesas(numeros(p, 'mesas'))}${de}` };
  },
  'mesa.sacar_del_grupo': ({ p }) => ({
    familia: 'venta',
    que: 'mesas_separadas',
    dice: `sacó ${lasMesas(numeros(p, 'mesas'))} del grupo de la ${String(numero(p, 'principal') ?? '')}`.trim(),
  }),
  // Cuántos son, nunca quién.
  'espera.anotar': ({ p }) => ({
    familia: 'venta',
    que: 'espera',
    dice: 'anotó a un grupo en la lista de espera',
    detalle: cuantasPersonas(p),
  }),
  'espera.sentar': (una) => {
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    const minutos = numero(una.p, 'esperaronMinutos');
    return {
      familia: 'venta',
      que: 'mesa_abierta',
      dice: `sentó a un grupo en ${lasMesas(numeros(una.p, 'mesas'))}`,
      detalle: junto(cuantasPersonas(una.p), minutos !== null && `Esperaron ${String(minutos)} min`),
      hilos: [hilo],
    };
  },
  'espera.quitar': ({ p }) =>
    esCierto(p, 'yaEstaba')
      ? null
      : {
          familia: 'venta',
          que: 'espera',
          dice: esCierto(p, 'regresar')
            ? 'regresó a un grupo a la lista de espera'
            : 'quitó a un grupo de la lista de espera',
          detalle: cuantasPersonas(p),
        },
  'espera.regresar': (una) => {
    if (esCierto(una.p, 'yaEstaba')) return null;
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    return {
      familia: 'venta',
      que: 'espera',
      dice: 'regresó a un grupo a la lista de espera',
      detalle: cuantasPersonas(una.p),
      hilos: [hilo],
    };
  },
  'mesa.pasar': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const a = una.n.de('empleo', unId(una.p, 'a'))?.nombre ?? 'otra persona';
    return { familia: 'venta', que: 'mesa_pasada', dice: `le pasó ${dicha} a ${a}`, hilos: [hilo] };
  },
  // Apagar el aviso no se cuenta: sólo que una mesa sin nadie ya es de alguien.
  'mesa.atender': (una) => {
    if (!esCierto(una.p, 'seQuedo')) return null;
    const { hilo, dicha } = laCuenta(una, unId(una.p, 'cuentaId'));
    return { familia: 'venta', que: 'mesa_atendida', dice: `se quedó con ${dicha}, que llamaba`, hilos: [hilo] };
  },
  'mesa.liberar': (una) => {
    const mesas = numeros(una.p, 'mesas');
    if (mesas.length === 0) return null;
    const { hilo } = laCuenta(una, unId(una.p, 'cuentaId'));
    return { familia: 'venta', que: 'mesa_liberada', dice: `liberó ${lasMesas(mesas)}`, hilos: [hilo] };
  },
  'mesa.reservar': ({ p }) => ({
    familia: 'venta',
    que: 'reserva',
    dice: `reservó la mesa ${String(numero(p, 'mesa') ?? '')}`.trim(),
    detalle: junto(texto(p, 'hora'), numero(p, 'personas') !== null && `${String(numero(p, 'personas'))} personas`),
  }),
  'mesa.mover_reserva': ({ p }) => ({
    familia: 'venta',
    que: 'reserva',
    dice: `pasó la reserva de la mesa ${String(numero(p, 'de') ?? '')} a la ${String(numero(p, 'a') ?? '')}`,
  }),
  'mesa.cancelar_reserva': ({ p }) => ({
    familia: 'cancelacion',
    que: 'reserva_cancelada',
    dice: `canceló la reserva de la mesa ${String(numero(p, 'mesa') ?? '')}`.trim(),
    detalle: texto(p, 'hora'),
  }),
  'para_llevar.abrir': (una) => {
    const { hilo } = laCuenta(una, una.rastro.entidadId);
    const pedido = numero(una.p, 'numero');
    const dice = pedido === null ? 'tomó un pedido para llevar' : `tomó el pedido ${String(pedido)}`;
    return { familia: 'venta', que: 'pedido', dice, hilos: [hilo] };
  },
  'para_llevar.entregar': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return { familia: 'venta', que: 'pedido_entregado', dice: `entregó ${dicha}`, hilos: [hilo] };
  },
  'para_llevar.descartar': (una) => {
    if (esCierto(una.p, 'yaEstaba')) return null;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return { familia: 'cancelacion', que: 'pedido_descartado', dice: `descartó ${dicha}`, hilos: [hilo] };
  },
  'orden.enviar': (una) => {
    const renglones = ids(una.p, 'renglones').map((id) => una.n.de('renglon', id));
    if (renglones.length === 0) return null;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const lleva = platillos(renglones.map((uno) => ({ nombre: uno?.nombre ?? null, cantidad: Number(uno?.extra ?? 1) })));
    return { familia: 'venta', que: 'a_cocina', dice: `mandó a cocina lo de ${dicha}`, detalle: lleva, hilos: [hilo] };
  },
  'portal.mandar': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const renglones = ids(una.p, 'renglones').map((id) => una.n.de('renglon', id));
    const lleva = platillos(renglones.map((uno) => ({ nombre: uno?.nombre ?? null, cantidad: Number(uno?.extra ?? 1) })));
    const suya = esCierto(una.p, 'seQuedo') ? ' y se quedó con ella' : '';
    return { familia: 'venta', que: 'a_cocina', dice: `mandó lo que ${dicha} pidió con su teléfono${suya}`, detalle: lleva, hilos: [hilo] };
  },
  'cuenta.pedir': (una) => {
    if (!esCierto(una.p, 'pedida')) return null;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return { familia: 'venta', que: 'cuenta_pedida', dice: `pidió la cuenta de ${dicha}`, hilos: [hilo] };
  },
  'cuenta.llevar': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const vez = numero(una.p, 'vez') ?? 1;
    return {
      familia: 'venta',
      que: 'cuenta_impresa',
      dice: `llevó la cuenta de ${dicha}`,
      detalle: junto(conSigno(dinero(una.p, 'totalCentavos')), vez > 1 && `Van ${String(vez)} veces`),
      hilos: [hilo],
    };
  },
  'cuenta.dividir': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const personas = numero(una.p, 'personas');
    if (personas === null) return null;
    const dice = personas <= 1 ? `juntó otra vez la cuenta de ${dicha}` : `dividió entre ${String(personas)} la cuenta de ${dicha}`;
    return { familia: 'venta', que: 'cuenta_dividida', dice, hilos: [hilo] };
  },
  'cuenta.descontar': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const cuanto = descuento(una.p, 'descuento');
    if (cuanto === null) {
      const quita = descuento(una.p, 'antes');
      if (quita === null) return null;
      return { familia: 'venta', que: 'descuento_quitado', dice: `quitó el descuento de ${dicha}`, detalle: quita, hilos: [hilo] };
    }
    const monto = dinero(una.p, 'montoCentavos');
    return {
      familia: 'venta',
      que: 'descuento',
      dice: `le descontó ${cuanto} a ${dicha}`,
      motivo: texto(una.p, 'descuento.motivo'),
      centavos: monto === null ? null : -monto,
      hilos: [hilo],
      ojo: campo(una.p, 'autoriza') === undefined ? null : 'Descuento arriba de su tope',
    };
  },
  'cuenta.regresar_descuento': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const cual = descuento(una.p, 'regresado');
    if (cual === null) return null;
    return { familia: 'venta', que: 'descuento', dice: `le regresó su descuento a ${dicha}`, detalle: cual, hilos: [hilo] };
  },
  'cuenta.cortesia': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const que = platillos([{ nombre: texto(una.p, 'producto'), cantidad: numero(una.p, 'cantidad') }]) || 'algo';
    const valor = dinero(una.p, 'valorCentavos');
    if (campo(una.p, 'cortesia') === null) {
      return { familia: 'venta', que: 'cortesia_quitada', dice: `volvió a cobrarle ${que} a ${dicha}`, hilos: [hilo] };
    }
    return {
      familia: 'venta',
      que: 'cortesia',
      dice: `le invitó ${que} a ${dicha}`,
      motivo: texto(una.p, 'cortesia.motivo'),
      centavos: valor === null ? null : -valor,
      hilos: [hilo],
    };
  },
  'cuenta.cobrar': (una) => {
    const { p } = una;
    const { hilo, dicha, folio } = laCuenta(una, una.rastro.entidadId);
    const sinAplicar = pagosDe(p, 'cobradoSinAplicar');
    if (sinAplicar.length > 0) {
      return {
        familia: 'caja',
        que: 'terminal_sin_venta',
        dice: `cobró ${dicha} en la terminal y la venta no entró`,
        detalle: conSigno(sumaDe(sinAplicar.flatMap(({ monto, propina }) => [monto, propina]))),
        hilos: [hilo],
        ojo: 'La terminal cobró y aquí no quedó',
      };
    }
    const pagos = pagosDe(p, 'pagos');
    const propina = sumaDe(pagos.map((pago) => pago.propina));
    const consumo = sumaDe(pagos.map((pago) => pago.monto));
    const parte = numero(p, 'parte');
    const que = esCierto(p, 'terminada') ? dicha : parte === null ? `un abono de ${dicha}` : `una parte de ${dicha}`;
    return {
      familia: 'venta',
      que: 'cobro',
      dice: `cobró ${que} ${comoPago(pagos.map((pago) => pago.metodo))}`.trim(),
      detalle: junto(folio, propina > 0n && `${conSigno(propina) ?? ''} de propina`),
      centavos: consumo + propina,
      hilos: [hilo, laCaja(una, unId(una.p, 'cajaId')).hilo],
    };
  },
  'cuenta.tarjeta_no_paso': (una) => {
    if (esCierto(una.p, 'yaEstaba')) return null;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return {
      familia: 'caja',
      que: 'tarjeta_no_paso',
      dice: `dijo que la tarjeta de ${dicha} no pasó`,
      detalle: conSigno(dinero(una.p, 'montoCentavos')),
      hilos: [hilo],
    };
  },
  // Quien ya contó, o no cuenta a ciegas, puede ver cuánto fue: eso no se cuenta.
  'ventas.abrir': (una) => {
    if (!esCierto(una.p, 'sinContar')) return null;
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    return { familia: 'venta', que: 'venta_abierta', dice: `vio cuánto pagó ${dicha} antes de contar`, hilos: [hilo] };
  },
  'ventas.corregir_pago': (una) => {
    const { hilo, dicha } = laCuenta(una, una.rastro.entidadId);
    const de = texto(una.p, 'antes.metodo');
    const a = texto(una.p, 'despues.metodo');
    const antes = dinero(una.p, 'antes.propina');
    const despues = dinero(una.p, 'despues.propina');
    return {
      familia: 'venta',
      que: 'pago_corregido',
      dice: `corrigió cómo pagó ${dicha}`,
      detalle: junto(
        de !== null && a !== null && de !== a && `De ${de} a ${a}`,
        antes !== null && despues !== null && antes !== despues && `Propina de ${conSigno(antes) ?? ''} a ${conSigno(despues) ?? ''}`,
      ),
      hilos: [hilo, laCaja(una, unId(una.p, 'cajaId')).hilo],
    };
  },
};

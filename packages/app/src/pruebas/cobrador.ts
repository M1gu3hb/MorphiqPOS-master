import { randomUUID } from 'node:crypto';

import type { repoReservasPagos } from '@morphiqpos/data';

import type { Cobrador, CobroPorAbrir } from '../publico/cobrador.ts';
import { crearPuertaDelCobrador } from '../publico/aviso-de-pago.ts';
import { ORIGEN } from './publico.ts';
import { entornoDe } from './navegador.ts';
import type { Servicio } from './servicio.ts';

/** Un proveedor de pagos de mentiras: recuerda lo que se le pidió y avisa cuando la prueba dice. No sale nada de aquí. */

type Movido = Omit<Parameters<Cobrador['mueve']>[0], 'senal'>;
type Aviso = repoReservasPagos.AvisoGuardado;
const FIRMA = 'firma-buena';

export function cobradorDePrueba() {
  const abiertos: Omit<CobroPorAbrir, 'senal'>[] = [];
  const cerrados: string[] = [];
  const movidos: Movido[] = [];
  /** Cómo contesta: la prueba lo cambia. */
  const como = {
    url: 'https://pagar.proveedor.prueba/cobro',
    alAbrir: async (_cobro: Omit<CobroPorAbrir, 'senal'>): Promise<void> => undefined,
    alCerrar: async (): Promise<void> => undefined,
    alMover: async (): Promise<boolean> => true,
  };
  const cobrador: Cobrador = {
    dominio: 'proveedor.prueba',
    async abre({ senal: _senal, ...cobro }) {
      await como.alAbrir(cobro);
      abiertos.push(cobro);
      return { url: como.url, suyo: `suyo-${cobro.referencia}` };
    },
    async cierra({ referencia }) {
      await como.alCerrar();
      cerrados.push(referencia);
    },
    async mueve({ senal: _senal, ...mover }) {
      movidos.push(mover);
      return como.alMover();
    },
    async aviso(cuerpo, cabeceras) {
      return cabeceras.get('firma') === FIRMA ? (JSON.parse(new TextDecoder().decode(cuerpo)) as Aviso) : null;
    },
  };

  /** Lo que mandaría al pagarse ese cobro. */
  const pagado = ({ referencia, centavos }: Pick<CobroPorAbrir, 'referencia' | 'centavos'>, mas: Partial<Aviso> = {}): Aviso => ({
    evento: randomUUID(), referencia, suyo: `suyo-${referencia}`, que: 'pagado', centavos, ...mas,
  });
  const avisosDe = (s: Servicio, enlace: string, reloj: () => Date) => {
    const puerta = crearPuertaDelCobrador(
      () => ({ ...entornoDe(s.negocio.slug), origenDeClientes: ORIGEN }),
      { mandar: null, esPersona: null, cobrar: cobrador },
      reloj,
    );
    return async (aviso: Aviso, firma = FIRMA): Promise<number> => {
      const cabeceras: Readonly<Record<string, string>> = { firma, 'x-forwarded-for': randomUUID() };
      const cuerpo = new TextEncoder().encode(JSON.stringify(aviso));
      return (await puerta(enlace, { cabeceras: { get: (cual) => cabeceras[cual] ?? null }, cuerpo })).estado;
    };
  };
  return { cobrador, abiertos, cerrados, movidos, como, pagado, avisosDe };
}

import type { TarjetaLeida } from '@morphiqpos/contracts';
import { repoFidelidad } from '@morphiqpos/data';
import { aQuienSeOlvida, TOPES } from '@morphiqpos/domain/fidelidad';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { entender, pasoDelCodigo, secretoDe } from './codigo.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

const LAS_QUE_SE_OLVIDAN = 20;

/**
 * Lee el código del cliente: por tres minutos, quien lo leyó tiene esa tarjeta en la mano. El que cambia se lee una sola
 * vez; repetirlo la misma persona contesta lo mismo.
 *
 * De paso borra los datos de quien ya no ha venido en lo que el negocio dijo que los guarda, si no tiene nada vigente.
 */
export const leerTarjeta = (secretoDeClientes: string | null) =>
  definirComando({
    nombre: 'fidelidad.leer',
    entidad: 'tarjeta_de_cliente',
    escribe: true,
    roles: DEL_PISO,
    tope: { intentos: 40, ventanaSegundos: 60 },
    entrada: z.object({ texto: z.string().max(200) }),
    ejecutar: async (ctx: Contexto, { texto }): Promise<TarjetaLeida> => {
      const { tx, ambito, ahora } = ctx;
      const { organizacionId, empleoId } = ambito;
      const { programa } = await leerPrograma(tx, organizacionId);
      if (!programa.encendido || secretoDeClientes === null) throw noSuma('apagado');
      const leido = entender(texto);
      const tarjeta = leido && (await repoFidelidad.apartarPorLlave(tx, organizacionId, leido.llave));
      if (!leido || !tarjeta) throw noSuma('codigo');

      const tarjetaId = tarjeta.id;
      const fijo = leido.codigo === null;
      const paso = fijo
        ? null
        : pasoDelCodigo(secretoDe(secretoDeClientes, organizacionId, tarjetaId), leido.codigo, ahora);
      if (!fijo && paso === null) throw noSuma('codigo-viejo');

      const contestar = (lectura: string, venceEn: Date, olvidadas: readonly string[]): TarjetaLeida => {
        // El texto del código no se guarda: dice de quién es la tarjeta.
        ctx.auditar({ entidadId: tarjetaId, payload: { entrada: null, lectura, fijo, olvidadas } });
        return { lectura, tarjeta: tarjetaId, hasta: venceEn.toISOString(), fijo };
      };
      if (paso !== null && tarjeta.paso !== null && paso <= tarjeta.paso) {
        const suya = { tarjetaId, empleadoId: empleoId, ahora };
        const misma = await repoFidelidad.lecturaVigente(tx, suya, { paso: BigInt(paso) });
        if (misma === null) throw noSuma('codigo-leido');
        return contestar(misma.id, misma.venceEn, []);
      }
      const venceEn = new Date(ahora.getTime() + TOPES.lectura);
      const lectura = await repoFidelidad.anotarLectura(tx, {
        organizacionId,
        tarjetaId,
        empleadoId: empleoId,
        paso: paso === null ? null : BigInt(paso),
        venceEn,
        ahora,
      });
      const quien = aQuienSeOlvida(programa, ahora.getTime());
      const olvidadas =
        quien === null
          ? []
          : await repoFidelidad.olvidarTarjetas(tx, organizacionId, {
              sinVenir: new Date(quien.sinVenir),
              vencido: quien.vencido === null ? null : new Date(quien.vencido),
              de: programa.como,
              menos: tarjetaId,
              cuantas: LAS_QUE_SE_OLVIDAN,
              ahora,
            });
      return contestar(lectura, venceEn, olvidadas);
    },
  });

export const rutaLeerTarjeta: Ruta = (llamada) =>
  rutaDeComando(leerTarjeta(llamada.entorno.secretoDeClientes))(llamada);

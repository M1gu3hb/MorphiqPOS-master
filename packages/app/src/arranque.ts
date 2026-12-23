import { ErrorDeEntorno, type Entorno } from './entorno.ts';

/**
 * Lo que se comprueba antes de atender la primera petición, sea cual sea: la configuración, y que la base
 * tenga todo lo que este código usa. Si algo falta no se atiende nada, ni entrar con PIN: es mejor eso que
 * enterarse a medio servicio, al abrir una cuenta. Lo que falta queda en los registros del servidor.
 *
 * Ya que salió bien no se repite. Si no, se vuelve a ver en la siguiente petición: en cuanto se aplican las
 * migraciones, arranca solo.
 */
export function crearArranque(
  leer: () => Entorno,
  migracionesQueFaltan: () => Promise<readonly number[]>,
): () => Promise<Entorno> {
  let listo: Promise<Entorno> | undefined;

  const comprobar = async () => {
    const entorno = leer();
    const faltan = await migracionesQueFaltan();
    if (faltan.length > 0) {
      throw new ErrorDeEntorno(`No arranca: a la base ${cuales(faltan.map(String))}.`);
    }
    return entorno;
  };
  return () => {
    listo ??= comprobar().catch((error: unknown) => {
      listo = undefined;
      throw error;
    });
    return listo;
  };
}

function cuales(faltan: readonly string[]): string {
  const ultima = faltan.at(-1) ?? '';
  if (faltan.length === 1) return `le falta la migración ${ultima}`;
  return `le faltan las migraciones ${faltan.slice(0, -1).join(', ')} y ${ultima}`;
}

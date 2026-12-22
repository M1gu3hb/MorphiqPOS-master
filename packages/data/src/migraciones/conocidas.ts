import type { Migracion } from './lectura.ts';

/**
 * Las once migraciones del motor viejo que en este repo NO están como se aplicaron, porque es público
 * y traían nombres de negocios. La lista es cerrada: cualquier otra diferencia detiene todo.
 *
 *   · omitida: sólo metía datos de demostración. No se copió; su esquema no cambia sin ella.
 *   · limpia: el mismo SQL, con un comentario que ya no dice de quién era.
 *
 * En la base se anota siempre la huella ORIGINAL, así el motor viejo, que usa la misma base, la sigue
 * reconociendo.
 */
interface Omitida {
  readonly tipo: 'omitida';
  readonly version: number;
  readonly nombre: string;
  readonly huellaOriginal: string;
}

interface Limpia {
  readonly tipo: 'limpia';
  readonly version: number;
  readonly nombre: string;
  readonly huellaOriginal: string;
  /** La del archivo de este repo. */
  readonly huellaLimpia: string;
  /** La del SQL sin comentarios: igual en el original y en la copia. */
  readonly huellaDelSql: string;
}

export type Conocida = Omitida | Limpia;

type FilaLimpia = readonly [
  version: number,
  nombre: string,
  original: string,
  limpia: string,
  sql: string,
];

const OMITIDAS: readonly Omitida[] = [
  {
    tipo: 'omitida',
    version: 42,
    nombre: 'demostraciones_credibles',
    huellaOriginal: '548b8ecfa7518a63',
  },
  {
    tipo: 'omitida',
    version: 43,
    nombre: 'operacion_demo_inicio',
    huellaOriginal: 'f0673b1c19d95fa0',
  },
];

const LIMPIAS: readonly FilaLimpia[] = [
  [58, 'plantillas_de_negocio', 'aba7010b68a8bb0e', 'c8cd5af54f8b6a6e', 'aa7d573576230545'],
  [166, 'cinco_plantillas', '4cac94dfbdaad7d6', 'c342f302ad564153', '56addb555f773946'],
  [183, 'numero_de_mesa_unico', 'be21330b7f3d6db4', 'cab18cd7ec97b473', '732065a1b0c3283e'],
  [189, 'agotado_del_dia', 'e5f05c6206d71a8a', '918a77d95988e9ef', 'bf4ed4ee41c13e97'],
  [190, 'search_path_lealtad', 'ff2966e7c8735d27', 'ad3601f4be7d6e2a', '6a0072d0a6efda5c'],
  [191, 'numero_para_llevar', '1d089686fecb2aec', '42873c767ff7bf55', '92fe49531a65c08d'],
  [193, 'lugar_de_caja', '7ccb5341a7117b9b', '1886021e35f7ecc8', '95553d58f1c132ee'],
  [
    194,
    'telefono_del_pedido_para_llevar',
    'fa7a7c85fa2f215e',
    '270c928082fa5eeb',
    'e3f905a3422eca86',
  ],
  [195, 'costo_exacto_del_insumo', 'e624a2abbd746cca', 'edcf25ecc5a2c327', 'b03a711303b2e3b3'],
];

export const CONOCIDAS: ReadonlyMap<number, Conocida> = new Map<number, Conocida>([
  ...OMITIDAS.map((omitida) => [omitida.version, omitida] as const),
  ...LIMPIAS.map(
    ([version, nombre, huellaOriginal, huellaLimpia, huellaDelSql]) =>
      [
        version,
        { tipo: 'limpia', version, nombre, huellaOriginal, huellaLimpia, huellaDelSql },
      ] as const,
  ),
]);

/** La huella de las 129 huellas del historial viejo. Si cambia, alguien editó una migración vieja. */
export const HUELLA_DEL_HISTORIAL = '62f1ed05c4177404';

/** La huella que se anota y se espera en la base para una migración de este repo. */
export function huellaParaRegistrar(migracion: Migracion): string {
  const conocida = CONOCIDAS.get(migracion.version);
  if (conocida === undefined) return migracion.hash;
  const numero = String(migracion.version).padStart(3, '0');
  if (conocida.tipo === 'omitida') {
    throw new Error(`La migración ${numero} trae datos de negocios y no puede estar en este repo.`);
  }
  if (migracion.hash !== conocida.huellaLimpia) {
    throw new Error(`La migración ${numero} ya no es la copia limpia que se revisó.`);
  }
  return conocida.huellaOriginal;
}

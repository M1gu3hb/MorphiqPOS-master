import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Las migraciones del disco: número, nombre, orden y huella. Aquí no hay conexión. */

const CARPETA = join(dirname(fileURLToPath(import.meta.url)), 'sql');

/** `NNN_en_minusculas.sql`. El número fija el orden. */
const NOMBRE = /^(\d{3})_([a-z0-9_]+)\.sql$/;

export interface Migracion {
  readonly version: number;
  readonly nombre: string;
  readonly archivo: string;
  readonly sql: string;
  readonly hash: string;
}

/**
 * La huella del contenido: FNV-1a de 64 bits, la misma cuenta del motor viejo, porque se compara con
 * lo que ya está anotado en la base. Se normaliza el final de línea para que Windows no la cambie.
 * No defiende de un ataque: detecta una edición.
 */
export function huellaDe(contenido: string): string {
  const texto = contenido.replaceAll('\r\n', '\n').trim();
  let hash = 0xcbf2_9ce4_8422_2325n;
  for (let i = 0; i < texto.length; i += 1) {
    hash = ((hash ^ BigInt(texto.charCodeAt(i))) * 0x0000_0100_0000_01b3n) & 0xffff_ffff_ffff_ffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Las lee ordenadas. Un nombre mal escrito o un número repetido detienen todo. */
export function leerMigraciones(carpeta: string = CARPETA): readonly Migracion[] {
  const vistas = new Map<number, string>();
  return readdirSync(carpeta)
    .filter((archivo) => archivo.endsWith('.sql'))
    .map((archivo) => {
      const [, numero, nombre] = NOMBRE.exec(archivo) ?? [];
      if (numero === undefined || nombre === undefined) {
        throw new Error(`Migración con nombre inválido: "${archivo}". Es NNN_en_minusculas.sql.`);
      }
      const version = Number(numero);
      const previa = vistas.get(version);
      if (previa !== undefined) {
        throw new Error(`Dos migraciones comparten el número ${numero}: "${previa}" y "${archivo}".`);
      }
      vistas.set(version, archivo);
      const sql = readFileSync(join(carpeta, archivo), 'utf8');
      return { version, nombre, archivo, sql, hash: huellaDe(sql) };
    })
    .sort((a, b) => a.version - b.version);
}

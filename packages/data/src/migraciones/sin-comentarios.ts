/**
 * El SQL sin sus comentarios. Sirve para demostrar que una migración limpia corre lo mismo que la
 * original: lo que está entre comillas, en un `$$…$$`, en un `comment on` o en un `raise` SÍ es SQL y
 * se conserva letra por letra.
 */
const PIEZAS =
  /'(?:[^']|'')*'|"(?:[^"]|"")*"|(\$[A-Za-z_]*\$)[\s\S]*?\1|--[^\n]*|\/\*[\s\S]*?\*\/|[^'"$/-]+|[\s\S]/g;

export function sinComentarios(sql: string): string {
  return sql
    .replaceAll('\r\n', '\n')
    .replace(PIEZAS, (pieza) => (pieza.startsWith('--') || pieza.startsWith('/*') ? '' : pieza))
    .replace(/[ \t]+$/gm, '')
    .trim();
}

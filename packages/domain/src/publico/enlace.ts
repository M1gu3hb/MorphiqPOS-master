/** Los que no se dan: son de la aplicación o confunden a quien los lee. */
const RESERVADOS: ReadonlySet<string> = new Set([
  'admin', 'administrador', 'api', 'app', 'assets', 'ayuda', 'cuenta', 'demo', 'entrar', 'login', 'morphiq', 'morphiqpos',
  'pago', 'pagos', 'pos', 'reservas', 'soporte', 'tarjeta', 'www',
]);

/** Minúsculas, cifras y guiones sueltos, de 4 a 40. */
export const sirveEnlace = (enlace: string): boolean =>
  /^(?=.{4,40}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(enlace) && !RESERVADOS.has(enlace);

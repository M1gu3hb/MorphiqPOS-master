// La entrada del motor: POST /api/motor/<acción>. Aquí sólo se traduce de Vercel al motor y de regreso; la lista de
// acciones y todo lo que se revisa están en packages/app/src (rutas.ts y http/puerta.ts).
import { hasAccess } from '../../middleware.js';
import { atender } from '../../packages/app/dist/motor.mjs';
import { json } from '../_lib/lab.js';

/**
 * El portero sólo cuida páginas, así que aquí se pide lo mismo: sin el código del sitio no se puede ni probar un PIN.
 * Si faltara la llave que firma esa cookie, no pasa nadie.
 */
const pasaLaPuerta = (req) => hasAccess(req.headers.cookie, process.env.LAB_KEY || process.env.BLOB_READ_WRITE_TOKEN || '');

export default async function handler(req, res) {
  if (!pasaLaPuerta(req)) return json(res, 403, { ok: false, error: { codigo: 'SIN_PERMISO', mensaje: 'Falta el código de acceso del sitio.' } });
  const { accion } = req.query;
  const respuesta = await atender(typeof accion === 'string' ? accion : undefined, {
    metodo: req.method,
    cabeceras: { get: (nombre) => req.headers[nombre] ?? null },
    // En Vercel leer `req.body` lanza si el JSON está mal; en local llega vacío.
    leerCuerpo: async () => {
      if (req.body === undefined) throw new Error('sin cuerpo');
      return req.body;
    },
  });
  for (const [nombre, valor] of Object.entries(respuesta.cabeceras)) res.setHeader(nombre, valor);
  res.statusCode = respuesta.estado;
  res.end(JSON.stringify(respuesta.cuerpo));
}

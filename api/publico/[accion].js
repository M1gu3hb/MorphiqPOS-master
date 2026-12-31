// La entrada de las páginas de los clientes: /api/publico/<acción>?r=<enlace del negocio>. Es otra que la del punto de venta
// (api/motor/): no lee la sesión de nadie del equipo. Aquí sólo se traduce de Vercel al motor y de regreso; lo que se revisa
// está en packages/app/src/publico/puerta.ts.
import { atenderPublica } from '../../packages/app/dist/motor.mjs';
import { json } from '../_lib/lab.js';

/** Las de reservar. Se abren sólo con RESERVAS_ABIERTAS=1 y su dirección (CLIENTES_URL), y sólo éstas. */
const DE_RESERVAR = new Set(['rl-casa', 'rl-dias', 'rl-horas', 'rl-lugares', 'rl-apartar', 'rl-mia', 'rl-mias', 'rl-cambiar', 'rl-cancelar']);
const una = (valor) => (typeof valor === 'string' ? valor : '');
/** La página sólo dice de qué negocio es: con algo de más no es ella. */
const nadaDeMas = (query) => Object.keys(query).every((cual) => cual === 'accion' || cual === 'r');

export default async function handler(req, res) {
  const accion = una(req.query.accion);
  // Cerrada contesta igual que una que no existe.
  if (process.env.RESERVAS_ABIERTAS !== '1' || !DE_RESERVAR.has(accion) || !nadaDeMas(req.query)) return json(res, 404, { ok: false, porque: 'cerrada' });
  const respuesta = await atenderPublica(accion, una(req.query.r), {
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

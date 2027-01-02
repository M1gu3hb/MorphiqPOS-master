import { randomUUID } from 'node:crypto';

import type { FichaDePlatillo, ImagenGuardada, NegocioEnPantalla, PulsoEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, conTransaccion, obtenerDb, repoImagenes } from '@morphiqpos/data';
import { RESERVAS_DE_FABRICA } from '@morphiqpos/domain/reservas';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarPlatillo } from '../carta/platillos.ts';
import { verCartaParaEditar, verFichaDePlatillo } from '../carta/ver.ts';
import type { Entorno } from '../entorno.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { guardarNegocio, verNegocio } from '../negocio/datos.ts';
import { fijarPortal, verPortal } from '../portal/configurar.ts';
import { verCarta } from '../orden/ver-carta.ts';
import { almacenDeMentira, fotoDePrueba, logoDePrueba, portadaDePrueba, unWebp, type AlmacenDeMentira } from '../pruebas/almacen-de-imagenes.ts';
import { entornoDe, navegadorEn } from '../pruebas/navegador.ts';
import { guardarAjustes } from '../pruebas/reservas.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { RUTAS } from '../rutas.ts';
import { barrer } from './barrer.ts';

/** Las imágenes del negocio, por la puerta de verdad: se suben una vez, se guardan en el almacén y las usan los demás aparatos. */

const PINES = { Dueña: '6293', Gerente: '9517', Mesera: '8264' } as const;
type Puesto = keyof typeof PINES;

let s: Servicio;
let almacen: AlmacenDeMentira;
let entorno: Entorno;
const aparatos = new Map<Puesto, ReturnType<typeof navegadorEn>>();

beforeAll(async () => {
  [s, almacen] = await Promise.all([servicioDePrueba(), almacenDeMentira()]);
  const { slug, organizacionId, equipo } = s.negocio;
  entorno = { ...entornoDe(slug), almacenDeImagenes: almacen.senas };
  for (const [nombre, pin] of Object.entries(PINES)) {
    const identidadId = equipo.find((uno) => uno.nombre === nombre)?.identidadId ?? '';
    await asignarPin({ organizacionId, identidadId, pin }, entorno.pimienta);
    const aparato = navegadorEn(crearPuerta(RUTAS, () => entorno), randomUUID());
    expect((await aparato.entrar(pin)).estado).toBe(200);
    aparatos.set(nombre as Puesto, aparato);
  }
}, 60_000);
beforeEach(() => void almacen.falla(0));
afterAll(async () => {
  await almacen.cerrar();
  await cerrarDb();
});

const CABEN = { 'content-length': String(900 * 1024) };
async function pide(quien: Puesto, accion: string, cuerpo: unknown, clave: string = randomUUID(), cabeceras: Readonly<Record<string, string>> = CABEN) {
  const aparato = aparatos.get(quien);
  if (aparato === undefined) throw new Error(quien);
  const { estado, cuerpo: dice } = await aparato.pedir(accion, cuerpo, clave, cabeceras);
  const { datos, error } = dice as { readonly datos?: unknown; readonly error?: { readonly codigo: string; readonly mensaje: string } };
  return { estado, datos, error };
}
async function subir(cuerpo: unknown = fotoDePrueba(), quien: Puesto = 'Dueña', clave?: string): Promise<ImagenGuardada> {
  const { estado, datos, error } = await pide(quien, 'subir-imagen', cuerpo, clave);
  expect([estado, error]).toEqual([200, undefined]);
  return datos as ImagenGuardada;
}
const sql1 = async <T>(consulta: ReturnType<typeof sql<T>>) => (await consulta.execute(obtenerDb())).rows[0];
const fila = (id: string) =>
  sql1(sql<{ organizacion_id: string; uso: string; archivos: string[]; subida_en: Date | null; suelta_desde: Date | null; quitada_en: Date | null }>`select * from imagenes where id = ${id}`);
const cuantasHay = async () => Number((await sql1(sql<{ n: string }>`select count(*) as n from imagenes where organizacion_id = ${s.negocio.organizacionId}`))?.n);
const cambiar = async (cambio: object, platillo = 'Sopa', de = s) => {
  const { version } = await de.como('Gerente').hace(verFichaDePlatillo, { id: de.platillo(platillo) });
  return de.como('Gerente').intenta(guardarPlatillo, { id: de.platillo(platillo), version, cambio });
};
const ponerFoto = (foto: string | null, platillo?: string, de?: Servicio) => cambiar({ foto }, platillo, de);
const LOGO = { forma: 2.56, formaTinta: 2.84, seLee: true, conNombre: false } as const;
/** La portada de cada una de sus dos páginas. */
const enElPortal = async (portada: string, de = s, senas?: OtrasSenas) =>
  de.como('Dueña', senas).intenta(fijarPortal, { version: (await de.como('Dueña').hace(verPortal, {})).version, guardado: { diseno: 'color', cambios: { portada } } });
const enSusReservas = async (portada: string, de = s) => {
  const guardados = await sql1(sql<{ version: number }>`select version from reservas_ajustes where sucursal_id = ${de.negocio.sucursalId}`);
  const ajustes = { ...RESERVAS_DE_FABRICA, cara: { diseno: 'color', cambios: { portada } } };
  return de.como('Dueña').intenta(guardarAjustes, { ajustes, version: guardados?.version ?? 0 });
};
const ponerLogo = (direccion: string) => s.como('Dueña').intenta(guardarNegocio, { logo: { ...LOGO, direccion } });

describe('subir', () => {
  it('queda en el almacén con todos sus tamaños, para siempre, y sin lo que traía escrito', async () => {
    const con = { grande: unWebp(1200, 900, { dice: 'tomada en tal lugar' }) };
    const { id, direccion } = await subir(fotoDePrueba(con), 'Gerente');
    expect(direccion).toMatch(/^https:\/\/prueba\.supabase\.co\/storage\/v1\/object\/public\/imagenes\/[0-9a-f]{32}\/grande\.webp$/);
    const suya = await fila(id);
    expect(suya).toMatchObject({ organizacion_id: s.negocio.organizacionId, uso: 'platillo', quitada_en: null });
    expect(suya?.subida_en).not.toBeNull();
    expect(suya?.archivos.map((archivo) => archivo.split('/')[1])).toEqual(['grande.webp', 'chica.webp', 'dia.webp', 'noche.webp']);
    for (const archivo of suya?.archivos ?? []) {
      expect(almacen.tiene.get(archivo)).toMatchObject({ tipo: 'image/webp', cache: 'public, max-age=31536000, immutable' });
    }
    const grande = almacen.tiene.get(suya?.archivos[0] ?? '')?.bytes.toString('latin1') ?? '';
    expect(grande.startsWith('RIFF')).toBe(true);
    expect(grande).not.toContain('tomada en tal lugar');
  });

  it('cada una queda en otro lado, aunque sea la misma; y en ninguna dirección se lee de quién es', async () => {
    const cuerpo = fotoDePrueba();
    const [una, otra] = [await subir(cuerpo), await subir(cuerpo)];
    expect(una.direccion).not.toBe(otra.direccion);
    const { organizacionId, slug } = s.negocio;
    for (const suyo of [organizacionId, organizacionId.replaceAll('-', ''), slug]) expect(una.direccion).not.toContain(suyo);
  });

  it('repetir el mismo intento no la sube dos veces; con esa clave no se sube otra', async () => {
    const [clave, cuerpo] = [randomUUID(), fotoDePrueba()];
    const primera = await subir(cuerpo, 'Dueña', clave);
    const [hay, puestas] = [await cuantasHay(), almacen.cuantas.PUT];
    expect(await subir(cuerpo, 'Dueña', clave)).toEqual(primera);
    expect([await cuantasHay(), almacen.cuantas.PUT]).toEqual([hay, puestas]);
    expect(await pide('Dueña', 'subir-imagen', fotoDePrueba(), clave)).toMatchObject({ error: { codigo: 'IDEMPOTENCIA_CONFLICTO' } });
  });

  it('si el almacén no contesta se dice, no se puede usar, y el mismo intento la termina en el mismo lugar', async () => {
    const [clave, cuerpo] = [randomUUID(), fotoDePrueba()];
    almacen.falla(1);
    expect(await pide('Dueña', 'subir-imagen', cuerpo, clave)).toMatchObject({
      estado: 500, error: { codigo: 'ERROR_INTERNO', mensaje: 'La imagen no se pudo guardar. Inténtalo otra vez.' },
    });
    const aMedias = await sql1(sql<{ direccion: string }>`select direccion from imagenes where organizacion_id = ${s.negocio.organizacionId} and subida_en is null`);
    expect(await ponerFoto(aMedias?.direccion ?? '')).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    const hay = await cuantasHay();
    const { direccion } = await subir(cuerpo, 'Dueña', clave);
    expect(direccion).toBe(aMedias?.direccion);
    expect(await cuantasHay()).toBe(hay);
    expect(await ponerFoto(direccion)).toMatchObject({ ok: true });
  });

  it('lo que no es una imagen, lo que no cabe y lo que viene incompleto no se guarda', async () => {
    const hay = [await cuantasHay(), almacen.cuantas.PUT];
    const { piezas } = fotoDePrueba();
    const { chica: _, ...sinChica } = piezas;
    const malas: readonly unknown[] = [
      {}, null, { uso: 'platillo' }, { uso: 'otro', piezas }, { uso: 'platillo', piezas: sinChica }, { uso: 'platillo', piezas: { ...piezas, otra: piezas['dia'] } },
      { uso: 'logo', piezas }, { uso: 'platillo', piezas, nombre: 'mi-foto.webp' }, { uso: 'platillo', piezas: { ...piezas, grande: 'esto no es base 64' } },
      fotoDePrueba({ grande: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') }), fotoDePrueba({ grande: Buffer.from('hola') }),
      fotoDePrueba({ grande: unWebp(1201, 900) }), fotoDePrueba({ chica: unWebp(480, 481) }), fotoDePrueba({ dia: unWebp(96, 72, { relleno: 13 * 1024 }) }),
      fotoDePrueba({ grande: unWebp(1200, 900, { relleno: 601 * 1024 }) }),
    ];
    for (const mala of malas) expect(await pide('Dueña', 'subir-imagen', mala)).toMatchObject({ estado: 400, error: { codigo: 'ENTRADA_INVALIDA' } });
    expect([await cuantasHay(), almacen.cuantas.PUT]).toEqual(hay);
    // La más pesada que cabe, sí.
    await subir(fotoDePrueba({ grande: unWebp(1200, 1200, { relleno: 600 * 1024 - 60 }) }));
  });

  it('la foto la sube la gerencia; el logo y la portada, la dirección', async () => {
    expect(await pide('Mesera', 'subir-imagen', fotoDePrueba())).toMatchObject({ estado: 403, error: { codigo: 'SIN_PERMISO' } });
    // Ni se le dice si lo que mandó servía.
    expect(await pide('Mesera', 'subir-imagen', {})).toMatchObject({ estado: 403, error: { codigo: 'SIN_PERMISO' } });
    for (const deLaDireccion of [logoDePrueba(), portadaDePrueba()]) {
      expect(await pide('Gerente', 'subir-imagen', deLaDireccion)).toMatchObject({ estado: 403, error: { codigo: 'SIN_PERMISO' } });
      await subir(deLaDireccion, 'Dueña');
    }
    const sinEntrar = navegadorEn(crearPuerta(RUTAS, () => entorno), randomUUID());
    expect((await sinEntrar.pedir('subir-imagen', fotoDePrueba(), randomUUID())).estado).toBe(401);
  });

  it('sólo esta acción recibe tanto, y hasta un tope', async () => {
    const con = (kb: number) => ({ 'content-length': String(kb * 1024) });
    expect((await pide('Dueña', 'negocio', {}, undefined, con(257))).estado).toBe(413);
    expect((await pide('Dueña', 'subir-imagen', fotoDePrueba(), undefined, con(1_200))).estado).toBe(200);
    expect((await pide('Dueña', 'subir-imagen', fotoDePrueba(), undefined, con(1_201))).estado).toBe(413);
  });

  it('un negocio no llena el almacén', async () => {
    const { organizacionId } = s.negocio;
    await sql`insert into imagenes (organizacion_id, uso, direccion, archivos, bytes, creada_en)
      select ${organizacionId}, 'platillo', 'https://relleno.mx/' || gen_random_uuid(), array['x'], 1, now()
        from generate_series(1, 600 - (select count(*) from imagenes where organizacion_id = ${organizacionId}))`.execute(obtenerDb());
    const ya = almacen.cuantas.PUT;
    expect(await pide('Dueña', 'subir-imagen', fotoDePrueba())).toMatchObject({ estado: 422, error: { codigo: 'REGLA_DE_NEGOCIO' } });
    expect(almacen.cuantas.PUT).toBe(ya);
    await sql`delete from imagenes where direccion like 'https://relleno.mx/%'`.execute(obtenerDb());
    await subir();
  });

  it('y cuando se llena, las que nadie usó en una semana hacen lugar', async () => {
    const { organizacionId } = s.negocio;
    await sql`insert into imagenes (organizacion_id, uso, direccion, archivos, bytes, creada_en, subida_en, suelta_desde)
      select ${organizacionId}, 'platillo', 'https://relleno.mx/' || gen_random_uuid(), array['x'], 1, now(), now(), now() - interval '8 days'
        from generate_series(1, 600 - (select count(*) from imagenes where organizacion_id = ${organizacionId}))`.execute(obtenerDb());
    await subir();
    await sql`delete from imagenes where direccion like 'https://relleno.mx/%'`.execute(obtenerDb());
  });

  it('si se quitó mientras llegaba, no se dice que quedó', async () => {
    const { id } = await subir();
    await sql`update imagenes set quitada_en = now() where id = ${id}`.execute(obtenerDb());
    expect(await repoImagenes.yaLlego(obtenerDb(), s.negocio.organizacionId, id, new Date())).toBe(false);
  });

  it('en la auditoría queda quién subió cuál, no la imagen', async () => {
    const cuerpo = fotoDePrueba();
    const { id } = await subir(cuerpo, 'Gerente');
    const rastro = await sql1(sql<{ payload: unknown }>`select payload from auditoria where accion = 'imagenes.apartar' and entidad_id = ${id}`);
    const escrito = JSON.stringify(rastro?.payload);
    expect(rastro?.payload).toMatchObject({ resultado: 'ok' });
    expect(escrito).not.toContain(cuerpo.piezas['grande']?.slice(0, 40));
    expect(escrito.length).toBeLessThan(2_000);
  });
});

describe('usarla', () => {
  it('la foto se pone en su platillo: sale al tomar la orden y en la carta, y se quita', async () => {
    const { direccion } = await subir();
    const carta = async () => JSON.stringify(await s.como('Mesera').hace(verCarta, {}));
    const puesta = await ponerFoto(direccion);
    expect(puesta).toMatchObject({ ok: true, datos: { foto: direccion } });
    expect(await carta()).toContain(direccion);
    expect(JSON.stringify(await s.como('Dueña').hace(verCartaParaEditar, {}))).toContain(direccion);
    // Cambiarle otra cosa no se la quita.
    const { datos } = (await cambiar({ descripcion: 'Del día' })) as { readonly datos: FichaDePlatillo };
    expect(datos.foto).toBe(direccion);
    expect(await ponerFoto(null)).toMatchObject({ ok: true, datos: { foto: null } });
    expect(await carta()).not.toContain(direccion);
  });

  it('el logo se pone en el negocio y lo ven todos los puestos, con otra versión; quitarlo lo quita', async () => {
    const { direccion } = await subir(logoDePrueba());
    const antes = await s.como('Mesera').hace(verNegocio, {});
    expect(antes.logo).toBeNull();
    expect(await ponerLogo(direccion)).toMatchObject({ ok: true, datos: { logo: { ...LOGO, direccion } } });
    const ahora = await s.como('Mesera').hace(verNegocio, {});
    expect(ahora.logo).toEqual({ ...LOGO, direccion });
    expect(ahora.version).not.toBe(antes.version);
    // Cambiar otra cosa no lo toca.
    expect(await s.como('Dueña').hace(guardarNegocio, { nombre: 'La Casa' })).toMatchObject({ logo: { direccion } });
    expect(await s.como('Dueña').hace(guardarNegocio, { logo: null })).toMatchObject({ logo: null });
  });

  it('sólo una suya, para eso: ni de otro negocio, ni de otro uso, ni de otro lado', async () => {
    const otro = await servicioDePrueba();
    const [foto, logo] = [await subir(), await subir(logoDePrueba())];
    const no = { error: { codigo: 'CONFLICTO_ESTADO' } };
    expect(await ponerFoto(foto.direccion, 'Sopa', otro)).toMatchObject(no);
    expect(await otro.como('Dueña').intenta(guardarNegocio, { logo: { ...LOGO, direccion: logo.direccion } })).toMatchObject(no);
    expect(await ponerFoto(logo.direccion)).toMatchObject(no);
    expect(await ponerLogo(foto.direccion)).toMatchObject(no);
    expect(await ponerFoto('https://otro.sitio.mx/foto.webp')).toMatchObject(no);
    for (const mala of ['', 'x'.repeat(501)]) expect(await ponerFoto(mala)).not.toMatchObject({ ok: true });
    for (const mal of [{ direccion: 'foto.webp' }, { forma: 0 }, { forma: 41 }, { otra: 1 }]) {
      expect(await s.como('Dueña').intenta(guardarNegocio, { logo: { ...LOGO, direccion: logo.direccion, ...mal } })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
  });

  it.each([['el portal', enElPortal], ['sus reservas', enSusReservas]] as const)('la portada de %s, igual; las del sitio no se suben', async (_, poner) => {
    const otro = await servicioDePrueba();
    const [portada, logo] = [await subir(portadaDePrueba()), await subir(logoDePrueba())];
    const no = { error: { codigo: 'CONFLICTO_ESTADO' } };
    for (const ajena of ['https://otro.sitio.mx/foto.webp', logo.direccion]) expect(await poner(ajena)).toMatchObject(no);
    expect(await poner(portada.direccion, otro)).toMatchObject(no);
    for (const suya of ['/morphiqpos/assets/portada.webp', portada.direccion, portada.direccion]) expect(await poner(suya)).toMatchObject({ ok: true });
    await sql`update imagenes set quitada_en = now() where id = ${portada.id}`.execute(obtenerDb());
    // La que ya está puesta se queda; si la quitó, ya no vuelve.
    expect(await poner(portada.direccion)).toMatchObject({ ok: true });
    await poner('/morphiqpos/assets/portada.webp');
    expect(await poner(portada.direccion)).toMatchObject(no);
  });

  it('la que ya tenía de antes, venga de donde venga, se puede quedar', async () => {
    const deAntes = 'https://fotos.de.antes/sopa.jpg';
    await sql`update productos set imagen_url = ${deAntes} where id = ${s.platillo('Tacos')}`.execute(obtenerDb());
    expect(await ponerFoto(deAntes, 'Tacos')).toMatchObject({ ok: true, datos: { foto: deAntes } });
    await ponerFoto(null, 'Tacos');
    expect(await ponerFoto(deAntes, 'Tacos')).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
  });
});

describe('las que ya nadie usa', () => {
  const DIA = 86_400_000;
  const barre = (ahora = new Date()) => barrer(almacen.senas, s.negocio.organizacionId, randomUUID(), ahora);
  const enUnosDias = (dias: number) => new Date(Date.now() + dias * DIA);
  const estan = async (id: string, archivos: readonly string[]) => [await fila(id) !== undefined, archivos.every((uno) => almacen.tiene.has(uno))];

  it('se quitan una semana después de soltarse, con sus archivos; la que se usa se queda', async () => {
    const [vieja, nueva] = [await subir(), await subir()];
    const suyos = [(await fila(vieja.id))?.archivos ?? [], (await fila(nueva.id))?.archivos ?? []] as const;
    await ponerFoto(vieja.direccion);
    await barre();
    expect((await fila(vieja.id))?.suelta_desde).toBeNull();
    await ponerFoto(nueva.direccion);
    await barre();
    expect((await fila(vieja.id))?.suelta_desde).not.toBeNull();
    await barre(enUnosDias(6));
    expect(await estan(vieja.id, suyos[0])).toEqual([true, true]);
    await barre(enUnosDias(8));
    expect(await estan(vieja.id, suyos[0])).toEqual([false, false]);
    expect(suyos[0].some((uno) => almacen.tiene.has(uno))).toBe(false);
    expect(await estan(nueva.id, suyos[1])).toEqual([true, true]);
  });

  it('volver a ponerla la salva, y la cuenta de los días empieza de nuevo', async () => {
    const { id, direccion } = await subir();
    await barre();
    expect((await fila(id))?.suelta_desde).not.toBeNull();
    await ponerFoto(direccion);
    await barre(enUnosDias(9));
    expect(await fila(id)).toMatchObject({ suelta_desde: null, quitada_en: null });
    await ponerFoto(null);
    await barre(enUnosDias(10));
    await barre(enUnosDias(16));
    expect(await fila(id)).toMatchObject({ quitada_en: null });
  });

  it('la que alguien pone cuando ya se iba a quitar se queda', async () => {
    const { id, direccion } = await subir();
    await ponerFoto(direccion);
    // Así la encuentra el segundo paso si la pusieron después del primero.
    await sql`update imagenes set suelta_desde = now() - interval '30 days' where id = ${id}`.execute(obtenerDb());
    await conTransaccion((tx) => repoImagenes.retirarLasSueltas(tx, s.negocio.organizacionId, new Date(), new Date()));
    expect(await fila(id)).toMatchObject({ quitada_en: null });
  });

  it('la portada que se está poniendo no se quita', async () => {
    const { id, direccion } = await subir(portadaDePrueba());
    await sql`update imagenes set suelta_desde = now() - interval '30 days' where id = ${id}`.execute(obtenerDb());
    const mientras = () => conTransaccion((tx) => repoImagenes.retirarLasSueltas(tx, s.negocio.organizacionId, new Date(), new Date()));
    expect(await enElPortal(direccion, s, { antesDeGuardar: mientras })).toMatchObject({ ok: true });
    expect(await fila(id)).toMatchObject({ quitada_en: null });
  });

  it('la que usa otro negocio, el logo puesto y la portada de sus páginas no se tocan', async () => {
    const otro = await servicioDePrueba();
    const [foto, logo, portada, enReservas] = [await subir(), await subir(logoDePrueba()), await subir(portadaDePrueba()), await subir(portadaDePrueba())];
    await sql`update productos set imagen_url = ${foto.direccion} where id = ${otro.platillo('Sopa')}`.execute(obtenerDb());
    await ponerLogo(logo.direccion);
    expect([await enElPortal(portada.direccion), await enSusReservas(enReservas.direccion)]).toMatchObject([{ ok: true }, { ok: true }]);
    await barre();
    await barre(enUnosDias(30));
    for (const { id } of [foto, logo, portada, enReservas]) expect(await fila(id)).toMatchObject({ suelta_desde: null, quitada_en: null });
  });

  it('si el almacén no la borra, ya no se puede usar y se vuelve a intentar; subir otra no se entera', async () => {
    const { id, direccion } = await subir();
    await barre();
    almacen.falla(1, 'DELETE');
    await barre(enUnosDias(8));
    expect((await fila(id))?.quitada_en).not.toBeNull();
    expect(await ponerFoto(direccion)).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    await subir();
    expect(await fila(id)).toBeUndefined();
  });

  it('cada negocio barre sólo lo suyo', async () => {
    const { id } = await subir();
    await sql`update imagenes set suelta_desde = now() - interval '30 days' where id = ${id}`.execute(obtenerDb());
    await barrer(almacen.senas, (await servicioDePrueba()).negocio.organizacionId, randomUUID());
    expect(await fila(id)).toMatchObject({ quitada_en: null });
  });
});

describe('apagado', () => {
  const negocio = async () => (await pide('Mesera', 'negocio', {}, undefined, {})).datos as NegocioEnPantalla;
  // Así lo preguntan los aparatos que ya están abiertos.
  const enElPulso = async () => {
    const { van } = (await pide('Mesera', 'pulso', { pide: [{ accion: 'negocio', cuerpo: {} }] }, undefined, {})).datos as PulsoEnPantalla;
    return van[0] && 'datos' in van[0] ? van[0].datos : van[0];
  };
  it('sin configurar no se sube nada y se dice; el negocio trabaja igual', async () => {
    expect((await negocio()).imagenes).toBe(true);
    expect(await enElPulso()).toMatchObject({ imagenes: true });
    const conAlmacen = entorno;
    entorno = { ...entorno, almacenDeImagenes: null };
    try {
      const ya = almacen.cuantas.PUT;
      expect(await pide('Dueña', 'subir-imagen', fotoDePrueba())).toMatchObject({ estado: 403, error: { codigo: 'PAQUETE_NO_INCLUYE' } });
      expect(almacen.cuantas.PUT).toBe(ya);
      expect(await negocio()).toMatchObject({ imagenes: false });
      expect(await enElPulso()).toMatchObject({ imagenes: false });
      expect(await pide('Dueña', 'guardar-negocio', { nombre: 'Otra Casa' }, undefined, {})).toMatchObject({ estado: 200, datos: { nombre: 'Otra Casa', imagenes: false } });
    } finally {
      entorno = conAlmacen;
    }
  });
});

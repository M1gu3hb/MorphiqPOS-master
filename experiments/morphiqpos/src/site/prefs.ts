import { useSyncExternalStore } from 'react'

import { ESTILOS_FONDO, REVELACIONES, type EstiloFondo, type Revelacion } from '~/fondo/malla'
import { aManoDeAntes, limpiarAMano } from '~/sonido/a-mano'
import { FAMILIA_DE_FABRICA, FAMILIA_IDS, TECLADO_DE_FABRICA, TECLADOS, type Familia, type SonidosAMano, type Teclado } from '~/sonido/mapa'
import type { Movimiento, PaletaId, Tema } from '~/tokens'

// Lo que el visitante elige en MorphiqPOS y se recuerda: tema, intensidad de movimiento, paleta fija (o la de
// cada pantalla), cómo se pinta el fondo y con qué transición se cambia de pantalla.
// El tema y el movimiento ya están puestos en <html> antes de pintar (assets/head.js).

export type ModoFondo = 'auto' | 'webgl' | 'css'
export type Transicion = 'gradiente' | 'liquida'
/** La barra flotante: vidrio del kit que mira la página en cada cuadro, vidrio que la mira al moverse, o cristal lechoso de CSS. */
export type VidrioBarra = 'vivo' | 'quieto' | 'cristal'

/** Dónde se aplica un detalle: en ninguna tarjeta, solo en las destacadas o en todas. */
export type Alcance = 'no' | 'destacadas' | 'todas'
/** Las técnicas del borde de gradiente (partes/materiales.css). */
export type TecnicaBorde = 'mascara' | 'esquina' | 'bisel' | 'lados' | 'esquinas' | 'fundido' | 'biselFino' | 'metal' | 'opuestas'
export const TECNICAS_BORDE: readonly TecnicaBorde[] = ['mascara', 'esquina', 'bisel', 'lados', 'esquinas', 'fundido', 'biselFino', 'metal', 'opuestas']
/** Hacia dónde se difumina el relleno de gradiente: de arriba hacia abajo, de lado a lado, de esquina a esquina o sólo en dos esquinas. */
export type DireccionRelleno = 'vertical' | 'horizontal' | 'diagonal' | 'esquinas'
export const DIRECCIONES_RELLENO: readonly DireccionRelleno[] = ['vertical', 'horizontal', 'diagonal', 'esquinas']
export type { EstiloFondo, Revelacion }
export { REVELACIONES }
export type EstiloCifras = 'delgada' | 'cursiva' | 'contorno' | 'apilada' | 'tambor' | 'segmentos' | 'matriz' | 'matrizFina'
export const ESTILOS_CIFRAS: readonly EstiloCifras[] = ['delgada', 'cursiva', 'contorno', 'apilada', 'tambor', 'segmentos', 'matriz', 'matrizFina']
/** Cómo pasa una cifra de un valor a otro: cada estilo a su manera (la rueda, el tambor, los puntos), contando, fundiéndose o de golpe. */
export type CambioCifras = 'rueda' | 'cuenta' | 'fundido' | 'sin'
export const CAMBIOS_CIFRAS: readonly CambioCifras[] = ['rueda', 'cuenta', 'fundido', 'sin']
/** Cómo se dibujan los estados y las comparaciones (ui/estado.tsx): ninguno lleva ficha ni punto. */
export type EstiloEstados = 'tipo' | 'grabado' | 'luz' | 'canto' | 'instrumento'
export const ESTILOS_ESTADOS: readonly EstiloEstados[] = ['tipo', 'grabado', 'luz', 'canto', 'instrumento']
/** Cómo llegan los avisos (ui/aviso.tsx): desde la barra flotante, como gota, o con el Toaster del kit. */
export type EstiloAvisos = 'barra' | 'llegar'
export const ESTILOS_AVISOS: readonly EstiloAvisos[] = ['barra', 'llegar']
/** Qué tan rápido abren los menús del kit: «rápido» (250 ms al abrir, 200 al cerrar) o el tiempo con que se hizo el kit. */
export type TempoMenus = 'rapido' | 'kit'
export const TEMPOS_MENUS: readonly TempoMenus[] = ['rapido', 'kit']
/** Cómo se elige la forma de pago: en una lista que estira el cuello desde su botón, o en botones a la vista. */
export type FormaPago = 'lista' | 'botones'
export const FORMAS_PAGO: readonly FormaPago[] = ['lista', 'botones']
/** Dónde va la estación en Cocina: en botones a la vista, o dentro del menú de filtros. */
export type FiltroCocina = 'botones' | 'menu'
export const FILTROS_COCINA: readonly FiltroCocina[] = ['botones', 'menu']
/** Dónde va la navegación: abajo (cápsula flotante), a un lado (barra lateral) o según el aparato. */
export type Navegacion = 'auto' | 'abajo' | 'lateral'
export const NAVEGACIONES: readonly Navegacion[] = ['auto', 'abajo', 'lateral']
/** La barra lateral: con nombres, plegada a íconos, o según el ancho. Recuerda lo último que se eligió con su botón. */
export type Lateral = 'auto' | 'nombres' | 'iconos'
export const LATERALES: readonly Lateral[] = ['auto', 'nombres', 'iconos']
/** El engrane de la cabecera: «menu» abre los ajustes rápidos (menú líquido) y lleva la pantalla completa; «botones», el panel directo, con la pantalla completa aparte. */
export type Cabecera = 'menu' | 'botones'
export const CABECERAS: readonly Cabecera[] = ['menu', 'botones']

/** La leyenda de estados en Mesas: menú líquido que sale de su botón, o pliegue al pie del plano que se desliza. */
export type LeyendaMesas = 'menu' | 'plegable'
export const LEYENDAS_MESAS: readonly LeyendaMesas[] = ['menu', 'plegable']
/** Las pestañas que van sobre el fondo, de día: con el carril claro, o teñidas de lo que tienen detrás. */
export type Pestanas = 'claras' | 'color'
export const PESTANAS: readonly Pestanas[] = ['claras', 'color']
/** Cómo suena este aparato: nada, el mismo sonido 9 dB más bajo, o como viene. */
export type PerfilSonido = 'apagado' | 'suave' | 'normal'
export const PERFILES_SONIDO: readonly PerfilSonido[] = ['apagado', 'suave', 'normal']
export type { Teclado }
/** Cuánto responde el fondo: un poco, lo de diseño o más. */
export type RespuestaFondo = 'sutil' | 'normal' | 'expresiva'
export const RESPUESTAS_FONDO: readonly RespuestaFondo[] = ['sutil', 'normal', 'expresiva']
/** Cuándo vibra el aparato con lo que pasa (sonido/tacto.ts): nunca, sólo si el sonido está prendido, o siempre. */
export type Vibracion = 'apagada' | 'conSonido' | 'siempre'
export const VIBRACIONES: readonly Vibracion[] = ['apagada', 'conSonido', 'siempre']
/** Cuándo se pide que la pantalla no se apague (site/despierta.ts): nunca, en Cocina o todo el turno. */
export type PantallaEncendida = 'no' | 'cocina' | 'turno'
export const PANTALLAS_ENCENDIDAS: readonly PantallaEncendida[] = ['no', 'cocina', 'turno']
/** Lo que contesta el otro lado en este POS de ejemplo (site/idavuelta.ts): la cocina al mandarle una comanda… */
export type SimCocina = 'recibe' | 'sinRespuesta' | 'respuestaPerdida'
export const SIM_COCINA: readonly SimCocina[] = ['recibe', 'sinRespuesta', 'respuestaPerdida']
/** …a qué paso cocina la cocina simulada (segundos para verlo completo, o minutos como en un servicio)… */
export type RitmoCocina = 'demo' | 'real'
export const RITMOS_COCINA: readonly RitmoCocina[] = ['demo', 'real']
/** …y la terminal de tarjeta al mandarle un cobro. */
/** Cómo está la caja al abrir la página: con el turno de ejemplo, cerrada, abierta desde ayer, o todas en otros aparatos. */
export type CajaAlEmpezar = 'abierta' | 'cerrada' | 'ayer' | 'ocupadas'
export const CAJAS_AL_EMPEZAR: readonly CajaAlEmpezar[] = ['abierta', 'cerrada', 'ayer', 'ocupadas']
/** Cómo se parte una cuenta por omisión: en partes iguales o cada quien lo suyo. */
export type ModoDividir = 'iguales' | 'platillos'
export const MODOS_DIVIDIR: readonly ModoDividir[] = ['iguales', 'platillos']
export type SimTerminal = 'aprueba' | 'rechaza' | 'sinRespuesta' | 'tarde'
export const SIM_TERMINAL: readonly SimTerminal[] = ['aprueba', 'rechaza', 'sinRespuesta', 'tarde']

export const ANIMACIONES = ['gota', 'estirar', 'cobro', 'construccion', 'graficas', 'morph', 'indicador'] as const
export type Animacion = (typeof ANIMACIONES)[number]

/** Personalización del aspecto: configuración de producto (luego vive en «Personalización» del POS). */
export type Personal = {
  /** 0–0.85, paso 0.01: cuánto deja ver el cristal de las tarjetas. */
  transparencia: number
  /** Desenfoque real (backdrop-filter) detrás de las tarjetas. */
  desenfoque: boolean
  /** px 4–40: radio del desenfoque real. */
  desenfoqueRadio: number
  /** Bordes de gradiente. */
  bordes: Alcance
  bordeTecnica: TecnicaBorde
  /** 0–1: intensidad del borde. */
  bordeFuerza: number
  /** px 1–4: grosor del borde. */
  bordeGrosor: number
  /** Una luz que recorre el borde muy despacio (sólo en las destacadas; Auto la apaga primero). */
  bordeLuz: boolean
  /** Tarjeta con relleno de gradiente que se difumina hacia el cristal. */
  relleno: Alcance
  rellenoDireccion: DireccionRelleno
  /** 0–1: cuánto color lleva el relleno y hasta dónde llega antes de volverse cristal. */
  rellenoFuerza: number
  /** Brillo especular en el filo superior. */
  brillo: boolean
  /** Con la transparencia alta, la tarjeta se lee como pieza de vidrio: canto que refracta, brillo fino y esmerilado. */
  vidrioso: boolean
  /** Fichas de vidrio líquido del kit (WebGL). */
  fichasLiquidas: boolean
  /** La comanda de «Tomar orden» es un cuerpo de vidrio líquido del kit, y la gota de cada platillo se funde en ella. */
  comandaLiquida: boolean
  /** Los menús, listas y hojas salen del propio botón como vidrio líquido del kit; apagado, un cristal sencillo. */
  menusLiquidos: boolean
  /** Un tinte más sobre el vidrio de los menús, ya abiertos, para que la página de atrás no se lea entre las filas. */
  veloMenus: boolean
  tempoMenus: TempoMenus
  formaPago: FormaPago
  filtroCocina: FiltroCocina
  cabecera: Cabecera
  leyendaMesas: LeyendaMesas
  pestanas: Pestanas
  /** Gradiente por categoría de la carta. */
  colorCategoria: boolean
  /** 0–1: cuánto se nota el fondo. */
  fondoIntensidad: number
  /** 0.4–1.6: saturación del fondo. */
  fondoSaturacion: number
  fondoEstilo: EstiloFondo
  /** 0–1: cuánto fluye el fondo (velocidad y amplitud juntas). En «calma» se queda quieto. */
  fondoMovimiento: number
  /** El fondo responde a lo que pasa (fondo/reaccion.ts): una luz desde donde pasó, un color que llega y se va. */
  fondoReacciona: boolean
  /** Cuánto: sutil, normal o expresiva. */
  fondoRespuesta: RespuestaFondo
  /** Los susurros: la luz chiquita de lo que pasa a cada rato (agregar, tachar, una mesa servida). */
  fondoSusurros: boolean
  /** Los estados que duran minutos (una mesa que llama, una comanda atrasada) inclinan el color del fondo. */
  fondoLentos: boolean
  animaciones: Record<Animacion, boolean>
  cifras: EstiloCifras
  /** 150–450: el peso de las cifras grandes (Geist es variable). */
  cifraPeso: number
  /** 0.3–0.7 em: el tamaño de los centavos respecto al número. */
  cifraDecimales: number
  /** 0.3–0.7 em: el del signo de pesos y la unidad (%, min). */
  cifraMoneda: number
  cifraCambio: CambioCifras
  estados: EstiloEstados
  avisos: EstiloAvisos
  /** La forma de la navegación (site/nav.ts) y, de lado, si va con nombres o plegada a íconos. */
  navegacion: Navegacion
  lateral: Lateral
  /** Cómo se abre el gradiente al entrar con el PIN: desde el teclado (iris), subiendo (domo) o en diagonal (cortina). */
  revelacion: Revelacion
  /** El sonido (sonido/gestor.ts): la familia, el perfil, el volumen 0–100, el teclado de cifras (Sound Lab) y lo cambiado. */
  familia: Familia
  sonido: PerfilSonido
  volumen: number
  teclado: Teclado
  /** Lo elegido a mano: momento → cualquier sonido de la biblioteca. */
  aMano: SonidosAMano
  /** Este aparato (panel → «Este aparato»): vibrar, no dejar que la pantalla se apague y avisar con la app cerrada. */
  vibracion: Vibracion
  pantallaEncendida: PantallaEncendida
  avisosFuera: boolean
  /** La ida y vuelta de ejemplo (site/idavuelta.ts): qué contestan la cocina y la terminal, y a qué paso se cocina. */
  simCocina: SimCocina
  ritmoCocina: RitmoCocina
  simTerminal: SimTerminal
  /** Hace como que este aparato se quedó sin red: lo que se manda espera en cola. */
  sinConexion: boolean
  /** Con Cocina abierta, otros meseros mandan comandas de ejemplo. */
  llegadas: boolean
  /** El modo automático: cocina y el resto del salón se mueven solos. Apagado, sólo pasa lo que se hace a mano. */
  modoAutomatico: boolean
  /** La caja y la gerencia: cómo arranca la caja, hasta qué descuento (%) no hace falta el PIN de gerencia y cómo se divide. */
  cajaAlEmpezar: CajaAlEmpezar
  topeDescuento: number
  dividir: ModoDividir
  /** La guía breve de cada pantalla la primera vez que se entra. */
  guias: boolean
}

/** Completa: con el 3D vivo y el vidrio que corre en la tarjeta de video. Ligera: las mismas pantallas, sin eso. */
export type Version = 'completa' | 'ligera'

export type Prefs = {
  version: Version
  tema: Tema
  movimiento: Movimiento
  /** `null`: cada pantalla usa su paleta. */
  paleta: PaletaId | null
  fondo: ModoFondo
  transicion: Transicion
  barra: VidrioBarra
} & Personal

/** Cuánto se renuncia a lo vistoso en el modo Auto: 0 nada; 1 sin fichas ni comanda líquidas ni luz que viaja en los bordes; 2 además sin desenfoque real ni menús líquidos; 3 además barra en cristal CSS; 4 además fondo CSS. */
export type Ahorro = 0 | 1 | 2 | 3 | 4

const TODAS_ANIMACIONES = Object.fromEntries(ANIMACIONES.map((a) => [a, true])) as Record<Animacion, boolean>

export const PERSONAL_DEF: Readonly<Personal> = Object.freeze({
  transparencia: 0.4,
  desenfoque: false,
  desenfoqueRadio: 18,
  bordes: 'destacadas',
  bordeTecnica: 'esquina',
  bordeFuerza: 0.6,
  bordeGrosor: 1.5,
  bordeLuz: true,
  relleno: 'no',
  rellenoDireccion: 'diagonal',
  rellenoFuerza: 0.6,
  brillo: true,
  vidrioso: true,
  fichasLiquidas: false,
  comandaLiquida: true,
  menusLiquidos: true,
  veloMenus: true,
  tempoMenus: 'rapido',
  formaPago: 'lista',
  filtroCocina: 'botones',
  cabecera: 'menu',
  leyendaMesas: 'menu',
  pestanas: 'claras',
  colorCategoria: true,
  fondoIntensidad: 1,
  fondoSaturacion: 1,
  fondoEstilo: 'fluida',
  fondoMovimiento: 0.5,
  fondoReacciona: true,
  fondoRespuesta: 'normal',
  fondoSusurros: true,
  fondoLentos: true,
  animaciones: Object.freeze({ ...TODAS_ANIMACIONES }),
  cifras: 'delgada',
  cifraPeso: 250,
  cifraDecimales: 0.42,
  cifraMoneda: 0.42,
  cifraCambio: 'rueda',
  estados: 'tipo',
  avisos: 'barra',
  navegacion: 'auto',
  lateral: 'auto',
  revelacion: 'iris',
  familia: FAMILIA_DE_FABRICA,
  sonido: 'suave',
  volumen: 70,
  teclado: TECLADO_DE_FABRICA,
  aMano: Object.freeze({}),
  vibracion: 'conSonido',
  pantallaEncendida: 'cocina',
  avisosFuera: false,
  simCocina: 'recibe',
  ritmoCocina: 'demo',
  simTerminal: 'aprueba',
  sinConexion: false,
  llegadas: true,
  modoAutomatico: true,
  cajaAlEmpezar: 'abierta',
  topeDescuento: 10,
  dividir: 'iguales',
  guias: true,
} as Personal)

type Rango = { min: number; max: number; paso: number }
/** Límites de cada valor numérico: el panel construye sus deslizadores con esto. */
export const RANGOS = {
  transparencia: { min: 0, max: 0.85, paso: 0.01 },
  desenfoqueRadio: { min: 4, max: 40, paso: 1 },
  bordeFuerza: { min: 0, max: 1, paso: 0.05 },
  bordeGrosor: { min: 1, max: 4, paso: 0.5 },
  rellenoFuerza: { min: 0.1, max: 1, paso: 0.05 },
  fondoMovimiento: { min: 0, max: 1, paso: 0.05 },
  fondoIntensidad: { min: 0, max: 1, paso: 0.05 },
  fondoSaturacion: { min: 0.4, max: 1.6, paso: 0.05 },
  cifraPeso: { min: 150, max: 450, paso: 10 },
  cifraDecimales: { min: 0.3, max: 0.7, paso: 0.02 },
  cifraMoneda: { min: 0.3, max: 0.7, paso: 0.02 },
  volumen: { min: 0, max: 100, paso: 5 },
  topeDescuento: { min: 0, max: 50, paso: 5 },
} as const satisfies Record<string, Rango>

const ALCANCES: readonly Alcance[] = ['no', 'destacadas', 'todas']
const PALETAS_VALIDAS: readonly string[] = ['lima', 'electrico', 'cielo', 'brasa', 'uva', 'humo']

/** Acota y redondea al paso (sin ruido de decimales). `undefined` si no es un número. */
function numero(v: unknown, r: Rango): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined
  const c = Math.min(r.max, Math.max(r.min, v))
  const n = Number((Math.round((c - r.min) / r.paso) * r.paso + r.min).toFixed(4))
  return Math.min(r.max, Math.max(r.min, n))
}
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined)
const uno = <T extends string>(v: unknown, lista: readonly T[]) => (typeof v === 'string' && (lista as readonly string[]).includes(v) ? (v as T) : undefined)

/** Valida un campo personal: el valor ya limpio, o `undefined` si no vale. */
function validar(k: keyof Personal, v: unknown): unknown {
  switch (k) {
    case 'transparencia':
    case 'desenfoqueRadio':
    case 'bordeFuerza':
    case 'bordeGrosor':
    case 'fondoIntensidad':
    case 'fondoSaturacion':
    case 'rellenoFuerza':
    case 'fondoMovimiento':
    case 'cifraPeso':
    case 'cifraDecimales':
    case 'cifraMoneda':
    case 'volumen':
    case 'topeDescuento':
      return numero(v, RANGOS[k])
    case 'desenfoque':
    case 'brillo':
    case 'fichasLiquidas':
    case 'comandaLiquida':
    case 'menusLiquidos':
    case 'veloMenus':
    case 'colorCategoria':
    case 'bordeLuz':
    case 'vidrioso':
    case 'fondoReacciona':
    case 'fondoSusurros':
    case 'fondoLentos':
    case 'avisosFuera':
    case 'sinConexion':
    case 'llegadas':
    case 'modoAutomatico':
    case 'guias':
      return bool(v)
    case 'cajaAlEmpezar':
      return uno(v, CAJAS_AL_EMPEZAR)
    case 'dividir':
      return uno(v, MODOS_DIVIDIR)
    case 'vibracion':
      return uno(v, VIBRACIONES)
    case 'simCocina':
      return uno(v, SIM_COCINA)
    case 'ritmoCocina':
      return uno(v, RITMOS_COCINA)
    case 'simTerminal':
      return uno(v, SIM_TERMINAL)
    case 'pantallaEncendida':
      return uno(v, PANTALLAS_ENCENDIDAS)
    case 'fondoRespuesta':
      return uno(v, RESPUESTAS_FONDO)
    case 'bordes':
    case 'relleno':
      return uno(v, ALCANCES)
    case 'bordeTecnica':
      return uno(v, TECNICAS_BORDE)
    case 'rellenoDireccion':
      return uno(v, DIRECCIONES_RELLENO)
    case 'fondoEstilo':
      return uno(v, ESTILOS_FONDO)
    case 'cifras':
      return uno(v, ESTILOS_CIFRAS)
    case 'cifraCambio':
      return uno(v, CAMBIOS_CIFRAS)
    case 'estados':
      return uno(v, ESTILOS_ESTADOS)
    case 'avisos':
      return uno(v, ESTILOS_AVISOS)
    case 'navegacion':
      return uno(v, NAVEGACIONES)
    case 'lateral':
      return uno(v, LATERALES)
    case 'revelacion':
      return uno(v, REVELACIONES)
    case 'tempoMenus':
      return uno(v, TEMPOS_MENUS)
    case 'formaPago':
      return uno(v, FORMAS_PAGO)
    case 'filtroCocina':
      return uno(v, FILTROS_COCINA)
    case 'cabecera':
      return uno(v, CABECERAS)
    case 'leyendaMesas':
      return uno(v, LEYENDAS_MESAS)
    case 'pestanas':
      return uno(v, PESTANAS)
    case 'familia':
      return uno(v, FAMILIA_IDS)
    case 'sonido':
      return uno(v, PERFILES_SONIDO)
    case 'teclado':
      return uno(v, TECLADOS)
    case 'aMano':
      return limpiarAMano(v)
    case 'animaciones': {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined
      const o = v as Record<string, unknown>
      const r = { ...TODAS_ANIMACIONES }
      for (const a of ANIMACIONES) if (typeof o[a] === 'boolean') r[a] = o[a] as boolean
      return r
    }
  }
}

const CLAVE_PERSONAL = 'morphiqpos-personal'

const CLAVE = {
  version: 'morphiqpos-version',
  tema: 'morphiqpos-tema',
  movimiento: 'morphiqpos-movimiento',
  paleta: 'morphiqpos-paleta',
  fondo: 'morphiqpos-fondo',
  transicion: 'morphiqpos-transicion',
  barra: 'morphiqpos-barra',
} as const

const guardado = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const guardar = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {}
}

const raiz = () => document.documentElement
const reducido = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

// ─── Las dos capas: el negocio y este aparato (P14) ─────────────────────────
// Lo que se ve sale de lo primero que haya: lo que se eligió en este aparato, lo que eligió el negocio, lo de fábrica. Aquí se
// guarda sólo lo distinto: así, lo que el negocio cambie llega a todos los que no van aparte.

/** Lo que el negocio elige para todos sus aparatos. Lo demás (sonido, guías, versión…) es de cada uno. */
export const DEL_NEGOCIO = ['tema', 'paleta', 'movimiento', 'transparencia', 'fondoEstilo', 'fondoIntensidad', 'cifras', 'colorCategoria'] as const
export type ClaveDelNegocio = (typeof DEL_NEGOCIO)[number]
export type DelNegocio = Partial<Pick<Prefs, ClaveDelNegocio>>
const CLAVE_NEGOCIO = 'morphiqpos-apariencia'

const TEMAS_VALIDOS: readonly Tema[] = ['light', 'dark']
const MOVIMIENTOS_VALIDOS: readonly Movimiento[] = ['calma', 'normal', 'viva']
/** «Cada pantalla con el suyo», elegido a propósito en un aparato cuyo negocio puso uno fijo. */
const CADA_PANTALLA = 'cada'

const objeto = (clave: string) => objetoDe(guardado(clave))
function objetoDe(texto: string | null): Record<string, unknown> {
  try {
    const o: unknown = JSON.parse(texto ?? 'null')
    return typeof o === 'object' && o !== null && !Array.isArray(o) ? (o as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function validaDelNegocio(k: ClaveDelNegocio, v: unknown): unknown {
  if (k === 'tema') return uno(v, TEMAS_VALIDOS)
  if (k === 'movimiento') return uno(v, MOVIMIENTOS_VALIDOS)
  if (k === 'paleta') return v === null ? null : uno(v, PALETAS_VALIDAS)
  return validar(k, v)
}

const leerNegocio = () => sirve(objeto(CLAVE_NEGOCIO))
/** Sólo lo que esta versión conoce. */
function sirve(o: Record<string, unknown>): DelNegocio {
  return Object.fromEntries(DEL_NEGOCIO.flatMap((k) => (k in o && validaDelNegocio(k, o[k]) !== undefined ? [[k, validaDelNegocio(k, o[k])]] : [])))
}

let negocio: DelNegocio | null = null
/** Lo que eligió el negocio: sólo lo que no va como de fábrica. */
export const delNegocio = (): DelNegocio => (negocio ??= leerNegocio())

type Base = Pick<Prefs, 'tema' | 'paleta' | 'movimiento'> & Personal
/** Lo que se vería aquí si este aparato no fuera aparte en nada. */
const base = (): Base => ({ tema: 'light', paleta: null, movimiento: 'normal', ...PERSONAL_DEF, animaciones: { ...PERSONAL_DEF.animaciones }, ...delNegocio() })

/** Lo que se eligió en este aparato: sólo lo distinto. */
function propio(): Partial<Base> {
  const paleta = guardado(CLAVE.paleta)
  const o = objeto(CLAVE_PERSONAL)
  // Antes se guardaba todo, hasta lo que venía de fábrica: de eso, sólo cuenta lo que se cambió.
  const deAntes = o.v !== 2
  const suyo: Record<string, unknown> = {
    tema: uno(guardado(CLAVE.tema), TEMAS_VALIDOS),
    movimiento: uno(guardado(CLAVE.movimiento), MOVIMIENTOS_VALIDOS),
    paleta: paleta === CADA_PANTALLA ? null : uno(paleta, PALETAS_VALIDAS),
  }
  for (const k of Object.keys(PERSONAL_DEF) as (keyof Personal)[]) {
    const v = k in o ? validar(k, o[k]) : undefined
    if (v !== undefined && !(deAntes && igual(v, PERSONAL_DEF[k]))) suyo[k] = v
  }
  if ('sonidos' in o && !('aMano' in o)) suyo.aMano = aManoDeAntes(o.sonidos, (suyo.familia as Familia | undefined) ?? PERSONAL_DEF.familia)
  return Object.fromEntries(Object.entries(suyo).filter(([, v]) => v !== undefined)) as Partial<Base>
}
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function leer(): Prefs {
  const fondo = guardado(CLAVE.fondo)
  const barra = guardado(CLAVE.barra)
  const p = { ...base(), ...propio() }
  return {
    ...p,
    version: guardado(CLAVE.version) === 'ligera' ? 'ligera' : 'completa',
    movimiento: reducido() ? 'calma' : p.movimiento,
    fondo: fondo === 'webgl' || fondo === 'css' ? fondo : 'auto',
    transicion: guardado(CLAVE.transicion) === 'liquida' ? 'liquida' : 'gradiente',
    barra: barra === 'quieto' || barra === 'cristal' ? barra : 'vivo',
  }
}

let actual: Prefs | null = null
const oyentes = new Set<() => void>()
let lote = 0
let avisoPendiente = false
const avisar = () => {
  if (lote) avisoPendiente = true
  else oyentes.forEach((o) => o())
}
/** Agrupa varios cambios en un solo aviso y una sola aplicación al DOM. */
function enLote(fn: () => void) {
  lote++
  try {
    fn()
  } finally {
    lote--
  }
  if (!lote) {
    aplicar()
    if (avisoPendiente) {
      avisoPendiente = false
      avisar()
    }
  }
}

// Nivel de ahorro en ejecución (no se guarda): solo actúa con el fondo en «auto».
let nivelAhorro: Ahorro = 0

export const prefs = (): Prefs => (actual ??= leer())

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (cb) => {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },
    prefs,
    prefs,
  )
}

/** Escucha los cambios fuera de React (el fondo de malla). Devuelve lo que deja de escuchar. */
export function alCambiarPrefs(cb: () => void) {
  oyentes.add(cb)
  return () => void oyentes.delete(cb)
}

const BARRA = { light: '#f6f7f4', dark: '#17120f' }
/** El color de la barra del sistema, el del tema (la carga trae el de la marca). */
export function ponerBarra(tema: Tema) {
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', BARRA[tema])
}

export function setTema(tema: Tema) {
  const d = raiz()
  d.setAttribute('data-theme', tema)
  d.style.colorScheme = tema
  ponerBarra(tema)
  guardar(CLAVE.tema, tema === base().tema ? null : tema)
  actual = { ...prefs(), tema }
  avisar()
}

// Si el sistema pide menos movimiento con la app ya abierta, la calma entra al momento; si lo suelta, vuelve
// lo que la persona había elegido (lo guardado no se toca).
if (typeof matchMedia === 'function')
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', (e) => {
    const efectivo: Movimiento = e.matches ? 'calma' : (propio().movimiento ?? base().movimiento)
    raiz().setAttribute('data-movimiento', efectivo)
    actual = { ...prefs(), movimiento: efectivo }
    avisar()
  })

/** Con `prefers-reduced-motion` la intensidad se queda en «calma»: lo pide el sistema. */
export const movimientoForzado = () => reducido()

export function setMovimiento(movimiento: Movimiento) {
  const efectivo = reducido() ? 'calma' : movimiento
  raiz().setAttribute('data-movimiento', efectivo)
  guardar(CLAVE.movimiento, movimiento === base().movimiento ? null : movimiento)
  actual = { ...prefs(), movimiento: efectivo }
  avisar()
}

export function setPaleta(paleta: PaletaId | null) {
  guardar(CLAVE.paleta, paleta === base().paleta ? null : (paleta ?? CADA_PANTALLA))
  actual = { ...prefs(), paleta }
  avisar()
}

export function setFondo(fondo: ModoFondo) {
  guardar(CLAVE.fondo, fondo === 'auto' ? null : fondo)
  actual = { ...prefs(), fondo }
  if (fondo !== 'auto') nivelAhorro = 0
  aplicar()
  avisar()
}

/** Se elige en el panel de la demostración, y vale en este aparato. */
export function setVersion(version: Version) {
  guardar(CLAVE.version, version === 'completa' ? null : version)
  actual = { ...prefs(), version }
  aplicar()
  avisar()
}

export function setTransicion(transicion: Transicion) {
  guardar(CLAVE.transicion, transicion === 'gradiente' ? null : transicion)
  actual = { ...prefs(), transicion }
  avisar()
}

export function setBarra(barra: VidrioBarra) {
  guardar(CLAVE.barra, barra === 'vivo' ? null : barra)
  actual = { ...prefs(), barra }
  avisar()
}

/** Si lo que se mueve puede moverse: ni «calma» ni pestaña oculta. */
export const seMueve = () => prefs().movimiento !== 'calma' && document.visibilityState === 'visible'

// ─── Personalización ────────────────────────────────────────────────────────

/** Sólo lo que aquí va distinto del negocio. */
function guardarPersonal(p: Personal) {
  const b = base()
  const suyo = Object.entries(p).filter(([k, v]) => !igual(v, b[k as keyof Personal]))
  guardar(CLAVE_PERSONAL, suyo.length ? JSON.stringify({ v: 2, ...Object.fromEntries(suyo) }) : null)
}

export function setPersonal<K extends keyof Personal>(k: K, v: Personal[K]) {
  const limpio = validar(k, v)
  if (limpio === undefined) return
  const p = { ...prefs(), [k]: limpio } as Prefs
  actual = p
  guardarPersonal(soloPersonal(p))
  aplicar()
  avisar()
}

export function setAnimacion(a: Animacion, on: boolean) {
  if (!ANIMACIONES.includes(a)) return
  setPersonal('animaciones', { ...prefs().animaciones, [a]: on })
}

/** La animación está permitida por el usuario y además el movimiento no está en «calma» ni la pestaña oculta. */
export const animacionActiva = (a: Animacion) => prefs().animaciones[a] && seMueve()

export function useAnimacion(a: Animacion): boolean {
  const leerA = () => animacionActiva(a)
  return useSyncExternalStore(alCambiarPrefs, leerA, leerA)
}

function soloPersonal(p: Prefs): Personal {
  const r = {} as Record<string, unknown>
  for (const k of Object.keys(PERSONAL_DEF)) r[k] = (p as Record<string, unknown>)[k]
  return r as Personal
}

// ─── Ahorro (nivel en ejecución para el modo Auto) ──────────────────────────

export const ahorro = (): Ahorro => nivelAhorro

export function setAhorro(n: Ahorro) {
  const nuevo = (prefs().fondo === 'auto' && Number.isInteger(n) && n >= 0 && n <= 4 ? n : 0) as Ahorro
  if (nuevo === nivelAhorro) return
  nivelAhorro = nuevo
  aplicar()
  avisar()
}

export function useAhorro(): Ahorro {
  return useSyncExternalStore(alCambiarPrefs, ahorro, ahorro)
}

let cacheBase: Prefs | null = null
let cacheNivel: Ahorro = 0
let cacheEfectivo: Prefs | null = null

/** Las preferencias con el ahorro aplicado: lo que de verdad se pinta. Estable entre cambios (apto para useSyncExternalStore). */
export function efectivo(): Prefs {
  const p = prefs()
  if (cacheEfectivo && cacheBase === p && cacheNivel === nivelAhorro) return cacheEfectivo
  const n = nivelAhorro
  // La ligera deja fuera lo que corre en la tarjeta de video; los menús y el desenfoque se quedan mientras el equipo pueda.
  const ligera = p.version === 'ligera'
  cacheBase = p
  cacheNivel = n
  cacheEfectivo =
    n === 0 && !ligera
      ? p
      : {
          ...p,
          fichasLiquidas: ligera || n >= 1 ? false : p.fichasLiquidas,
          bordeLuz: ligera || n >= 1 ? false : p.bordeLuz,
          comandaLiquida: ligera || n >= 1 ? false : p.comandaLiquida,
          desenfoque: n >= 2 ? false : p.desenfoque,
          menusLiquidos: n >= 2 ? false : p.menusLiquidos,
          barra: ligera || n >= 3 ? 'cristal' : p.barra,
          fondo: ligera || n >= 4 ? 'css' : p.fondo,
          transicion: ligera ? 'gradiente' : p.transicion,
        }
  return cacheEfectivo
}

export const useEfectivo = (): Prefs => useSyncExternalStore(alCambiarPrefs, efectivo, efectivo)

// ─── DOM ────────────────────────────────────────────────────────────────────

const si = (b: boolean) => (b ? 'si' : 'no')
let firma: string | null = null
let temporizador: ReturnType<typeof setTimeout> | undefined

/**
 * Pone los atributos de <html> y las variables CSS. Solo ATRIBUTOS en <html> (nunca `class` ni `style`):
 * el vidrio líquido del kit vuelve a fotografiar toda la página cuando cambian class, data-theme o style de <html>.
 */
function aplicar() {
  if (typeof document === 'undefined') return
  const e = efectivo()
  const d = raiz()
  const sin = ANIMACIONES.filter((a) => !e.animaciones[a]).join(' ')
  const attrs: [string, string | null][] = [
    ['data-desenfoque', si(e.desenfoque)],
    ['data-bordes', e.bordes],
    ['data-borde-tecnica', e.bordeTecnica],
    ['data-borde-luz', si(e.bordeLuz)],
    ['data-relleno', e.relleno],
    ['data-relleno-dir', e.rellenoDireccion],
    ['data-brillo', si(e.brillo)],
    ['data-vidrioso', si(e.vidrioso)],
    // El esmerilado sólo entra con la transparencia alta (con poca, la tarjeta ya es casi opaca).
    ['data-esmerilado', e.vidrioso && e.transparencia >= 0.5 ? '' : null],
    ['data-fondo-estilo', e.fondoEstilo],
    ['data-fichas-liquidas', si(e.fichasLiquidas)],
    ['data-comanda-liquida', si(e.comandaLiquida)],
    ['data-color-categoria', si(e.colorCategoria)],
    ['data-cifras', e.cifras],
    ['data-estados', e.estados],
    ['data-pestanas', e.pestanas],
    ['data-avisos', e.avisos],
    ['data-sin', sin || null],
    ['data-ahorro', nivelAhorro ? String(nivelAhorro) : null],
  ]
  for (const [k, v] of attrs) {
    if (v === null) d.removeAttribute(k)
    else if (d.getAttribute(k) !== v) d.setAttribute(k, v)
  }
  const css = `:root{--a-transparencia:${e.transparencia};--a-desenfoque:${e.desenfoqueRadio}px;--a-borde-fuerza:${e.bordeFuerza};--a-borde-grosor:${e.bordeGrosor}px;--a-relleno-fuerza:${e.rellenoFuerza};--a-fondo-intensidad:${e.fondoIntensidad};--a-fondo-saturacion:${e.fondoSaturacion};--a-cifra-peso:${e.cifraPeso};--a-cifra-dec:${e.cifraDecimales};--a-cifra-mon:${e.cifraMoneda}}`
  let st = document.getElementById('a-personal')
  if (!st) {
    st = document.createElement('style')
    st.id = 'a-personal'
    document.head.appendChild(st)
  }
  if (st.textContent !== css) st.textContent = css

  // El vidrio del kit escucha `resize` para volver a tomar su foto de la página: tras un cambio visual y cuando
  // se asienta (~300 ms sin más cambios) se lanza uno solo. Nunca en la carga inicial.
  const nueva = attrs.map((a) => a[1]).join('|') + css
  if (firma !== null && firma !== nueva) {
    clearTimeout(temporizador)
    temporizador = setTimeout(() => window.dispatchEvent(new Event('resize')), 300)
  }
  firma = nueva
}

// ─── Restablecer, exportar, importar ────────────────────────────────────────

/** Lo que tarda la letra en pasar de clara a oscura. */
const SE_PINTA = 320
/** Vuelve a leer lo guardado y lo pone en la página. `sinGuardar`: lo que se eligió y este aparato no dejó guardar. */
function releer(sinGuardar: DelNegocio | null = null) {
  negocio = sinGuardar
  actual = leer()
  const { tema, movimiento } = actual
  const d = raiz()
  // El vidrio copia la letra en cuanto cambia el tema, cuando todavía va a medias: ya pintada, se le vuelve a avisar.
  if (d.getAttribute('data-theme') !== tema) setTimeout(() => d.setAttribute('data-theme', prefs().tema), SE_PINTA)
  d.setAttribute('data-theme', tema)
  d.style.colorScheme = tema
  ponerBarra(tema)
  d.setAttribute('data-movimiento', movimiento)
  if (lote) return void (avisoPendiente = true)
  aplicar()
  avisar()
}

/** Este aparato olvida lo suyo y vuelve a verse como el negocio. */
export function restablecer() {
  for (const k of [...Object.values(CLAVE), CLAVE_PERSONAL]) guardar(k, null)
  nivelAhorro = 0
  releer()
}

// ─── Lo que elige el negocio (P14) ──────────────────────────────────────────

/** En qué va aparte este aparato, de lo que elige el negocio. */
export function aparteAqui(): readonly ClaveDelNegocio[] {
  const [p, b] = [propio(), base()]
  return DEL_NEGOCIO.filter((k) => p[k] !== undefined && !igual(p[k], b[k]))
}

/** Deja de ir aparte en eso. */
function sinApartarse(claves: readonly ClaveDelNegocio[]) {
  for (const k of claves) if (k === 'tema' || k === 'paleta' || k === 'movimiento') guardar(CLAVE[k], null)
  const p = propio()
  const suyo = Object.keys(PERSONAL_DEF).filter((k) => k in p && !(claves as readonly string[]).includes(k))
  guardar(CLAVE_PERSONAL, suyo.length ? JSON.stringify({ v: 2, ...Object.fromEntries(suyo.map((k) => [k, p[k as keyof Personal]])) }) : null)
}

/** Cómo estaba todo, para deshacer. */
export type FotoDeApariencia = Readonly<Record<string, string | null>>
export const fotoDeApariencia = (): FotoDeApariencia => Object.fromEntries([CLAVE_NEGOCIO, CLAVE.tema, CLAVE.paleta, CLAVE.movimiento, CLAVE_PERSONAL].map((k) => [k, guardado(k)]))
export function regresaApariencia(foto: FotoDeApariencia) {
  for (const [k, v] of Object.entries(foto)) guardar(k, v)
  releer()
}
/** La misma foto, con lo del negocio como está ahora menos en `claves`: ahí, como estaba. Lo que mientras cambió otra persona se queda. */
export function fotoSoloDe(foto: FotoDeApariencia, claves: readonly ClaveDelNegocio[]): FotoDeApariencia {
  const antes = sirve(objetoDe(foto[CLAVE_NEGOCIO] ?? null))
  const queda = Object.entries({ ...delNegocio(), ...Object.fromEntries(claves.map((k) => [k, antes[k]])) }).filter(([, v]) => v !== undefined)
  return { ...foto, [CLAVE_NEGOCIO]: queda.length ? JSON.stringify(Object.fromEntries(queda)) : null }
}

/**
 * Lo pone para todos los aparatos, y éste deja de ir aparte en eso. `undefined` lo regresa a como viene de fábrica.
 * `false`: este aparato no lo dejó guardar.
 */
export function ponAlNegocio(cambio: { readonly [K in ClaveDelNegocio]?: Prefs[K] | undefined }): boolean {
  const claves = DEL_NEGOCIO.filter((k) => k in cambio)
  const limpio = Object.fromEntries(Object.entries({ ...leerNegocio(), ...cambio }).filter(([k, v]) => v !== undefined && validaDelNegocio(k as ClaveDelNegocio, v) !== undefined && !igual(v, FABRICA[k as ClaveDelNegocio])))
  const texto = Object.keys(limpio).length ? JSON.stringify(limpio) : null
  guardar(CLAVE_NEGOCIO, texto)
  const bien = guardado(CLAVE_NEGOCIO) === texto
  negocio = limpio
  sinApartarse(claves)
  releer(bien ? null : limpio)
  return bien
}
/** Lo que el negocio tiene, como lo dice el servidor (datos/apariencia-viva.ts). Lo que en este aparato va aparte se queda aparte. */
export function ponLoDelNegocio(todo: DelNegocio) {
  const limpio = Object.fromEntries(Object.entries(sirve(todo)).filter(([k, v]) => !igual(v, FABRICA[k as ClaveDelNegocio])))
  if (igual(limpio, sirve(delNegocio()))) return
  const texto = Object.keys(limpio).length ? JSON.stringify(limpio) : null
  guardar(CLAVE_NEGOCIO, texto)
  releer(guardado(CLAVE_NEGOCIO) === texto ? null : limpio)
}
/** Cómo viene de fábrica lo que elige el negocio. */
export const FABRICA: Readonly<Required<DelNegocio>> = { tema: 'light', paleta: null, movimiento: 'normal', transparencia: PERSONAL_DEF.transparencia, fondoEstilo: PERSONAL_DEF.fondoEstilo, fondoIntensidad: PERSONAL_DEF.fondoIntensidad, cifras: PERSONAL_DEF.cifras, colorCategoria: PERSONAL_DEF.colorCategoria }

/** Con lo que el negocio eligió, cómo se ve entero. */
export const comoSeVe = (suyo: DelNegocio): Required<DelNegocio> => ({ ...FABRICA, ...sirve(suyo) })
/** Lo que se ve en los aparatos que no van aparte. */
export const comoElNegocio = (): Required<DelNegocio> => ({ ...FABRICA, ...delNegocio() })
export function igualaAlNegocio() {
  sinApartarse(DEL_NEGOCIO)
  releer()
}

// Lo que se cambia en otra ventana (o en Apariencia, desde otra pestaña) se ve aquí sin volver a abrir.
if (typeof addEventListener === 'function')
  addEventListener('storage', (e: StorageEvent) => {
    if (e.key === CLAVE_NEGOCIO || e.key === null) releer()
  })

/** JSON legible con todo lo elegido. Del movimiento se exporta lo que eligió el usuario, no el «calma» forzado. */
export function exportarPrefs(): string {
  const p = prefs()
  const movimiento = propio().movimiento ?? base().movimiento
  return JSON.stringify({ morphiqpos: 1, ...p, movimiento }, null, 2)
}

export function importarPrefs(texto: string): { ok: true; ignorados: string[] } | { ok: false; error: string } {
  let o: unknown
  try {
    o = JSON.parse(texto)
  } catch {
    return { ok: false, error: 'Este texto no es una configuración de MorphiqPOS. Cópiala otra vez con «Copiar configuración» y pégala completa, de la primera llave a la última.' }
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return { ok: false, error: 'Este texto no es una configuración de MorphiqPOS. Cópiala otra vez con «Copiar configuración» y pégala completa.' }
  const r = o as Record<string, unknown>
  const ignorados: string[] = []
  enLote(() => {
    for (const k of Object.keys(r)) {
      const v = r[k]
      // La marca del archivo: la de ahora y la de antes del cambio de nombre (copias viejas siguen valiendo).
      if (k === 'morphiqpos' || k === 'aura') continue
      if (k === 'tema') {
        if (v === 'light' || v === 'dark') setTema(v)
        else ignorados.push(k)
      } else if (k === 'movimiento') {
        if (v === 'calma' || v === 'normal' || v === 'viva') setMovimiento(v)
        else ignorados.push(k)
      } else if (k === 'paleta') {
        if (v === null || (typeof v === 'string' && PALETAS_VALIDAS.includes(v))) setPaleta(v as PaletaId | null)
        else ignorados.push(k)
      } else if (k === 'fondo') {
        if (v === 'auto' || v === 'webgl' || v === 'css') setFondo(v)
        else ignorados.push(k)
      } else if (k === 'version') {
        if (v === 'completa' || v === 'ligera') setVersion(v)
        else ignorados.push(k)
      } else if (k === 'transicion') {
        if (v === 'gradiente' || v === 'liquida') setTransicion(v)
        else ignorados.push(k)
      } else if (k === 'barra') {
        if (v === 'vivo' || v === 'quieto' || v === 'cristal') setBarra(v)
        else ignorados.push(k)
      } else if (k === 'sonidos') {
        // Una copia de cuando se elegían por familia.
        if (!('aMano' in r)) setPersonal('aMano', aManoDeAntes(v, prefs().familia))
      } else if (k in PERSONAL_DEF) {
        const kp = k as keyof Personal
        const limpio = validar(kp, v)
        if (limpio === undefined) ignorados.push(k)
        else {
          if (kp === 'animaciones') {
            const mal = Object.keys(v as object).filter((a) => !(ANIMACIONES as readonly string[]).includes(a) || typeof (v as Record<string, unknown>)[a] !== 'boolean')
            for (const a of mal) ignorados.push(`animaciones.${a}`)
            // Lo no indicado se queda como estaba.
            setPersonal('animaciones', { ...prefs().animaciones, ...Object.fromEntries(ANIMACIONES.filter((a) => typeof (v as Record<string, unknown>)[a] === 'boolean').map((a) => [a, (v as Record<string, boolean>)[a]])) })
          } else setPersonal(kp, limpio as never)
        }
      } else ignorados.push(k)
    }
  })
  return { ok: true, ignorados }
}

aplicar()

import { useRef, useState, type ReactNode } from 'react'

import { GUIAS } from '~/data/guias'
import { CATEGORIAS } from '~/data/menu'
import { useFondoMedida } from '~/fondo/fondo'
import { mallaCss, type EstiloFondo } from '~/fondo/malla'
import { PALETA_IDS, PALETAS, type Movimiento, type Tema } from '~/tokens'
import { cx } from '~/ui/base'
import { Cifra } from '~/ui/cifra'
import { avisar } from '~/ui/aviso'
import { Boton, Segmentado } from '~/ui/controles'
import { Estado } from '~/ui/estado'
import { FilaInterruptor } from '~/ui/entradas'
import { Impresion } from '~/ui/impresion'
import { impresoraSimulada, msDeImpresion, setPapel, setSimulacion, trabajoNuevo, useImpresora, usePapel, useSimulacion, type Papel, type Simulacion } from '~/ui/impresora'
import { partesDeTicket, renglonesDe, ticketDeMuestra } from '~/ui/papeles'
import { PapelTicket } from '~/ui/ticket'

import { Muestra } from '../ajustes'
import { MOTOR } from '../datos/encendido'
import { girarTema } from '../tema'
import {
  movimientoForzado,
  setAhorro,
  setAnimacion,
  setBarra,
  setFondo,
  setMovimiento,
  setPaleta,
  setPersonal,
  setTransicion,
  setVersion,
  useAhorro,
  usePrefs,
  type Alcance,
  type Cabecera,
  type CajaAlEmpezar,
  type CambioCifras,
  type LeyendaMesas,
  type Pestanas,
  type DireccionRelleno,
  type EstiloAvisos,
  type EstiloCifras,
  type EstiloEstados,
  type FiltroCocina,
  type FormaPago,
  type Lateral,
  type ModoFondo,
  type Navegacion,
  type Revelacion,
  type RitmoCocina,
  type SimCocina,
  type SimTerminal,
  type TecnicaBorde,
  type TempoMenus,
  type Transicion,
  type Version,
  type VidrioBarra,
} from '../prefs'
import { reponerGuias, verGuia } from '../guias'
import { deshacer as deshacerMapa, restablecerMapa } from '../mapa'
import { useNav } from '../nav'
import { LA_CAMBIAN, useSoloLaVe } from '../datos/puestos'
import { salir, usePersona } from '../persona'
import { usePaletaPantalla, useRuta } from '../router'
import { ponerCajaDeEjemplo } from '../sesion'
import { ANIMACIONES_PANEL } from './animaciones'
import { medirCambio } from './costo'
import { cerrarPanel } from './estado'
import { Campo, CampoDeslizador, Costo, Opciones, Seccion, Tejas, type NivelCosto } from './piezas'
import { Aparato } from './aparato'
import { CartaDeMuestra } from './carta-de-muestra'
import { RespuestaDelFondo } from './fondo'
import { CON_MOTOR } from './modo-automatico'
import { Sonido } from './sonido'

// Las secciones del panel de personalización, en el orden en que se explican al usuario.

const TEMAS: { value: Tema; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro cálido' },
]
const ALCANCES: { value: Alcance; label: string }[] = [
  { value: 'no', label: 'Ninguna' },
  { value: 'destacadas', label: 'Destacadas' },
  { value: 'todas', label: 'Todas' },
]
const TECNICAS: { value: TecnicaBorde; label: string; nota: string }[] = [
  { value: 'esquina', label: 'Esquina', nota: 'Se enciende arriba a la derecha y la luz corre por el filo; abajo, el segundo tono.' },
  { value: 'mascara', label: 'Anillo', nota: 'Los tonos de la paleta rodean la tarjeta, simétricos de un lado y del otro.' },
  { value: 'lados', label: 'Lados', nota: 'Cada lado lleva color en sus puntas y se desvanece hacia su centro.' },
  { value: 'esquinas', label: 'Esquinas', nota: 'Escuadras en las cuatro esquinas, en dos tonos cruzados.' },
  { value: 'opuestas', label: 'Opuestas', nota: 'Dos esquinas encontradas se encienden; el resto del filo, apenas.' },
  { value: 'fundido', label: 'Fundido', nota: 'El color del filo entra en la tarjeta y se funde con el cristal.' },
  { value: 'metal', label: 'Metal', nota: 'Un canto de metal líquido con reflejos de la paleta; con la luz que viaja, los reflejos giran.' },
  { value: 'biselFino', label: 'Bisel fino', nota: 'El canto pulido de una pieza de vidrio: luz arriba, sombra abajo, 1 px.' },
  { value: 'bisel', label: 'Bisel', nota: 'Un borde grueso en relieve, como el canto de un vidrio biselado.' },
]
const DIRECCIONES: { value: DireccionRelleno; label: string; nota: string }[] = [
  { value: 'diagonal', label: 'Diagonal', nota: 'De la esquina de arriba a la izquierda hacia la de enfrente.' },
  { value: 'vertical', label: 'Vertical', nota: 'De arriba hacia abajo.' },
  { value: 'horizontal', label: 'Lateral', nota: 'De un lado al otro.' },
  { value: 'esquinas', label: 'Esquinas', nota: 'Sólo en dos esquinas encontradas, cada una con su tono.' },
]
export const ESTILOS_DE_FONDO: { value: EstiloFondo; label: string; nota: string }[] = [
  { value: 'fluida', label: 'Malla', nota: 'Manchas de color que fluyen sobre un líquido que se pliega, con zonas de luz y de sombra.' },
  { value: 'grano', label: 'Grano', nota: 'Un horizonte encendido que sube desde abajo, con grano marcado.' },
  { value: 'aurora', label: 'Aurora', nota: 'Cintas de luz que cruzan en diagonal y ondulan despacio.' },
  { value: 'seda', label: 'Seda', nota: 'La malla sobre una tela con pliegues que atrapan la luz.' },
]
const MOVIMIENTOS: { value: Movimiento; label: string }[] = [
  { value: 'calma', label: 'Calma' },
  { value: 'normal', label: 'Normal' },
  { value: 'viva', label: 'Viva' },
]
const TRANSICIONES: { value: Transicion; label: string }[] = [
  { value: 'gradiente', label: 'Gradiente' },
  { value: 'liquida', label: 'Líquida' },
]
export const CIFRAS: { value: EstiloCifras; label: string; nota: string }[] = [
  { value: 'delgada', label: 'Delgada', nota: 'Enorme y delgada, con el signo y los centavos más chicos.' },
  { value: 'cursiva', label: 'Cursiva', nota: 'La delgada, inclinada: más suelta, para un local más casual.' },
  { value: 'contorno', label: 'Contorno', nota: 'Sólo el trazo del número, fino; los centavos van rellenos para leerse en chico.' },
  { value: 'apilada', label: 'Apilada', nota: 'Los centavos arriba y subrayados, como en una etiqueta de precio.' },
  { value: 'tambor', label: 'Tambor', nota: 'Cada dígito gira en su tambor hasta su valor y aterriza con un resorte.' },
  { value: 'segmentos', label: 'Segmentos', nota: 'Un visor de siete segmentos de trazo fino; los apagados se quedan a la vista, muy tenues.' },
  { value: 'matriz', label: 'Matriz', nota: 'Puntos de 5 × 7, como el visor de un aparato; los apagados quedan tenues.' },
  { value: 'matrizFina', label: 'Matriz fina', nota: 'La misma matriz en una pantalla más fina: cada punto son cuatro puntitos.' },
]
const CAMBIOS: { value: CambioCifras; label: string; nota: string }[] = [
  { value: 'rueda', label: 'Su manera', nota: 'Cada estilo a su manera: los dígitos ruedan, el tambor gira, los puntos y los segmentos barren.' },
  { value: 'cuenta', label: 'Contando', nota: 'Pasa por los valores de en medio, como un contador, y se asienta en menos de un segundo.' },
  { value: 'fundido', label: 'Fundido', nota: 'El valor nuevo entra desde un desenfoque corto. Nada se desplaza.' },
  { value: 'sin', label: 'Directo', nota: 'El valor cambia de golpe, sin animación. En «calma» siempre es así.' },
]
/** Lo que suma «Probar» en la muestra del cambio de valor: ventas de distinto tamaño para que cambien varios dígitos. */
const SUMAS = [186.5, 1240, 74.25, 512.8]
const ESTADOS: { value: EstiloEstados; label: string; nota: string }[] = [
  { value: 'tipo', label: 'Tipográfico', nota: 'La palabra en su tono, sin contenedor.' },
  { value: 'grabado', label: 'Grabado', nota: 'Placa con bisel y un filete de color.' },
  { value: 'luz', label: 'Luz en el vidrio', nota: 'La luz del tono entra por el borde.' },
  { value: 'canto', label: 'Canto', nota: 'Se enciende el filo de su tarjeta.' },
  { value: 'instrumento', label: 'Instrumento', nota: 'Dial con aguja; regla para comparar.' },
]
const AVISOS: { value: EstiloAvisos; label: string }[] = [
  { value: 'barra', label: 'Desde la barra' },
  { value: 'llegar', label: 'Llegar' },
]
const TEMPOS: { value: TempoMenus; label: string }[] = [
  { value: 'rapido', label: 'Rápido' },
  { value: 'kit', label: 'Pausado' },
]
const FORMAS: { value: FormaPago; label: string }[] = [
  { value: 'lista', label: 'Lista líquida' },
  { value: 'botones', label: 'Botones a la vista' },
]
const FILTROS: { value: FiltroCocina; label: string }[] = [
  { value: 'botones', label: 'Botones a la vista' },
  { value: 'menu', label: 'Dentro del menú' },
]
const CABECERAS: { value: Cabecera; label: string }[] = [
  { value: 'menu', label: 'Ajustes rápidos' },
  { value: 'botones', label: 'Panel directo' },
]
const PESTANAS_PANEL: { value: Pestanas; label: string }[] = [
  { value: 'claras', label: 'Claras' },
  { value: 'color', label: 'De color' },
]
const LEYENDAS: { value: LeyendaMesas; label: string }[] = [
  { value: 'menu', label: 'Menú' },
  { value: 'plegable', label: 'Pliegue' },
]
const FONDOS: { value: ModoFondo; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'webgl', label: 'WebGL' },
  { value: 'css', label: 'CSS' },
]
const BARRAS: { value: VidrioBarra; label: string }[] = [
  { value: 'vivo', label: 'Vivo' },
  { value: 'quieto', label: 'Quieto' },
  { value: 'cristal', label: 'Cristal' },
]

const porciento = (v: number) => `${Math.round(v * 100)}\u00a0%`
const enPorciento = (v: number) => `${Math.round(v * 100)} por ciento`

/** Un interruptor con su costo: mide los cuadros por segundo antes y después de cambiarlo. */
function FilaCostosa({ clave, nivel, titulo, nota, activo, alCambiar, aviso }: { clave: string; nivel: NivelCosto; titulo: string; nota: string; activo: boolean; alCambiar: (v: boolean) => void; aviso?: string | false }) {
  return (
    <div>
      <FilaInterruptor
        titulo={titulo}
        nota={nota}
        activo={activo}
        alCambiar={(v) => {
          medirCambio(clave)
          alCambiar(v)
        }}
      />
      <Costo nivel={nivel} clave={clave} className="-mt-1.5 pb-1.5" />
      {aviso && <p className="a-etiqueta pb-1.5 text-pretty">{aviso}</p>}
    </div>
  )
}

// ─── 1 · Apariencia ─────────────────────────────────────────────────────────

const VERSIONES = [
  { value: 'completa', label: 'Completa' },
  { value: 'ligera', label: 'Ligera' },
] as const satisfies readonly { value: Version; label: string }[]

function Apariencia() {
  const { tema, paleta, version } = usePrefs()
  // El giro de página sale del botón que se presionó (o del mismo selector si se usó el teclado).
  const caja = useRef<HTMLDivElement>(null)
  const pulsado = useRef<Element | null>(null)
  const cambiarTema = (t: Tema) => {
    const control = pulsado.current?.isConnected ? pulsado.current : (document.activeElement?.closest('[role=radio]') ?? caja.current)
    pulsado.current = null
    if (control) girarTema(t, control)
  }
  return (
    <Seccion id="apariencia" titulo="Apariencia" nota="Los colores de toda la aplicación.">
      <Campo nombre="Tema" nota="Claro, o un oscuro de tonos cálidos para ambientes con poca luz.">
        <div ref={caja} onPointerDownCapture={(e) => (pulsado.current = (e.target as HTMLElement).closest('[role=radio]') ?? null)}>
          <Segmentado etiqueta="Tema" opciones={TEMAS} valor={tema} alCambiar={cambiarTema} talla="md" />
        </div>
      </Campo>
      <Campo nombre="Paleta" nota={paleta ? `${PALETAS[paleta].nombre}: ${PALETAS[paleta].lema}.` : 'Cada pantalla trae la suya.'}>
        <div role="radiogroup" aria-label="Paleta del fondo" className="flex flex-wrap items-center gap-2.5">
          <Muestra id={null} tema={tema} elegida={paleta === null} alElegir={() => setPaleta(null)} />
          {PALETA_IDS.map((id) => (
            <Muestra key={id} id={id} tema={tema} elegida={paleta === id} alElegir={() => setPaleta(id)} />
          ))}
        </div>
      </Campo>
      <Campo nombre="Versión" nota={version === 'ligera' ? 'Las mismas pantallas sin 3D vivo ni vidrio pesado.' : 'Todo el 3D y el vidrio.'}>
        <Segmentado etiqueta="Versión de la pantalla" opciones={VERSIONES} valor={version} alCambiar={setVersion} talla="md" />
      </Campo>
    </Seccion>
  )
}

// ─── 1b · Navegación ────────────────────────────────────────────────────────

const NAVEGACIONES_PANEL: { value: Navegacion; label: string }[] = [
  { value: 'auto', label: 'Automática' },
  { value: 'abajo', label: 'Abajo' },
  { value: 'lateral', label: 'Lateral' },
]
const LATERALES_PANEL: { value: Lateral; label: string }[] = [
  { value: 'auto', label: 'Automática' },
  { value: 'nombres', label: 'Con nombres' },
  { value: 'iconos', label: 'Sólo íconos' },
]

function Navegacion_() {
  const { navegacion, lateral } = usePrefs()
  const { forma, plegada } = useNav()
  const ahora = forma === 'lateral' ? `de lado, ${plegada ? 'plegada a íconos' : 'con nombres'}` : 'abajo'
  return (
    <Seccion id="navegacion" titulo="Navegación" nota="La misma barra de vidrio en dos formas: la cápsula que flota abajo o la barra de lado. Al cambiar, cada pantalla viaja a su sitio nuevo.">
      <Campo
        nombre="Dónde va"
        nota={navegacion === 'auto' ? `De lado en el escritorio y en la tableta acostada; abajo en el teléfono y en la tableta de pie. Ahora va ${ahora}.` : navegacion === 'lateral' ? 'Siempre de lado, también en el teléfono.' : 'Siempre la cápsula de abajo, también en el escritorio.'}
      >
        <Segmentado etiqueta="Dónde va la navegación" opciones={NAVEGACIONES_PANEL} valor={navegacion} alCambiar={(v) => setPersonal('navegacion', v)} talla="md" />
      </Campo>
      <Campo
        nombre="Barra lateral"
        nota={lateral === 'auto' ? 'Con nombres donde hay ancho; plegada a íconos en la tableta y para quien sólo tiene una pantalla (cocina). Su botón de plegar la deja fija como la pongas.' : lateral === 'nombres' ? 'Siempre abierta: logo, grupos y nombres.' : 'Siempre plegada: sólo íconos, y el nombre al pasar el puntero.'}
      >
        <Segmentado etiqueta="Barra lateral" opciones={LATERALES_PANEL} valor={lateral} alCambiar={(v) => setPersonal('lateral', v)} talla="md" />
      </Campo>
    </Seccion>
  )
}

// ─── 2 · Tarjetas y vidrio ──────────────────────────────────────────────────

/** Dos tarjetas de verdad (una destacada, una normal) sobre la malla: siempre muestran el material actual. */
function VistaTarjetas() {
  const { paleta, tema } = usePrefs()
  const pantalla = usePaletaPantalla()
  return (
    <div aria-hidden className="a-panel-escena" style={{ background: mallaCss(PALETAS[paleta ?? pantalla][tema]) }}>
      <div className="a-cristal a-panel-mini" data-destacada data-talla="ficha">
        <span className="a-etiqueta">Destacada</span>
        <span className="a-cifra mt-1 block text-[1.5rem]">$12,480</span>
      </div>
      <div className="a-cristal a-panel-mini" data-talla="ficha">
        <span className="a-etiqueta">Normal</span>
        <span className="a-cifra mt-1 block text-[1.5rem]">148</span>
      </div>
    </div>
  )
}

function Tarjetas() {
  const p = usePrefs()
  const ligera = p.version === 'ligera'
  const nivel = useAhorro()
  const tecnica = TECNICAS.find((t) => t.value === p.bordeTecnica)!
  const direccion = DIRECCIONES.find((d) => d.value === p.rellenoDireccion)!
  const pantalla = usePaletaPantalla()
  const malla = mallaCss(PALETAS[p.paleta ?? pantalla][p.tema])
  return (
    <Seccion id="tarjetas" titulo="Tarjetas y vidrio" nota="El material de las tarjetas: qué tanto deja ver el fondo, sus bordes y su brillo.">
      <VistaTarjetas />
      <CampoDeslizador
        nombre="Transparencia"
        nota="Cuánto deja ver el fondo a través del cristal. Al subirla, el texto se refuerza solo para seguir legible."
        clave="transparencia"
        valor={p.transparencia}
        alCambiar={(v) => setPersonal('transparencia', v)}
        mostrar={porciento}
        decir={enPorciento}
      />
      <FilaCostosa
        clave="desenfoque"
        nivel="alto"
        titulo="Desenfoque real"
        nota="Difumina lo que hay detrás de cada tarjeta, como un vidrio esmerilado."
        activo={p.desenfoque}
        alCambiar={(v) => setPersonal('desenfoque', v)}
        aviso={p.desenfoque && nivel >= 2 && 'Auto lo apagó por ahora para cuidar la fluidez.'}
      />
      {p.desenfoque && (
        <CampoDeslizador
          nombre="Radio del desenfoque"
          nota="Más radio difumina más y cuesta más."
          clave="desenfoqueRadio"
          valor={p.desenfoqueRadio}
          alCambiar={(v) => setPersonal('desenfoqueRadio', v)}
          mostrar={(v) => `${v} px`}
          decir={(v) => `${v} píxeles`}
        />
      )}
      <FilaInterruptor
        titulo="Efecto vidrioso"
        nota="Con la transparencia alta, la tarjeta se lee como una pieza de vidrio: el canto refracta un poquito, un brillo fino baja del filo y, desde 50 %, un esmerilado finísimo. Con 40 % apenas se nota."
        activo={p.vidrioso}
        alCambiar={(v) => setPersonal('vidrioso', v)}
      />
      <Campo nombre="Bordes de gradiente" nota="Un contorno con los colores de la paleta. ¿En qué tarjetas?">
        <Segmentado etiqueta="Tarjetas con borde de gradiente" opciones={ALCANCES} valor={p.bordes} alCambiar={(v) => setPersonal('bordes', v)} talla="md" />
      </Campo>
      {p.bordes !== 'no' && (
        <>
          <Campo nombre="Técnica del borde" nota={tecnica.nota}>
            <Tejas
              etiqueta="Técnica del borde"
              opciones={TECNICAS}
              valor={p.bordeTecnica}
              alCambiar={(v) => setPersonal('bordeTecnica', v)}
              muestra={(v) => (
                <span className="a-panel-teja-escena" style={{ background: malla }}>
                  <span className="a-cristal" data-talla="ficha" data-borde={v} data-relleno="no" data-brillo="no" />
                </span>
              )}
            />
          </Campo>
          <CampoDeslizador nombre="Fuerza del borde" clave="bordeFuerza" valor={p.bordeFuerza} alCambiar={(v) => setPersonal('bordeFuerza', v)} mostrar={porciento} decir={enPorciento} />
          <CampoDeslizador
            nombre="Grosor del borde"
            clave="bordeGrosor"
            valor={p.bordeGrosor}
            alCambiar={(v) => setPersonal('bordeGrosor', v)}
            mostrar={(v) => `${v} px`}
            decir={(v) => `${v} píxeles`}
          />
          <FilaCostosa
            clave="bordeLuz"
            nivel="bajo"
            titulo="Luz que viaja"
            nota="Un arco de luz recorre el borde de las tarjetas destacadas en 18 segundos (en «Metal» giran sus reflejos). Quieta en «calma»."
            activo={p.bordeLuz}
            alCambiar={(v) => setPersonal('bordeLuz', v)}
            aviso={p.bordeLuz && (ligera ? 'La versión ligera no la usa.' : nivel >= 1 && 'Auto la apagó por ahora para cuidar la fluidez.')}
          />
        </>
      )}
      <Campo nombre="Relleno de gradiente" nota="El color de la paleta entra por un lado de la tarjeta y se difumina hacia el cristal, con un brillo de vidrio encima. ¿En cuáles?">
        <Segmentado etiqueta="Tarjetas con relleno de gradiente" opciones={ALCANCES} valor={p.relleno} alCambiar={(v) => setPersonal('relleno', v)} talla="md" />
      </Campo>
      {p.relleno !== 'no' && (
        <>
          <Campo nombre="Hacia dónde se difumina" nota={direccion.nota}>
            <Tejas
              etiqueta="Dirección del difuminado"
              opciones={DIRECCIONES}
              valor={p.rellenoDireccion}
              alCambiar={(v) => setPersonal('rellenoDireccion', v)}
              columnas={4}
              muestra={(v) => (
                <span className="a-panel-teja-escena" style={{ background: malla }}>
                  <span className="a-cristal" data-talla="ficha" data-borde="no" data-relleno="si" data-relleno-dir={v} data-brillo="no" />
                </span>
              )}
            />
          </Campo>
          <CampoDeslizador
            nombre="Fuerza del relleno"
            nota="Cuánto color lleva y hasta dónde llega antes de volverse cristal."
            clave="rellenoFuerza"
            valor={p.rellenoFuerza}
            alCambiar={(v) => setPersonal('rellenoFuerza', v)}
            mostrar={porciento}
            decir={enPorciento}
          />
        </>
      )}
      <FilaInterruptor titulo="Brillo en el filo" nota="Un lente de luz en el borde de arriba: más grueso cerca del centro, se adelgaza hacia los lados." activo={p.brillo} alCambiar={(v) => setPersonal('brillo', v)} />
      <Campo nombre="Pestañas" nota={p.pestanas === 'claras' ? 'Las que van sobre el fondo, como las de Mesas y Día, llevan un carril claro: de día se leen con cualquier paleta.' : 'Las que van sobre el fondo toman el color de detrás: de día se leen menos en Uva y Eléctrico.'}>
        <Segmentado etiqueta="Pestañas" opciones={PESTANAS_PANEL} valor={p.pestanas} alCambiar={(v) => setPersonal('pestanas', v)} talla="md" />
      </Campo>
      <FilaCostosa
        clave="fichas"
        nivel="alto"
        titulo="Fichas de vidrio líquido"
        nota="Las fichas de la retícula refractan el fondo como vidrio de verdad."
        activo={p.fichasLiquidas}
        alCambiar={(v) => setPersonal('fichasLiquidas', v)}
        aviso={p.fichasLiquidas && (ligera ? 'La versión ligera no las usa.' : nivel >= 1 && 'Auto las apagó por ahora para cuidar la fluidez.')}
      />
      <FilaCostosa
        clave="comanda"
        nivel="medio"
        titulo="Comanda de vidrio líquido"
        nota="En «Tomar orden» la comanda es vidrio de verdad, y cada platillo llega a ella como una gota que se funde en su borde. Apagada, la línea aparece sin gota."
        activo={p.comandaLiquida}
        alCambiar={(v) => setPersonal('comandaLiquida', v)}
        aviso={p.comandaLiquida && (ligera ? 'La versión ligera no la usa.' : nivel >= 1 && 'Auto la apagó por ahora para cuidar la fluidez.')}
      />
    </Seccion>
  )
}

// ─── 3 · Color ──────────────────────────────────────────────────────────────

/** Las seis secciones de la carta como las tarjetas de Tomar orden, en chico: con su gradiente, o en cristal si está apagado. */
function VistaCategorias({ activo }: { activo: boolean }) {
  return (
    <ul aria-hidden className="a-panel-cats" data-activo={activo ? '' : undefined}>
      {CATEGORIAS.map((c) => (
        <li key={c.id} className="a-panel-cat" data-categoria={c.id}>
          {c.nombre}
        </li>
      ))}
    </ul>
  )
}

function Color() {
  const p = usePrefs()
  return (
    <Seccion id="color" titulo="Color" nota="El color de la carta: cada sección del menú con su gradiente.">
      <FilaInterruptor
        titulo="Color por categoría"
        nota="Cada sección del menú de «Tomar orden» tiene su gradiente, y la comanda agrupa las líneas por categoría."
        activo={p.colorCategoria}
        alCambiar={(v) => setPersonal('colorCategoria', v)}
      />
      <VistaCategorias activo={p.colorCategoria} />
    </Seccion>
  )
}

// ─── 3b · Fondo ─────────────────────────────────────────────────────────────

function Fondo() {
  const p = usePrefs()
  const pantalla = usePaletaPantalla()
  const colores = PALETAS[p.paleta ?? pantalla][p.tema]
  const estilo = ESTILOS_DE_FONDO.find((e) => e.value === p.fondoEstilo)!
  return (
    <Seccion id="fondo" titulo="Fondo" nota="Cómo se ve y se mueve la malla de color de detrás, y cómo responde a lo que pasa en el turno.">
      <CampoDeslizador
        nombre="Intensidad del fondo"
        nota="De papel liso a la malla de color completa."
        clave="fondoIntensidad"
        valor={p.fondoIntensidad}
        alCambiar={(v) => setPersonal('fondoIntensidad', v)}
        mostrar={porciento}
        decir={enPorciento}
      />
      <CampoDeslizador
        nombre="Saturación del fondo"
        nota="Colores más grises o más vivos."
        clave="fondoSaturacion"
        valor={p.fondoSaturacion}
        alCambiar={(v) => setPersonal('fondoSaturacion', v)}
        mostrar={porciento}
        decir={enPorciento}
      />
      <Campo nombre="Estilo de fondo" nota={estilo.nota}>
        <Tejas
          etiqueta="Estilo de fondo"
          opciones={ESTILOS_DE_FONDO}
          valor={p.fondoEstilo}
          alCambiar={(v) => {
            medirCambio('fondoEstilo')
            setPersonal('fondoEstilo', v)
          }}
          columnas={4}
          muestra={(v) => <span className="a-panel-teja-fondo" data-estilo={v} style={{ background: mallaCss(colores, v) }} />}
        />
        <Costo nivel={null} clave="fondoEstilo" className="mt-2" />
      </Campo>
      <CampoDeslizador
        nombre="Movimiento del fondo"
        nota={p.movimiento === 'calma' ? 'Con el movimiento en «calma» el fondo se queda quieto.' : 'Qué tan rápido fluye y qué tanto se pliega. En 0 se queda quieto y no cuesta nada.'}
        clave="fondoMovimiento"
        valor={p.fondoMovimiento}
        alCambiar={(v) => setPersonal('fondoMovimiento', v)}
        mostrar={porciento}
        decir={enPorciento}
      />
      <RespuestaDelFondo />
    </Seccion>
  )
}

// ─── 4 · Movimiento ─────────────────────────────────────────────────────────

function Movimiento_() {
  const { movimiento, transicion, animaciones, version } = usePrefs()
  const forzado = movimientoForzado()
  const disponibles = ANIMACIONES_PANEL.filter((a) => a.disponible)
  return (
    <Seccion id="movimiento" titulo="Movimiento" nota="Cuánto se mueve la aplicación y con qué animaciones.">
      <Campo nombre="Intensidad" nota={forzado ? 'Tu sistema pide menos movimiento: se queda en calma.' : 'Calma sólo funde. Viva exagera distancias y rebote.'}>
        <Segmentado etiqueta="Intensidad de movimiento" opciones={MOVIMIENTOS} valor={movimiento} alCambiar={setMovimiento} talla="md" />
      </Campo>
      {version === 'completa' && (
        <Campo nombre="Cambio de pantalla" nota="Gradiente: el fondo se funde y las tarjetas se relevan. Líquida: un giro de vidrio.">
          <Segmentado etiqueta="Transición entre pantallas" opciones={TRANSICIONES} valor={transicion} alCambiar={setTransicion} talla="md" />
        </Campo>
      )}
      {disponibles.length > 0 && (
        <div role="group" aria-label="Animaciones" className="a-panel-campo">
          <p className="text-[0.9375rem] font-medium">Animaciones</p>
          <p className="a-etiqueta mt-0.5 text-pretty">Se apagan una por una. Con la intensidad en Calma ninguna se mueve.</p>
          <div className="mt-1 -mb-3.5">
            {disponibles.map((a) => (
              <FilaInterruptor key={a.id} titulo={a.nombre} nota={a.nota} activo={animaciones[a.id]} alCambiar={(v) => setAnimacion(a.id, v)} />
            ))}
          </div>
        </div>
      )}
    </Seccion>
  )
}

// ─── 4b · Entrada ───────────────────────────────────────────────────────────

const REVELACIONES_PANEL: { value: Revelacion; label: string; nota: string }[] = [
  { value: 'iris', label: 'Iris', nota: 'El color sale del teclado y crece en un círculo con el canto encendido.' },
  { value: 'domo', label: 'Domo', nota: 'El color sube desde abajo como una cúpula, igual que al abrir la app.' },
  { value: 'cortina', label: 'Cortina', nota: 'Una diagonal de luz barre la pantalla de una esquina a la otra.' },
]

function Entrada_() {
  const { revelacion, movimiento } = usePrefs()
  const persona = usePersona()
  const elegida = REVELACIONES_PANEL.find((r) => r.value === revelacion)!
  return (
    <Seccion id="entrada" titulo="Entrada" nota="Cómo se abre el POS cuando alguien escribe su PIN, y cómo se cierra al salir.">
      <Campo nombre="Revelación" nota={movimiento === 'calma' ? 'Con el movimiento en «calma» la entrada sólo se funde.' : elegida.nota}>
        <Segmentado etiqueta="Revelación de la entrada" opciones={REVELACIONES_PANEL} valor={revelacion} alCambiar={(v) => setPersonal('revelacion', v)} talla="md" />
      </Campo>
      <Campo nombre="Verla otra vez" nota={persona ? (persona.pin ? `Sales y el PIN de ${persona.corto} se escribe solo: la entrada se repite sin recargar.` : 'Sales, y al volver escribes tu PIN.') : undefined}>
        <Boton tono="secundario" talla="chico" data-sonido="ninguno" onClick={() => salir(true)}>
          Repetir la entrada
        </Boton>
      </Campo>
    </Seccion>
  )
}

// ─── 5 · Tipografía ─────────────────────────────────────────────────────────

function Tipografia() {
  const p = usePrefs()
  const [muestra, setMuestra] = useState(47386.5)
  const [vez, setVez] = useState(0)
  return (
    <Seccion id="tipografia" titulo="Tipografía" nota="Cómo se dibujan las cifras: ventas, totales y cuentas. Todos los estilos guardan el mismo lenguaje: el número grande y fino, y lo chico en segundo plano.">
      <Campo nombre="Estilo de cifras" nota={CIFRAS.find((c) => c.value === p.cifras)?.nota}>
        <Tejas
          etiqueta="Estilo de cifras"
          opciones={CIFRAS}
          valor={p.cifras}
          alCambiar={(v) => setPersonal('cifras', v)}
          columnas={2}
          muestra={(v) => (
            <span className="a-panel-teja-cifra">
              <Cifra valor={47386.5} decimales={2} prefijo="$" estilo={v} cambio="sin" className="text-[1.375rem]" />
            </span>
          )}
        />
      </Campo>
      <CampoDeslizador
        nombre="Peso"
        nota="Qué tan gruesa es la cifra grande. Lo chico la sigue, siempre un poco más firme. En los puntos y los segmentos engorda el punto o el trazo."
        clave="cifraPeso"
        valor={p.cifraPeso}
        alCambiar={(v) => setPersonal('cifraPeso', v)}
        mostrar={(v) => String(v)}
        decir={(v) => `peso ${v}`}
        marcas={[{ valor: 250, texto: 'Normal' }]}
      />
      <CampoDeslizador
        nombre="Centavos"
        nota="El tamaño de los centavos junto al número."
        clave="cifraDecimales"
        valor={p.cifraDecimales}
        alCambiar={(v) => setPersonal('cifraDecimales', v)}
        mostrar={(v) => `${Math.round(v * 100)}\u00a0%`}
        decir={(v) => `${Math.round(v * 100)} por ciento del número`}
        marcas={[{ valor: 0.42, texto: 'Normal' }]}
      />
      <CampoDeslizador
        nombre="Signo y unidad"
        nota="El tamaño del signo de pesos y de la unidad (%, min) junto al número."
        clave="cifraMoneda"
        valor={p.cifraMoneda}
        alCambiar={(v) => setPersonal('cifraMoneda', v)}
        mostrar={(v) => `${Math.round(v * 100)}\u00a0%`}
        decir={(v) => `${Math.round(v * 100)} por ciento del número`}
        marcas={[{ valor: 0.42, texto: 'Normal' }]}
      />
      <Campo nombre="Cambio de valor" nota={CAMBIOS.find((c) => c.value === p.cifraCambio)?.nota}>
        <Segmentado etiqueta="Cambio de valor" opciones={CAMBIOS} valor={p.cifraCambio} alCambiar={(v) => setPersonal('cifraCambio', v)} talla="md" className="max-w-full" />
        <div className="a-panel-cifra-viva">
          <Cifra valor={muestra} decimales={2} prefijo="$" className="text-[2.25rem]" />
          <Boton
            tono="secundario"
            talla="chico"
            onClick={() => {
              setMuestra((m) => Math.round((m + SUMAS[vez % SUMAS.length]) * 100) / 100)
              setVez((n) => n + 1)
            }}
          >
            Sumar una venta
          </Boton>
        </div>
      </Campo>
    </Seccion>
  )
}

// ─── 6 · Estados y avisos ───────────────────────────────────────────────────

function EstadosYAvisos() {
  const { estados, avisos } = usePrefs()
  const probar = () =>
    avisar({
      titulo: 'Mesa 14 pidió la cuenta',
      detalle: 'Itzel la lleva · $1,284.00',
      accion: { texto: 'Deshacer', alHacer: () => avisar({ titulo: 'Se deshizo', detalle: 'La mesa 14 sigue comiendo' }) },
    })
  return (
    <Seccion id="estados" titulo="Estados y avisos" nota="Cómo se lee el estado de una mesa, una comanda o una cifra, y cómo llegan los avisos.">
      <Campo nombre="Estilo de estados" nota="Se aplica en el Día, Mesas, Orden, Cobrar, Cocina y Corte.">
        <div role="radiogroup" aria-label="Estilo de estados" className="a-panel-opciones">
          {ESTADOS.map((o) => (
            <label key={o.value} className="a-panel-opcion" data-elegida={o.value === estados ? '' : undefined}>
              <input type="radio" name="estilo-estados" value={o.value} checked={o.value === estados} onChange={() => setPersonal('estados', o.value)} className="sr-only" />
              <span className="min-w-0">
                <span className="block text-[0.875rem] font-medium">{o.label}</span>
                <span className="a-etiqueta block truncate">{o.nota}</span>
              </span>
              {/* La muestra se dibuja con su propio estilo aunque no sea el elegido; «canto» necesita su tarjeta. */}
              <span aria-hidden className={cx('a-panel-opcion-muestra', o.value === 'canto' && 'a-cristal')} data-talla={o.value === 'canto' ? 'ficha' : undefined}>
                <Estado tono="alerta" estilo={o.value}>
                  3 por cobrar
                </Estado>
              </span>
            </label>
          ))}
        </div>
      </Campo>
      <Campo nombre="Estilo de avisos" nota={avisos === 'barra' ? 'La barra flotante se estira y suelta una gota que se abre en el aviso; al irse, la barra se la vuelve a tragar.' : 'Un aviso de vidrio líquido: la página se inclina hacia él y suelta una onda; los que se juntan se abren en lista al tocarlos.'}>
        <div className="flex flex-wrap items-center gap-3">
          <Segmentado etiqueta="Estilo de avisos" opciones={AVISOS} valor={avisos} alCambiar={(v) => setPersonal('avisos', v)} talla="md" />
          <Boton tono="secundario" talla="chico" onClick={probar}>
            Probar un aviso
          </Boton>
        </div>
      </Campo>
    </Seccion>
  )
}

// ─── 7 · Impresora ──────────────────────────────────────────────────────────

const SIMULADAS: { value: Simulacion; label: string; nota: string }[] = [
  { value: 'imprime', label: 'Imprime', nota: 'Sale el ticket completo y se corta.' },
  { value: 'sinPapel', label: 'Sin papel', nota: 'Se acaba el rollo a medio ticket y el papel se regresa.' },
  { value: 'tapaAbierta', label: 'Tapa abierta', nota: 'Contesta al instante, sin sacar papel.' },
  { value: 'sinConexion', label: 'Sin conexión', nota: 'Nadie contesta; se rinde a los dos segundos y medio.' },
]
const PRUEBA = ticketDeMuestra()
const PAPELES_PANEL: { value: Papel; label: string }[] = [
  { value: '80', label: '80 mm' },
  { value: '58', label: '58 mm' },
]

function Impresora() {
  const sim = useSimulacion()
  const papel = usePapel()
  /** Con el motor, el rollo es de todo el negocio (routes/ticket.tsx). */
  const soloVe = useSoloLaVe()
  // De ejemplo siempre, también dentro de la app de la caja: la de verdad se prueba en «Este aparato» (una prueba aquí
  // no debe salir en el rollo ni quedar como el último ticket de la app).
  const impresora = useImpresora(impresoraSimulada)
  const ocupada = impresora.ocupada
  return (
    <Seccion id="impresora" titulo="Impresora" nota="El ticket sale de su ranura en Cobrar y en el recibo de Componentes. Aquí no hay impresora de verdad: eliges qué contesta.">
      <Campo nombre="Qué contesta la impresora" nota="Al reintentar imprime bien, como si ya hubieras puesto el rollo o cerrado la tapa.">
        <Opciones etiqueta="Qué contesta la impresora" opciones={SIMULADAS} valor={sim} alCambiar={setSimulacion} />
      </Campo>
      <Campo nombre="Ancho del papel" nota={soloVe ? `Es de todo el negocio: lo cambia ${LA_CAMBIAN}.` : papel === '58' ? 'Rollo angosto, el de las portátiles: caben menos letras por renglón.' : 'El rollo de una impresora de barra.'}>
        <div className="mt-3">
          <Segmentado etiqueta="Ancho del papel" opciones={PAPELES_PANEL} valor={papel} alCambiar={setPapel} deshabilitado={soloVe} talla="md" />
        </div>
      </Campo>
      <Campo nombre="Probar aquí" nota="El mismo ticket del recibo, con lo que hayas elegido arriba.">
        <Boton tono="secundario" talla="chico" disabled={ocupada} aria-busy={ocupada || undefined} onClick={() => impresora.imprimir(trabajoNuevo(msDeImpresion(renglonesDe(partesDeTicket(PRUEBA)))))} className="mt-3">
          {impresora.fase === 'impreso' && impresora.vistaLista ? 'Imprimir otra' : 'Imprimir una prueba'}
        </Boton>
        {impresora.fase !== 'lista' && <Impresion control={impresora} etiqueta={`Prueba ${PRUEBA.folio}`} impreso="Prueba impresa" papel={<PapelTicket t={PRUEBA} />} className="a-impresion-ajustada mt-4" />}
      </Campo>
    </Seccion>
  )
}

// ─── 7b · Cocina, terminal y red ────────────────────────────────────────────

const COCINAS: { value: SimCocina; label: string; nota: string }[] = [
  { value: 'recibe', label: 'Recibe', nota: 'La comanda llega, cocina la ve, la prepara y la pone en el pase.' },
  { value: 'sinRespuesta', label: 'No contesta', nota: 'Nadie responde: a los tres segundos dice que no llegó y deja reintentar.' },
  { value: 'respuestaPerdida', label: 'Recibe, pero no avisa', nota: 'Llegó y la respuesta se perdió: al reintentar dice que ya estaba en cocina.' },
]
const RITMOS: { value: RitmoCocina; label: string }[] = [
  { value: 'demo', label: 'Demostración' },
  { value: 'real', label: 'Real' },
]
const TERMINALES: { value: SimTerminal; label: string; nota: string }[] = [
  { value: 'aprueba', label: 'Aprueba', nota: 'Pide la tarjeta, consulta al banco y aprueba.' },
  { value: 'rechaza', label: 'Rechaza', nota: 'El banco no autoriza y no se cobra nada.' },
  { value: 'sinRespuesta', label: 'No contesta', nota: 'La terminal no responde: a los tres segundos lo dice y deja reintentar.' },
  { value: 'tarde', label: 'Contesta tarde', nota: 'No responde, y veinte segundos después el banco dice que sí cobró.' },
]

function IdaYVuelta() {
  const p = usePrefs()
  return (
    <Seccion
      id="idavuelta"
      titulo="Cocina, terminal y red"
      nota="Lo que depende de otro lado va y vuelve: enviando, llegó, en curso, listo, o no llegó y por qué. Aquí no hay servidor: eliges qué contesta el otro lado."
    >
      <Campo nombre="Qué contesta cocina" nota="Al reintentar siempre llega. Es la misma comanda: no se duplica.">
        <Opciones etiqueta="Qué contesta cocina" opciones={COCINAS} valor={p.simCocina} alCambiar={(v) => setPersonal('simCocina', v)} />
      </Campo>
      <Campo nombre="Ritmo de cocina" nota={p.ritmoCocina === 'demo' ? 'Un pedido completo en unos veinte segundos, para enseñarlo de principio a fin.' : 'Tiempos de cocina de verdad: la ve en veinte segundos y cada platillo tarda un par de minutos.'}>
        <Segmentado etiqueta="Ritmo de cocina" opciones={RITMOS} valor={p.ritmoCocina} alCambiar={(v) => setPersonal('ritmoCocina', v)} talla="md" />
      </Campo>
      <FilaInterruptor
        titulo="Otros meseros mandan comandas"
        nota="Con Cocina abierta, cada tanto entra una comanda nueva de otra mesa."
        activo={p.llegadas}
        alCambiar={(v) => setPersonal('llegadas', v)}
      />
      {!MOTOR && (
        <Campo nombre="Qué contesta la terminal" nota="Al cobrar con tarjeta. Al reintentar aprueba: es el mismo cobro y no se cobra dos veces.">
          <Opciones etiqueta="Qué contesta la terminal" opciones={TERMINALES} valor={p.simTerminal} alCambiar={(v) => setPersonal('simTerminal', v)} />
        </Campo>
      )}
      <FilaInterruptor
        titulo="Sin conexión"
        nota="Hace como que este aparato se quedó sin red. Las comandas esperan en cola y salen solas al volver; un cobro, un recibo o el resumen del corte dicen que no salieron y dejan reintentar."
        activo={p.sinConexion}
        alCambiar={(v) => setPersonal('sinConexion', v)}
      />
    </Seccion>
  )
}

// ─── Caja y gerencia (ronda 5) ──────────────────────────────────────────────

const CAJAS: readonly { value: CajaAlEmpezar; label: string }[] = [
  { value: 'abierta', label: 'Abierta' },
  { value: 'cerrada', label: 'Cerrada' },
  { value: 'ayer', label: 'De ayer' },
  { value: 'ocupadas', label: 'Ocupadas' },
]
/** Lo que se dice de cada una: en el panel, y al cambiarla. */
const DE_LA_CAJA: Record<CajaAlEmpezar, { nota: string; titulo: string; detalle: string }> = {
  abierta: { nota: 'El turno ya está abierto, con su fondo y un par de movimientos.', titulo: 'La caja quedó abierta', detalle: 'Con el turno de ejemplo, en lugar del que llevabas.' },
  cerrada: { nota: 'Cobrar y Corte piden abrirla: cuál caja y con cuánto.', titulo: 'La caja quedó cerrada', detalle: 'El turno que llevabas se quitó; Cobrar y Corte piden abrir uno.' },
  ayer: { nota: 'Alguien la dejó abierta anoche: no cobra hasta hacer su corte.', titulo: 'La caja quedó abierta desde ayer', detalle: 'Cobrar pide hacer su corte antes.' },
  ocupadas: { nota: 'Todas las cajas están abiertas en otros aparatos.', titulo: 'Todas las cajas quedaron ocupadas', detalle: 'Cobrar y Corte piden traer una.' },
}
/** El mapa de ejemplo, con «Deshacer». Si una mesa que se iría tiene cuenta, se queda todo igual y se dice por qué. */
function volverAlMapaDeEjemplo() {
  const seQueda = (porque: string) => avisar({ titulo: 'El mapa se quedó como estaba', detalle: porque })
  const hecho = restablecerMapa()
  if (!hecho.ok) return seQueda(hecho.porque)
  const alHacer = () => {
    const vuelta = deshacerMapa()
    if (!vuelta.ok) seQueda(vuelta.porque)
  }
  avisar({ titulo: 'Volvió el mapa de ejemplo', accion: { texto: 'Deshacer', alHacer } })
}

function CajaYGerencia() {
  const p = usePrefs()
  return (
    <Seccion id="caja" titulo="Caja y gerencia" nota="Con qué caja empieza el turno de ejemplo y cómo vuelve el mapa de mesas. Los descuentos y la división de la cuenta están en Configuración, en Ventas y cobro.">
      <Campo nombre="La caja al empezar" nota={DE_LA_CAJA[p.cajaAlEmpezar].nota}>
        <Segmentado
          etiqueta="La caja al empezar"
          opciones={CAJAS}
          valor={p.cajaAlEmpezar}
          alCambiar={(v) => {
            const antes = p.cajaAlEmpezar
            setPersonal('cajaAlEmpezar', v)
            // Cambia la caja que ya estaba en marcha por la de ejemplo: se dice y se puede deshacer.
            const deshacer = ponerCajaDeEjemplo(v)
            avisar({
              titulo: DE_LA_CAJA[v].titulo,
              detalle: DE_LA_CAJA[v].detalle,
              accion: {
                texto: 'Deshacer',
                alHacer: () => {
                  setPersonal('cajaAlEmpezar', antes)
                  deshacer()
                },
              },
            })
          }}
          talla="md"
        />
      </Campo>
      <Campo nombre="Mapa de mesas" nota="Si lo cambiaste para probar, aquí vuelve el de ejemplo. Las cuentas no se tocan.">
        <Boton tono="secundario" talla="chico" onClick={volverAlMapaDeEjemplo}>
          Volver al de ejemplo
        </Boton>
      </Campo>
    </Seccion>
  )
}

// ─── Ayuda (ronda 5) ────────────────────────────────────────────────────────

function Ayuda() {
  const { guias } = usePrefs()
  const ruta = useRuta()
  const guia = GUIAS[ruta]
  return (
    <Seccion id="ayuda" titulo="Ayuda" nota="La primera vez que alguien llega a una pantalla, una guía corta señala lo que importa. Se puede saltar, y aquí se vuelve a ver.">
      <FilaInterruptor titulo="Guías de primera vez" nota="Dos o tres pasos por pantalla, una sola vez en este aparato." activo={guias} alCambiar={(v) => setPersonal('guias', v)} />
      <Campo nombre="Verlas otra vez" nota={guia ? `Estás en ${guia.nombre}: su guía sale al cerrar este panel.` : 'Esta pantalla no tiene guía. Entra a Mesas, Orden, Cocina, Cobrar o Corte.'}>
        <div className="flex flex-wrap gap-2">
          <Boton
            tono="secundario"
            talla="chico"
            disabled={!guia}
            onClick={() => {
              cerrarPanel()
              verGuia(ruta)
            }}
          >
            Guía de esta pantalla
          </Boton>
          <Boton
            tono="fantasma"
            talla="chico"
            onClick={() => {
              reponerGuias()
              avisar({ titulo: 'Las guías vuelven a salir', detalle: 'Una vez en cada pantalla, al entrar.' })
            }}
          >
            Reponer todas
          </Boton>
        </div>
      </Campo>
    </Seccion>
  )
}

// ─── 8 · Menús ──────────────────────────────────────────────────────────────

function Menus() {
  const p = usePrefs()
  const nivel = useAhorro()
  return (
    <Seccion id="menus" titulo="Menús" nota="Lo que sale de su propio botón: acciones de la mesa, Personalizar, Cambiar de mesa, forma de pago, la vista de Cocina y los ajustes rápidos.">
      <FilaCostosa
        clave="menus"
        nivel="bajo"
        titulo="Menús de vidrio líquido"
        nota="El vidrio del botón se vuelve el menú: crece hacia donde va, se despliega en tarjeta o estira un cuello que se adelgaza y se rompe. Apagado, y en «calma», el mismo menú aparece desde su botón en cristal sencillo."
        activo={p.menusLiquidos}
        alCambiar={(v) => setPersonal('menusLiquidos', v)}
        aviso={p.menusLiquidos && nivel >= 2 && 'Auto lo apagó por ahora para cuidar la fluidez.'}
      />
      <FilaInterruptor
        titulo="Velo bajo el texto"
        nota="Con el menú ya abierto, un tinte más sobre el vidrio: las tarjetas de atrás dejan de leerse entre las filas. Apagado, el vidrio deja ver un poco más de lo que hay detrás."
        activo={p.veloMenus}
        alCambiar={(v) => setPersonal('veloMenus', v)}
      />
      <Campo nombre="Tempo" nota={p.tempoMenus === 'rapido' ? 'Abre en 250 ms y cierra en 200: para lo que se abre decenas de veces por turno.' : 'Casi 0.6 s: se aprecia más el vidrio y se siente más lento.'}>
        <Segmentado etiqueta="Tempo de los menús" opciones={TEMPOS} valor={p.tempoMenus} alCambiar={(v) => setPersonal('tempoMenus', v)} talla="md" />
      </Campo>
      <Campo nombre="Forma de pago" nota={p.formaPago === 'lista' ? 'En Cobrar, una lista que estira el cuello desde su botón, con su ícono en cada forma.' : 'En Cobrar, las tres formas a la vista, en una fila.'}>
        <Segmentado etiqueta="Forma de pago" opciones={FORMAS} valor={p.formaPago} alCambiar={(v) => setPersonal('formaPago', v)} talla="md" />
      </Campo>
      <Campo nombre="Estación en Cocina" nota={p.filtroCocina === 'botones' ? 'Las estaciones quedan a la vista con lo que les falta; el orden y lo que salió van en el menú de la vista.' : 'Todo en un solo menú: estación, orden y lo que salió. La cabecera de Cocina queda más limpia.'}>
        <Segmentado etiqueta="Estación en Cocina" opciones={FILTROS} valor={p.filtroCocina} alCambiar={(v) => setPersonal('filtroCocina', v)} talla="md" />
      </Campo>
      <Campo nombre="Estados en Mesas" nota={p.leyendaMesas === 'menu' ? 'La leyenda sale como tarjeta del botón «Estados», junto a la zona; el botón dice lo que se resalta.' : 'La leyenda queda plegada al pie del plano: se abre tocando o deslizando su asa hacia abajo.'}>
        <Segmentado etiqueta="Estados en Mesas" opciones={LEYENDAS} valor={p.leyendaMesas} alCambiar={(v) => setPersonal('leyendaMesas', v)} talla="md" />
      </Campo>
      <Campo nombre="Engrane de la cabecera" nota={p.cabecera === 'menu' ? 'Abre los ajustes rápidos (movimiento, pantalla completa) y desde ahí este panel.' : 'Abre este panel directo; la pantalla completa vuelve a su botón.'}>
        <Segmentado etiqueta="Engrane de la cabecera" opciones={CABECERAS} valor={p.cabecera} alCambiar={(v) => setPersonal('cabecera', v)} talla="md" />
      </Campo>
    </Seccion>
  )
}

// ─── 9 · Rendimiento ────────────────────────────────────────────────────────

const PASOS_AHORRO = [
  'Todo encendido, como lo elegiste.',
  'Apagó las fichas y la comanda de vidrio líquido y la luz que recorre los bordes.',
  'Apagó las fichas y la comanda de vidrio líquido, la luz de los bordes, el desenfoque real y el vidrio de los menús.',
  'Apagó el vidrio líquido de fichas, comanda y menús, la luz de los bordes, el desenfoque real y puso la barra flotante en cristal simple.',
  'Apagó el vidrio líquido de fichas, comanda y menús, la luz de los bordes, el desenfoque, puso la barra en cristal simple y el fondo en CSS, quieto.',
]

const COSTO_FONDO: Record<ModoFondo, NivelCosto | null> = { auto: null, webgl: 'medio', css: 'bajo' }
const COSTO_BARRA: Record<VidrioBarra, NivelCosto> = { vivo: 'alto', quieto: 'medio', cristal: 'bajo' }

function Rendimiento() {
  const { fondo, barra, version } = usePrefs()
  const medida = useFondoMedida()
  const nivel = useAhorro()
  return (
    <Seccion id="rendimiento" titulo="Rendimiento" nota="Si la pantalla se siente pesada, aquí se decide qué se pinta y cuánto cuesta.">
      <div className="a-panel-campo">
        <p className="text-[0.9375rem] font-medium">Ahora</p>
        <p className="a-etiqueta mt-0.5 text-pretty">
          {medida.fps ? (
            <>
              <span className="a-panel-valor">{medida.fps}</span> cuadros por segundo
            </>
          ) : (
            'Midiendo…'
          )}
          {` · fondo ${medida.modo === 'webgl' ? 'en WebGL' : 'en CSS'}.`}
        </p>
      </div>
      {/* La ligera ya decide el fondo y la barra. */}
      {version === 'completa' && (
        <Campo nombre="Fondo" nota="WebGL: la malla viva. CSS: una versión ligera y quieta. Auto elige solo y baja de nivel por pasos si la página va por debajo de 50 cuadros por segundo.">
          <Segmentado
            etiqueta="Cómo se pinta el fondo"
            opciones={FONDOS}
            valor={fondo}
            alCambiar={(v) => {
              medirCambio('fondo')
              setFondo(v)
            }}
            talla="md"
          />
          <Costo nivel={COSTO_FONDO[fondo]} clave="fondo" className="mt-2" />
        </Campo>
      )}
      {/* La región de estado vive siempre: si se montara con su texto, el lector no lo anunciaría. */}
      <div role="status" className={fondo === 'auto' && version === 'completa' ? 'a-panel-campo' : undefined}>
        {fondo === 'auto' && version === 'completa' && (
          <>
            <p className="text-[0.9375rem] font-medium">Ahorro automático</p>
            <p className="a-etiqueta mt-0.5 text-pretty">{PASOS_AHORRO[nivel]}</p>
            {nivel > 0 && (
              <Boton tono="secundario" talla="chico" className="mt-2.5" onClick={() => setAhorro(0)}>
                Volver a intentar al máximo
              </Boton>
            )}
          </>
        )}
      </div>
      {version === 'completa' && (
        <Campo nombre="Barra flotante" nota="Vivo: vidrio líquido que mira la página en cada cuadro. Quieto: sólo al moverse. Cristal: lechoso de CSS, sin WebGL.">
          <Segmentado
            etiqueta="Vidrio de la barra flotante"
            opciones={BARRAS}
            valor={barra}
            alCambiar={(v) => {
              medirCambio('barra')
              setBarra(v)
            }}
            talla="md"
          />
          <Costo nivel={COSTO_BARRA[barra]} clave="barra" className="mt-2" />
        </Campo>
      )}
    </Seccion>
  )
}

export const SECCIONES: { id: string; nombre: string; Vista: () => ReactNode }[] = [
  { id: 'apariencia', nombre: 'Apariencia', Vista: Apariencia },
  { id: 'navegacion', nombre: 'Navegación', Vista: Navegacion_ },
  { id: 'tarjetas', nombre: 'Tarjetas y vidrio', Vista: Tarjetas },
  { id: 'color', nombre: 'Color', Vista: Color },
  { id: 'fondo', nombre: 'Fondo', Vista: Fondo },
  { id: 'movimiento', nombre: 'Movimiento', Vista: Movimiento_ },
  { id: 'entrada', nombre: 'Entrada', Vista: Entrada_ },
  { id: 'sonido', nombre: 'Sonido', Vista: Sonido },
  { id: 'tipografia', nombre: 'Tipografía', Vista: Tipografia },
  { id: 'estados', nombre: 'Estados y avisos', Vista: EstadosYAvisos },
  { id: 'impresora', nombre: 'Impresora', Vista: Impresora },
  // Con el motor, las ventas que entran solas son de verdad; lo simulado queda sólo para ensayar.
  ...(typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? CON_MOTOR : [{ id: 'idavuelta', nombre: 'Cocina, terminal y red', Vista: IdaYVuelta }]),
  { id: 'caja', nombre: 'Caja y gerencia', Vista: CajaYGerencia },
  // Con el motor la carta es la del negocio: no hay cuál escoger.
  ...(typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? [] : [{ id: 'carta-de-muestra', nombre: 'Carta de muestra', Vista: CartaDeMuestra }]),
  { id: 'aparato', nombre: 'Este aparato', Vista: Aparato },
  { id: 'menus', nombre: 'Menús', Vista: Menus },
  { id: 'ayuda', nombre: 'Ayuda', Vista: Ayuda },
  { id: 'rendimiento', nombre: 'Rendimiento', Vista: Rendimiento },
]


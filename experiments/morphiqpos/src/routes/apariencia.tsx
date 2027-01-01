import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useMemo, useState } from 'react'

import type { Puesto3D } from '~/maqueta/aparatos'
import type { Encuadre } from '~/maqueta/aparatos-vivos'
import { momento } from '~/momentos'
import { aparienciaDelMotor as delMotor } from '~/site/datos/apariencia-viva'
import { LA_CAMBIAN, useSoloLaVe } from '~/site/datos/puestos'
import { CIFRAS, ESTILOS_DE_FONDO } from '~/site/panel/secciones'
import { aparteAqui, comoElNegocio, DEL_NEGOCIO, FABRICA, fotoDeApariencia, fotoSoloDe, igualaAlNegocio, movimientoForzado, ponAlNegocio, regresaApariencia, usePrefs, type ClaveDelNegocio, type DelNegocio, type EstiloFondo, type FotoDeApariencia } from '~/site/prefs'
import { tomarLugar, useLlegar } from '~/site/lugar'
import { Enlace } from '~/site/router'
import { PALETA_IDS, PALETAS, type Movimiento, type PaletaId, type Tema } from '~/tokens'
import { AparatosEn3D } from '~/ui/aparatos-3d'
import { Ico, teclasRadio, useMedia } from '~/ui/base'
import { Cifra } from '~/ui/cifra'
import { Cambia } from '~/ui/cambia'
import { Segmentado } from '~/ui/controles'
import { Senal, useSenal } from '~/ui/senal'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { cualesTarjetas, cualEstilo, diceApariencia, entero, esLiso, ESTILOS, IGUALA, TARJETAS, type Entero } from './piezas/apariencia-dice'
import { LUGARES, type Pestana } from './piezas/apariencia-lugares'
import { colorDe, fondoDeMuestra, MiniEstilo, PantallaDeMuestra, type Vista } from './piezas/apariencia-muestra'
import { Grupo, Prende } from './piezas/portal-renglones'

// APARIENCIA (P14). La pantalla misma es la muestra: la terminal y el teléfono traen adentro las piezas de verdad y cambian al
// tocar. Lo que se elige aquí es para todos los aparatos; el que alguien haya cambiado a mano se queda aparte hasta igualarlo.
// Con el motor se guarda en el servidor (site/datos/apariencia-viva.ts): la señal sale cuando de verdad quedó.

const PESTANAS: readonly { value: Pestana; label: string }[] = [
  { value: 'estilo', label: 'Estilo' },
  { value: 'fondo', label: 'Vidrio' },
  { value: 'numeros', label: 'Números' },
  { value: 'movimiento', label: 'Animación' },
]

/** El fondo casi sin color: con «Liso» no importa el estilo. */
const LISO = 0.15
const NOMBRE: Record<ClaveDelNegocio, string> = { tema: 'la luz', paleta: 'el color', movimiento: 'la animación', transparencia: 'las tarjetas', fondoEstilo: 'el fondo', fondoIntensidad: 'el fondo', cifras: 'los números', colorCategoria: 'los colores de la carta' }

const mismo = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const enLista = (x: readonly string[]) => new Intl.ListFormat('es-MX', { type: 'conjunction' }).format(x)

/** Cómo estaba, y qué se tocó desde entonces: al deshacer, lo que mientras cambió otra persona se queda. */
type Antes = Readonly<{ foto: FotoDeApariencia; claves: readonly ClaveDelNegocio[] }>

function useCambios() {
  usePrefs()
  const senal = useSenal<Antes>()
  const haz = (que: string, pon: () => boolean) => {
    const [foto, era] = [fotoDeApariencia(), comoElNegocio()]
    const previo = senal.antesDe(que)
    const bien = pon()
    const son = comoElNegocio()
    // Un estilo trae todo; se manda sólo lo que de verdad cambió: lo demás pudo cambiarlo otra persona.
    const claves = DEL_NEGOCIO.filter((k) => !mismo(era[k], son[k]))
    const antes = { foto: previo?.foto ?? foto, claves: [...new Set([...(previo?.claves ?? []), ...claves])] }
    const cambio = { ...diceApariencia(que, son), clave: que, antes }
    const servidor = que === IGUALA ? null : delMotor
    if (!servidor) return senal.anota({ ...cambio, deshacer: () => (regresaApariencia(antes.foto), true), otra: pon }, bien)
    const deshacer = () => {
      regresaApariencia(fotoSoloDe(antes.foto, antes.claves))
      return antes.claves.length ? servidor.guardar(antes.claves) : true
    }
    senal.anota({ ...cambio, deshacer, otra: () => (pon(), servidor.guardar(claves)) }, servidor.guardar(claves))
  }
  return { p: comoElNegocio(), senal, cambia: (que: string, c: DelNegocio) => haz(que, () => ponAlNegocio(c)), iguala: () => haz(IGUALA, () => (igualaAlNegocio(), true)) }
}

const PC: Encuadre = { alto: 9, ancho: 12.8, x: 0, y: -0.02, mira: 3.3 }
const TEL: Encuadre = { alto: 0, ancho: 4.7, x: 0, y: 0.06, mira: 3.6 }
const EN_PC: readonly Puesto3D[] = [
  { id: 'terminal', tipo: 'terminal', x: -1.5, z: -0.6, giro: 0.14 },
  { id: 'telefono', tipo: 'telefono', x: 4.7, z: 2.3, giro: -0.12 },
]
const EN_TEL: readonly Puesto3D[] = [{ id: 'telefono', tipo: 'telefono', x: 0, z: 0, giro: 0.1 }]

/** La terminal y el teléfono, con el punto de venta adentro. */
function Escenario({ vista, vez, ligera, movil }: { vista: Vista; vez: number; ligera: boolean; movil: boolean }) {
  const [sin3D, setSin3D] = useState(false)
  const pantallas = useMemo(() => ({ telefono: <PantallaDeMuestra vista={vista} vez={vez} chica />, ...(!movil && { terminal: <PantallaDeMuestra vista={vista} vez={vez} /> }) }), [vista, vez, movil])
  return (
    <figure className="pq-mesa ap-mesa" aria-label="Así se ve el punto de venta en tus aparatos">
      {ligera || sin3D ? (
        <div className="ap-frente">
          {!movil && (
            <span className="ap-marco" data-tipo="terminal">
              {pantallas.terminal}
            </span>
          )}
          <span className="ap-marco" data-tipo="telefono">
            {pantallas.telefono}
          </span>
        </div>
      ) : (
        <AparatosEn3D key={movil ? 'tel' : 'pc'} lista={movil ? EN_TEL : EN_PC} encuadre={movil ? TEL : PC} pantallas={pantallas} alFallar={() => setSin3D(true)} />
      )}
    </figure>
  )
}

export default function Apariencia() {
  const { version, tema } = usePrefs()
  const movil = useMedia('(max-width: 699px)')
  const { p, senal, cambia, iguala } = useCambios()
  const soloVe = useSoloLaVe()
  const [lugar] = useState(() => tomarLugar(LUGARES))
  const [pestana, setPestana] = useState<Pestana>(lugar ? LUGARES[lugar].pestana : 'estilo')
  useLlegar(lugar ? LUGARES[lugar].foco : undefined)
  const [vista, setVista] = useState<Vista>('orden')
  const [vez, setVez] = useState(0)
  const aparte = [...new Set(aparteAqui().map((k) => NOMBRE[k]))]
  const pon = (que: string, c: DelNegocio, suena: Parameters<typeof momento>[0] = 'opcion') => {
    momento(suena)
    cambia(que, c)
  }
  const opciones = (
    <>
      {pestana === 'estilo' && <Estilo p={p} vista={vista} pon={pon} alVer={setVista} />}
      {pestana === 'fondo' && <Vidrio p={p} tema={tema} vista={vista} pon={pon} />}
      {pestana === 'numeros' && <Numeros p={p} pon={pon} />}
      {pestana === 'movimiento' && <Animacion p={p} pon={(que, c) => (pon(que, c), setVez((v) => v + 1))} />}
    </>
  )

  return (
    <div className="pq ap" data-version={version} data-tema={pestana}>
      <Suelta i={0} className="pq-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>Apariencia</h1>
        <p className="ap-para">
          {aparte.length ? `En este aparato ${aparte.length === 1 && !/^l[ao]s /.test(aparte[0]!) ? 'va' : 'van'} aparte ${enLista(aparte)}.` : 'Así se ven todos tus aparatos.'}
          {aparte.length > 0 && (
            <button type="button" onClick={() => (momento('opcion'), iguala())}>
              Igualarlo a los demás
            </button>
          )}
          {soloVe && ` Lo cambia ${LA_CAMBIAN}.`}
        </p>
      </Suelta>
      <Escenario vista={vista} vez={vez} ligera={version === 'ligera'} movil={movil} />
      <div className="pq-lado">
        <Tarjeta i={1} className="pq-panel">
          <Segmentado etiqueta="Qué cambiar" opciones={PESTANAS} valor={pestana} alCambiar={setPestana} className="pq-temas" />
          <Cambia key={pestana} className="pq-dentro">
            {/* Quien sólo la ve sabe qué está puesto, y no lo puede tocar. */}
            {soloVe ? (
              <fieldset disabled className="contents">
                {opciones}
              </fieldset>
            ) : (
              opciones
            )}
          </Cambia>
        </Tarjeta>
        <div className="pq-pies">
          {!soloVe && !mismo(p, FABRICA) && (
            <button type="button" onClick={() => pon('vuelta', entero({}), 'deshacer')}>
              Volver a lo recomendado
            </button>
          )}
        </div>
      </div>
      <Senal de={senal} muestra=".pq-mesa" panel=".pq-lado" />
    </div>
  )
}

type Partes = { p: Entero; pon: (que: string, c: DelNegocio) => void }

function Estilo({ p, vista, pon, alVer }: Partes & { vista: Vista; alVer: (v: Vista) => void }) {
  const cual = cualEstilo(p)
  return (
    <>
      <div className="pq-disenos ap-estilos" role="radiogroup" aria-label="Estilo">
        {ESTILOS.map((e, i) => (
          <button key={e.id} type="button" role="radio" aria-checked={cual === i} tabIndex={cual === i || (cual < 0 && i === 0) ? 0 : -1} onKeyDown={teclasRadio} onClick={() => cual !== i && pon('estilo', entero(e.p))}>
            <MiniEstilo p={entero(e.p)} />
            <span>{e.nombre}</span>
          </button>
        ))}
      </div>
      <Grupo titulo="Luz">
        <Segmentado<Tema>
          etiqueta="Luz"
          opciones={[
            { value: 'light', label: 'De día' },
            { value: 'dark', label: 'De noche' },
          ]}
          valor={p.tema}
          alCambiar={(v) => pon('tema', { tema: v })}
        />
      </Grupo>
      <Grupo titulo="Color" lleva={p.paleta ? PALETAS[p.paleta].nombre : 'Cada pantalla con el suyo'}>
        <div className="ap-colores" role="radiogroup" aria-label="Color">
          {([null, ...PALETA_IDS] as const).map((id) => (
            <button key={id ?? 'cada'} type="button" role="radio" aria-checked={p.paleta === id} aria-label={id ? PALETAS[id].nombre : 'Cada pantalla con el suyo'} title={id ? PALETAS[id].nombre : 'Cada pantalla con el suyo'} tabIndex={p.paleta === id ? 0 : -1} onKeyDown={teclasRadio} onClick={() => pon('paleta', { paleta: id })}>
              <Color id={id} tema={p.tema} />
            </button>
          ))}
        </div>
      </Grupo>
      {p.paleta === null && (
        <Segmentado<Vista>
          etiqueta="Qué pantalla ver"
          opciones={[
            { value: 'mesas', label: 'Mesas' },
            { value: 'orden', label: 'Orden' },
            { value: 'cobrar', label: 'Cobrar' },
          ]}
          valor={vista}
          alCambiar={alVer}
          talla="md"
        />
      )}
    </>
  )
}

const CON_COLOR: readonly Vista[] = ['mesas', 'orden', 'cobrar']
/** Un color, como se ve de fondo; «cada pantalla con el suyo», en rebanadas. */
function Color({ id, tema }: { id: PaletaId | null; tema: Tema }) {
  if (id) return <i style={{ background: fondoDeMuestra(id, tema, FABRICA) }} />
  return (
    <i data-cada="">
      {CON_COLOR.map((v) => (
        <b key={v} style={{ background: PALETAS[colorDe(v)][tema].malla[1] }} />
      ))}
    </i>
  )
}

function Vidrio({ p, tema, vista, pon }: Partes & { tema: Tema; vista: Vista }) {
  const paleta = p.paleta ?? colorDe(vista)
  const cerca = cualesTarjetas(p)
  const fondos: readonly { id: EstiloFondo | 'liso'; nombre: string; c: Pick<Entero, 'fondoIntensidad' | 'fondoEstilo'> }[] = [
    { id: 'liso', nombre: 'Liso', c: { fondoIntensidad: LISO, fondoEstilo: p.fondoEstilo } },
    ...ESTILOS_DE_FONDO.map((e) => ({ id: e.value, nombre: e.label, c: { fondoIntensidad: 1, fondoEstilo: e.value } })),
  ]
  const elegido = esLiso(p) ? 'liso' : p.fondoEstilo
  return (
    <>
      <Grupo titulo="Tarjetas">
        <Segmentado className="ap-tarjetas" etiqueta="Tarjetas" opciones={TARJETAS} valor={cerca.value} alCambiar={(v) => pon('tarjetas', { transparencia: Number(v) })} />
      </Grupo>
      <Grupo titulo="Fondo" lleva={fondos.find((f) => f.id === elegido)!.nombre}>
        <div className="ap-fondos" role="radiogroup" aria-label="Fondo">
          {fondos.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={elegido === f.id} aria-label={f.nombre} title={f.nombre} tabIndex={elegido === f.id ? 0 : -1} onKeyDown={teclasRadio} onClick={() => pon('fondo', f.c)}>
              <i style={{ background: fondoDeMuestra(paleta, tema, f.c) }} />
            </button>
          ))}
        </div>
      </Grupo>
      <Prende titulo="Carta por colores" nota="Cada platillo con el color de su categoría." activo={p.colorCategoria} alCambiar={(v) => pon('carta', { colorCategoria: v })} />
    </>
  )
}

function Numeros({ p, pon }: Partes) {
  return (
    <Grupo titulo="Números" lleva={CIFRAS.find((c) => c.value === p.cifras)!.label}>
      <div className="ap-numeros" role="radiogroup" aria-label="Números">
        {CIFRAS.map((c) => (
          <button key={c.value} type="button" role="radio" aria-checked={p.cifras === c.value} aria-label={c.label} tabIndex={p.cifras === c.value ? 0 : -1} onKeyDown={teclasRadio} onClick={() => pon('cifras', { cifras: c.value })}>
            <span aria-hidden>
              <Cifra valor={684.5} decimales={2} prefijo="$" estilo={c.value} ya />
            </span>
          </button>
        ))}
      </div>
    </Grupo>
  )
}

const QUE_HACE: Record<Movimiento, string> = {
  calma: 'Nada se mueve. Todo cambia en su lugar.',
  normal: 'Lo que llega se ve llegar.',
  viva: 'Más grande y con más rebote.',
}
function Animacion({ p, pon }: Partes) {
  return (
    <Grupo titulo="Animación" nota={movimientoForzado() ? 'Este aparato pide menos movimiento: aquí se queda en calma.' : QUE_HACE[p.movimiento]}>
      <Segmentado<Movimiento>
        className="ap-animacion"
        etiqueta="Animación"
        opciones={[
          { value: 'calma', label: 'Calma' },
          { value: 'normal', label: 'Normal' },
          { value: 'viva', label: 'Viva' },
        ]}
        valor={p.movimiento}
        alCambiar={(v) => pon('movimiento', { movimiento: v })}
      />
    </Grupo>
  )
}

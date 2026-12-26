import { ArrowDown01Icon, PlayIcon, StopIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { GRUPOS_MOMENTO, MOMENTO_IDS, MOMENTOS, type MomentoId } from '~/momentos'
import { capacidades } from '~/site/capacidades'
import { ponerSonido, ponerVoz, type Hecho } from '~/site/datos/avisos'
import { MOTOR } from '~/site/datos/encendido'
import { BIBLIOTECA, type Receta } from '~/sonido/biblioteca'
import { oir, oirMomento } from '~/sonido/gestor'
import { conTeclado, FAMILIA_IDS, FAMILIAS, sonidoDe, sonidosDe, TECLADOS, type Familia, type Teclado } from '~/sonido/mapa'
import { probarVibracion } from '~/sonido/tacto'
import { avisar } from '~/ui/aviso'
import { cx, Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'

import { setPersonal, usePrefs, type PerfilSonido, type Vibracion } from '../prefs'
import { Campo, CampoDeslizador, Seccion } from './piezas'

// La sección «Sonido» del panel: la familia (Seda, Cine, Sound Lab o Lanzamiento), cómo suena este aparato y, momento por
// momento, qué suena, con su botón para oírlo y las opciones que le quedan dentro de su familia. Toda la
// biblioteca, para cualquier momento, está en Avisos y sonido.

const FAMILIAS_PANEL = FAMILIA_IDS.map((f) => ({ value: f, label: FAMILIAS[f].nombre }))

const PERFILES: { value: PerfilSonido; label: string }[] = [
  { value: 'apagado', label: 'Apagado' },
  { value: 'suave', label: 'Suave' },
  { value: 'normal', label: 'Normal' },
]
const NOTA_PERFIL: Record<PerfilSonido, string> = {
  apagado: 'Nada suena en este aparato. «Oír», aquí en el panel, sí suena: para elegir.',
  suave: 'El mismo sonido, 9 dB más bajo: para el salón y la caja.',
  normal: 'A todo su volumen: para la cocina o un local con ruido.',
}
const TECLADOS_PANEL = TECLADOS.map((t) => ({ value: t, label: BIBLIOTECA[t].nombre }))
const VIBRACIONES_PANEL: { value: Vibracion; label: string }[] = [
  { value: 'apagada', label: 'No' },
  { value: 'conSonido', label: 'Con el sonido' },
  { value: 'siempre', label: 'Siempre' },
]
const NOTA_VIBRACION: Record<Vibracion, string> = {
  apagada: 'Este aparato no vibra.',
  conSonido: 'Vibra con lo que suena, por peso: un roce en un control, un golpe en una acción, dos en un hito. Con el sonido apagado, calla.',
  siempre: 'Vibra aunque el sonido esté apagado: para trabajar en silencio y sentirlo en la mano.',
}

/** Un turno en doce momentos, para oír si suena como una sola cosa. */
const TURNO: readonly MomentoId[] = ['entraTurno', 'abrirMesa', 'agregar', 'agregar', 'enviar', 'comandaNueva', 'tachar', 'comandaLista', 'servida', 'cobro', 'ticket', 'turnoCerrado']
const ENTRE_MOMENTOS = 900

/** Con el motor los sonidos son del negocio, y no todos los cambian. */
function quedo(h: Hecho) {
  if (!h.ok) avisar({ titulo: 'Los sonidos son los del negocio', detalle: h.porque, tono: 'alerta' })
  return h.ok
}

export function Sonido() {
  const p = usePrefs()
  const [abierto, setAbierto] = useState<MomentoId | null>(null)
  const [turno, setTurno] = useState(false)

  // Al mover el volumen se oye un toque cuando se deja de mover (no uno por paso).
  const prueba = useRef<ReturnType<typeof setTimeout>>(undefined)
  const volumen = (v: number) => {
    setPersonal('volumen', v)
    clearTimeout(prueba.current)
    prueba.current = setTimeout(() => oirMomento('agregar'), 260)
  }
  useEffect(() => () => clearTimeout(prueba.current), [])

  // «Oír un turno»: los momentos de un turno, uno tras otro.
  const reloj = useRef<ReturnType<typeof setTimeout>[]>([])
  const parar = () => {
    reloj.current.forEach(clearTimeout)
    reloj.current = []
    setTurno(false)
  }
  const oirTurno = () => {
    if (turno) return parar()
    setTurno(true)
    reloj.current = TURNO.map((id, i) => setTimeout(() => oirMomento(id), i * ENTRE_MOMENTOS))
    reloj.current.push(setTimeout(() => setTurno(false), TURNO.length * ENTRE_MOMENTOS))
  }
  useEffect(() => () => reloj.current.forEach(clearTimeout), [])

  const elegir = (id: MomentoId, r: Receta) => {
    if (quedo(ponerSonido(id, r === sonidosDe(p.familia)[id].receta ? null : r))) oirMomento(id, r)
  }

  return (
    <Seccion id="sonido" titulo="Sonido" nota="Cada momento del turno suena con un sonido de la biblioteca. Nada suena antes del primer toque y nunca dos a la vez.">
      <Campo nombre="Familia" nota={FAMILIAS[p.familia].nota}>
        <Segmentado
          etiqueta="Familia de sonidos"
          opciones={FAMILIAS_PANEL}
          valor={p.familia}
          alCambiar={(v: Familia) => {
            parar()
            if (!MOTOR) setPersonal('familia', v)
            else if (!quedo(ponerVoz({ familia: v }))) return
            // Lo primero que se oye de una familia es su cobro: es donde más se distinguen.
            oirMomento('cobro')
          }}
          talla="md"
        />
      </Campo>
      <Campo nombre="Este aparato" nota={NOTA_PERFIL[p.sonido]}>
        <Segmentado
          etiqueta="Cómo suena este aparato"
          opciones={PERFILES}
          valor={p.sonido}
          alCambiar={(v) => {
            setPersonal('sonido', v)
            if (v !== 'apagado') oirMomento('agregar')
          }}
          talla="md"
        />
      </Campo>
      <CampoDeslizador nombre="Volumen" clave="volumen" valor={p.volumen} alCambiar={volumen} mostrar={(v) => `${v}`} decir={(v) => `${v} de 100`} />
      {conTeclado(p.familia) && (
        <Campo nombre="Teclado de cifras" nota="Cada tecla del cobro, del conteo y de las cifras propias. Borrar suena con la misma tecla, más grave.">
          <Segmentado
            etiqueta="Sonido del teclado de cifras"
            opciones={TECLADOS_PANEL}
            valor={p.teclado}
            alCambiar={(v: Teclado) => {
              setPersonal('teclado', v)
              oir(v, sonidosDe(p.familia).tecla.afinado)
            }}
            talla="md"
          />
        </Campo>
      )}
      <Vibracion_ />
      <Campo
        nombre="Momentos"
        nota={`El botón de cada uno lo hace sonar; su nombre abre los otros sonidos de ${FAMILIAS[p.familia].nombre} que le quedan.`}
        extra={
          <Boton tono="secundario" talla="chico" antes={turno ? StopIcon : PlayIcon} onClick={oirTurno} aria-pressed={turno}>
            {turno ? 'Parar' : 'Oír un turno'}
          </Boton>
        }
      >
        {GRUPOS_MOMENTO.map((g) => (
          <div key={g.id} className="a-sonidos-grupo">
            <p className="a-sonidos-grupo-nombre">{g.nombre}</p>
            <ul className="a-sonidos">
              {MOMENTO_IDS.filter((id) => MOMENTOS[id].grupo === g.id).map((id) => (
                <Fila key={id} id={id} familia={p.familia} receta={sonidoDe(id, p.familia, p.teclado, p.aMano).receta} abierta={abierto === id} alAbrir={() => setAbierto(abierto === id ? null : id)} alElegir={(r) => elegir(id, r)} />
              ))}
            </ul>
          </div>
        ))}
      </Campo>
    </Seccion>
  )
}

/** La vibración: la cuarta voz de los momentos (sonido/tacto.ts). Donde el aparato no vibra, se dice y no se elige. */
function Vibracion_() {
  const { vibracion } = usePrefs()
  const c = capacidades()
  const puede = c.vibrar || c.tactoIos
  return (
    <Campo nombre="Vibración" nota={puede ? `${NOTA_VIBRACION[vibracion]}${c.tactoIos ? ' En iPhone es un toque del motor háptico, no una vibración.' : ''}` : 'Este aparato no vibra desde una página (en iPhone, con iOS 18 o más, da un toque).'}>
      <Segmentado
        etiqueta="Vibración"
        opciones={VIBRACIONES_PANEL}
        valor={vibracion}
        deshabilitado={!puede}
        alCambiar={(v) => {
          setPersonal('vibracion', v)
          if (v !== 'apagada') probarVibracion(2)
        }}
        talla="md"
      />
    </Campo>
  )
}

function Fila({ id, familia, receta, abierta, alAbrir, alElegir }: { id: MomentoId; familia: Familia; receta: Receta; abierta: boolean; alAbrir: () => void; alElegir: (r: Receta) => void }) {
  const { titulo } = MOMENTOS[id]
  const s = sonidosDe(familia)[id]
  // La tecla de Sound Lab se elige arriba, en el teclado de cifras.
  const puede = !s.delTeclado
  const otros = s.otros.includes(receta) ? s.otros : [...s.otros, receta]
  const nombre = (
    <>
      <span className="min-w-0 truncate">{titulo}</span>
      <span className="a-sonido-receta">
        {puede ? BIBLIOTECA[receta].nombre : `Teclado · ${BIBLIOTECA[receta].nombre}`}
        {puede && <Ico icon={ArrowDown01Icon} size={16} className="a-sonido-flecha" />}
      </span>
    </>
  )
  return (
    <li className="a-sonido" data-abierta={abierta ? '' : undefined}>
      <div className="a-sonido-cab">
        <button type="button" className="a-sonido-oir" aria-label={`Oír «${titulo}»`} onClick={() => oirMomento(id)}>
          <Ico icon={PlayIcon} size={14} />
        </button>
        {puede ? (
          <button type="button" className="a-sonido-nombre" aria-expanded={abierta} aria-controls={`sonido-${id}`} onClick={alAbrir}>
            {nombre}
          </button>
        ) : (
          <p className="a-sonido-nombre">{nombre}</p>
        )}
      </div>
      {puede && (
        <div id={`sonido-${id}`} className="a-sonido-opciones" inert={!abierta}>
          <div className="a-sonido-opciones-dentro">
            <div role="radiogroup" aria-label={`Sonido para «${titulo}»`} className="a-sonido-lista">
              {otros.map((r) => (
                <label key={r} className={cx('a-sonido-opcion')} data-elegida={r === receta ? '' : undefined}>
                  <input type="radio" name={`sonido-${id}`} value={r} checked={r === receta} onChange={() => alElegir(r)} className="sr-only" />
                  <span className="text-[0.875rem] font-medium">
                    {BIBLIOTECA[r].nombre}
                    {r === s.receta && <span className="a-etiqueta font-normal"> · de fábrica</span>}
                  </span>
                  <span className="a-etiqueta block text-pretty">{BIBLIOTECA[r].nota}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

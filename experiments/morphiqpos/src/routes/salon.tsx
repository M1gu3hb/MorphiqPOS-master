import { Add01Icon, ArrowLeft01Icon, ArrowTurnBackwardIcon, ArrowTurnForwardIcon, GridViewIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { LA_CAMBIAN, useSoloLaVe } from '~/site/datos/puestos'
import { useEnLinea } from '~/site/idavuelta'
import { usePrefs } from '~/site/prefs'
import { Enlace, rutaAnterior } from '~/site/router'
import { Ico, useMedia, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { CampoNombre } from './piezas/salon-campo'
import { Charola } from './piezas/salon-charola'
import { useEditor, type Editor } from './piezas/salon-estado'
import { FichaMesa, Porque, Quitada } from './piezas/salon-ficha'
import { mesasCon, useGestos } from './piezas/salon-gestos'
import { Pestanas } from './piezas/salon-pestanas'
import { DeSiempre } from './piezas/salon-siempre'
import { PlanoSalon } from './piezas/salon-plano'
import { FichaSeccion, Secciones } from './piezas/salon-secciones'
import { useTeclas } from './piezas/salon-teclas'
import { Vuelo } from './piezas/salon-vuelo'

// EL MAPA DE MESAS (P06, aprobada el 22-12-2026): poner, mover, agrandar, nombrar y quitar mesas, en uno o varios pisos.
// El plano queda donde está en la pantalla de Mesas; cambia lo de alrededor. Todo se guarda solo y se deshace con la
// flecha. Un solo botón negro: «Añadir mesa».

const TELEFONO = '(max-width: 639px)'
/** La mesa tocada queda a esta distancia de lo que tapa la pantalla abajo (px). */
const AIRE = 24

/** Lo que tapa la pantalla abajo, en el teléfono: la charola o la ficha. */
const tapaAbajo = () => [...document.querySelectorAll('.sl-hueco-charola, .sl-hueco-ficha')].map((x) => x.getBoundingClientRect()).find((r) => r.height > 0)?.top ?? innerHeight

export default function MapaDeMesas() {
  const angosto = useMedia(TELEFONO)
  const editor = useEditor(angosto)
  // Con el motor, al recargar aquí, el mapa tarda en llegar.
  return editor.piso ? <EditorDeMapa editor={editor} pisoId={editor.piso.id} angosto={angosto} /> : null
}

function EditorDeMapa({ editor, pisoId, angosto }: { editor: Editor; pisoId: string; angosto: boolean }) {
  const { mapa, secciones, alto, lugar, foco, seccion, enTelefono, escribe, no, al } = editor
  const { version, movimiento } = usePrefs()
  const ligera = version === 'ligera'
  const marco = useRef<HTMLDivElement>(null)
  useTeclas(editor)

  const visibles = enTelefono ? [enTelefono] : secciones
  const { gesto, alPresionar, alLlevarForma, alLlevarPestana, alMontarVuelo, aterriza } = useGestos(
    { marco, pestana: pisoId, pisos: mapa.pestanas.map((p) => p.id), mesas: editor.mesas, secciones: visibles, todas: mapa.secciones, elegida: editor.mesa?.n, soloEn: enTelefono && lugar[enTelefono.id], abajo: () => (angosto ? tapaAbajo() : innerHeight) },
    { mesa: al.soltar, pasar: al.pasar, jalar: al.jalar, silla: al.silla, sacar: al.sacar, juntar: al.juntar },
  )
  const seVen = (m: { zona: string }) => visibles.some((s) => s.id === m.zona)
  const mesas = mesasCon(gesto, mapa.mesas).filter(seVen)
  const lleva = gesto?.tipo === 'mueve' ? gesto : undefined
  const elegida = lleva ? (typeof lleva.que === 'number' ? lleva.que : undefined) : editor.mesa?.n
  const mesa = mesas.find((m) => m.n === elegida)

  // En el teléfono la ficha tapa la mitad de abajo: la mesa tocada sube a donde se ve.
  useEffect(() => {
    if (!angosto || elegida === undefined || lleva) return
    const m = marco.current?.querySelector(`[data-mesa="${elegida}"]`)?.getBoundingClientRect()
    const falta = m ? m.bottom - (tapaAbajo() - AIRE) : 0
    if (falta > 0) scrollBy({ top: falta, behavior: ligera || movimiento === 'calma' ? 'instant' : 'smooth' })
  }, [angosto, elegida, lleva, ligera, movimiento])

  const escribiendo = (que: 'mesa' | 'piso' | 'seccion') => (escribe?.que === que ? { mal: no !== undefined, alEscribir: al.escribir, alGuardar: al.guardarNombre, alCancelar: al.dejarDeEscribir } : undefined)
  const enMesa = escribiendo('mesa')
  const enPiso = escribiendo('piso')
  const vuela = gesto?.tipo === 'saca' || gesto?.tipo === 'junta' ? mapa.secciones.find((s) => s.id === gesto.id) : undefined
  const conFicha = foco !== null && !lleva
  // La de la barra llega hasta su mueble, que va bajo los bancos.
  const region = enTelefono && { ...lugar[enTelefono.id], ...(enTelefono.barra && { y1: alto }) }
  return (
    <div className="sl" data-ficha={conFicha ? '' : undefined} data-ligera={ligera ? '' : undefined}>
      <Suelta i={0} className="sl-arriba">
        <Regreso />
        <div className="sl-mandos">
          <Guardado guardado={mapa.guardado} alReintentar={al.reintentar} />
          <Herramientas editor={editor} angosto={angosto} />
          {!(angosto && mapa.pestanas.length === 1 && gesto?.tipo !== 'saca') && (
            <Pestanas
              pisos={mapa.pestanas}
              valor={pisoId}
              ranura={gesto?.tipo === 'saca' ? vuela?.nombre : undefined}
              sobre={(gesto?.tipo === 'saca' || gesto?.tipo === 'mueve') && gesto.sobre !== pisoId ? gesto.sobre : undefined}
              seVa={gesto?.tipo === 'junta' ? gesto.pestana : undefined}
              escribe={enPiso && escribe && { ...enPiso, texto: escribe.texto }}
              alCambiar={al.cambiarPiso}
              alNombrar={al.nombrarPiso}
              alNuevo={al.pisoNuevo}
              alPresionar={(e, piso) => {
                const suyas = mapa.secciones.filter((s) => s.pestana === piso)
                if (suyas.length === 1) alLlevarPestana(e, piso, suyas[0].id)
              }}
            />
          )}
        </div>
      </Suelta>
      <div className="sl-cuerpo">
        <Tarjeta i={0} className="p-5 sm:p-7" hueco="sl-tarjeta-plano">
          {enTelefono && (
            <div className="sl-secciones-tel">
              <div role="group" aria-label="Sección" className="sl-secciones-riel">
                {secciones.map((s) => (
                  <button key={s.id} type="button" data-seccion={s.id} data-apagada={s.apagada ? '' : undefined} data-sobre={lleva?.sobre === s.id ? '' : undefined} aria-pressed={s.id === enTelefono.id} onClick={() => al.mostrarSeccion(s.id)}>
                    {s.nombre}
                  </button>
                ))}
              </div>
              {mapa.pestanas.length === 1 && (
                <button type="button" className="sl-piso-tel" aria-label="Agregar un piso" onClick={al.pisoNuevo}>
                  <Ico icon={Add01Icon} size={16} />
                  Piso
                </button>
              )}
            </div>
          )}
          <div ref={marco} className="sl-marco" style={region ? vars({ '--sl-x0': region.x0, '--sl-y0': region.y0, '--sl-w': region.x1 - region.x0, '--sl-h': region.y1 - region.y0 }) : undefined}>
            <div className="sl-ventana">
              <PlanoSalon
                key={`${pisoId} ${enTelefono?.id ?? ''}`}
                secciones={visibles}
                lugar={lugar}
                alto={alto}
                mesas={mesas}
                eran={mapa.mesas.filter(seVen)}
                elegida={elegida}
                seccion={enTelefono ? undefined : seccion?.id}
                gesto={gesto}
                aterriza={aterriza}
                anima={!ligera && movimiento !== 'calma'}
                estorba={no && { n: no.mesa, vez: no.vez }}
                escribe={enMesa && mesa && <CampoNombre key={mesa.n} de={mesa.nombre ?? String(mesa.n)} etiqueta="Número o nombre" style={{ width: `${Math.max(3, (escribe?.texto.length ?? 0) * 0.56 + 1.6)}em` }} {...enMesa} />}
                alElegir={al.elegir}
                alElegirSeccion={al.elegirSeccion}
                alPresionar={alPresionar}
                alCambiarSillas={al.sillas}
                alTocarElSuelo={() => foco && al.cerrar()}
                alPrimera={() => al.anadir()}
              />
            </div>
          </div>
        </Tarjeta>
        <div className="sl-columna">
          <Tarjeta i={1} className="sl-caja" hueco="sl-hueco-charola">
            <Charola enMano={lleva && typeof lleva.que === 'object' ? lleva.que.forma : undefined} alAnadir={al.anadir} alLlevar={alLlevarForma} />
            {angosto && !conFicha && <Porque>{no?.porque}</Porque>}
          </Tarjeta>
          <Tarjeta i={1} silueta={false} className="sl-caja" hueco="sl-hueco-ficha">
            <Ficha editor={editor} mesa={mesa} angosto={angosto} escribeSeccion={escribiendo('seccion')} />
          </Tarjeta>
        </div>
      </div>
      <Vuelo gesto={gesto} seccion={vuela && { nombre: vuela.nombre, mesas: mapa.mesas.filter((m) => m.zona === vuela.id) }} alMontar={alMontarVuelo} />
      <p role="status" className="sr-only">
        {editor.dicho}
      </p>
    </div>
  )
}

/** De dónde se vino: Mesas o la configuración. Se vuelve ahí, al mismo piso. */
function Regreso() {
  const soloVe = useSoloLaVe()
  const [a] = useState(() => (rutaAnterior() === 'mesas' ? ('mesas' as const) : ('configuracion' as const)))
  return (
    <div>
      <Enlace a={a} className="a-etiqueta cf-regreso">
        <Ico icon={ArrowLeft01Icon} size={17} />
        {a === 'mesas' ? 'Mesas' : 'Configuración'}
      </Enlace>
      <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Mapa de mesas</h1>
      {soloVe && <p className="a-etiqueta mt-1.5">Lo cambia {LA_CAMBIAN}. Tú puedes abrir y cerrar secciones.</p>}
    </div>
  )
}

function Guardado({ guardado, alReintentar }: { guardado: boolean; alReintentar: () => void }) {
  const enLinea = useEnLinea()
  if (guardado && enLinea) return null
  return (
    <p className="sl-red" role="status">
      {guardado ? 'Sin conexión' : 'No se guardó'}
      {!guardado && (
        <button type="button" onClick={alReintentar}>
          Reintentar
        </button>
      )}
    </p>
  )
}

function Herramientas({ editor: { mapa, mesas, al }, angosto }: { editor: Editor; angosto: boolean }) {
  return (
    <div className="sl-herramientas">
      <button type="button" className="a-redondo" aria-label="Deshacer" disabled={!mapa.puedeDeshacer} onClick={() => al.paso('deshacer')}>
        <Ico icon={ArrowTurnBackwardIcon} size={18} />
      </button>
      <button type="button" className="a-redondo" aria-label="Rehacer" disabled={!mapa.puedeRehacer} onClick={() => al.paso('rehacer')}>
        <Ico icon={ArrowTurnForwardIcon} size={18} />
      </button>
      {angosto ? (
        <button type="button" className="a-redondo" aria-label="Acomodar" disabled={!mesas.length} onClick={al.acomodar}>
          <Ico icon={GridViewIcon} size={18} />
        </button>
      ) : (
        <Boton tono="secundario" antes={GridViewIcon} disabled={!mesas.length} onClick={al.acomodar}>
          Acomodar
        </Boton>
      )}
      {typeof __MOTOR__ !== 'undefined' && __MOTOR__ && mapa.deSiempre !== undefined && <DeSiempre cuando={mapa.deSiempre} al={{ marcar: al.marcarDeSiempre, volver: al.volverAlDeSiempre }} />}
    </div>
  )
}

/** Lo de la mesa o la sección tocada; sin nada tocado, las secciones del piso. */
function Ficha({ editor, mesa, angosto, escribeSeccion }: { editor: Editor; mesa: Editor['mesa']; angosto: boolean; escribeSeccion: Parameters<typeof FichaSeccion>[0]['escribe'] }) {
  const { mapa, secciones, foco, seccion, escribe, al } = editor
  const porque = editor.no?.porque
  if (foco?.tipo === 'quitada') return <Quitada dicho={foco.dicho} porque={porque} alDeshacer={() => al.paso('deshacer')} />
  if (mesa) return <FichaMesa key={mesa.n} mesa={mesa} secciones={mapa.secciones} pisos={mapa.pestanas} porque={porque} texto={escribe?.que === 'mesa' ? escribe.texto : undefined} al={al} />
  if (!seccion) return <Secciones secciones={secciones} mesas={mapa.mesas} porque={porque} alElegir={al.elegirSeccion} alAbrir={al.abrir} alNueva={al.seccionNueva} />
  return (
    <FichaSeccion
      key={seccion.id}
      seccion={seccion}
      mesas={mapa.mesas.filter((m) => m.zona === seccion.id)}
      pisos={mapa.pestanas}
      sola={secciones.length === 1}
      porque={porque}
      escribe={escribeSeccion}
      al={{ nombrar: al.nombrar, atiende: al.atiendeSeccion, piso: al.pisoDeSeccion, abrir: (si) => al.abrir(seccion.id, si), quitar: al.quitarSeccion, cerrar: al.cerrar, nueva: angosto ? al.seccionNueva : undefined }}
    />
  )
}

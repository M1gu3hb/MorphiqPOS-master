import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { avisar } from '~/ui/aviso'
import { cx, Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { useJalar } from '~/ui/jalar'

import { exportarPrefs, importarPrefs, restablecer } from '../prefs'
import { alPedirSeccion, cerrarPanel, tomarSeccion, usePanelAbierto } from './estado'
import { cuidandoLaCaja, useLasQueVe } from './permisos'
import { SECCIONES } from './secciones'

// El panel de personalización: en pantallas anchas un panel pegado a la derecha que no tapa la pantalla (los
// cambios se ven en vivo detrás); en el teléfono, una hoja que sube desde abajo. No es modal: no atrapa el foco,
// pero Esc lo cierra y el foco regresa a quien lo abrió. En el teléfono la hoja tapa la pantalla, así que mientras
// está abierta la página de atrás queda inerte: el Tab no se va a controles que no se ven.

const SALIDA = 200

/** Monta el panel mientras está abierto y un instante más para que se vea salir. */
export function PanelPersonalizacion({ id }: { id: string }) {
  const abierto = usePanelAbierto()
  const [montado, setMontado] = useState(abierto)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (abierto) {
      setMontado(true)
      // Un cuadro montado «cerrado» para que la entrada sea una transición y no un salto.
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)))
      return () => cancelAnimationFrame(r)
    }
    setVisible(false)
    const t = setTimeout(() => setMontado(false), SALIDA)
    return () => clearTimeout(t)
  }, [abierto])

  return montado ? <Cuerpo id={id} visible={visible && abierto} /> : null
}

function Cuerpo({ id, visible }: { id: string; visible: boolean }) {
  const raiz = useRef<HTMLElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const titulo = useId()
  const secciones = useLasQueVe(SECCIONES)

  // Al abrir, el foco entra al panel (o a la sección pedida, ya a la vista).
  useEffect(() => {
    raiz.current?.focus({ preventScroll: true })
    const s = tomarSeccion()
    const el = s ? document.getElementById(`panel-${s}`) : null
    const caja = lista.current
    if (!el || !caja) return
    caja.scrollTop = el.offsetTop - caja.offsetTop - 4
    document.getElementById(`panel-${s}-t`)?.focus({ preventScroll: true })
  }, [])

  // Ya abierto, le pueden pedir otra sección («Instalar en el iPhone…» del engrane): va como un salto de la lista.
  useEffect(
    () =>
      alPedirSeccion(() => {
        const s = tomarSeccion()
        if (s) ir(s)
      }),
    [],
  )

  useEffect(() => {
    const hoja = matchMedia('(max-width: 767.98px)')
    let apagados: HTMLElement[] = []
    const pon = () => {
      apagados.forEach((x) => (x.inert = false))
      apagados = hoja.matches ? [...document.querySelectorAll<HTMLElement>('main, .a-nav')].filter((x) => !x.inert) : []
      apagados.forEach((x) => (x.inert = true))
    }
    pon()
    hoja.addEventListener('change', pon)
    return () => {
      hoja.removeEventListener('change', pon)
      apagados.forEach((x) => (x.inert = false))
    }
  }, [])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Con un aviso o una tarjeta despegada abiertos, Esc es de ellos; dentro de una hoja (el lector QR de «Este
      // aparato»), de la hoja: el <dialog> se cierra solo después de que el Esc pasa por aquí.
      if (document.documentElement.hasAttribute('data-heroe')) return
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return
      // Lo marca como atendido: la guía y la mudanza de Mesas, que también oyen Esc, lo dejan pasar.
      e.preventDefault()
      cerrarPanel()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  useJalar(raiz, true, { cierra: cerrarPanel, puede: () => matchMedia('(max-width: 767.98px)').matches, abierta: () => !!raiz.current?.hasAttribute('data-visible') })

  const ir = (s: string) => {
    const el = document.getElementById(`panel-${s}`)
    const caja = lista.current
    if (!el || !caja) return
    const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.getAttribute('data-movimiento') === 'calma'
    caja.scrollTo({ top: el.offsetTop - caja.offsetTop - 4, behavior: reducido ? 'auto' : 'smooth' })
    // El foco va con la vista: el siguiente Tab sigue dentro de la sección elegida, no en la lista de saltos.
    document.getElementById(`panel-${s}-t`)?.focus({ preventScroll: true })
  }

  return (
    <aside ref={raiz} id={id} role="dialog" aria-modal="false" aria-labelledby={titulo} tabIndex={-1} className="a-panel a-flotante" data-visible={visible ? '' : undefined}>
      <span aria-hidden data-asa="" className="a-panel-asa" />
      <header data-asa="" className="flex items-start justify-between gap-3 px-5 pt-4 pb-2.5">
        <div className="min-w-0">
          <h2 id={titulo} className="text-[1.375rem] leading-tight font-light tracking-[-0.025em]">
            Personalización
          </h2>
          <p className="a-etiqueta mt-0.5 text-pretty">Los cambios se ven en vivo y se recuerdan en este navegador.</p>
        </div>
        <button type="button" className="a-redondo" aria-label="Cerrar personalización" onClick={cerrarPanel}>
          <Ico icon={Cancel01Icon} size={18} />
        </button>
      </header>
      <nav aria-label="Secciones" className="a-panel-nav a-desliza-x">
        {secciones.map((s) => (
          <button key={s.id} type="button" onClick={() => ir(s.id)}>
            {s.nombre}
          </button>
        ))}
      </nav>
      <div ref={lista} className="a-panel-lista a-desliza">
        {secciones.map((s) => (
          <s.Vista key={s.id} />
        ))}
      </div>
      <Pie />
    </aside>
  )
}

type Zona = { tipo: 'copiar' | 'pegar'; texto: string; mensaje?: { tono: 'bien' | 'mal'; texto: string } }

/** Restablecer, copiar y pegar la configuración: siempre a la mano. */
function Pie() {
  const [zona, setZona] = useState<Zona | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  // La zona de texto toma el foco al aparecer (y el texto a copiar queda seleccionado).
  useEffect(() => {
    if (!zona) return
    area.current?.focus({ preventScroll: true })
    if (zona.tipo === 'copiar') area.current?.select()
  }, [zona?.tipo]) // eslint-disable-line react-hooks/exhaustive-deps

  const reiniciar = () => {
    const antes = exportarPrefs()
    cuidandoLaCaja(restablecer)
    setZona(null)
    avisar({
      titulo: 'Personalización restablecida',
      detalle: 'Todo volvió a como viene de fábrica.',
      tono: 'bien',
      accion: {
        texto: 'Deshacer',
        alHacer: () => {
          cuidandoLaCaja(() => importarPrefs(antes))
        },
      },
    })
  }

  const copiar = async () => {
    const texto = exportarPrefs()
    try {
      await navigator.clipboard.writeText(texto)
      setZona(null)
      avisar({ titulo: 'Configuración copiada', detalle: 'Pégala en otro navegador con «Pegar configuración».', tono: 'bien' })
    } catch {
      setZona({ tipo: 'copiar', texto })
    }
  }

  const aplicar = (texto: string, manual = false) => {
    const antes = exportarPrefs()
    const r = cuidandoLaCaja(() => importarPrefs(texto))
    if (!r.ok) {
      setZona({ tipo: 'pegar', texto, mensaje: { tono: 'mal', texto: r.error } })
      return
    }
    const ign = r.ignorados.length ? `No se reconoció: ${r.ignorados.join(', ')}.` : undefined
    // Pegado a mano: el resultado se queda junto al texto; con el portapapeles basta el aviso.
    setZona(manual && ign ? { tipo: 'pegar', texto, mensaje: { tono: 'bien', texto: `Configuración aplicada. ${ign}` } } : null)
    avisar({
      titulo: 'Configuración aplicada',
      detalle: ign,
      tono: ign ? 'alerta' : 'bien',
      accion: {
        texto: 'Deshacer',
        alHacer: () => {
          cuidandoLaCaja(() => importarPrefs(antes))
        },
      },
    })
  }

  const pegar = async () => {
    try {
      const texto = await navigator.clipboard.readText()
      if (!texto.trim()) throw new Error('vacío')
      aplicar(texto)
    } catch {
      // Sin permiso para leer el portapapeles (o está vacío): se pega a mano.
      setZona({ tipo: 'pegar', texto: '' })
    }
  }

  return (
    <footer className="a-panel-pie">
      {zona && (
        <div className="a-panel-zona">
          <label htmlFor="panel-zona" className="a-etiqueta">
            {zona.tipo === 'copiar' ? 'No se pudo usar el portapapeles. Copia este texto a mano:' : 'Pega aquí la configuración y toca «Aplicar»:'}
          </label>
          <textarea
            id="panel-zona"
            name="configuracion"
            autoComplete="off"
            ref={area}
            rows={5}
            spellCheck={false}
            aria-invalid={zona.mensaje?.tono === 'mal' || undefined}
            aria-describedby={zona.mensaje ? 'panel-zona-mensaje' : undefined}
            readOnly={zona.tipo === 'copiar'}
            value={zona.texto}
            onChange={(e) => setZona({ ...zona, texto: e.target.value, mensaje: undefined })}
            onFocus={(e) => zona.tipo === 'copiar' && e.currentTarget.select()}
          />
          {zona.mensaje && (
            <p id="panel-zona-mensaje" role={zona.mensaje.tono === 'mal' ? 'alert' : 'status'} className="a-panel-mensaje" data-tono={zona.mensaje.tono}>
              {zona.mensaje.texto}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Boton tono="fantasma" talla="chico" onClick={() => setZona(null)}>
              Cerrar
            </Boton>
            {zona.tipo === 'pegar' && (
              <Boton tono="primario" talla="chico" disabled={!zona.texto.trim()} onClick={() => aplicar(zona.texto, true)}>
                Aplicar
              </Boton>
            )}
          </div>
        </div>
      )}
      <div className={cx('a-panel-acciones')}>
        <Boton tono="fantasma" talla="chico" onClick={reiniciar}>
          Restablecer
        </Boton>
        <Boton tono="secundario" talla="chico" onClick={copiar}>
          Copiar configuración
        </Boton>
        <Boton tono="secundario" talla="chico" onClick={pegar}>
          Pegar configuración
        </Boton>
      </div>
    </footer>
  )
}

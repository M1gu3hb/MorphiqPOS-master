import { Add01Icon, ArrowLeft01Icon, ArrowTurnBackwardIcon, ArrowTurnForwardIcon, GridViewIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState, type PointerEvent } from 'react'

import type { Forma } from '~/data/salon'
import { momento } from '~/momentos'
import { Enlace } from '~/site/router'
import { useSesion } from '~/site/sesion'
import { Ico, useMedia, vars } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { acomodar, anadir, girar, jalar, medidaDe, soltar, type Mesa } from './acomodo'
import { anadirEn, CASO, type Caso } from './casos'
import { Charola, FichaMesa, FichaSeccion, Quitada, Secciones } from './ficha'
import { Pestanas, SeccionQueVuela, Yema } from './pestanas'
import { PlanoSalon } from './plano'
import { ALTO, comoSeLlama, deLaPestana, sacar, siguiente, type Salon } from './salon'

// P06 · El editor de mesas. El plano queda donde está en la pantalla de Mesas; cambia lo de alrededor. Todo se guarda
// solo y se deshace con la flecha. Un solo botón negro: «Añadir mesa».

export default function EditorDeSalon() {
  const [v, setV] = useState<Caso>(CASO)
  const [antes, setAntes] = useState<readonly Salon[]>(CASO.antes ? [CASO.antes] : [])
  const [luego, setLuego] = useState<readonly Salon[]>([])
  const plano = useRef<HTMLDivElement>(null)
  /** En el teléfono, la sección que se ve. */
  const [aLaVista, setALaVista] = useState<string>()
  const angosto = useMedia('(max-width: 639px)')
  const { salon } = v
  // Lo que pasa ahora en cada mesa sale de la sesión, igual que en la pantalla de Mesas.
  const vivas = useSesion().mesas
  const enVivo = (m: Mesa): Mesa => ({ ...m, cocina: vivas.find((x) => x.n === m.n)?.cocina })
  const { secciones, alto, mesas, lugar } = deLaPestana(salon, v.pestana)
  const mesa = mesas.find((m) => m.n === v.elegida)
  const seccion = secciones.find((s) => s.id === v.seccion)
  const enTelefono = angosto ? (secciones.find((s) => s.id === (mesa?.zona ?? v.seccion ?? aLaVista)) ?? secciones[0]) : undefined

  /** Un cambio ya hecho: se guarda y se puede deshacer. */
  const guarda = (s: Salon, resto: Partial<Caso> = {}) => {
    setAntes((a) => [...a, salon])
    setLuego([])
    setV({ ...v, gesto: undefined, dedo: undefined, rastro: undefined, escribe: undefined, quitada: undefined, ...resto, salon: s })
  }
  const deshacer = () => {
    if (!antes.length) return
    momento('opcion')
    setLuego((l) => [salon, ...l])
    setV({ ...v, salon: antes.at(-1)!, quitada: undefined, elegida: undefined })
    setAntes((a) => a.slice(0, -1))
  }
  const rehacer = () => {
    if (!luego.length) return
    setAntes((a) => [...a, salon])
    setV({ ...v, salon: luego[0] })
    setLuego((l) => l.slice(1))
  }
  const cambiaMesa = (f: (m: Mesa) => Mesa) => guarda({ ...salon, mesas: salon.mesas.map((m) => (m.n === mesa?.n ? f(m) : m)) })
  // La sección donde se está: la de la mesa o la sección tocada; si no, la primera de la pestaña.
  const aqui = mesa?.zona ?? v.seccion ?? enTelefono?.id ?? secciones[0]?.id
  const alAnadir = (cual?: { forma: Forma; sillas: number }) => {
    momento('opcion')
    const n = siguiente(salon.mesas)
    guarda(cual ? { ...salon, mesas: anadir(salon.mesas, aqui, n, lugar[aqui], cual).mesas } : anadirEn(salon, aqui), { elegida: n, seccion: undefined })
  }

  /** Arrastrar una mesa o jalar su esquina. Mientras se mueve sólo se dibuja; se guarda una vez, al soltar. */
  const alPresionar = (e: PointerEvent<HTMLDivElement>) => {
    const quien = e.target as Element
    const asa = quien.closest('.sl-asa')
    const n = asa ? mesa?.n : Number(quien.closest<HTMLElement>('[data-mesa]')?.dataset.mesa)
    const caja = e.currentTarget.querySelector('.a-plano')!.getBoundingClientRect()
    const m = mesas.find((x) => x.n === n)
    if (!m) return
    const punto = (ev: { clientX: number; clientY: number }) => [((ev.clientX - caja.left) / caja.width) * 100, ((ev.clientY - caja.top) / caja.width) * 100] as const
    const [x0, y0] = punto(e)
    let ultimo: Partial<Caso> | null = null
    const mueve = (ev: globalThis.PointerEvent) => {
      const [x, y] = punto(ev)
      if (!ultimo && Math.hypot(x - x0, y - y0) < 0.7) return
      if (asa) ultimo = { salon: { ...salon, mesas: jalar(salon.mesas, m.n, m.w + x - x0, m.h + y - y0, lugar[m.zona]) }, elegida: m.n, gesto: { tipo: 'crece', n: m.n, de: m } }
      else {
        const [mx, my] = [m.x + x - x0, m.y + y - y0]
        const zona = secciones.find((s) => mx >= lugar[s.id].x0 && mx <= lugar[s.id].x1 && my >= lugar[s.id].y0 - 2 && my <= lugar[s.id].y1)?.id ?? m.zona
        const s = soltar(salon.mesas, m.n, mx, my, lugar[zona], zona)
        ultimo = { salon: { ...salon, mesas: s.mesas }, elegida: m.n, seccion: undefined, gesto: { tipo: 'mueve', n: m.n, x: mx, y: my, guias: s.guias } }
      }
      setV({ ...v, ...ultimo, rastro: salon.mesas })
    }
    const suelta = () => {
      removeEventListener('pointermove', mueve)
      if (ultimo?.salon) guarda(ultimo.salon, { elegida: m.n, seccion: undefined })
    }
    addEventListener('pointermove', mueve)
    addEventListener('pointerup', suelta, { once: true })
  }

  const nuevoPiso = () => {
    const nombre = `Piso ${salon.pestanas.length + 1}`
    const id = `p${Date.now()}`
    guarda({ ...salon, pestanas: [...salon.pestanas, { id, nombre, alto: ALTO }], secciones: [...salon.secciones, { id: `s${id}`, nombre, pestana: id }] }, { pestana: id, elegida: undefined, seccion: undefined, nombraPestana: true })
  }

  /** «Acomodar»: la sección donde se está; sin nada tocado, todas las que se ven. */
  const ordena = () => {
    momento('opcion')
    const cuales = mesa || seccion || enTelefono ? [aqui] : secciones.map((s) => s.id)
    guarda({ ...salon, mesas: cuales.reduce<readonly Mesa[]>((hechas, id) => acomodar(hechas, id, lugar[id]), salon.mesas) })
  }

  // En el teléfono la ficha tapa la mitad de abajo: la mesa tocada sube a donde se ve.
  useEffect(() => {
    if (!angosto || v.elegida === undefined) return
    const t = setTimeout(() => {
      const m = plano.current?.querySelector(`[data-mesa="${v.elegida}"]`)?.getBoundingClientRect()
      const tapa = document.querySelector('.sl-hueco-ficha')?.getBoundingClientRect().top ?? innerHeight
      if (m && m.bottom > tapa - 24) scrollBy({ top: m.bottom - tapa + 40, behavior: 'smooth' })
    }, 80)
    return () => clearTimeout(t)
  }, [angosto, v.elegida])

  const saca = v.gesto?.tipo === 'saca' ? v.gesto.id : undefined
  const junta = v.gesto?.tipo === 'junta' ? v.gesto.id : undefined
  const vuela = saca ?? junta
  const deQuien = vuela && salon.secciones.find((s) => s.id === vuela)
  const choca = v.escribe?.choca !== undefined ? salon.mesas.find((m) => m.n === v.escribe?.choca) : undefined

  const herramientas = (
    <div className="sl-herramientas">
      <button type="button" className="a-redondo" aria-label="Deshacer" disabled={!antes.length} onClick={deshacer}>
        <Ico icon={ArrowTurnBackwardIcon} size={18} />
      </button>
      <button type="button" className="a-redondo" aria-label="Rehacer" disabled={!luego.length} onClick={rehacer}>
        <Ico icon={ArrowTurnForwardIcon} size={18} />
      </button>
      {angosto ? (
        <button type="button" className="a-redondo sl-acomoda" aria-label="Acomodar" disabled={!mesas.length} onClick={ordena}>
          <Ico icon={GridViewIcon} size={18} />
        </button>
      ) : (
        <Boton tono="secundario" className="sl-acomoda" antes={GridViewIcon} disabled={!mesas.length} onClick={ordena}>
          Acomodar
        </Boton>
      )}
    </div>
  )

  const pestanas = (
    <Pestanas
      pestanas={salon.pestanas}
      valor={v.pestana}
      alCambiar={(pestana) => setV({ ...v, pestana, elegida: undefined, seccion: undefined, nombraPestana: false })}
      alNueva={nuevoPiso}
      ranura={saca && deQuien ? deQuien.nombre : undefined}
      seVa={junta}
      escribe={v.nombraPestana ? <span className="sl-pestana-nombre">{salon.pestanas.find((p) => p.id === v.pestana)?.nombre}</span> : undefined}
    />
  )

  const ficha = v.quitada ? (
    <Quitada nombre={v.quitada} alDeshacer={deshacer} />
  ) : mesa && !(v.gesto?.tipo === 'mueve' && !v.rastro) ? (
    <FichaMesa
      mesa={mesa}
      secciones={salon.secciones}
      escribe={v.escribe?.texto}
      choca={choca}
      dondeChoca={salon.secciones.find((s) => s.id === choca?.zona)?.nombre}
      alNombrar={() => setV({ ...v, escribe: { texto: comoSeLlama(mesa) } })}
      alCambiar={(c) => cambiaMesa((m) => (c.sillas ? { ...m, ...c, w: medidaDe(m.forma, c.sillas)[0], h: medidaDe(m.forma, c.sillas)[1], lados: undefined } : { ...m, ...c }))}
      alSeccion={(id) => {
        const destino = salon.secciones.find((s) => s.id === id)!
        const r = deLaPestana(salon, destino.pestana).lugar[id]
        guarda({ ...salon, mesas: soltar(salon.mesas, mesa.n, r.x1, r.y1, r, id).mesas }, { pestana: destino.pestana })
      }}
      alForma={(forma) => cambiaMesa((m) => ({ ...m, forma, sillas: Math.max(m.sillas, forma === 'larga' ? 6 : 1), w: medidaDe(forma, m.sillas)[0], h: medidaDe(forma, m.sillas)[1], lados: undefined }))}
      alGirar={() => cambiaMesa(girar)}
      alDuplicar={() => alAnadir({ forma: mesa.forma, sillas: mesa.sillas })}
      alQuitar={() => guarda({ ...salon, mesas: salon.mesas.filter((m) => m.n !== mesa.n) }, { elegida: undefined, quitada: mesa.nombre ?? `Mesa ${mesa.n}` })}
      alCerrar={() => setV({ ...v, elegida: undefined, escribe: undefined })}
    />
  ) : seccion ? (
    <FichaSeccion
      seccion={seccion}
      mesas={mesas.filter((m) => m.zona === seccion.id)}
      pestanas={salon.pestanas}
      sola={secciones.length === 1}
      alPestana={(id) => (id === 'suya' ? guarda(sacar(salon, seccion.id), { pestana: seccion.id }) : undefined)}
      alEncender={(si) => guarda({ ...salon, secciones: salon.secciones.map((s) => (s.id === seccion.id ? { ...s, apagada: !si } : s)) })}
      alCerrar={() => setV({ ...v, seccion: undefined })}
    />
  ) : (
    <Secciones secciones={secciones} mesas={mesas} reglas={Boolean(v.reglas)} alReglas={(reglas) => setV({ ...v, reglas })} alElegir={(id) => setV({ ...v, seccion: id })} alEncender={(id, si) => guarda({ ...salon, secciones: salon.secciones.map((s) => (s.id === id ? { ...s, apagada: !si } : s)) })} alNueva={() => undefined} />
  )

  const r = enTelefono && lugar[enTelefono.id]
  return (
    <div className="sl" data-ficha={mesa || seccion || v.quitada ? "" : undefined}>
      <Suelta i={0} className="sl-arriba">
        <div>
          <Enlace a="configuracion" className="a-etiqueta cf-regreso">
            <Ico icon={ArrowLeft01Icon} size={17} />
            Configuración
          </Enlace>
          <h1 className="mt-1.5 text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.02] font-light tracking-[-0.035em]">Mapa de mesas</h1>
        </div>
        <div className="sl-mandos">
          {v.red && (
            <p className="sl-red" role="status">
              {v.red === 'sin' ? 'Sin conexión' : 'No se guardó'}
              {v.red === 'fallo' && (
                <button type="button" onClick={() => setV({ ...v, red: undefined })}>
                  Reintentar
                </button>
              )}
            </p>
          )}
          {herramientas}
          {!(angosto && salon.pestanas.length === 1 && !saca) && pestanas}
        </div>
      </Suelta>
      <div className="sl-cuerpo">
        <Tarjeta i={0} className="p-5 sm:p-7" hueco="sl-tarjeta-plano">
          {enTelefono && secciones.length > 1 && (
            <div role="radiogroup" aria-label="Sección" className="sl-secciones-tel">
              {secciones.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={s.id === enTelefono.id} onClick={() => (setALaVista(s.id), setV({ ...v, seccion: undefined, elegida: undefined }))}>
                  {s.nombre}
                </button>
              ))}
              {salon.pestanas.length === 1 && (
                <button type="button" className="sl-piso-tel" onClick={nuevoPiso}>
                  <Ico icon={Add01Icon} size={16} />
                  Piso
                </button>
              )}
            </div>
          )}
          <div ref={plano} className="sl-marco" data-solo={r ? '' : undefined} style={r ? vars({ '--sl-x0': r.x0, '--sl-y0': r.y0, '--sl-w': r.x1 - r.x0, '--sl-h': r.y1 - r.y0 }) : undefined}>
            {v.carga ? (
              <Silueta />
            ) : (
              <PlanoSalon
                secciones={enTelefono ? [enTelefono] : secciones}
                lugares={lugar}
                alto={alto}
                mesas={(enTelefono ? mesas.filter((m) => m.zona === enTelefono.id) : mesas).map(enVivo)}
                elegida={v.elegida}
                seccion={enTelefono ? undefined : v.seccion}
                gesto={v.gesto}
                rastro={v.rastro}
                choca={v.escribe?.choca}
                escribe={v.escribe && <input key={v.escribe.texto} aria-label="Número o nombre" autoFocus defaultValue={v.escribe.texto} data-mal={choca ? '' : undefined} style={{ width: `${Math.max(3, v.escribe.texto.length * 0.52 + 1.5)}em` }} onFocus={(e) => e.currentTarget.setSelectionRange(99, 99)} />}
                alElegir={(m) => setV({ ...v, elegida: v.elegida === m.n ? undefined : m.n, seccion: undefined, quitada: undefined, escribe: undefined, gesto: undefined, dedo: undefined })}
                alElegirSeccion={(id) => setV({ ...v, seccion: v.seccion === id ? undefined : id, elegida: undefined })}
                alPresionar={alPresionar}
                alPrimera={() => alAnadir()}
              />
            )}
          </div>
        </Tarjeta>
        <div className="sl-columna">
          <Tarjeta i={1} className="sl-caja" hueco="sl-hueco-charola">
            <Charola alAnadir={alAnadir} enMano={v.gesto?.tipo === 'mueve' && !v.rastro ? mesa?.forma : undefined} />
          </Tarjeta>
          <Tarjeta i={1} silueta={false} className="sl-caja" hueco="sl-hueco-ficha">
            {ficha}
          </Tarjeta>
        </div>
      </div>
      {vuela && deQuien && <SeccionQueVuela nombre={deQuien.nombre} mesas={salon.mesas.filter((m) => m.zona === vuela)} sobre={saca ? '.sl-ranura' : '.sl-recibe'} />}
      <Yema dedo={v.dedo} />
    </div>
  )
}

/** Mientras llega: el plano en silueta, con sus mesas en su lugar de siempre. */
const Silueta = () => (
  <div className="sl-plano" style={vars({ '--sl-alto': ALTO })}>
    <div className="a-plano">
      {CASO.salon.mesas.slice(0, 22).map((m) => (
        <span key={m.n} className="a-hueso sl-silueta" data-forma={m.forma} style={{ left: `${m.x}%`, top: `${(m.y / ALTO) * 100}%`, width: `${m.w * 0.72}%`, height: `${((m.h * 0.72) / ALTO) * 100}%` }} />
      ))}
    </div>
  </div>
)

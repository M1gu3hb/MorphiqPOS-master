import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { Categoria } from '~/data/menu'
import type { Parte } from '~/maqueta/telefono-vivo'
import { momento } from '~/momentos'
import type { Tema } from '~/portal/colores'
import { puertaDeMuestra, type Momento, type Viste } from '~/portal/datos/puerta-de-muestra'
import { DE_FABRICA, type Ajustes } from '~/portal/datos/tipos'
import { COLOR_DE_CASA } from '~/portal/disenos'
import { cambiarDiseno, cambiarEstilo, cambiarVe, estiloDe, type DisenoId, type Guardado } from '~/portal/estilos'
import { Portal } from '~/portal/portal'
import { useCarta } from '~/site/carta'
import { alVerElPortal } from '~/site/datos/al-ver-el-portal'
import { MOTOR } from '~/site/datos/encendido'
import { llegoElPuesto, porqueNoHayPuesto } from '~/site/datos/puesto-del-motor'
import { useEnLinea } from '~/site/idavuelta'
import { useNegocio } from '~/site/negocio-vivo'
import { guardaPuesto, seccionesDeLaCarta, usePuesto, type Puesto } from '~/site/portal-qr'
import { usePrefs } from '~/site/prefs'
import { Enlace, navegar } from '~/site/router'
import { useVentaGuardada } from '~/site/venta-guardada'
import { Ico, useMedia } from '~/ui/base'
import { Cambia } from '~/ui/cambia'
import { Segmentado } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { TelefonoPortal } from '~/ui/telefono-portal'

import { PanelCarta } from './piezas/portal-carta'
import { alDiseno, PanelDiseno } from './piezas/portal-diseno'
import { PanelCuenta, PanelPedido, type Donde } from './piezas/portal-pedido'

// PORTAL QR (P08). El teléfono trae adentro el portal de verdad: lo que se cambia a la derecha se ve ahí, al momento, y él
// solo se pone en la parte que cambió. Primero se elige el diseño; lo demás son ajustes, cada uno en su lugar. Se guarda solo.

type Pestana = 'diseno' | 'carta' | 'pedido' | 'cuenta'
const PESTANAS: readonly { value: Pestana; label: string }[] = [
  { value: 'diseno', label: 'Diseño' },
  { value: 'carta', label: 'Carta' },
  { value: 'pedido', label: 'Pedido' },
  { value: 'cuenta', label: 'Cuenta' },
]

type Vista = 'carta' | 'mesa' | 'cuenta' | 'valorar'
type Muestra = { vista: Vista; parte: Parte; seccion?: Categoria; vez: number }
type Hacia = Partial<Omit<Muestra, 'vez'>>
const CARTA: Hacia = { vista: 'carta', parte: 'medio' }
const ARRIBA: Hacia = { vista: 'carta', parte: 'arriba' }
const DONDE: Record<Donde, Hacia> = { mesa: { vista: 'mesa', parte: 'abajo' }, cuenta: { vista: 'cuenta', parte: 'abajo' }, valorar: { vista: 'valorar', parte: 'medio' }, muelle: { vista: 'carta', parte: 'abajo' } }
const MOMENTO: Record<Vista, Momento> = { carta: 'pidiendo', mesa: 'pidiendo', cuenta: 'comiendo', valorar: 'pagada' }
const mismo = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Lo de cada pestaña, como viene recomendado. El saludo se queda: es suyo. */
const RECOMENDADO: Record<Exclude<Pestana, 'diseno'>, (p: Puesto) => Puesto> = {
  carta: (p) => {
    const { orden: _o, fuera: _f, ve = {}, ...c } = p.guardado.cambios
    return { ...p, colores: {}, guardado: { ...p.guardado, cambios: ve.calificar === undefined ? c : { ...c, ve: { calificar: ve.calificar } } } }
  },
  pedido: (p) => ({ ...p, puede: { ...p.puede, pide: DE_FABRICA.pide, confirma: DE_FABRICA.confirma, llamar: DE_FABRICA.llamar } }),
  cuenta: (p) => ({ ...p, puede: { ...p.puede, cuenta: DE_FABRICA.cuenta, propina: DE_FABRICA.propina }, guardado: cambiarVe(p.guardado, 'calificar', true) }),
}

/** Lo que no es lo de siempre, para verlo cuando se quiera: `?caso=cargando`. Igual que en el portal. */
const casoDe = () => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('caso'))

/** El último cambio: qué fue, cómo estaba y si este aparato lo dejó guardar. */
type Toque = { que: string; antes: Puesto; bien: boolean }

function useCambios(ensena: (x: Hacia) => void) {
  const a = usePuesto()
  const enLinea = useEnLinea()
  const [toque, setToque] = useState<Toque | null>(null)
  const cambia = (que: string, nuevo: Puesto, x: Hacia = CARTA) => {
    const bien = guardaPuesto(a, nuevo)
    setToque((t) => ({ que, antes: t?.que === que ? t.antes : a, bien }))
    if (!bien) momento('error')
    ensena(x)
  }
  const deshacer = () => {
    if (!toque) return
    momento('deshacer')
    guardaPuesto(a, { ...toque.antes, puede: { ...toque.antes.puede, encendido: a.puede.encendido } })
    setToque(null)
  }
  /** Lo que va junto al ajuste que se acaba de tocar. */
  const guardado = (que: string) => {
    if (toque?.que !== que) return null
    return (
      <span className="pq-guardado">
        {toque.bien ? <span>{enLinea ? 'Guardado' : 'Se guarda al volver'}</span> : <b role="alert">No se guardó</b>}
        <button type="button" onClick={toque.bien ? deshacer : () => setToque({ ...toque, bien: guardaPuesto(toque.antes, a) })}>
          {toque.bien ? 'Deshacer' : 'Reintentar'}
        </button>
      </span>
    )
  }
  return { a, toque, cambia, guardado, olvida: () => setToque(null) }
}

/** El teléfono con el portal adentro, vestido con lo que se va eligiendo. */
function Muestrario({ viste, m, tema, nombre }: { viste: Viste; m: Muestra; tema: Tema; nombre: string }) {
  const [puerta] = useState(() => puertaDeMuestra(viste))
  useLayoutEffect(() => puerta.viste(viste, MOMENTO[m.vista]), [puerta, viste, m.vista])
  const { encendido } = viste.puede
  const { diseno } = viste.guardado
  return (
    <figure className="pq-mesa" aria-label="Así lo ve el cliente en su teléfono">
      <TelefonoPortal negocio={nombre} apagado={!encendido} parte={m.parte} vez={m.vez} diseno={diseno} alCodigo={() => navegar('codigos')}>
        <Portal key={encendido ? diseno : 'no'} puerta={puerta} colorNegocio={COLOR_DE_CASA} tema={tema} lleva={{ vista: m.vista === 'valorar' ? 'carta' : m.vista, seccion: m.seccion, vez: m.vez }} />
      </TelefonoPortal>
    </figure>
  )
}

export default function PortalQR() {
  const n = useNegocio()
  const { propina } = useVentaGuardada()
  const carta = useCarta()
  const { version, tema: luz } = usePrefs()
  const [caso] = useState(casoDe)
  useEffect(alVerElPortal, [])
  const [pestana, setPestana] = useState<Pestana>('diseno')
  const [m, setM] = useState<Muestra>({ vista: 'carta', parte: 'arriba', vez: 0 })
  const ensena = (x: Hacia) => setM((p) => ({ ...p, seccion: undefined, parte: 'medio', ...x, vez: p.vez + 1 }))
  const { a, toque, cambia, guardado, olvida } = useCambios(ensena)
  /** Lo que se le hizo a cada diseño en esta visita: probar otro y regresar no lo pierde. */
  const probados = useRef<Partial<Record<DisenoId, Guardado>>>({})
  const { guardado: g, puede, colores } = a
  const e = estiloDe(g)
  const secciones = useMemo(() => (caso === 'sin-carta' ? [] : seccionesDeLaCarta()), [carta, caso])
  const cargando = caso === 'cargando' || (MOTOR && !llegoElPuesto())
  /** Sin platillos no hay qué enseñar: el portal espera apagado y dice por qué. */
  const sinCarta = !secciones.length && !cargando
  const encendido = puede.encendido && !sinCarta
  const movil = useMedia('(max-width: 699px)')

  const viste = useMemo<Viste>(
    () => ({
      guardado: g, colores, puede: { ...puede, encendido, propina: puede.propina && propina.activa && propina.elige !== 'caja', porcentajes: propina.sugeridas },
      negocio: { nombre: n.nombre, lugar: n.domicilio.split(',').slice(1).join(',').trim(), ...(n.logo && { logo: { claro: n.logo.claro, oscuro: n.logo.oscuro } }) },
      ...(cargando && { trayendo: true }),
    }),
    [a, encendido, n, cargando, propina],
  )

  const pinta = (que: string, nuevo: Guardado, x: Hacia = CARTA) => cambia(que, { ...a, guardado: nuevo }, x)
  const puedeSi = (que: keyof Ajustes, si: Partial<Ajustes>, donde: Donde) => cambia(que, { ...a, puede: { ...puede, ...si } }, DONDE[donde])
  const eligeDiseno = (d: DisenoId) => {
    momento('opcion')
    probados.current[g.diseno] = g
    const suyo = probados.current[d]
    const limpio = cambiarDiseno(g, d)
    // De lo que ya le había puesto a éste, sólo cómo se ve: el saludo y las secciones son los de ahora.
    const { logo: _l, portada: _p, saludo: _s, orden: _o, fuera: _f, ...visto } = suyo?.cambios ?? {}
    const ve = { ...visto.ve, ...limpio.cambios.ve }
    pinta('diseno', { diseno: d, cambios: { ...visto, ...limpio.cambios, ...(Object.keys(ve).length > 0 && { ve }) } }, ARRIBA)
  }
  const irA = (p: Pestana) => {
    setPestana(p)
    ensena(p === 'pedido' ? DONDE[puede.pide ? 'mesa' : 'muelle'] : p === 'cuenta' ? DONDE[puede.cuenta ? 'cuenta' : 'muelle'] : ARRIBA)
  }
  const enciende = (si: boolean) => {
    momento(si ? 'encender' : 'apagar')
    cambia('encendido', { ...a, puede: { ...puede, encendido: si } }, si ? ARRIBA : DONDE.muelle)
    olvida()
  }
  const recomendado = pestana === 'diseno' ? null : RECOMENDADO[pestana](a)

  const pies = (
    <div className="pq-pies">
      {encendido && recomendado && !mismo(recomendado, a) && (
        <button
          type="button"
          onClick={() => {
            momento('deshacer')
            cambia('vuelta', recomendado, pestana === 'cuenta' ? DONDE.cuenta : pestana === 'pedido' ? DONDE.mesa : CARTA)
          }}
        >
          Volver a lo recomendado
        </button>
      )}
      {pestana !== 'diseno' && guardado('vuelta')}
      <button type="button" className="pq-codigos" onClick={() => (momento('pantalla'), navegar('codigos'))}>
        Códigos de las mesas
        <Ico icon={ArrowRight01Icon} size={18} />
      </button>
    </div>
  )

  return (
    <div className="pq" data-version={version} data-tema={pestana} data-apagado={encendido ? undefined : ''}>
      <Suelta i={0} className="pq-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>Portal QR</h1>
        <label className="pq-encendido">
          <Interruptor activo={encendido} alCambiar={enciende} etiqueta="Portal encendido" disabled={sinCarta} />
          <span>{encendido ? 'Encendido' : 'Apagado'}</span>
        </label>
        {MOTOR && cargando && porqueNoHayPuesto() && (
          <p className="pq-porque" role="status">
            {porqueNoHayPuesto()}
          </p>
        )}
        {sinCarta && (
          <p className="pq-porque">
            Se enciende cuando tu carta tenga platillos.
            <button type="button" onClick={() => navegar('negocio')}>
              Poner platillos
              <Ico icon={ArrowRight01Icon} size={18} />
            </button>
          </p>
        )}
      </Suelta>
      <Muestrario key={cargando ? 'espera' : 'ya'} viste={viste} m={m} tema={luz} nombre={n.nombre} />
      <div className="pq-lado">
        <div className="pq-tapa" inert={!encendido || cargando} aria-busy={cargando}>
          <Tarjeta i={1} className="pq-panel">
            <Segmentado etiqueta="Qué parte del portal" opciones={PESTANAS} valor={pestana} alCambiar={irA} className="pq-temas" />
            {cargando ? (
              <div className="pq-huesos" aria-hidden>
                {[172, 46, 52, 46].map((alto, i) => (
                  <span key={i} className="a-hueso" style={{ height: alto }} />
                ))}
              </div>
            ) : (
              <Cambia key={pestana} className="pq-dentro">
                {pestana === 'diseno' && (
                  <PanelDiseno
                    g={g}
                    viste={viste}
                    colorNegocio={COLOR_DE_CASA}
                    tema={luz}
                    apartado={!mismo(alDiseno(g), g)}
                    guardado={guardado}
                    alElegir={eligeDiseno}
                    alPoner={(que, valor) => pinta(que, cambiarEstilo(g, que, valor), ARRIBA)}
                    alVolver={() => {
                      momento('deshacer')
                      delete probados.current[g.diseno]
                      pinta('vuelta', alDiseno(g))
                    }}
                  />
                )}
                {pestana === 'carta' && (
                  <PanelCarta
                    e={e}
                    secciones={secciones}
                    colores={colores}
                    tema={luz}
                    aqui={m.seccion ?? null}
                    guardado={guardado}
                    alSaludar={(v) => pinta('saludo', cambiarEstilo(g, 'saludo', v), ARRIBA)}
                    alVer={(id) => ensena({ vista: 'carta', seccion: id })}
                    alOrdenar={(o) => pinta('orden', cambiarEstilo(g, 'orden', mismo(o, secciones.map((s) => s.id)) ? [] : o), ARRIBA)}
                    alEsconder={(f) => pinta('fuera', cambiarEstilo(g, 'fuera', f), ARRIBA)}
                    alPintar={(id, hex) => {
                      momento('opcion')
                      const { [id]: _, ...otros } = colores
                      cambia('colores', { ...a, colores: hex ? { ...otros, [id]: hex } : otros }, { vista: 'carta', seccion: id })
                    }}
                    alEnsenar={(que, si) => pinta('ve', cambiarVe(g, que, si))}
                  />
                )}
                {pestana === 'pedido' && <PanelPedido puede={puede} guardado={guardado} alPoner={puedeSi} />}
                {pestana === 'cuenta' && <PanelCuenta puede={puede} propina={propina} califica={e.ve.calificar} guardado={guardado} alPoner={puedeSi} alCalificar={(si) => pinta('calificar', cambiarVe(g, 'calificar', si), DONDE[si ? 'valorar' : puede.cuenta ? 'cuenta' : 'muelle'])} />}
                {movil && encendido && pies}
              </Cambia>
            )}
          </Tarjeta>
        </div>
        {(!movil || !encendido) && pies}
      </div>
      <span role="status" className="sr-only">
        {toque?.bien ? 'Guardado' : ''}
      </span>
    </div>
  )
}

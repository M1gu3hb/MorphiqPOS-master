import { Cancel01Icon, Download04Icon, HelpCircleIcon, Logout03Icon, Moon02Icon, PreferenceHorizontalIcon, Settings01Icon, SmartPhone01Icon, Sun03Icon } from '@hugeicons/core-free-icons'

import { GUIAS } from '~/data/guias'
import { ganancia } from '~/sonido/gestor'
import { probarVibracion } from '~/sonido/tacto'
import { Ico } from '~/ui/base'
import { Menu, MenuBoton, MenuCasilla, MenuGrupo, MenuGrupoRadio, MenuLista, MenuOpcion, MenuRadio, MenuRaya, MenuRotulo } from '~/ui/menus'
import { MOVIMIENTOS, type Movimiento } from '~/tokens'

import { preguntaAntes } from './antes-de-salir'
import { bajarApk, nombreDeApp, pesoDe, useApk, useAppNativa } from './apk'
import { capacidades } from './capacidades'
import { verGuia } from './guias'
import { abrirPanel, alternarPanel, cerrarPanel, usePanelAbierto } from './panel/estado'
import { usePantallaCompleta } from './pantalla-completa'
import { MOTOR } from './datos/encendido'
import { useSoloLaVe } from './datos/puestos'
import { useModoAutomatico } from './modo-automatico'
import { salir, usePersona } from './persona'
import { movimientoForzado, setMovimiento, setPersonal, usePrefs } from './prefs'
import { instalar, useApp } from './pwa'
import { useRuta } from './router'
import { abrirPortada, configura, hayPortada, menuDe } from './configuracion'
import { calentarTema, girarTema } from './tema'

// LO QUE SE QUEDA A LA MANO: quién entró (y su salida), el tema y el engrane. Viven en la cabecera cuando la
// navegación va abajo y al pie de la barra lateral cuando va de lado: son las mismas piezas en dos sitios.
// `deLado`: sus menús salen hacia la derecha (el botón está pegado a la orilla izquierda, abajo).

/** El id del panel de personalización: el engrane dice con él a quién controla. */
export const ID_PANEL = 'a-panel-personalizacion'

const ORDEN_MOVIMIENTO: Movimiento[] = ['calma', 'normal', 'viva']

/**
 * Ajustes rápidos (3.4): el engrane es un menú líquido que crece desde él, con lo que se cambia a media
 * jornada (movimiento, pantalla completa y vibración), la app para instalar (en Android, la APK con su versión y,
 * debajo, la web app; dentro de la app, sólo la versión instalada), y la entrada al panel.
 * El tema se queda en su botón: es lo que más se toca y su giro sale de ahí.
 */
function AjustesRapidos({ deLado }: { deLado?: boolean }) {
  const { movimiento, vibracion, sonido } = usePrefs()
  const { hay: esDemostracion, prendido: viva, cambiando, nota, cambiar } = useModoAutomatico()
  /** Con el motor sus ventas son de verdad, y las borra quien puede. */
  const reinicia = !useSoloLaVe() && MOTOR
  const abierto = usePanelAbierto()
  const pantalla = usePantallaCompleta()
  const forzado = movimientoForzado()
  const app = useApp()
  const apk = useApk()
  const nativa = useAppNativa()
  // En Android se ofrece la app de verdad y, debajo y con voz más baja, la web app. Dentro de la app, nada de esto.
  const conApk = apk !== null && !app.enPuente
  const ruta = useRuta()
  // Vibración: marcada si este aparato vibra ahora con lo elegido; al marcarla con el sonido apagado, vibra siempre.
  const c = capacidades()
  const vibra = vibracion === 'siempre' || (vibracion === 'conSonido' && sonido !== 'apagado' && ganancia() > 0)
  return (
    <Menu>
      <MenuBoton id="a-engrane" redondo talla="chico" icono={PreferenceHorizontalIcon} aria-label={viva ? 'Demostración. Modo automático prendido' : 'Demostración'} data-nombre="Demostración" data-lado={deLado ? '' : undefined}>
        {viva && <span aria-hidden className="a-ronda" />}
      </MenuBoton>
      <MenuLista side={deLado ? 'right' : 'bottom'} align="end" className="min-w-60">
        {esDemostracion && (
          <>
            <MenuGrupo>
              <MenuRotulo>Demostración</MenuRotulo>
              <MenuCasilla value="viva" checked={viva} disabled={cambiando} onCheckedChange={(v) => cambiar(Boolean(v))} className="a-menu-fila-doble">
                <span>
                  Modo automático
                  <small>{nota}</small>
                </span>
              </MenuCasilla>
              {reinicia && <MenuOpcion onSelect={() => abrirPanel('automatico')}>Reiniciar ventas…</MenuOpcion>}
            </MenuGrupo>
            <MenuRaya />
          </>
        )}
        <MenuGrupo>
          <MenuRotulo>{forzado ? 'Movimiento · reducido por el sistema' : 'Movimiento'}</MenuRotulo>
          <MenuGrupoRadio value={movimiento} onValueChange={(m) => setMovimiento(m as Movimiento)}>
            {ORDEN_MOVIMIENTO.map((m) => (
              <MenuRadio key={m} value={m} disabled={forzado && m !== 'calma'}>
                {MOVIMIENTOS[m].nombre}
              </MenuRadio>
            ))}
          </MenuGrupoRadio>
        </MenuGrupo>
        {/* Lo que se prende o se apaga en este aparato va en su propio grupo, con su rótulo: pegado a «Movimiento»
            se leía como una opción más de esa lista. */}
        {(pantalla.disponible || c.vibrar || c.tactoIos) && (
          <>
            <MenuRaya />
            <MenuGrupo>
              <MenuRotulo>Este aparato</MenuRotulo>
              {pantalla.disponible && (
                <MenuCasilla value="pantalla" checked={pantalla.activa} disabled={pantalla.porF11} closeOnSelect className="a-menu-fila-doble" onCheckedChange={() => pantalla.alternar()}>
                  <span>
                    Pantalla completa
                    {pantalla.porF11 && <small>Se sale con F11</small>}
                  </span>
                </MenuCasilla>
              )}
              {(c.vibrar || c.tactoIos) && (
                <MenuCasilla
                  value="vibracion"
                  checked={vibra}
                  onCheckedChange={(v) => {
                    setPersonal('vibracion', v ? (ganancia() > 0 ? 'conSonido' : 'siempre') : 'apagada')
                    if (v) probarVibracion(2)
                  }}
                >
                  Vibración
                </MenuCasilla>
              )}
            </MenuGrupo>
          </>
        )}
        {conApk && (
          <>
            <MenuRaya />
            <MenuOpcion icono={Download04Icon} className="a-menu-fila-doble" onSelect={() => bajarApk(apk)}>
              <span>
                Descargar app (APK)
                <small className="tabular-nums">
                  Versión {apk.version} · {pesoDe(apk.bytes)}
                </small>
              </span>
            </MenuOpcion>
            {app.puedeInstalar && (
              <MenuOpcion className="a-menu-fila-menor" onSelect={() => void instalar()}>
                o instalar como web app
              </MenuOpcion>
            )}
          </>
        )}
        {!conApk && app.puedeInstalar && (
          <>
            <MenuRaya />
            <MenuOpcion icono={Download04Icon} onSelect={() => void instalar()}>
              Instalar app
            </MenuOpcion>
          </>
        )}
        {app.instalarAMano && (
          <>
            <MenuRaya />
            <MenuOpcion icono={SmartPhone01Icon} onSelect={() => abrirPanel('aparato')}>
              Instalar en el iPhone…
            </MenuOpcion>
          </>
        )}
        <MenuRaya />
        {GUIAS[ruta] && (
          <MenuOpcion icono={HelpCircleIcon} onSelect={() => verGuia(ruta)}>
            Guía de esta pantalla
          </MenuOpcion>
        )}
        <MenuOpcion icono={PreferenceHorizontalIcon} onSelect={() => (abierto ? cerrarPanel() : abrirPanel())}>
          {abierto ? 'Cerrar personalización' : 'Personalización…'}
        </MenuOpcion>
        {nativa && (
          <>
            <MenuRaya />
            {/* No es una opción: es el pie del menú (lo mismo, con más detalle, dice «Este aparato»). */}
            <p role="presentation" className="a-menu-rotulo a-menu-pie tabular-nums">
              App de {nombreDeApp(nativa.plataforma)} · versión {nativa.version}
            </p>
          </>
        )}
      </MenuLista>
    </Menu>
  )
}

/** La configuración del negocio: el engrane que la gente espera. Sale para gerencia, cuando hay algo que abrir. */
export function Configuracion({ deLado }: { deLado?: boolean }) {
  const ruta = useRuta()
  const persona = usePersona()
  const { deAqui, usadas } = menuDe(ruta)
  if (!configura(persona?.rol)) return null
  return (
    <Menu>
      <MenuBoton id="a-configuracion" redondo talla="chico" icono={Settings01Icon} aria-label="Configuración del negocio" data-nombre="Configuración" data-lado={deLado ? '' : undefined} />
      <MenuLista side={deLado ? 'right' : 'bottom'} align="end" className="min-w-60">
        <MenuGrupo>
          <MenuRotulo>Configuración</MenuRotulo>
          {deAqui.map((s) => (
            <MenuOpcion key={s.id} icono={s.icono} className="a-menu-fila-doble" onSelect={s.abrir}>
              <span>
                {s.nombre}
                <small>De esta pantalla</small>
              </span>
            </MenuOpcion>
          ))}
        </MenuGrupo>
        {deAqui.length > 0 && usadas.length > 0 && <MenuRaya />}
        {usadas.length > 0 && (
          <MenuGrupo>
            {usadas.map((s) => (
              <MenuOpcion key={s.id} icono={s.icono} onSelect={s.abrir}>
                {s.nombre}
              </MenuOpcion>
            ))}
          </MenuGrupo>
        )}
        {hayPortada && (
          <>
            <MenuRaya />
            <MenuOpcion icono={Settings01Icon} onSelect={abrirPortada}>
              Toda la configuración
            </MenuOpcion>
          </>
        )}
      </MenuLista>
    </Menu>
  )
}

/** El engrane: abre y cierra el panel de personalización, o los ajustes rápidos (según el panel → Menús). */
export function Engrane({ deLado }: { deLado?: boolean }) {
  const { cabecera } = usePrefs()
  const abierto = usePanelAbierto()
  if (cabecera === 'menu') return <AjustesRapidos deLado={deLado} />
  return (
    <button id="a-engrane" type="button" className="a-redondo" aria-label="Personalización" aria-haspopup="dialog" aria-expanded={abierto} aria-controls={ID_PANEL} onClick={alternarPanel}>
      <Ico icon={abierto ? Cancel01Icon : Settings01Icon} size={18} />
    </button>
  )
}

/** El tema: lo que más se toca, en su botón; el giro sale de él. */
export function BotonTema() {
  const { tema } = usePrefs()
  const oscuro = tema === 'dark'
  return (
    <button type="button" className="a-redondo" data-viaja="tema" aria-label={oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro cálido'} onPointerEnter={(e) => calentarTema(e.currentTarget)} onFocus={(e) => calentarTema(e.currentTarget)} onClick={(e) => girarTema(oscuro ? 'light' : 'dark', e.currentTarget)}>
      <Ico icon={oscuro ? Sun03Icon : Moon02Icon} size={18} />
    </button>
  )
}

/**
 * Quien entró, con su puesto, y su salida. Es la pieza a la que llega el saludo de la entrada (`data-puerta-pieza`)
 * y de la que vuelve al salir. En el teléfono y con la barra lateral plegada, sólo las iniciales.
 */
export function Quien({ deLado }: { deLado?: boolean }) {
  const p = usePersona()
  if (!p) return null
  return (
    <Menu>
      <MenuBoton data-puerta-pieza="persona" talla="chico" className="a-quien-boton" aria-label={`${p.nombre}, ${p.puesto.toLowerCase()}. Salir o cambiar de persona`}>
        <span className="a-quien">
          <span className="a-quien-inicial" aria-hidden>
            {p.iniciales}
          </span>
          <span className="a-quien-texto">
            <span className="a-quien-nombre">{p.corto}</span>
            <span className="a-quien-puesto">{p.puesto}</span>
          </span>
        </span>
      </MenuBoton>
      <MenuLista side={deLado ? 'right' : 'bottom'} align="end" className="min-w-56">
        <MenuGrupo>
          <MenuRotulo>
            {p.nombre} · {p.puesto}
          </MenuRotulo>
        </MenuGrupo>
        <MenuOpcion icono={Logout03Icon} onSelect={() => preguntaAntes(salir) || salir()}>
          Salir o cambiar de persona
        </MenuOpcion>
      </MenuLista>
    </Menu>
  )
}

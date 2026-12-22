import { Copy01Icon, Download04Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { probarVibracion } from '~/sonido/tacto'
import { avisar } from '~/ui/aviso'
import { Boton, BotonFuera, Segmentado } from '~/ui/controles'
import { FilaInterruptor } from '~/ui/entradas'
import { hojaDePrueba } from '~/ui/escpos'
import { alistarPapel, documentoPara, opcionesDe } from '~/ui/impresora'
import { LectorQr } from '~/ui/lector-qr'
import { ticketDeMuestra } from '~/ui/papeles'

import { pedirPermisoAvisos, probarAvisoFuera, usePermisoAvisos } from '../avisos-fuera'
import { capacidades, hayCamara, leeQrElSistema, type Capacidades } from '../capacidades'
import { compartir, ticketParaCompartir } from '../compartir'
import { usePantallaSostenida } from '../despierta'
import { setPersonal, usePrefs, type PantallaEncendida } from '../prefs'
import { mensajeDe, puente, type Ajustes, type Plataforma } from '../puente'
import { instalar, useApp } from '../pwa'
import { usePaletaPantalla } from '../router'
import { ANDROID_MINIMO, avisarDescarga, nombreDelArchivo, pesoDe, useApk } from '../apk'
import { Campo, Seccion } from './piezas'

// «Este aparato»: lo que este teléfono, tableta o computadora sabe hacer, con un «Probar» por función para las pruebas
// en aparatos reales (PLAN-APP.md, paso 2), y lo que se elige para él: instalar la app, con su ícono (en Android, la APK
// del canal con su versión y su tamaño y, debajo, la web app; dentro de la app, la versión instalada), la pantalla
// encendida y los avisos en segundo plano. «Copiar el informe» junta todo en un texto para pegarlo donde se anotan las
// pruebas.

type Dicho = { texto: string; tono?: 'alerta' }

const PANTALLAS: { value: PantallaEncendida; label: string }[] = [
  { value: 'no', label: 'No' },
  { value: 'cocina', label: 'En Cocina' },
  { value: 'turno', label: 'Todo el turno' },
]
const NOTA_PANTALLA: Record<PantallaEncendida, string> = {
  no: 'Se apaga cuando lo diga el aparato.',
  cocina: 'Cocina no deja que se apague mientras está abierta: la tableta de la cocina no se toca con las manos ocupadas.',
  turno: 'No se apaga en ninguna pantalla mientras el POS esté a la vista. Gasta más batería.',
}

type Puente = { version: string; plataforma: Plataforma; ajustes: Ajustes | null }

const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))
const nombreDeError = (e: unknown) => (e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '')

export function Aparato() {
  const app = useApp()
  const apk = useApk()
  const p = usePrefs()
  const permiso = usePermisoAvisos()
  const sostenida = usePantallaSostenida()
  const [c, setC] = useState<Capacidades>(capacidades)
  const [camara, setCamara] = useState<boolean | null>(null)
  const [dicho, setDicho] = useState<Record<string, Dicho>>({})
  const [leyendo, setLeyendo] = useState(false)
  const [conPuente, setConPuente] = useState<Puente | null>(null)
  const paraCompartir = useRef<ShareData | null>(null)
  const decir = (k: string, texto: string, tono?: 'alerta') => setDicho((d) => ({ ...d, [k]: { texto, tono } }))

  // Lo que se sabe sin pedir nada, y lo que tarda en saberse (el lector del sistema, la cámara, el puente).
  useEffect(() => {
    let vivo = true
    void leeQrElSistema().then(() => vivo && setC(capacidades()))
    void hayCamara().then((v) => vivo && setCamara(v))
    const b = puente()
    if (b) void Promise.all([b.version(), b.plataforma(), b.ajustes().catch(() => null)]).then(([version, plataforma, ajustes]) => vivo && setConPuente({ version, plataforma, ajustes }))
    if (c.compartir) void ticketParaCompartir(ticketDeMuestra()).then((d) => (paraCompartir.current = d))
    return () => void (vivo = false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const estadoApp = conPuente
    ? `Dentro de la app de ${conPuente.plataforma === 'windows' ? 'Windows' : 'Android'}, versión ${conPuente.version}.`
    : app.enPuente
      ? 'Dentro de la app de la caja.'
      : app.instalada
        ? 'Abierta como app, en su propia ventana.'
        : 'Abierta en el navegador.'
  const conApk = apk !== null && !app.enPuente
  const notaApp = `${estadoApp}${app.cuidada && !app.enPuente ? ' Lo que ya está abierto sigue funcionando sin internet.' : ''}`

  const pruebas = {
    vibrar: () => {
      const si = probarVibracion(3)
      decir('vibrar', si ? (c.vibrar ? 'Vibró: dos golpes, como un hito.' : 'Dos toques del motor háptico.') : 'No vibró.', si ? undefined : 'alerta')
    },
    compartir: async () => {
      const r = await compartir(paraCompartir.current ?? { title: 'MorphiqPOS', text: 'Prueba de compartir desde MorphiqPOS.' })
      decir('compartir', r === 'compartido' ? 'Se abrió la hoja de compartir y se mandó.' : r === 'cancelado' ? 'Se abrió la hoja de compartir (se canceló).' : 'No se pudo abrir la hoja de compartir.', r === 'no' ? 'alerta' : undefined)
    },
    bluetooth: async () => {
      try {
        const nav = navigator as unknown as { bluetooth: { requestDevice(o: object): Promise<{ name?: string }> } }
        const d = await nav.bluetooth.requestDevice({ acceptAllDevices: true })
        decir('bluetooth', `Eligió «${d.name ?? 'sin nombre'}».`)
      } catch (e) {
        decir('bluetooth', nombreDeError(e) === 'NotFoundError' ? 'Se abrió la lista de aparatos (no se eligió ninguno).' : 'No se pudo abrir la lista de aparatos.', nombreDeError(e) === 'NotFoundError' ? undefined : 'alerta')
      }
    },
    usb: async () => {
      try {
        const nav = navigator as unknown as { usb: { requestDevice(o: object): Promise<{ productName?: string }> } }
        const d = await nav.usb.requestDevice({ filters: [] })
        decir('usb', `Eligió «${d.productName ?? 'sin nombre'}».`)
      } catch (e) {
        decir('usb', nombreDeError(e) === 'NotFoundError' ? 'Se abrió la lista de aparatos (no se eligió ninguno).' : 'No se pudo abrir la lista de aparatos.', nombreDeError(e) === 'NotFoundError' ? undefined : 'alerta')
      }
    },
    serie: async () => {
      try {
        await (navigator as unknown as { serial: { requestPort(): Promise<unknown> } }).serial.requestPort()
        decir('serie', 'Eligió un puerto.')
      } catch (e) {
        decir('serie', nombreDeError(e) === 'NotFoundError' ? 'Se abrió la lista de puertos (no se eligió ninguno).' : 'No se pudo abrir la lista de puertos.', nombreDeError(e) === 'NotFoundError' ? undefined : 'alerta')
      }
    },
    nfc: async () => {
      try {
        type Lector = { scan(o: { signal: AbortSignal }): Promise<void>; onreading: ((e: { serialNumber: string }) => void) | null }
        const lector = new (window as unknown as { NDEFReader: new () => Lector }).NDEFReader()
        const corta = new AbortController()
        await lector.scan({ signal: corta.signal })
        decir('nfc', 'Acerca una etiqueta NFC…')
        let leyo = false
        lector.onreading = (e) => {
          leyo = true
          decir('nfc', `Leyó la etiqueta ${e.serialNumber || 'sin número'}.`)
          corta.abort()
        }
        window.setTimeout(() => {
          corta.abort()
          if (!leyo) decir('nfc', 'No se acercó ninguna etiqueta en 15 segundos (ya dejó de leer).', 'alerta')
        }, 15000)
      } catch {
        decir('nfc', 'No se pudo leer NFC (¿permiso, o el NFC del teléfono apagado?).', 'alerta')
      }
    },
    orientacion: async () => {
      const o = screen.orientation as ScreenOrientation & { lock(t: string): Promise<void> }
      try {
        await o.lock(o.type.startsWith('landscape') ? 'landscape' : 'portrait')
        decir('orientacion', `Fijada en ${o.type.startsWith('landscape') ? 'horizontal' : 'vertical'} por 5 segundos: gira el aparato.`)
        await esperar(5000)
        o.unlock()
        decir('orientacion', 'Se pudo fijar (ya se soltó).')
      } catch {
        decir('orientacion', 'No se pudo fijar: en Android, sólo instalada o en pantalla completa.', 'alerta')
      }
    },
    impresora: async () => {
      const b = puente()
      if (!b) return
      decir('impresora', 'Mandando la prueba…')
      try {
        // El mismo camino que los tickets: HTML a una de driver de Windows, bytes con los bloques del perfil a las demás.
        const perfil = (await b.ajustes().catch(() => null))?.perfil
        const o = opcionesDe(perfil)
        await alistarPapel(perfil)
        const r = await b.imprimir({ id: `prueba-${Date.now().toString(36)}`, documento: documentoPara(hojaDePrueba(o), perfil) })
        decir('impresora', r.ok ? `${r.estado === 'impreso' ? 'Impresa' : 'Mandada'}: ${o.columnas} columnas. Si la regla se parte, son menos.` : (r.mensaje ?? `No se imprimió (${r.codigo ?? 'error'}).`), r.ok ? undefined : 'alerta')
      } catch (e) {
        decir('impresora', mensajeDe(e), 'alerta')
      }
    },
    cajon: async () => {
      const b = puente()
      if (!b) return
      try {
        const r = await b.abrirCajon()
        decir('cajon', r.ok ? 'Se mandó el pulso al cajón.' : (r.mensaje ?? 'No se abrió.'), r.ok ? undefined : 'alerta')
      } catch (e) {
        decir('cajon', mensajeDe(e), 'alerta')
      }
    },
    avisos: async () => {
      decir('avisos', 'Sal del POS o bloquea la pantalla: llega en 5 segundos.')
      const si = await probarAvisoFuera(5000)
      decir('avisos', si ? 'Se mandó el aviso: ¿llegó?' : 'No se pudo mandar el aviso.', si ? undefined : 'alerta')
    },
  }

  const qr = c.qr === 'sistema' ? 'Del sistema' : c.qr === 'libreria' ? 'Con librería' : 'No'
  const perfil = conPuente?.ajustes?.perfil ?? null

  // El informe: el aparato, lo que tiene y lo que contestó cada prueba en esta visita.
  const copiarInforme = async () => {
    const si = (v: boolean) => (v ? 'sí' : 'no')
    const lineas = [
      'MorphiqPOS · informe de «Este aparato»',
      new Date().toLocaleString('es-MX'),
      navigator.userAgent,
      `Pantalla ${screen.width}×${screen.height} @${devicePixelRatio} · ventana ${innerWidth}×${innerHeight}`,
      `App: ${estadoApp}${app.cuidada ? ' Service worker activo.' : ''}`,
      `Vibrar: ${c.vibrar ? 'sí' : c.tactoIos ? 'toque de iPhone' : 'no'} · Pantalla encendida: ${si(c.pantalla)} · Compartir: ${si(c.compartir)} (archivos: ${si(c.compartirArchivos)})`,
      `Cámara: ${camara === null ? '?' : si(camara)} · QR: ${qr.toLowerCase()} · Avisos: ${permiso}`,
      `Bluetooth: ${si(c.bluetooth)} · USB: ${si(c.usb)} · Serie: ${si(c.serie)} · NFC: ${si(c.nfc)} · Orientación: ${si(c.orientacion)}`,
      `Puente: ${conPuente ? `${conPuente.plataforma} ${conPuente.version} · perfil ${perfil?.nombre ?? 'ninguno'}${c.puente?.capacidades?.length ? ` · ${c.puente.capacidades.join(', ')}` : ''}` : 'no'}`,
      ...Object.entries(dicho).map(([k, d]) => `Prueba ${k}: ${d.texto}`),
    ]
    try {
      await navigator.clipboard.writeText(lineas.join('\n'))
      avisar({ titulo: 'Informe copiado', detalle: 'Pégalo donde anotas las pruebas.', icono: Copy01Icon, tono: 'bien' })
    } catch {
      avisar({ titulo: 'No se pudo copiar el informe', detalle: 'El navegador no dejó usar el portapapeles.', tono: 'mal' })
    }
  }

  const activoAvisos = p.avisosFuera && permiso === 'concedido'

  return (
    <Seccion id="aparato" titulo="Este aparato" nota="Lo que este teléfono, tableta o computadora sabe hacer, con su prueba. Lo que eliges aquí se queda sólo en él.">
      <Campo nombre="La app" nota={notaApp}>
        <div className="a-app-instala">
          <IconoDeLaApp />
          <div>
            {conApk ? (
              // Android: la app de verdad, con su versión y su tamaño; debajo, y con voz más baja, la web app.
              <div className="a-apk">
                <BotonFuera href={apk.url} descargar={nombreDelArchivo(apk)} tono="primario" antes={Download04Icon} onClick={() => avisarDescarga(apk)}>
                  Descargar app (APK)
                </BotonFuera>
                <p className="a-etiqueta tabular-nums">
                  Versión {apk.version} · {pesoDe(apk.bytes)} · {ANDROID_MINIMO}
                </p>
                {app.puedeInstalar ? (
                  <button type="button" className="a-apk-otra" onClick={() => void instalar()}>
                    o instalar como web app
                  </button>
                ) : (
                  !app.instalada && <p className="a-etiqueta text-pretty">O instálala como web app: «Instalar app» o «Agregar a la pantalla de inicio», en el menú del navegador.</p>
                )}
              </div>
            ) : (
              app.puedeInstalar && (
                <Boton tono="primario" antes={Download04Icon} onClick={() => void instalar()}>
                  Instalar app
                </Boton>
              )
            )}
            {app.instalarAMano && (
              <ol className="a-pasos">
                <li>En Safari, toca Compartir (el cuadro con la flecha hacia arriba).</li>
                <li>Elige «Agregar a inicio».</li>
                <li>Deja prendido «Abrir como app web» y toca «Agregar».</li>
              </ol>
            )}
            {!conApk && !app.instalada && !app.enPuente && !app.puedeInstalar && !app.instalarAMano && <p className="a-etiqueta text-pretty">Para instalarla, usa «Instalar» o «Agregar a la pantalla de inicio» en el menú del navegador.</p>}
          </div>
        </div>
      </Campo>

      <Campo nombre="Pantalla encendida" nota={c.pantalla ? NOTA_PANTALLA[p.pantallaEncendida] : 'Este navegador no deja mantenerla encendida.'} extra={sostenida ? <output className="a-panel-valor">Encendida ahora</output> : undefined}>
        <Segmentado etiqueta="Pantalla encendida" opciones={PANTALLAS} valor={p.pantallaEncendida} alCambiar={(v) => setPersonal('pantallaEncendida', v)} talla="md" deshabilitado={!c.pantalla} />
      </Campo>

      <FilaInterruptor
        titulo="Avisar en segundo plano"
        nota={
          permiso === 'no'
            ? 'Este navegador no avisa con el POS en segundo plano. En iPhone, sólo con la app instalada.'
            : permiso === 'negado'
              ? 'El aparato no dio permiso. Actívalo en los ajustes del navegador para este sitio.'
              : 'Una comanda que entra o una mesa que llama llegan como aviso del sistema cuando el POS no está a la vista.'
        }
        activo={activoAvisos}
        disabled={permiso === 'no' || permiso === 'negado'}
        alCambiar={(v) => {
          if (!v) return setPersonal('avisosFuera', false)
          void pedirPermisoAvisos().then((r) => setPersonal('avisosFuera', r === 'concedido'))
        }}
      />

      <Campo nombre="Qué sabe hacer" nota="Cada prueba usa la función de verdad: puede pedir permiso o abrir una lista del sistema.">
        <ul className="a-aparato">
          <Fila nombre="Vibrar" hay={c.vibrar ? 'Sí' : c.tactoIos ? 'Un toque' : 'No'} si={c.vibrar || c.tactoIos} dicho={dicho.vibrar ?? { texto: c.vibrar ? 'Por peso: control, acción e hito. Se elige en Sonido → Vibración.' : c.tactoIos ? 'iPhone no vibra desde una página: un toque del motor háptico por golpe.' : 'Este aparato no vibra desde una página.' }} alProbar={pruebas.vibrar} />
          <Fila nombre="Compartir" hay={c.compartir ? (c.compartirArchivos ? 'Con imagen' : 'Texto') : 'No'} si={c.compartir} dicho={dicho.compartir ?? { texto: c.compartir ? 'El ticket de muestra, como en «Enviar por WhatsApp».' : 'Sin hoja de compartir: el envío se queda de ejemplo.' }} alProbar={pruebas.compartir} />
          <Fila nombre="Cámara y QR" hay={camara === false ? 'Sin cámara' : qr} si={c.qr !== null && camara !== false} dicho={dicho.qr ?? { texto: c.qr === null || camara === false ? 'Este aparato no tiene una cámara que la página pueda usar.' : c.qr === 'libreria' ? 'Lee con jsQR, que se baja al abrir el lector.' : 'Lee con el lector del sistema.' }} alProbar={() => setLeyendo(true)} />
          {permiso === 'concedido' && <Fila nombre="Avisos" hay="Sí" si dicho={dicho.avisos ?? { texto: 'Un aviso de prueba en 5 segundos, esté o no el POS a la vista.' }} alProbar={pruebas.avisos} />}
          <Fila nombre="Bluetooth" hay={c.bluetooth ? 'Sí' : 'No'} si={c.bluetooth} dicho={dicho.bluetooth ?? { texto: c.bluetooth ? 'Para imprimir sin la app (paso 3 del plan).' : 'Sin Bluetooth desde la página.' }} alProbar={pruebas.bluetooth} />
          <Fila nombre="USB" hay={c.usb ? 'Sí' : 'No'} si={c.usb} dicho={dicho.usb ?? { texto: c.usb ? 'Impresoras y cajones por cable.' : 'Sin USB desde la página.' }} alProbar={pruebas.usb} />
          <Fila nombre="Puerto serie" hay={c.serie ? 'Sí' : 'No'} si={c.serie} dicho={dicho.serie ?? { texto: c.serie ? 'Impresoras viejas y básculas.' : 'Sin puerto serie desde la página.' }} alProbar={pruebas.serie} />
          <Fila nombre="NFC" hay={c.nfc ? 'Sí' : 'No'} si={c.nfc} dicho={dicho.nfc ?? { texto: c.nfc ? 'Etiquetas en las mesas, como el QR.' : 'Sin NFC desde la página.' }} alProbar={pruebas.nfc} />
          <Fila nombre="Fijar orientación" hay={c.orientacion ? 'Sí' : 'No'} si={c.orientacion} dicho={dicho.orientacion ?? { texto: c.orientacion ? 'La tableta de cocina, siempre horizontal.' : 'No se puede fijar desde la página.' }} alProbar={pruebas.orientacion} />
          <Fila
            nombre="Impresora de la app"
            hay={c.puente ? 'Sí' : 'No'}
            si={Boolean(c.puente)}
            dicho={dicho.impresora ?? { texto: c.puente ? (perfil ? `«${perfil.nombre}»: imprime una regla y los acentos.` : 'La app no tiene impresora elegida.') : 'Sólo dentro de la app de Windows o de Android.' }}
            alProbar={pruebas.impresora}
          />
          {c.puente && <Fila nombre="Cajón de dinero" hay={perfil?.cajon ? 'Sí' : 'De fábrica'} si dicho={dicho.cajon ?? { texto: 'Manda el pulso del perfil de la app.' }} alProbar={pruebas.cajon} />}
        </ul>
      </Campo>

      <Campo nombre="Informe" nota="El aparato, lo que tiene y lo que contestó cada prueba, en un texto.">
        <Boton tono="secundario" talla="chico" antes={Copy01Icon} onClick={() => void copiarInforme()}>
          Copiar el informe
        </Boton>
      </Campo>

      <LectorQr
        abierto={leyendo}
        alCerrar={() => setLeyendo(false)}
        titulo="Probar el lector"
        nota="Apunta a cualquier QR: aquí sólo se lee."
        alLeer={(texto) => {
          decir('qr', `Leyó: ${texto.length > 80 ? `${texto.slice(0, 80)}…` : texto}`)
          window.setTimeout(() => setLeyendo(false), 700)
        }}
      />
    </Seccion>
  )
}

/**
 * El ícono de la app, como se ve en la pantalla de inicio. El que se instala es siempre el oficial (Uva); éste, que es
 * parte de la pantalla, sigue a su paleta y en oscuro es el de noche.
 */
function IconoDeLaApp() {
  const { paleta, tema } = usePrefs()
  const pantalla = usePaletaPantalla()
  const cual = tema === 'dark' ? 'noche' : (paleta ?? pantalla)
  return <img src={`/morphiqpos/assets/iconos/${cual === 'uva' ? 'icono-192.png' : `paletas/icono-${cual}.webp`}`} alt="Ícono de MorphiqPOS" width={64} height={64} draggable={false} decoding="async" className="a-app-icono" />
}

function Fila({ nombre, hay, si, dicho, alProbar }: { nombre: string; hay: string; si: boolean; dicho: Dicho; alProbar: () => void }) {
  return (
    <li className="a-capacidad">
      <div className="a-capacidad-texto">
        <p className="a-capacidad-nombre">{nombre}</p>
        <p role="status" className="a-capacidad-dice" data-tono={dicho.tono}>
          {dicho.texto}
        </p>
      </div>
      <span className="a-capacidad-hay" data-hay={si ? '' : undefined}>
        {hay}
      </span>
      <Boton tono="secundario" talla="chico" disabled={!si} onClick={alProbar} aria-label={`Probar ${nombre.toLowerCase()}`}>
        Probar
      </Boton>
    </li>
  )
}

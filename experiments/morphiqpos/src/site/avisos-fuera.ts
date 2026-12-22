import { useSyncExternalStore } from 'react'

import { prefs } from './prefs'

// Avisos del sistema con el POS en segundo plano (otra app, la pantalla bloqueada, otra pestaña): una comanda que
// entra o una mesa que llama también llegan como notificación del teléfono o de la computadora. Son avisos locales,
// los manda la página abierta; los que llegan con el POS cerrado del todo (push) necesitan servidor y quedan para
// después (PLAN-APP.md, paso 1.5).
//
// · Sólo si el panel lo pide («Este aparato» → «Avisar en segundo plano») y el aparato dio permiso. El permiso se pide
//   al prender esa opción, con el toque (iPhone sólo lo deja instalada y tras un toque).
// · Se mandan por el service worker (`showNotification`): Chrome en Android no acepta `new Notification()`. Al tocar
//   uno, el service worker trae el POS al frente en la pantalla del aviso (src/standalone/sw.js).
// · Con el POS a la vista no se manda nada: para eso están los avisos de la barra.

export type PermisoAvisos = 'concedido' | 'negado' | 'pregunta' | 'no'

const ICONO = '/morphiqpos/assets/iconos/icono-192.png'
const INSIGNIA = '/morphiqpos/assets/iconos/insignia-96.png'
const ALCANCE = '/morphiqpos'

const oyentes = new Set<() => void>()
const avisarCambio = () => oyentes.forEach((o) => o())

export function permisoAvisos(): PermisoAvisos {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !window.isSecureContext) return 'no'
  const p = Notification.permission
  return p === 'granted' ? 'concedido' : p === 'denied' ? 'negado' : 'pregunta'
}

export function usePermisoAvisos(): PermisoAvisos {
  return useSyncExternalStore(
    (f) => (oyentes.add(f), () => void oyentes.delete(f)),
    permisoAvisos,
    () => 'no' as PermisoAvisos,
  )
}

/** Pide el permiso (va dentro de un toque). */
export async function pedirPermisoAvisos(): Promise<PermisoAvisos> {
  if (permisoAvisos() !== 'pregunta') return permisoAvisos()
  try {
    await Notification.requestPermission()
  } catch {}
  avisarCambio()
  return permisoAvisos()
}

async function registro(): Promise<ServiceWorkerRegistration | null> {
  try {
    return (await navigator.serviceWorker.getRegistration(ALCANCE)) ?? null
  } catch {
    return null
  }
}

export type AvisoFuera = {
  titulo: string
  detalle?: string
  /** Adónde lleva al tocarlo (dentro de /morphiqpos). */
  url: string
  /** Uno nuevo con la misma etiqueta reemplaza al anterior en vez de apilarse. */
  etiqueta?: string
}

async function mostrar(a: AvisoFuera): Promise<boolean> {
  if (permisoAvisos() !== 'concedido') return false
  const reg = await registro()
  if (!reg) return false
  try {
    await reg.showNotification(a.titulo, {
      body: a.detalle,
      icon: ICONO,
      badge: INSIGNIA,
      tag: a.etiqueta,
      lang: 'es-MX',
      data: { url: a.url },
    })
    return true
  } catch {
    return false
  }
}

/** Si el POS no está a la vista y el panel lo pide, manda el aviso al sistema. Nunca lanza. */
export function avisarFuera(a: AvisoFuera) {
  if (typeof document === 'undefined' || document.visibilityState === 'visible' || !prefs().avisosFuera) return
  void mostrar(a)
}

/** ¿Hace falta seguir trabajando con la página oculta para poder avisar? (La comanda de ejemplo de Cocina.) */
export const avisaFuera = () => prefs().avisosFuera && permisoAvisos() === 'concedido'

/** Para el panel: un aviso de prueba en `ms`, esté o no a la vista (para salir de la app y ver que llega). */
export function probarAvisoFuera(ms = 5000): Promise<boolean> {
  return new Promise((listo) =>
    window.setTimeout(() => {
      void mostrar({ titulo: 'Entra comanda · Mesa 7', detalle: 'Aviso de prueba de MorphiqPOS', url: `${ALCANCE}/cocina`, etiqueta: 'prueba' }).then(listo)
    }, ms),
  )
}

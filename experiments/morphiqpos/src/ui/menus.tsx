import { Menu as MenuRaiz, MenuSubContent, MenuTrigger, type MenuProps } from '@ui-sdk/react/menu'
import { Popover, PopoverClose, PopoverTrigger, type PopoverProps } from '@ui-sdk/react/popover'
import { Select, SelectContent, SelectItem, SelectItemIcon, SelectItemIndicator, SelectList, SelectTrigger, SelectValue, SelectValueIcon } from '@ui-sdk/react/select'
import { createContext, useContext, useEffect, useRef, type ComponentProps, type CSSProperties, type ReactNode } from 'react'

import {
  GlassMenuCheckboxItem,
  GlassMenuContent,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
} from '@/components/liquid-glass/glass-menu'
import { GlassPopoverClose, GlassPopoverContent, GlassPopoverDescription, GlassPopoverTitle } from '@/components/liquid-glass/glass-popover'
import { GlassPopupAnchor, GlassPopupContext, GlassPopupSurface, spellLabel, useGlassPopup } from '@/components/liquid-glass/glass-popup'
import { momento } from '~/momentos'
import { useEfectivo } from '~/site/prefs'

import { cx, Ico, type IconoDe } from './base'
import { jalar } from './jalar'

// Menús líquidos (ronda 3, 3.4): los menús del kit que salen del propio botón, con la tipografía, la
// tinta y los tamaños del POS. No se edita el kit: se arman con sus piezas exportadas (`useGlassPopup`,
// el ancla y la superficie de `glass-popup`, y el contenido y las filas de cada menú).
//
//   · Menu (crecer, `GlassMenu`): el vidrio del botón se lanza hacia donde va el menú, lo pasa y vuelve.
//     Con `apertura="estirar"` es el de `GlassDropdownMenu`: la lista sale del botón por un cuello que
//     se adelgaza y se rompe.
//   · Desplegable (desplegar, `GlassPopover`): el botón mismo se vuelve la tarjeta, ahí donde está.
//   · Selector (estirar, `GlassSelect`): una lista para elegir un valor, con el cuello gotoso.
//
// Con «Menús de vidrio líquido» apagado (o apagado por Auto), en «calma» o sin WebGL2, todo es el mismo
// menú en un cristal sencillo del POS que aparece desde su botón (`a-menu-superficie[data-glass-off]`).

/**
 * Cuándo aterriza el vidrio de cada apertura, en ms (el velo entra entonces): con el tempo rápido del kit todas
 * llegan hacia los 250 ms; con el del kit, el menú que crece hacia los 0.6 s, el cuello hacia los 0.53 y la
 * tarjeta que se despliega hacia los 0.85.
 */
const ASIENTA = { crecer: [260, 600], estirar: [260, 540], desplegar: [260, 860] } as const
type Apertura = keyof typeof ASIENTA

/** Si el vidrio líquido de los menús está puesto: lo eligió el usuario, Auto no lo apagó y no hay calma. */
function useModo(apertura: Apertura, sencillo = false) {
  const e = useEfectivo()
  const liquido = !sencillo && e.menusLiquidos && e.movimiento !== 'calma'
  const rapido = e.tempoMenus === 'rapido'
  return {
    liquido,
    tempo: rapido ? ('quick' as const) : ('default' as const),
    modo: { liquido, velo: liquido && e.veloMenus, asienta: ASIENTA[apertura][rapido ? 0 : 1] },
  }
}
type ModoMenu = { liquido: boolean; velo: boolean; asienta: number }

/** Abrir y cerrar suenan (sonido/mapa.ts); lo que la pantalla escuche sigue igual. Si al cerrar ya sonó lo
 * elegido en el menú, el cierre calla (sonido/gestor.ts: lo de paso cede). */
function conSonido<A extends unknown[]>(propio?: (abierto: boolean, ...resto: A) => void) {
  return (abierto: boolean, ...resto: A) => {
    momento(abierto ? 'abrir' : 'cerrar')
    propio?.(abierto, ...resto)
  }
}
const Modo = createContext<ModoMenu>({ liquido: true, velo: true, asienta: 260 })

/** Lo que el contenido lleva según el modo: `data-glass-off` en cristal sencillo; `data-velo` y cuándo entra. */
function marcas<S>({ liquido, velo, asienta }: ModoMenu, style?: CSSProperties | ((estado: S) => CSSProperties | undefined)) {
  const propio = { '--a-asienta': `${asienta}ms` } as CSSProperties
  return {
    'data-glass-off': liquido ? undefined : '',
    'data-velo': velo ? '' : undefined,
    style: typeof style === 'function' ? (estado: S) => ({ ...propio, ...style(estado) }) : { ...propio, ...style },
  }
}

const FLECHA = (
  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="a-menu-flecha">
    <path d="m6 9 6 6 6-6" />
  </svg>
)

type Boton = {
  /** `chico`: 40 px, como `Boton talla="chico"`. */
  talla?: 'normal' | 'chico'
  /** Solo ícono: tan ancho como alto (lleva `aria-label`). */
  redondo?: boolean
  icono?: IconoDe
  /** La flecha que dice «aquí se abre algo». */
  flecha?: boolean
  className?: string
  children?: ReactNode
}

function Relleno({ icono, flecha, children, deletreo }: Pick<Boton, 'icono' | 'flecha' | 'children'> & { deletreo?: boolean }) {
  return (
    // Un solo elemento: la etiqueta se va cuando el vidrio sale de ella y vuelve cuando aterriza.
    <span className="a-menu-boton-texto">
      {icono && <Ico icon={icono} size={18} />}
      {deletreo ? spellLabel(children) : children}
      {flecha && FLECHA}
    </span>
  )
}

// ─── Menú (crecer o estirar) ────────────────────────────────────────────────

export function Menu({ apertura = 'crecer', sencillo, children, ...opciones }: MenuProps & { apertura?: 'crecer' | 'estirar'; /** Sin vidrio líquido: su botón no es de vidrio (`MenuDisparo`). */ sencillo?: boolean }) {
  const { liquido, tempo, modo } = useModo(apertura, sencillo)
  const popup = useGlassPopup({ opening: apertura === 'crecer' ? 'grow' : 'stretch', tempo })
  return (
    <MenuRaiz {...opciones} onOpenChange={conSonido(opciones.onOpenChange)}>
      <Modo.Provider value={modo}>
        <GlassPopupContext.Provider value={liquido ? popup : null}>{children}</GlassPopupContext.Provider>
      </Modo.Provider>
    </MenuRaiz>
  )
}

/** El botón cuyo vidrio se vuelve el menú. */
export function MenuBoton({ talla, redondo, icono, flecha, className, children, ...resto }: Boton & Omit<ComponentProps<typeof MenuTrigger>, 'children' | 'className' | 'render'>) {
  const popup = useContext(GlassPopupContext)
  return (
    <MenuTrigger data-glass-host="" data-talla={talla} data-redondo={redondo ? '' : undefined} className={cx('a-menu-boton', className)} {...resto}>
      {popup && <GlassPopupAnchor popup={popup} />}
      <Relleno icono={icono} flecha={flecha}>
        {children}
      </Relleno>
    </MenuTrigger>
  )
}

/**
 * El botón de un menú `sencillo`: no es de vidrio, se viste con las clases de quien lo usa (una parada de la
 * navegación, que ya va sobre el vidrio de la cápsula).
 */
export const MenuDisparo = MenuTrigger

/** El menú. `side` (abajo) y `align` (al inicio) dicen dónde queda junto a su botón; se voltea si no cabe. */
export function MenuLista({ className, style, children, ...resto }: ComponentProps<typeof GlassMenuContent>) {
  const modo = useContext(Modo)
  return (
    <GlassMenuContent {...marcas(modo, style)} className={cx('a-menu-superficie', className)} {...resto}>
      {children}
    </GlassMenuContent>
  )
}

/** Una acción: corre `onSelect` y cierra el menú. `destructive` la pinta del rojo del POS. */
export function MenuOpcion({ icono, className, children, ...resto }: { icono?: IconoDe; children?: ReactNode } & Omit<ComponentProps<typeof GlassMenuItem>, 'children'>) {
  return (
    <GlassMenuItem className={cx('a-menu-fila', className)} {...resto}>
      {icono && <Ico icon={icono} size={16} />}
      {children}
    </GlassMenuItem>
  )
}

export function MenuCasilla({ className, ...resto }: ComponentProps<typeof GlassMenuCheckboxItem>) {
  return <GlassMenuCheckboxItem className={cx('a-menu-fila', className)} {...resto} />
}

export const MenuGrupoRadio = GlassMenuRadioGroup

export function MenuRadio({ className, ...resto }: ComponentProps<typeof GlassMenuRadioItem>) {
  return <GlassMenuRadioItem className={cx('a-menu-fila', className)} {...resto} />
}

export const MenuGrupo = GlassMenuGroup

export function MenuRotulo({ className, ...resto }: ComponentProps<typeof GlassMenuLabel>) {
  return <GlassMenuLabel className={cx('a-menu-rotulo', className)} {...resto} />
}

export const MenuRaya = GlassMenuSeparator
export const MenuSub = GlassMenuSub

/** La fila que abre un submenú (al pasar, al presionar o con la flecha). */
export function MenuSubBoton({ icono, className, children, ...resto }: { icono?: IconoDe } & ComponentProps<typeof GlassMenuSubTrigger>) {
  return (
    <GlassMenuSubTrigger className={cx('a-menu-fila', className)} {...resto}>
      {icono && <Ico icon={icono} size={16} />}
      {children}
    </GlassMenuSubTrigger>
  )
}

/** El submenú: una tarjeta del mismo vidrio junto a su fila (o del cristal sencillo, sin vidrio). */
export function MenuSubLista({ className, style, children, ...resto }: ComponentProps<typeof GlassMenuSubContent>) {
  const modo = useContext(Modo)
  if (modo.liquido)
    return (
      <GlassMenuSubContent {...marcas(modo, style)} className={cx('a-menu-superficie', className)} {...resto}>
        {children}
      </GlassMenuSubContent>
    )
  return (
    <MenuSubContent data-glass-off="" style={style} sideOffset={14} alignOffset={-6} className={cx('a-menu-superficie a-menu-sub min-w-44 rounded-3xl p-1.5 text-[15px] outline-none', className)} {...resto}>
      <div className="flex flex-col">{children}</div>
    </MenuSubContent>
  )
}

// ─── Desplegable (el botón se vuelve la tarjeta) ────────────────────────────

/** `desde="top"`: el botón se lanza hacia abajo y la tarjeta baja a su lugar; por defecto sube desde abajo. */
export function Desplegable({ desde = 'bottom', children, ...opciones }: PopoverProps & { desde?: 'top' | 'bottom' }) {
  const { liquido, tempo, modo } = useModo('desplegar')
  const popup = useGlassPopup({ opening: 'morph', from: desde, tempo })
  return (
    <Popover {...opciones} onOpenChange={conSonido(opciones.onOpenChange)}>
      <Modo.Provider value={modo}>
        <GlassPopupContext.Provider value={liquido ? popup : null}>{children}</GlassPopupContext.Provider>
      </Modo.Provider>
    </Popover>
  )
}

export function DesplegableBoton({ talla, redondo, icono, flecha, className, children, ...resto }: Boton & Omit<ComponentProps<typeof PopoverTrigger>, 'children' | 'className' | 'render'>) {
  const popup = useContext(GlassPopupContext)
  return (
    <PopoverTrigger data-glass-host="" data-talla={talla} data-redondo={redondo ? '' : undefined} className={cx('a-menu-boton', className)} {...resto}>
      {popup && <GlassPopupAnchor popup={popup} />}
      {/* Al volver la tarjeta al botón, el texto regresa letra por letra (`spellLabel` del kit). */}
      <Relleno icono={icono} flecha={flecha} deletreo>
        {children}
      </Relleno>
    </PopoverTrigger>
  )
}

/**
 * La tarjeta. Con vidrio queda sobre su botón (`sobre="center"`, o desde su canto con `sobre="edge"`), como
 * la hace el kit; en cristal sencillo cae justo debajo del botón, a 8 px. Con `asa` (lo que dice al lector, «Cerrar la
 * comanda») se quita jalándola hacia abajo con el dedo, como una pestaña.
 */
export function DesplegableCaja({ sobre = 'center', side = 'bottom', asa, className, style, children, ...resto }: Omit<ComponentProps<typeof GlassPopoverContent>, 'over'> & { sobre?: 'center' | 'edge'; asa?: string }) {
  const modo = useContext(Modo)
  const liquido = modo.liquido
  return (
    <GlassPopoverContent
      {...marcas(modo, style)}
      over={liquido ? sobre : 'edge'}
      side={side}
      sideOffset={liquido ? undefined : 8}
      className={cx('a-menu-superficie a-desplegable', className)}
      {...resto}
    >
      {children}
      {asa && <Asa etiqueta={asa} />}
    </GlassPopoverContent>
  )
}

export function DesplegableTitulo({ className, ...resto }: ComponentProps<typeof GlassPopoverTitle>) {
  return <GlassPopoverTitle className={cx('a-desplegable-titulo', className)} {...resto} />
}
export function DesplegableNota({ className, ...resto }: ComponentProps<typeof GlassPopoverDescription>) {
  return <GlassPopoverDescription className={cx('a-desplegable-nota', className)} {...resto} />
}
export const DesplegableCerrar = GlassPopoverClose

/**
 * El asa de una tarjeta que sale de abajo en el teléfono: se jala hacia abajo desde ahí (o desde la lista, si está hasta
 * arriba) y se quita, como tocar afuera. También es su botón de cerrar: se toca, y lo leen el teclado y el lector.
 */
function Asa({ etiqueta }: { etiqueta: string }) {
  const boton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const caja = boton.current?.closest<HTMLElement>('[data-glass-popup]')
    if (!caja) return
    return jalar(caja, { cierra: () => boton.current?.click(), abierta: () => caja.hasAttribute('data-open') })
  }, [])
  return <PopoverClose ref={boton} data-asa="" aria-label={etiqueta} className="a-desplegable-asa" />
}

// ─── Selector (estirar) ─────────────────────────────────────────────────────

export type OpcionSelector<T extends string> = { value: T; label: string; icono?: IconoDe; disabled?: boolean }

/**
 * Elegir un valor de una lista que sale del botón por un cuello de vidrio que se adelgaza y se rompe (el
 * `GlassSelect` del kit, armado con sus piezas para llevar ícono, el ancho que pida la pantalla y la tinta del POS).
 */
export function Selector<T extends string>({
  etiqueta,
  opciones,
  valor,
  alCambiar,
  disabled,
  className,
}: {
  /** Nombre accesible del selector (el rótulo visible lo pone la pantalla). */
  etiqueta: string
  opciones: readonly OpcionSelector<T>[]
  valor: T
  alCambiar: (v: T) => void
  disabled?: boolean
  className?: string
}) {
  const { liquido, tempo, modo } = useModo('estirar')
  const popup = useGlassPopup({ matchWidth: true, tempo })
  return (
    <Select value={valor} onValueChange={(v: unknown) => typeof v === 'string' && alCambiar(v as T)} onOpenChange={conSonido()} disabled={disabled}>
      <SelectTrigger aria-label={etiqueta} data-glass-host="" className={cx('a-menu-boton a-selector', className)}>
        {liquido && <GlassPopupAnchor popup={popup} />}
        <span className="a-menu-boton-texto">
          <SelectValueIcon className="a-selector-icono" />
          <SelectValue />
        </span>
        {FLECHA}
      </SelectTrigger>
      <SelectContent data-glass-popup="" data-glass-skip="" {...marcas(modo)} sideOffset={10} className="a-menu-superficie group/glass rounded-3xl p-1.5 text-[15px] outline-none">
        {liquido && <GlassPopupSurface popup={popup} />}
        <SelectList className="a-desliza max-h-72 rounded-[18px] outline-none">
          {opciones.map((o, i) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled} style={{ '--glass-i': i } as CSSProperties} className="a-menu-fila a-selector-fila">
              {o.icono && (
                <SelectItemIcon>
                  <Ico icon={o.icono} size={16} />
                </SelectItemIcon>
              )}
              {o.label}
              <SelectItemIndicator className="ml-auto pl-4">
                <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </Select>
  )
}

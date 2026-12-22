import { HugeiconsIcon } from '@hugeicons/react'
import { AlarmClockIcon, ArchiveIcon, ChevronDownIcon, Clock01Icon, CopyIcon, Delete02Icon, EllipsisIcon, Flag02Icon, MoonIcon, PencilIcon, Share08Icon, SunriseIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState, type ComponentType, type ReactNode } from 'react'

import * as KitGroup from '@/components/liquid-glass/glass-button-group'
import * as KitMenu from '@/components/liquid-glass/glass-dropdown-menu'
import * as KitPopover from '@/components/liquid-glass/glass-popover'
import * as KitSelect from '@/components/liquid-glass/glass-select'
import * as LabGroup from '@/lab/popup-motion/glass-button-group'
import * as LabMenu from '@/lab/popup-motion/glass-dropdown-menu'
import * as LabPopover from '@/lab/popup-motion/glass-popover'
import * as LabSelect from '@/lab/popup-motion/glass-select'
import { Inline, column } from '@/site/chrome'

import { LabHead } from './lab-head'

// Los popups como los tiene el kit (antes) y como los tiene la copia del laboratorio en src/lab/popup-motion
// (después), lado a lado, sobre las mismas demos. Los archivos del kit no se tocan; la copia del laboratorio
// difiere por su glass-popup.tsx y por los valores de tune.ts. Del sitio original
// (src/routes/{-$locale}/popup-lab.tsx), en español; allá sólo existía en desarrollo.

type Kit = { Group: typeof KitGroup; Menu: typeof KitMenu; Popover: typeof KitPopover; Select: typeof KitSelect }
const KIT: Kit = { Group: KitGroup, Menu: KitMenu, Popover: KitPopover, Select: KitSelect }
const LAB: Kit = { Group: LabGroup, Menu: LabMenu, Popover: LabPopover, Select: LabSelect }

const T = {
  lead: 'Las mismas demos dos veces: a la izquierda, el kit tal como es; a la derecha, la copia del laboratorio (src/lab/popup-motion). Abre y cierra cada una en los dos lados. Los archivos del kit no se tocaron; cada cambio de abajo se puede tomar por separado.',
  before: 'Antes (kit)',
  after: 'Después (laboratorio)',
  changes: 'Qué cambia el laboratorio',
  where: 'Dónde',
}

// Cada cambio, qué corrige y dónde vive en la copia del laboratorio: uno se puede tomar sin los demás.
const CHANGES: { text: string; where: string }[] = [
  {
    text: '`over` (morph), apertura: el control conserva su vidrio al presionarlo. Su luz de presión sube con suavidad y se queda más tenue, en lugar de inundarlo de blanco en un solo cuadro.',
    where: 'tune.ts MORPH_GLOW (amount 1.4, riseSpeed 9)',
  },
  {
    text: '`over`, apertura: la etiqueta y sus íconos ya no desaparecen al presionar: una copia sobre la superficie se desvanece con un desenfoque mientras ésta crece (el popup vive en la capa superior, encima del control). Los íconos conservan su tamaño y su lugar.',
    where: 'glass-popup.tsx showGhost / placeGhost, tune.ts MORPH.labelOut, labelBlur',
  },
  {
    text: '`over`: la superficie y el control se leen como un solo cuerpo. La tarjeta sigue cuánto sobresale la superficie del control, la superficie lleva la misma mezcla y los dos se funden donde se tocan, así que el sombreado propio del control nunca se ve adentro como una segunda capa.',
    where: 'glass-popup.tsx card, blob.material, blob.k; tune.ts MORPH.melt',
  },
  {
    text: '`over`: mientras la superficie sigue redonda, la lista se encoge hasta caber dentro de ella, así que sus esquinas no se recortan.',
    where: 'glass-popup.tsx fitIn',
  },
  {
    text: '`over`, cierre: un solo fundido cruzado. La lista se desvanece mientras la etiqueta y los íconos aparecen, los dos siguiendo al vidrio en su regreso, sin una superficie blanca vacía en medio y sin repetir las letras al final.',
    where: 'glass-popup.tsx stepItems, carry (back); tune.ts MORPH.closeLabel, closeLabelEnd',
  },
  {
    text: '`over`: la superficie se abre con un resorte más calmado, así que no se infla en unos cuantos cuadros.',
    where: 'tune.ts MORPH.openSpeed 30 → 18',
  },
  {
    text: '`stretch` (Select, Dropdown Menu sin `over`): la lista se recorta al vidrio y entra mientras el panel crece, así que no se ve un panel blanco vacío. El cierre empieza de inmediato y la lista se desvanece de una sola pieza con el vidrio, en lugar de repetir antes su fila al revés.',
    where: 'glass-popup.tsx carry (stretch clip), rewind; tune.ts GOOEY.itemsAt, closeFade, closeNeckPace',
  },
  {
    text: 'Todos los popups: la luz de la apertura se derrama un poco más allá del borde de la superficie.',
    where: 'tune.ts GLOW.halo 0.35 → 0.5',
  },
]

const COLS = 11
const ROWS = 7
/** 1 alrededor del centro de la cuadrícula, bajando a 0 en su orilla. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

/** El escenario de una demo: la cuadrícula fina de la demo Press sobre el color plano del escenario, el control en medio. */
function Stage({ children, tall = false, top = false }: { children: ReactNode; tall?: boolean; top?: boolean }) {
  return (
    <div className={`relative isolate flex w-full justify-center overflow-hidden rounded-2xl bg-stage ${tall ? 'h-[30rem]' : 'h-96'} ${top ? 'items-start pt-16' : 'items-center'}`}>
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(11,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      {children}
    </div>
  )
}

function MenuItems({ kit }: { kit: Kit }) {
  const { GlassDropdownMenuItem: Item, GlassDropdownMenuSeparator: Separator } = kit.Menu
  return (
    <>
      <Item>
        <HugeiconsIcon icon={PencilIcon} />
        Cambiar nombre
      </Item>
      <Item>
        <HugeiconsIcon icon={CopyIcon} />
        Duplicar
      </Item>
      <Item>
        <HugeiconsIcon icon={Share08Icon} />
        Compartir
      </Item>
      <Separator />
      <Item destructive>
        <HugeiconsIcon icon={Delete02Icon} />
        Eliminar
      </Item>
    </>
  )
}

function ButtonGroupDemo({ kit }: { kit: Kit }) {
  const { GlassButtonGroup: Group, GlassButtonGroupItem: Item } = kit.Group
  const { GlassDropdownMenu: Menu, GlassDropdownMenuTrigger: Trigger, GlassDropdownMenuContent: Content } = kit.Menu
  return (
    <Stage>
      <Group aria-label="Mensaje">
        <Group>
          <Item aria-label="Archivar" className="px-0">
            <HugeiconsIcon icon={ArchiveIcon} />
          </Item>
          <Item aria-label="Reportar" className="px-0">
            <HugeiconsIcon icon={Flag02Icon} />
          </Item>
          <Item aria-label="Posponer" className="px-0">
            <HugeiconsIcon icon={Clock01Icon} />
          </Item>
        </Group>
        <Menu over="center">
          <Group>
            <Trigger asChild>
              <Item aria-label="Más" className="px-0">
                <HugeiconsIcon icon={EllipsisIcon} />
              </Item>
            </Trigger>
          </Group>
          <Content>
            <MenuItems kit={kit} />
          </Content>
        </Menu>
      </Group>
    </Stage>
  )
}

function MenuDemo({ kit, over }: { kit: Kit; over: boolean }) {
  const { GlassDropdownMenu: Menu, GlassDropdownMenuTrigger: Trigger, GlassDropdownMenuContent: Content } = kit.Menu
  return (
    <Stage top={!over}>
      <Menu over={over ? 'center' : undefined}>
        <Trigger className="h-12 px-6 text-[15px]">
          {over ? 'Opciones' : 'Acciones'}
          <HugeiconsIcon icon={ChevronDownIcon} className="opacity-60" />
        </Trigger>
        <Content>
          <MenuItems kit={kit} />
        </Content>
      </Menu>
    </Stage>
  )
}

const TIMES = [
  { id: 'hour', label: 'En una hora', icon: AlarmClockIcon },
  { id: 'tonight', label: 'Esta noche a las 8', icon: MoonIcon },
  { id: 'tomorrow', label: 'Mañana en la mañana', icon: SunriseIcon },
]

function PopoverDemo({ kit }: { kit: Kit }) {
  const { GlassPopover: Popover, GlassPopoverTrigger: Trigger, GlassPopoverContent: Content, GlassPopoverTitle: Title, GlassPopoverDescription: Description, GlassPopoverClose: Close } = kit.Popover
  const [picked, setPicked] = useState<string | null>(null)
  return (
    <Stage tall>
      <Popover>
        <Trigger>
          <HugeiconsIcon icon={AlarmClockIcon} />
          {TIMES.find((t) => t.id === picked)?.label ?? 'Recordarme'}
        </Trigger>
        <Content>
          <Title>Recordarme</Title>
          <Description>Te enviaremos una notificación y luego te dejaremos en paz.</Description>
          <div className="flex flex-col gap-1.5">
            {TIMES.map(({ id, label, icon }) => (
              <Close key={id} className="justify-start px-4" onClick={() => setPicked(id)}>
                <HugeiconsIcon icon={icon} />
                {label}
              </Close>
            ))}
          </div>
        </Content>
      </Popover>
    </Stage>
  )
}

const OPTIONS = [
  { value: 'standard', label: 'Estándar' },
  { value: 'express', label: 'Exprés' },
  { value: 'same-day', label: 'Mismo día' },
  { value: 'pickup', label: 'En tienda (cerrada hoy)', disabled: true },
]

function SelectDemo({ kit }: { kit: Kit }) {
  const [value, setValue] = useState<string | null>(null)
  const Select = kit.Select.GlassSelect
  return (
    <Stage>
      <Select label="Entrega" placeholder="Elige una velocidad" options={OPTIONS} value={value} onValueChange={setValue} />
    </Stage>
  )
}

const DEMOS: { name: string; Demo: ComponentType<{ kit: Kit }> }[] = [
  { name: 'Button Group · Dropdown Menu con `over`', Demo: ButtonGroupDemo },
  { name: 'Dropdown Menu · `over="center"`', Demo: (p) => <MenuDemo {...p} over /> },
  { name: 'Popover', Demo: PopoverDemo },
  { name: 'Dropdown Menu · `stretch`', Demo: (p) => <MenuDemo {...p} over={false} /> },
  { name: 'Select · `stretch`', Demo: SelectDemo },
]

/** La hoja de estilos que trae la copia del laboratorio (glass-popup.tsx, `<style href="liquid-glass-popup-lab">`). */
const LAB_SHEET = 'style[data-href~="liquid-glass-popup-lab"]'

export default function PopupLab() {
  // La copia del laboratorio trae su propia hoja de estilos, con los mismos selectores que la del kit. React nunca
  // quita una hoja así: al salir del laboratorio se apaga, para que no toque los popups del resto del sitio, y al
  // volver se enciende otra vez. (Aquí, como en el original, las dos conviven.)
  useEffect(() => {
    const sheet = document.querySelector<HTMLStyleElement>(LAB_SHEET)
    if (sheet) sheet.disabled = false
    return () => {
      const own = document.querySelector<HTMLStyleElement>(LAB_SHEET)
      if (own) own.disabled = true
    }
  }, [])

  return (
    <div className={`${column} flex flex-col gap-12 px-4 pt-6 pb-10 sm:px-6`}>
      <LabHead lab="popup-lab">
        <p className="max-w-[72ch] text-body-sm text-pretty text-muted-foreground">{T.lead}</p>
      </LabHead>
      {DEMOS.map(({ name, Demo }) => (
        <section key={name} className="flex flex-col gap-3">
          <h2 className="text-body font-semibold text-foreground">
            <Inline text={name} />
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-caption text-muted-foreground">{T.before}</span>
              <Demo kit={KIT} />
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-caption text-muted-foreground">{T.after}</span>
              <Demo kit={LAB} />
            </div>
          </div>
        </section>
      ))}
      <section className="flex max-w-3xl flex-col gap-4">
        <h2 className="text-body font-semibold text-foreground">{T.changes}</h2>
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-body-sm text-foreground marker:text-muted-foreground">
          {CHANGES.map((c) => (
            <li key={c.where}>
              <p>
                <Inline text={c.text} />
              </p>
              <p className="mt-0.5 text-caption text-muted-foreground">
                {T.where}: <code className="rounded-[5px] border border-border bg-muted px-1 py-px font-mono wrap-anywhere text-[0.92em] text-foreground">{c.where}</code>
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

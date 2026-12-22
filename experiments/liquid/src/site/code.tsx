import { HugeiconsIcon } from '@hugeicons/react'
import { CheckIcon, CopyIcon } from '@hugeicons/core-free-icons'
import { useState, useSyncExternalStore, type ReactNode } from 'react'

import { TextTabs, cx } from './ui'

// Código resaltado con su botón de copiar, y el comando de instalación del registro original.
// El resaltado es el del sitio de Liquid Glass UI: una pasada con comentarios, cadenas, etiquetas JSX,
// atributos y palabras clave.

const TSX = new RegExp(
  [
    String.raw`(?<comment>\/\/[^\n]*|\/\*[\s\S]*?\*\/)`,
    String.raw`(?<string>'[^'\n]*'|"[^"\n]*"|\`[^\`]*\`)`,
    String.raw`(?<=<\/?)(?<tag>[A-Za-z][\w.]*)`,
    String.raw`(?<attr>\b[a-zA-Z][\w-]*)(?==[{"'])`,
    String.raw`\b(?<keyword>import|from|export|const|let|function|return|type|default|true|false|null|undefined|new|async|await)\b`,
  ].join('|'),
  'g',
)
const BASH = /(?<comment>#[^\n]*)|(?<string>'[^'\n]*'|"[^"\n]*")|^(?<keyword>[\w-]+)/gm

export type CodeLang = 'tsx' | 'bash' | 'text'
export const langOf = (title?: string): CodeLang =>
  title === 'terminal' ? 'bash' : title === 'prompt' || title === 'instrucción' ? 'text' : 'tsx'

function highlight(code: string, lang: CodeLang): ReactNode[] {
  if (lang === 'text') return [code]
  const out: ReactNode[] = []
  let last = 0
  for (const m of code.matchAll(lang === 'bash' ? BASH : TSX)) {
    const kind = Object.entries(m.groups ?? {}).find(([, v]) => v !== undefined)?.[0]
    if (!kind || m.index === undefined) continue
    if (m.index > last) out.push(code.slice(last, m.index))
    out.push(
      <span key={m.index} className={`tok-${kind}`}>
        {m[0]}
      </span>,
    )
    last = m.index + m[0].length
  }
  out.push(code.slice(last))
  return out
}

/** Copia `text`. Una región de estado avisa «Copiado» a los lectores de pantalla; los iconos se funden. */
export function CopyButton({ text, className = '' }: { text: string; className?: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      return
    }
    setDone(true)
    setTimeout(() => setDone(false), 1400)
  }
  return (
    <>
      <button type="button" onClick={copy} aria-label="Copiar código" className={cx('press grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground', className)}>
        <span aria-hidden className="icon-swap">
          <HugeiconsIcon icon={CopyIcon} data-shown={!done} className="size-3.5" />
          <HugeiconsIcon icon={CheckIcon} data-shown={done} className="size-3.5" />
        </span>
      </button>
      <span role="status" className="sr-only">
        {done ? 'Copiado' : ''}
      </span>
    </>
  )
}

/** Código resaltado. `bare` quita el marco, para usarlo dentro de otra caja. */
export function CodeBlock({ code, title, bare = false, className = '' }: { code: string; title?: string; bare?: boolean; className?: string }) {
  return (
    <div className={cx('overflow-hidden bg-code', !bare && 'rounded-xl border border-border', className)}>
      {title && (
        <div className="flex h-10 items-center justify-between border-b border-border pr-1.5 pl-4">
          <span className="font-mono text-caption text-muted-foreground">{title}</span>
          <CopyButton text={code} />
        </div>
      )}
      <div className="relative">
        {!title && <CopyButton text={code} className="absolute top-2 right-2" />}
        <pre className="max-h-[520px] overflow-auto px-4 py-3.5 font-mono text-ui leading-[1.7] text-foreground">
          <code>{highlight(code, langOf(title))}</code>
        </pre>
      </div>
    </div>
  )
}

// ── Instalar con la CLI de shadcn desde el registro original ──
// Una sola elección para todo el sitio, recordada entre visitas.

export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun'] as const
export type PackageManager = (typeof PACKAGE_MANAGERS)[number]
const PM_KEY = 'morphiq-liquid-pm'
const REGISTRY = 'https://liquidglass.onemorethink.dev/r'

export const installCommand = (item: string, pm: PackageManager) => {
  const url = `${REGISTRY}/${item}.json`
  const run = { npm: 'npx', pnpm: 'pnpm dlx', yarn: 'yarn dlx', bun: 'bunx --bun' }[pm]
  return `${run} shadcn@4.24.1 add ${url}`
}

const pmListeners = new Set<() => void>()
const readPm = (): PackageManager => {
  try {
    const v = localStorage.getItem(PM_KEY)
    if ((PACKAGE_MANAGERS as readonly string[]).includes(v ?? '')) return v as PackageManager
  } catch {}
  return 'npm'
}
function setPm(pm: PackageManager) {
  try {
    localStorage.setItem(PM_KEY, pm)
  } catch {}
  pmListeners.forEach((l) => l())
}
const usePm = () =>
  useSyncExternalStore(
    (cb) => {
      pmListeners.add(cb)
      return () => pmListeners.delete(cb)
    },
    readPm,
    () => 'npm' as PackageManager,
  )

/** `npx shadcn add …` con pestañas npm / pnpm / yarn / bun y botón de copiar. */
export function InstallCommand({ item, className = '' }: { item: string; className?: string }) {
  const pm = usePm()
  const cmd = installCommand(item, pm)
  return (
    <div className={cx('min-w-0 overflow-hidden rounded-xl border border-border bg-code', className)}>
      <div className="flex h-10 items-center gap-1 border-b border-border pr-1.5 pl-2">
        <TextTabs size="sm" label="Gestor de paquetes" value={pm} onChange={setPm} options={PACKAGE_MANAGERS.map((k) => ({ value: k, label: <span className="font-mono">{k}</span> }))} />
        <CopyButton text={cmd} className="ml-auto" />
      </div>
      <div className="flex min-w-0 items-baseline gap-3 px-4 py-3">
        <span aria-hidden="true" className="font-mono text-ui text-muted-foreground select-none">
          $
        </span>
        <code className="min-w-0 flex-1 font-mono text-ui whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">{cmd}</code>
      </div>
    </div>
  )
}

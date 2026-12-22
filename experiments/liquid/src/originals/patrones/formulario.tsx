import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { useRef, useState, type FormEvent } from 'react'

import { cx } from '@/site/ui'

import { deny, warmPulse } from '../fx'
import { AppWindow, OptionChip } from '../parts'
import { Ico, RecipeSection, TextField, ToolbarLabel } from './kit'
import { PATTERNS } from './meta'

// 04 · Formulario con validación: al enviar con errores, `deny` hacia el primer campo inválido, con los
// mensajes aplicados en `change` (antes de la foto de la página) y el foco en ese campo.

type Campo = 'nombre' | 'empresa' | 'correo' | 'telefono' | 'rfc'
type Valores = Record<Campo, string>
type Errores = Partial<Record<Campo, string>>

const ORDEN: Campo[] = ['nombre', 'empresa', 'correo', 'telefono', 'rfc']

const CON_ERRORES: Valores = { nombre: 'Rodrigo Salinas', empresa: 'Logística del Bajío', correo: 'rodrigo@logisticabajio', telefono: '442 318 77', rfc: '' }
const BIEN: Valores = { nombre: 'Rodrigo Salinas', empresa: 'Logística del Bajío', correo: 'rodrigo@logisticabajio.mx', telefono: '442 318 7720', rfc: 'LBA190412QK3' }

const CAMPOS: { key: Campo; label: string; type?: string; mode?: 'email' | 'tel' | 'text'; auto?: string; note?: string; mono?: boolean }[] = [
  { key: 'nombre', label: 'Nombre completo', auto: 'name' },
  { key: 'empresa', label: 'Empresa', auto: 'organization' },
  { key: 'correo', label: 'Correo', type: 'email', mode: 'email', auto: 'email' },
  { key: 'telefono', label: 'Teléfono', type: 'tel', mode: 'tel', auto: 'tel', note: '10 dígitos, sin lada internacional' },
  { key: 'rfc', label: 'RFC', note: 'Para emitir sus facturas', mono: true },
]

/** Valida un campo; `undefined` si está bien. */
function revisa(key: Campo, value: string): string | undefined {
  const v = value.trim()
  switch (key) {
    case 'nombre':
      return v.split(/\s+/).filter(Boolean).length < 2 ? 'Escribe nombre y apellido.' : undefined
    case 'empresa':
      return v ? undefined : 'Escribe la empresa (o «Particular»).'
    case 'correo':
      if (!v) return 'Escribe un correo.'
      return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v) ? undefined : 'Al correo le falta el dominio, como .com o .mx.'
    case 'telefono': {
      const n = v.replace(/\D/g, '').length
      if (!n) return 'Escribe un teléfono.'
      return n === 10 ? undefined : `El teléfono lleva 10 dígitos; tiene ${n}.`
    }
    case 'rfc':
      if (!v) return 'Escribe el RFC: lo necesitas para facturarle.'
      return /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/i.test(v) ? undefined : 'El RFC lleva 12 o 13 caracteres, como LBA190412QK3.'
  }
}

function revisaTodo(valores: Valores): Errores {
  const errores: Errores = {}
  for (const key of ORDEN) {
    const error = revisa(key, valores[key])
    if (error) errores[key] = error
  }
  return errores
}

const CODE = `import { deny } from '@/originals/fx'

function enviar(event: FormEvent) {
  event.preventDefault()
  const errores = validar(valores)                 // en el orden de los campos
  const primero = CAMPOS.find((c) => errores[c])
  if (primero) {
    const campo = campos.current[primero]!
    // Los mensajes van en change: la página inclinada ya los trae.
    deny(campo, { strength: 0.9, page: 3, change: () => setErrores(errores) })
    campo.focus({ preventScroll: true })
    setIntentado(true)                              // desde aquí, revalida al escribir
    return
  }
  guardar(valores)
}

<input
  ref={(el) => void (campos.current.correo = el)}
  aria-invalid={!!errores.correo}
  aria-describedby="correo-error"
  className="border-border data-[fx-deny]:border-danger aria-invalid:border-danger"
/>
<p id="correo-error">{errores.correo}</p>`

export function Formulario() {
  const [valores, setValores] = useState<Valores>(CON_ERRORES)
  const [errores, setErrores] = useState<Errores>({})
  const [intentado, setIntentado] = useState(false)
  const [guardado, setGuardado] = useState<string | null>(null)
  const campos = useRef<Partial<Record<Campo, HTMLInputElement | null>>>({})
  const enviarRef = useRef<HTMLButtonElement>(null)

  const llenar = (v: Valores) => {
    setValores(v)
    setErrores({})
    setIntentado(false)
    setGuardado(null)
  }

  const cambia = (key: Campo, value: string) => {
    setValores((v) => ({ ...v, [key]: value }))
    setGuardado(null)
    // Después del primer envío, cada campo se revisa al escribir: el error se va en cuanto se corrige.
    if (intentado) setErrores((e) => ({ ...e, [key]: revisa(key, value) }))
  }

  const enviar = (event: FormEvent) => {
    event.preventDefault()
    const nuevos = revisaTodo(valores)
    const primero = ORDEN.find((key) => nuevos[key])
    if (primero) {
      const campo = campos.current[primero]
      setIntentado(true)
      setGuardado(null)
      if (!campo) return setErrores(nuevos)
      deny(campo, { strength: 0.9, page: 3, change: () => setErrores(nuevos) })
      campo.focus({ preventScroll: true })
      return
    }
    setErrores({})
    setIntentado(false)
    setGuardado(valores.nombre.trim().split(/\s+/)[0] ?? '')
  }

  const cuantos = Object.values(errores).filter(Boolean).length

  return (
    <RecipeSection
      meta={PATTERNS.formulario}
      code={CODE}
      file="nuevo-cliente.tsx"
      onReset={() => llenar(CON_ERRORES)}
      toolbar={
        <>
          <ToolbarLabel>Llenar</ToolbarLabel>
          <OptionChip selected={valores === CON_ERRORES} onClick={() => llenar(CON_ERRORES)}>
            Con errores
          </OptionChip>
          <OptionChip selected={valores === BIEN} onClick={() => llenar(BIEN)}>
            Bien
          </OptionChip>
        </>
      }
      hint="Toca «Guardar cliente»: la página da un tirón hacia el primer campo con error y el foco queda en él. Corrige y el mensaje se va solo."
    >
      <AppWindow title="CRM Morphiq" className="w-full max-w-[580px] overflow-clip!" bodyClassName="@container">
        <form noValidate onSubmit={enviar} className="flex flex-col">
          <div className="flex flex-col gap-5 px-5 pt-5 pb-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h3 className="text-body font-semibold text-foreground">Nuevo cliente</h3>
                <p className="text-caption text-muted-foreground">Todos los campos son obligatorios.</p>
              </div>
              {cuantos > 0 && (
                <p role="alert" className="shrink-0 rounded-full bg-danger/12 px-2.5 py-1 text-micro font-semibold text-danger">
                  {cuantos === 1 ? '1 campo por corregir' : `${cuantos} campos por corregir`}
                </p>
              )}
            </div>
            {guardado && (
              <p role="status" className="pat-in flex items-center gap-2.5 rounded-xl border border-ok/40 bg-ok/10 px-3.5 py-2.5 text-caption text-foreground">
                <Ico icon={CheckmarkCircle02Icon} size={18} className="text-ok" />
                <span>
                  <strong className="font-semibold">{guardado} ya está en tu cartera.</strong> Le llegará un correo de bienvenida.
                </span>
              </p>
            )}
            <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 @md:grid-cols-2">
              {CAMPOS.map(({ key, label, type, mode, auto, note, mono }) => (
                <TextField
                  key={key}
                  ref={(el) => void (campos.current[key] = el)}
                  label={label}
                  type={type}
                  inputMode={mode}
                  autoComplete={auto}
                  spellCheck={false}
                  value={valores[key]}
                  onChange={(e) => cambia(key, e.target.value)}
                  error={errores[key]}
                  note={note}
                  className={cx(key === 'rfc' && '@md:col-span-2')}
                  inputClassName={cx('data-[fx-deny]:border-danger', mono && 'font-mono tracking-[0.04em] uppercase')}
                />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
            <button
              type="button"
              onClick={() => llenar(CON_ERRORES)}
              className="press h-10 rounded-full px-4 text-ui font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Cancelar
            </button>
            <button
              ref={enviarRef}
              type="submit"
              onPointerEnter={() => {
                const primero = ORDEN.find((key) => revisa(key, valores[key]))
                const campo = primero && campos.current[primero]
                if (campo) warmPulse(campo)
              }}
              className="press h-10 rounded-full bg-brand px-5 text-ui font-semibold text-white hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Guardar cliente
            </button>
          </div>
        </form>
      </AppWindow>
    </RecipeSection>
  )
}

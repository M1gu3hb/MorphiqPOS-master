import { useRef, useState } from 'react'

import { GlassActionButton } from '@/components/liquid-glass'
import { cx } from '@/site/ui'

import { TONE_COLORS, deny, warmTurn } from '../fx'
import { hora } from '../mx'
import { AppWindow, OptionChip } from '../parts'
import { RecipeSection, TextField, ToolbarLabel, wait } from './kit'
import { PATTERNS } from './meta'

// 01 · Guardar con peso: GlassActionButton con `sweep`. La página se inclina hacia el botón mientras
// el servidor responde y, al confirmarse, una ola verde sale del botón con «Todo guardado» detrás.

type Datos = { razon: string; rfc: string; cp: string; correo: string; serie: string; uso: string }
type Campo = keyof Datos

const GUARDADO: Datos = {
  razon: 'Café Tlacuache S.A. de C.V.',
  rfc: 'CTA190415KX2',
  cp: '06700',
  correo: 'facturas@cafetlacuache.mx',
  serie: 'A',
  uso: 'G03 · Gastos en general',
}
/** Lo que se editó y aún no se guarda: tres cambios. */
const BORRADOR: Datos = { ...GUARDADO, cp: '06760', correo: 'facturacion@cafetlacuache.mx', serie: 'CT' }

const CAMPOS: { key: Campo; label: string; wide?: boolean; mono?: boolean }[] = [
  { key: 'razon', label: 'Razón social', wide: true },
  { key: 'rfc', label: 'RFC', mono: true },
  { key: 'cp', label: 'Código postal fiscal', mono: true },
  { key: 'correo', label: 'Correo para facturas', wide: true },
  { key: 'serie', label: 'Serie de facturas', mono: true },
  { key: 'uso', label: 'Uso de CFDI por omisión' },
]

const CODE = `import { useRef } from 'react'
import { GlassActionButton } from '@/components/liquid-glass'
import { TONE_COLORS, deny, warmTurn } from '@/originals/fx'

export function GuardarCambios({ datos, onGuardado }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  return (
    <div ref={caja}>
      <GlassActionButton
        material="tinted"
        className="bg-brand text-white data-[state=success]:bg-[#0e9f6e]"
        pendingLabel="Guardando"
        successLabel="Guardado"
        errorLabel="No se guardó · Reintentar"
        resetKey={datos}                       // editar otra vez regresa el botón
        onPointerEnter={(e) => warmTurn(e.currentTarget)}
        onFocus={(e) => warmTurn(e.currentTarget)}
        onAction={() => api.guardarDatosFiscales(datos)}   // la página espera inclinada
        onActionError={() =>
          // Un cuadro después: el giro ya soltó la página.
          requestAnimationFrame(() => {
            const boton = caja.current?.querySelector('button')
            if (boton) deny(boton, { strength: 0.8, page: 3 })
          })
        }
        sweep={{
          from: 'center',                      // un anillo que sale del botón
          colors: TONE_COLORS.exito,
          tune: { strike: 1.85, beat: 140 },
          change: () => onGuardado(new Date()), // «Todo guardado · 13:24», detrás de la ola
        }}
      >
        Guardar cambios
      </GlassActionButton>
    </div>
  )
}`

export function Guardar() {
  const [datos, setDatos] = useState<Datos>(BORRADOR)
  const [guardado, setGuardado] = useState<Datos>(GUARDADO)
  const [hecho, setHecho] = useState<string | null>(null)
  const [fallo, setFallo] = useState(false)
  const [falla, setFalla] = useState(false)
  // Cada edición (y cada reinicio) regresa el botón a su estado inicial.
  const [version, setVersion] = useState(0)
  const caja = useRef<HTMLDivElement>(null)

  const cambios = CAMPOS.filter(({ key }) => datos[key] !== guardado[key]).length

  const editar = (key: Campo, value: string) => {
    setDatos((d) => ({ ...d, [key]: value }))
    setHecho(null)
    setFallo(false)
    setVersion((v) => v + 1)
  }
  const reiniciar = () => {
    setDatos(BORRADOR)
    setGuardado(GUARDADO)
    setHecho(null)
    setFallo(false)
    setVersion((v) => v + 1)
  }
  const guardar = async () => {
    setFallo(false)
    await wait(1100)
    if (falla) throw new Error('El servidor no respondió')
  }
  const negar = () => {
    setFallo(true)
    // Un cuadro después: el giro ya soltó la página, y el «no» puede recogerla hacia el botón.
    requestAnimationFrame(() => {
      const boton = caja.current?.querySelector('button')
      if (boton) deny(boton, { strength: 0.8, page: 3 })
    })
  }

  const estado = fallo
    ? { dot: 'bg-danger', text: 'No se guardó: el servidor no respondió. Tus cambios siguen aquí.' }
    : hecho
      ? { dot: 'bg-ok', text: `Todo guardado · ${hecho}` }
      : cambios > 0
        ? { dot: 'bg-[#e08600] dark:bg-[#ffbf3d]', text: cambios === 1 ? '1 cambio sin guardar' : `${cambios} cambios sin guardar` }
        : { dot: 'bg-ok', text: 'Sin cambios' }

  return (
    <RecipeSection
      meta={PATTERNS.guardar}
      code={CODE}
      file="guardar-cambios.tsx"
      onReset={reiniciar}
      toolbar={
        <>
          <ToolbarLabel>Servidor</ToolbarLabel>
          <OptionChip selected={!falla} onClick={() => setFalla(false)}>
            Responde
          </OptionChip>
          <OptionChip selected={falla} onClick={() => setFalla(true)}>
            Falla
          </OptionChip>
        </>
      }
      hint="Toca «Guardar cambios». Con «Falla», el botón dice qué pasó y que tocarlo otra vez reintenta."
    >
      <AppWindow title="Ajustes del negocio" className="w-full max-w-[580px] overflow-clip!" bodyClassName="@container">
        <div className="flex flex-col gap-5 px-5 pt-5 pb-6">
          <div className="flex flex-col gap-1">
            <h3 className="text-body font-semibold text-foreground">Datos fiscales</h3>
            <p className="text-caption text-muted-foreground">Aparecen en tus facturas y en los tickets que pidan factura.</p>
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 @md:grid-cols-2">
            {CAMPOS.map(({ key, label, wide, mono }) => {
              const cambiado = datos[key] !== guardado[key]
              return (
                <div key={key} className={cx('relative', wide && '@md:col-span-2')}>
                  <TextField
                    label={label}
                    value={datos[key]}
                    onChange={(e) => editar(key, e.target.value)}
                    spellCheck={false}
                    inputClassName={cx(mono && 'font-mono tracking-[0.02em]')}
                  />
                  {cambiado && (
                    <span className="absolute top-0 right-0 inline-flex items-center gap-1 text-micro font-medium text-[#b26b00] dark:text-[#ffbf3d]">
                      <span aria-hidden className="size-1.5 rounded-full bg-current" />
                      Editado
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border px-5 py-3.5">
          <p aria-live="polite" className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-caption text-muted-foreground">
            <span aria-hidden className={cx('mt-[5px] size-1.5 shrink-0 rounded-full', estado.dot)} />
            <span className="text-pretty">{estado.text}</span>
          </p>
          <div ref={caja}>
            <GlassActionButton
              material="tinted"
              // Nombre exacto: el estado (Guardando, Guardado, el error) lo anuncia el botón aparte.
              aria-label="Guardar cambios"
              className="bg-brand text-white data-[state=success]:bg-[#0e9f6e]"
              pendingLabel="Guardando"
              successLabel="Guardado"
              errorLabel="No se guardó · Reintentar"
              resetKey={version}
              onPointerEnter={(e) => warmTurn(e.currentTarget)}
              onFocus={(e) => warmTurn(e.currentTarget)}
              onAction={guardar}
              onActionError={negar}
              sweep={{
                from: 'center',
                colors: TONE_COLORS.exito,
                tune: { strike: 1.85, beat: 140 },
                change: () => {
                  setGuardado(datos)
                  setHecho(hora())
                },
              }}
            >
              Guardar cambios
            </GlassActionButton>
          </div>
        </div>
      </AppWindow>
    </RecipeSection>
  )
}

import { Add01Icon, ArrowDown01Icon, ArrowUp01Icon, Delete02Icon, MoreHorizontalIcon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { CATEGORIAS, type Categoria } from '~/data/menu'
import { momento } from '~/momentos'
import { editorDelMotor } from '~/site/carta'
import { despues } from '~/site/datos/gesto'

import { avisar } from '../aviso'
import { Ico } from '../base'
import { Boton } from '../controles'
import { TextoEnSuLugar, type Deshacer } from '../en-su-lugar'
import { CAMPO } from '../entradas'
import { Hoja } from '../hoja'
import { Menu, MenuDisparo, MenuLista, MenuOpcion } from '../menus'
import { Motivos } from '../motivos'

// LAS SECCIONES DE LA CARTA, donde ya se leen: el nombre se corrige en su cabecera, su menú la sube, la baja o la quita, y al final
// de la lista se agrega otra. Sólo con el motor: en la demostración son fijas.

type Seccion = (typeof CATEGORIAS)[number]
/** Lo más largo que acepta el servidor. */
const LARGO = 40
/** Con platillos falta decir a cuál pasan: `pregunta` es lo que contesta el servidor. */
export type PorQuitar = Seccion & Readonly<{ pregunta: string }>

export function CabeceraDeSeccion({ c, alQuitar, d }: { c: Seccion; alQuitar: (c: Seccion) => void; d: Deshacer }) {
  const n = CATEGORIAS.findIndex((x) => x.id === c.id)
  const mueve = (antesDe: Categoria | null) => {
    d.anota(editorDelMotor().moverSeccion(c.id, antesDe))
    momento('opcion')
  }
  return (
    <div className="flex items-end gap-1">
      <h3 className="a-grupo-cab a-etiqueta min-w-0 flex-1">
        <TextoEnSuLugar
          valor={c.nombre}
          etiqueta={`Nombre de la sección ${c.nombre}`}
          largo={LARGO}
          alGuardar={(nombre) => {
            d.anota(editorDelMotor().nombrarSeccion(c.id, nombre))
            momento('opcion')
          }}
          className="a-nombre-seccion"
        />
      </h3>
      <Menu sencillo>
        <MenuDisparo aria-label={`Más de la sección ${c.nombre}`} className="press -my-2.5 -mr-3 grid size-11 shrink-0 cursor-pointer place-items-center text-suave">
          <Ico icon={MoreHorizontalIcon} size={18} />
        </MenuDisparo>
        <MenuLista align="end">
          {n > 0 && (
            <MenuOpcion icono={ArrowUp01Icon} onSelect={() => mueve(CATEGORIAS[n - 1].id)}>
              Subir
            </MenuOpcion>
          )}
          {n < CATEGORIAS.length - 1 && (
            <MenuOpcion icono={ArrowDown01Icon} onSelect={() => mueve(CATEGORIAS[n + 2]?.id ?? null)}>
              Bajar
            </MenuOpcion>
          )}
          <MenuOpcion icono={Delete02Icon} onSelect={() => alQuitar(c)}>
            Quitar de la carta
          </MenuOpcion>
        </MenuLista>
      </Menu>
    </div>
  )
}

/** Vacía se quita de una vez; con platillos, `alPreguntar`. */
export function quitarSeccion(c: Seccion, d: Deshacer, { a, alPreguntar, alTerminar }: { a?: Seccion; alPreguntar: (q: PorQuitar) => void; alTerminar?: (seQuito: boolean) => void }) {
  despues(
    editorDelMotor().quitarSeccion(c.id, a?.id),
    (r) => {
      if ('pregunta' in r) return alPreguntar({ ...c, pregunta: r.pregunta })
      alTerminar?.(true)
      momento('quitar')
      const vuelve = d.anota(() => void editorDelMotor().volverSeccion(r.quitada, c.nombre))
      avisar({ titulo: `Salió de la carta: ${c.nombre}`, detalle: a && `Sus platillos ya están en ${a.nombre}`, icono: Delete02Icon, accion: { texto: 'Deshacer', alHacer: vuelve } })
    },
    () => alTerminar?.(false),
  )
}

/** A cuál pasan sus platillos. */
export function QuitarSeccion({ cual, alCerrar, d }: { cual: PorQuitar | null; alCerrar: () => void; d: Deshacer }) {
  // Mientras se cierra se sigue leyendo la que era.
  const [era, setEra] = useState(cual)
  if (cual && cual !== era) setEra(cual)
  const [a, setA] = useState<Categoria | null>(null)
  const [va, setVa] = useState(false)
  useEffect(() => setA(null), [cual?.id])
  const otras = CATEGORIAS.filter((x) => x.id !== era?.id)
  const otra = otras.find((x) => x.id === a)
  const quitar = () => {
    if (!cual || !otra || va) return
    setVa(true)
    quitarSeccion(cual, d, {
      a: otra,
      alPreguntar: () => setVa(false),
      alTerminar: (seQuito) => {
        setVa(false)
        if (seQuito) alCerrar()
      },
    })
  }
  return (
    <Hoja
      abierta={cual !== null}
      alCerrar={alCerrar}
      titulo={`Quitar ${era?.nombre ?? ''}`}
      pie={
        <Boton icono={Delete02Icon} cargando={va} aria-disabled={!otra} onClick={quitar} data-sonido="ninguno">
          {otra ? 'Quitar la sección' : otras.length ? 'Di a dónde pasan' : 'Agrega antes otra sección'}
        </Boton>
      }
    >
      <div className="grid grid-cols-1 gap-5 pt-1">
        <p className="text-[0.9375rem] text-pretty">{era?.pregunta}</p>
        {otras.length > 0 && <Motivos titulo="Pasan a" opciones={otras.map((x) => x.nombre)} valor={otra?.nombre ?? null} alElegir={(n) => setA(otras.find((x) => x.nombre === n)?.id ?? null)} />}
        <p className="a-etiqueta text-pretty">Siguen las reglas de la otra: si no sale en el menú de la mesa o no cuenta para clientes frecuentes, ellos tampoco. Lo que ya se pidió no cambia.</p>
      </div>
    </Hoja>
  )
}

/** Otra sección, al final. Nace vacía: en Tomar orden sale cuando tenga su primer platillo. */
export function OtraSeccion({ d, alPreguntar }: { d: Deshacer; alPreguntar: (q: PorQuitar) => void }) {
  const [abierta, setAbierta] = useState(false)
  const [nombre, setNombre] = useState('')
  const [va, setVa] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!abierta) return
    setNombre('')
    campo.current?.focus()
  }, [abierta])
  const suyo = nombre.trim()
  const agregar = () => {
    if (!suyo) return campo.current?.focus()
    if (va) return
    setVa(true)
    despues(
      editorDelMotor().seccionNueva(suyo),
      (id) => {
        setVa(false)
        setAbierta(false)
        momento('agregar')
        const vuelve = d.anota(() => quitarSeccion({ id, nombre: suyo }, d, { alPreguntar }))
        avisar({ titulo: `Sección nueva: ${suyo}`, detalle: 'Sale en Tomar orden con su primer platillo', icono: Add01Icon, accion: { texto: 'Deshacer', alHacer: vuelve } })
      },
      () => setVa(false),
    )
  }
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setAbierta(true)} className="press flex min-h-11 cursor-pointer items-center gap-2 justify-self-start text-[0.875rem] font-medium">
        <Ico icon={Add01Icon} size={16} /> Otra sección
      </button>
      <Hoja
        abierta={abierta}
        alCerrar={() => setAbierta(false)}
        titulo="Sección nueva"
        pie={
          <Boton icono={Add01Icon} cargando={va} aria-disabled={!suyo} onClick={agregar} data-sonido="ninguno">
            {suyo ? 'Agregar a la carta' : 'Escribe cómo se llama'}
          </Boton>
        }
      >
        <form
          className="pt-1"
          onSubmit={(e) => {
            e.preventDefault()
            agregar()
          }}
        >
          <input ref={campo} type="text" name="seccion" aria-label="Cómo se llama la sección" autoComplete="off" value={nombre} maxLength={LARGO} onChange={(e) => setNombre(e.target.value)} placeholder="Sopas" className={CAMPO} />
        </form>
      </Hoja>
    </>
  )
}

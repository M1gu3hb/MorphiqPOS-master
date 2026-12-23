import { Add01Icon, Alert02Icon, ArrowRight01Icon, Delete02Icon, Undo02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState } from 'react'

import { nombreDelPrecio } from '~/data/iva'
import { CATEGORIAS, type Categoria, type Platillo } from '~/data/menu'
import { mxn, mxn0 } from '~/data/restaurante'
import { momento } from '~/momentos'
import { agotar, darDeAlta, darDeBaja, enCarta, ponerPrecio, useCarta } from '~/site/carta'
import { ivaDelNegocio } from '~/site/venta-guardada'

import { avisar } from '../aviso'
import { cx, Ico, teclasRadio } from '../base'
import { Boton } from '../controles'
import { CAMPO, FilaInterruptor, teclear, Teclado } from '../entradas'
import { Estado } from '../estado'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'
import { Tarjeta } from '../tarjeta'
import { Tecleada, vistoDe } from '../tecleada'
import { FotosDeCarta } from './fotos-carta'

// La carta, para la dueña: cambiar un precio, marcar lo que se agotó, dar de alta y de baja. Es la misma carta
// del turno (site/carta.ts): lo que se cambia aquí ya lo trae «Tomar orden», y lo que cocina agota allá sale aquí.

const nombreDe = (c: Categoria) => CATEGORIAS.find((x) => x.id === c)!.nombre
const SECCIONES = CATEGORIAS.map((c) => c.nombre)

type Abierta = { que: 'editar'; id: string } | { que: 'alta' } | null

/** Editar un platillo: su precio (tecleado), si se agotó hoy y sacarlo de la carta. */
function Editar({ p, alCerrar }: { p: Platillo; alCerrar: () => void }) {
  const [escrito, setEscrito] = useState('')
  const nuevo = Math.round(Number(escrito || 0) * 100) / 100
  const cambia = escrito !== '' && nuevo > 0 && nuevo !== p.precio
  const guardar = () => {
    if (!cambia) return
    const antes = p.precio
    ponerPrecio(p.id, nuevo)
    momento('opcion')
    alCerrar()
    avisar({ titulo: `${p.nombre}: ${mxn0(nuevo)}`, detalle: `Antes ${mxn0(antes)}. La carta y las cuentas abiertas ya lo traen`, icono: ArrowRight01Icon, accion: { texto: 'Deshacer', alHacer: () => ponerPrecio(p.id, antes) } })
  }
  const quitar = () => {
    darDeBaja(p.id, true)
    momento('quitar')
    alCerrar()
    avisar({ titulo: `Salió de la carta: ${p.nombre}`, detalle: 'Las cuentas que ya lo traen lo siguen cobrando', tono: 'alerta', icono: Delete02Icon, accion: { texto: 'Deshacer', alHacer: () => darDeBaja(p.id, false) } })
  }
  return (
    <>
      <div className="grid gap-4">
        <div>
          <p className="a-etiqueta">{nombreDelPrecio(ivaDelNegocio())}</p>
          <Tecleada texto={vistoDe(escrito || String(p.precio))} apagada={escrito === ''} anuncio={escrito === '' ? `Precio ${mxn(p.precio)}` : `Precio nuevo ${mxn(nuevo)}`} />
          <p className="a-etiqueta mt-1 tabular-nums" role="status">
            {cambia ? `Antes ${mxn0(p.precio)} · ${nuevo > p.precio ? 'sube' : 'baja'} ${mxn0(Math.abs(nuevo - p.precio))}` : 'Teclea el precio nuevo para cambiarlo.'}
          </p>
        </div>
        <div className="border-y border-raya">
          <FilaInterruptor
            activo={!!p.agotado}
            alCambiar={(v) => {
              agotar(p.id, v)
              momento(v ? 'agotado' : 'deshacer')
            }}
            titulo="Agotado hoy"
            nota="En Tomar orden sale apagado hasta que vuelva a haber."
          />
        </div>
        <Teclado className="a-teclado-chico" etiqueta={`Precio de ${p.nombre}`} alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Boton tono="fantasma" antes={Delete02Icon} onClick={quitar} data-sonido="ninguno">
          Quitar de la carta
        </Boton>
        <Boton disabled={!cambia} onClick={guardar} data-sonido="ninguno">
          {cambia ? `Guardar ${mxn0(nuevo)}` : 'Guardar precio'}
        </Boton>
      </div>
    </>
  )
}

/**
 * Un platillo nuevo: cómo se llama, en qué sección va, qué lleva y cuánto cuesta. Da el cuerpo y el pie de la hoja
 * por separado: «Agregar a la carta» va fijo abajo, como en las demás hojas, y no se pierde bajo el teclado.
 */
function useAlta(alCerrar: () => void, abierta: boolean) {
  const id = useId()
  const [nombre, setNombre] = useState('')
  const [nota, setNota] = useState('')
  const [seccion, setSeccion] = useState<string | null>(null)
  const [escrito, setEscrito] = useState('')
  useEffect(() => {
    if (!abierta) return
    setNombre('')
    setNota('')
    setSeccion(null)
    setEscrito('')
  }, [abierta])
  const campoNombre = useRef<HTMLInputElement>(null)
  const secciones = useRef<HTMLDivElement>(null)
  const teclas = useRef<HTMLDivElement>(null)
  const precio = Math.round(Number(escrito || 0) * 100) / 100
  const falta = nombre.trim().length < 3 ? 'Escribe cómo se llama' : !seccion ? 'Elige su sección' : precio <= 0 ? 'Teclea su precio' : null
  const agregar = () => {
    // Con algo faltante no se agrega: el foco va a lo primero que falta (el nombre, la sección o la primera tecla).
    if (falta || !seccion) {
      if (nombre.trim().length < 3) return campoNombre.current?.focus()
      const destino = !seccion ? secciones.current?.querySelector<HTMLElement>('[tabindex="0"]') : teclas.current?.querySelector<HTMLElement>('button')
      return destino?.focus()
    }
    const categoria = CATEGORIAS.find((c) => c.nombre === seccion)!.id
    const limpio = nombre.trim()
    const nuevo = darDeAlta({ nombre: limpio, categoria, precio, nota: nota.trim() || 'Nuevo en la carta' })
    momento('agregar')
    alCerrar()
    avisar({ titulo: `Entró a la carta: ${limpio}`, detalle: `${seccion} · ${mxn0(precio)}. Ya se puede pedir`, icono: Add01Icon, accion: { texto: 'Deshacer', alHacer: () => darDeBaja(nuevo, true) } })
  }
  const cuerpo = (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        agregar()
      }}
    >
      <div>
        <label htmlFor={`${id}-n`} className="text-[0.9375rem] font-medium">
          Nombre
        </label>
        <input ref={campoNombre} id={`${id}-n`} type="text" name="platillo" autoComplete="off" value={nombre} maxLength={48} onChange={(e) => setNombre(e.target.value)} placeholder="Tlayuda de tasajo…" className={cx(CAMPO, 'mt-2')} />
      </div>
      <div ref={secciones}>
        <Motivos titulo="Sección" opciones={SECCIONES} valor={seccion} alElegir={setSeccion} />
      </div>
      <div>
        <label htmlFor={`${id}-d`} className="flex items-baseline justify-between gap-3">
          <span className="text-[0.9375rem] font-medium">Qué lleva</span>
          <span className="a-etiqueta">Opcional</span>
        </label>
        <input id={`${id}-d`} type="text" name="descripcion" autoComplete="off" value={nota} maxLength={60} onChange={(e) => setNota(e.target.value)} placeholder="Asiento, quesillo y salsa de chile pasilla…" className={cx(CAMPO, 'mt-2')} />
      </div>
      <div>
        <p className="a-etiqueta">{nombreDelPrecio(ivaDelNegocio())}</p>
        <Tecleada texto={vistoDe(escrito || '0')} apagada={escrito === ''} anuncio={escrito === '' ? 'Sin precio' : `Precio ${mxn(precio)}`} />
      </div>
      <div ref={teclas}>
        <Teclado className="a-teclado-chico" etiqueta="Precio del platillo nuevo" alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
      </div>
    </form>
  )
  const pie = (
    <>
      <p className="sr-only" role="status">
        {falta ?? ''}
      </p>
      <Boton icono={Add01Icon} aria-disabled={falta !== null} onClick={agregar} data-sonido="ninguno">
        {falta ?? 'Agregar a la carta'}
      </Boton>
    </>
  )
  return { cuerpo, pie }
}

type Filtro = 'todo' | Categoria
const FILTROS: readonly { id: Filtro; nombre: string }[] = [{ id: 'todo', nombre: 'Todo' }, ...CATEGORIAS]

export function Carta() {
  const toda = useCarta()
  const carta = enCarta(toda)
  const bajas = toda.filter((p) => p.baja)
  const agotados = carta.filter((p) => p.agotado)
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const [abierta, setAbierta] = useState<Abierta>(null)
  // La hoja conserva lo último que enseñó mientras se cierra.
  const [vista, setVista] = useState<Abierta>(null)
  useEffect(() => {
    if (abierta) setVista(abierta)
  }, [abierta])
  const editando = vista?.que === 'editar' ? toda.find((p) => p.id === vista.id) : undefined
  const cerrar = () => setAbierta(null)
  const secciones = CATEGORIAS.filter((c) => filtro === 'todo' || c.id === filtro)
  const alta = useAlta(cerrar, abierta?.que === 'alta')

  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      <Tarjeta i={1} hueco="lg:col-span-8" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h2 className="a-etiqueta">La carta de hoy</h2>
            <p className="mt-1 text-[0.9375rem] tabular-nums">
              <span className="font-medium">{carta.length} platillos</span>
              <span className="text-suave"> · {agotados.length === 0 ? 'hay de todo' : agotados.length === 1 ? '1 agotado' : `${agotados.length} agotados`}</span>
            </p>
          </div>
          <Boton antes={Add01Icon} onClick={() => setAbierta({ que: 'alta' })} aria-haspopup="dialog">
            Nuevo platillo
          </Boton>
        </div>
        <div role="radiogroup" aria-label="Sección de la carta" className="a-desliza-x -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 py-1">
          {FILTROS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={f.id === filtro} tabIndex={f.id === filtro ? 0 : -1} onKeyDown={teclasRadio} onClick={() => setFiltro(f.id)} className={cx('a-pestana shrink-0', f.id !== filtro && 'a-hundido')}>
              {f.nombre}
            </button>
          ))}
        </div>
        <div className="mt-3 grid gap-4">
          {secciones.map((c) => {
            const suyos = carta.filter((p) => p.categoria === c.id)
            return (
              <section key={c.id} data-categoria={c.id}>
                <h3 className="a-grupo-cab a-etiqueta">{c.nombre}</h3>
                {suyos.length === 0 ? (
                  <p className="py-3 text-[0.875rem] text-suave">Nada en esta sección. Con «Nuevo platillo» se agrega el primero.</p>
                ) : (
                  <ul className="divide-y divide-raya">
                    {suyos.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => setAbierta({ que: 'editar', id: p.id })} aria-haspopup="dialog" className="a-fila-toca press -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-4 rounded-control px-2 py-3 text-left outline-offset-2">
                          <span className="min-w-0 flex-1">
                            <span className={cx('block text-[0.9375rem] font-medium text-pretty', p.agotado && 'text-suave')}>{p.nombre}</span>
                            <span className="a-etiqueta block truncate">{p.nota}</span>
                          </span>
                          {p.agotado && (
                            <Estado tono="alerta" icono={Alert02Icon}>
                              Agotado
                            </Estado>
                          )}
                          <span key={p.precio} className="a-cambia shrink-0 text-[1.125rem] font-light tracking-[-0.02em] tabular-nums">
                            {mxn0(p.precio)}
                          </span>
                          <Ico icon={ArrowRight01Icon} size={16} className="shrink-0 text-tenue" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      </Tarjeta>

      <div className="grid gap-4 lg:col-span-4">
        <Tarjeta i={2} className="p-6 sm:p-7">
          <h2 className="a-etiqueta">Agotados hoy</h2>
          {agotados.length === 0 ? (
            <p className="mt-3 text-[0.9375rem] text-pretty text-suave">
              <span className="font-medium text-tinta">Hay de todo.</span> Cuando cocina marque algo como agotado sale aquí, y en Tomar orden se apaga solo.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-raya">
              {agotados.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-[0.9375rem]">{p.nombre}</span>
                  <Boton
                    tono="secundario"
                    talla="chico"
                    onClick={() => {
                      agotar(p.id, false)
                      momento('deshacer')
                    }}
                    data-sonido="ninguno"
                    aria-label={`Ya hay ${p.nombre}`}
                  >
                    Ya hay
                  </Boton>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
        <FotosDeCarta carta={carta} />
        <Tarjeta i={4} className="p-6 sm:p-7">
          <h2 className="a-etiqueta">Fuera de la carta</h2>
          {bajas.length === 0 ? (
            <p className="mt-3 text-[0.9375rem] text-pretty text-suave">Lo que quites de la carta se guarda aquí, por si vuelve la temporada.</p>
          ) : (
            <ul className="mt-2 divide-y divide-raya">
              {bajas.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem]">{p.nombre}</span>
                    <span className="a-etiqueta tabular-nums">
                      {nombreDe(p.categoria)} · {mxn0(p.precio)}
                    </span>
                  </span>
                  <Boton
                    tono="secundario"
                    talla="chico"
                    antes={Undo02Icon}
                    onClick={() => {
                      darDeBaja(p.id, false)
                      momento('agregar')
                    }}
                    data-sonido="ninguno"
                    aria-label={`Volver a poner ${p.nombre} en la carta`}
                  >
                    Volver
                  </Boton>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>

      <Hoja abierta={abierta !== null} alCerrar={cerrar} titulo={vista?.que === 'alta' ? 'Nuevo platillo' : (editando?.nombre ?? 'Platillo')} nota={vista?.que === 'alta' ? 'Entra al final de su sección y ya se puede pedir.' : editando ? `${nombreDe(editando.categoria)} · ${editando.nota}` : undefined}
        pie={vista?.que === 'alta' ? alta.pie : undefined}
      >
        {vista?.que === 'alta' ? alta.cuerpo : editando ? <Editar key={`${editando.id}-${abierta !== null}`} p={editando} alCerrar={cerrar} /> : null}
      </Hoja>
    </div>
  )
}

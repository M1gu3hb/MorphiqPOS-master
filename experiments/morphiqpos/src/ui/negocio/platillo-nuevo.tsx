import { Add01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { nombreDelPrecio } from '~/data/iva'
import { CATEGORIAS, type Categoria } from '~/data/menu'
import { mxn } from '~/data/restaurante'
import { ivaDelNegocio } from '~/site/venta-guardada'

import { Boton } from '../controles'
import { CAMPO, teclear, Teclado } from '../entradas'
import { Hoja } from '../hoja'
import { Motivos } from '../motivos'
import { Tecleada, vistoDe } from '../tecleada'

/** Un platillo nuevo pide lo indispensable: cómo se llama y cuánto cuesta. La sección ya viene puesta; lo demás, en su ficha. */
export function PlatilloNuevo({ abierta, seccion, cargando, alCerrar, alAgregar }: { abierta: boolean; seccion: Categoria; /** Se está guardando. */ cargando?: boolean; alCerrar: () => void; alAgregar: (p: { nombre: string; categoria: Categoria; precio: number; nota: string }) => void }) {
  const [nombre, setNombre] = useState('')
  const [en, setEn] = useState<Categoria>(seccion)
  const [escrito, setEscrito] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!abierta) return
    setNombre('')
    setEscrito('')
    setEn(seccion)
    campo.current?.focus()
  }, [abierta, seccion])
  const precio = Math.round(Number(escrito || 0) * 100) / 100
  const falta = nombre.trim().length < 3 ? 'Escribe cómo se llama' : precio <= 0 ? 'Teclea su precio' : null
  const agregar = () => (falta ? campo.current?.focus() : !cargando && alAgregar({ nombre: nombre.trim(), categoria: en, precio, nota: '' }))
  return (
    <Hoja
      abierta={abierta}
      alCerrar={alCerrar}
      titulo="Platillo nuevo"
      pie={
        <Boton icono={Add01Icon} cargando={cargando} aria-disabled={falta !== null} onClick={agregar} data-sonido="ninguno">
          {falta ?? 'Agregar a la carta'}
        </Boton>
      }
    >
      <form
        className="grid grid-cols-1 gap-5 pt-1"
        onSubmit={(e) => {
          e.preventDefault()
          agregar()
        }}
      >
        <input ref={campo} type="text" name="platillo" aria-label="Cómo se llama" autoComplete="off" value={nombre} maxLength={48} onChange={(e) => setNombre(e.target.value)} placeholder="Tlayuda de tasajo" className={CAMPO} />
        <Motivos titulo="Sección" opciones={CATEGORIAS.map((c) => c.nombre)} valor={CATEGORIAS.find((c) => c.id === en)?.nombre ?? null} alElegir={(n) => setEn(CATEGORIAS.find((c) => c.nombre === n)?.id ?? en)} />
        <div>
          <p className="a-etiqueta">{nombreDelPrecio(ivaDelNegocio())}</p>
          <Tecleada texto={vistoDe(escrito || '0')} apagada={escrito === ''} anuncio={escrito === '' ? 'Sin precio' : `Precio ${mxn(precio)}`} />
        </div>
        <Teclado className="a-teclado-chico" etiqueta="Precio del platillo nuevo" alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
      </form>
    </Hoja>
  )
}

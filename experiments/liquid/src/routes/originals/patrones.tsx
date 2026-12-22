import { Actualizar } from '@/originals/patrones/actualizar'
import { Ajustes } from '@/originals/patrones/ajustes'
import { Cargar } from '@/originals/patrones/cargar'
import { Conexion } from '@/originals/patrones/conexion'
import { Deshacer } from '@/originals/patrones/deshacer'
import { Eliminar } from '@/originals/patrones/eliminar'
import { Formulario } from '@/originals/patrones/formulario'
import { Guardar } from '@/originals/patrones/guardar'
import { Cierre, Indice, Reglas } from '@/originals/patrones/indice'
import { ModePill, PatronesStyles } from '@/originals/patrones/kit'
import { Noche } from '@/originals/patrones/noche'
import { Onboarding } from '@/originals/patrones/onboarding'
import { Pin } from '@/originals/patrones/pin'
import { OriginalHead } from '@/originals/parts'
import { Page } from '@/site/layout'
import type { RouteProps } from '@/site/routes'

// /liquid/patrones · Patrones de app: recetas listas para copiar en cualquier app de cliente. Cada una
// trae el problema que resuelve, una demo viva en un teléfono o una ventana y el código para usarla.
// Las piezas viven en src/originals/patrones/.

export default function Patrones(_: RouteProps) {
  return (
    <Page className="flex flex-col gap-14 sm:gap-16">
      <PatronesStyles />
      <div className="flex flex-col gap-12">
        <OriginalHead
          section="Patrones de app"
          short="Patrones"
          title="Once momentos de una app, resueltos de punta a punta"
          lead="Guardar, deshacer, borrar, validar, perder la señal, entrar con PIN… Cada receta trae el problema que resuelve, una demo viva y el código para pegarla en cualquier app de cliente. Usan el kit Liquid Glass y la capa de efectos de Morphiq; sin movimiento, el resultado llega igual."
        >
          <ModePill />
          <span className="text-caption text-faint">Las demos son de verdad: toca, arrastra y escribe en ellas.</span>
        </OriginalHead>
        <Reglas />
        <Indice />
      </div>
      <div className="flex flex-col">
        <Guardar />
        <Deshacer />
        <Eliminar />
        <Formulario />
        <Conexion />
        <Onboarding />
        <Pin />
        <Actualizar />
        <Cargar />
        <Noche />
        <Ajustes />
      </div>
      <Cierre />
    </Page>
  )
}

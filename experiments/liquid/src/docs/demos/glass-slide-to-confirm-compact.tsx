import { GlassSlideToConfirm } from '@/components/liquid-glass'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Corto y robusto: el riel `xl` en un ancho angosto, con una etiqueta de una sola palabra.
export default function Demo() {
  return (
    <GlassSlideToConfirm className="max-w-64" size="xl" pendingLabel="Enviando" successLabel="Enviado" resetAfter={2600} onConfirm={() => wait(1400)}>
      Enviar
    </GlassSlideToConfirm>
  )
}

import {
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
} from '@/components/liquid-glass/glass-accordion'

const COLS = 15
const ROWS = 13

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

const pillars = [
  { value: 'shahada', title: 'Shahada', text: 'El testimonio de que no hay más dios que Allah, y de que Muhammad es Su mensajero.' },
  { value: 'salah', title: 'Salah', text: 'Cinco oraciones al día, al alba, al mediodía, por la tarde, a la puesta del sol y por la noche, de cara a la Kaaba.' },
  { value: 'zakat', title: 'Zakat', text: 'La cuadragésima parte de los ahorros guardados durante un año, que se da a quienes lo necesitan.' },
  { value: 'sawm', title: 'Sawm', text: 'El ayuno de Ramadán: sin comer ni beber del alba a la puesta del sol, durante un mes.' },
  { value: 'hajj', title: 'Hajj', text: 'La peregrinación a La Meca, una vez en la vida para quienes pueden hacerla.' },
]

// Presiona una píldora: crece hasta ser una tarjeta con su texto mientras las demás le hacen espacio.
// Las flechas pasan de tarjeta en tarjeta sin cerrarla; la cruz, o Esc, le devuelve la tarjeta a su píldora.
// Detrás de ellas, sólo la cuadrícula fina de la demo de Button sobre el color de la propia página,
// centrada en la lista: DOM simple, cada celda dibuja su propia línea superior e izquierda, más
// tenue hacia el borde.
export default function Demo() {
  return (
    <GlassAccordion className="flex h-[34rem] max-w-xl items-center gap-4 px-4 sm:gap-6">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(15,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-5">
        <GlassAccordionPrevious aria-label="Pilar anterior" />
        <GlassAccordionNext aria-label="Pilar siguiente" />
      </div>
      <GlassAccordionList aria-label="Los cinco pilares del islam">
        {pillars.map((pillar) => (
          <GlassAccordionItem key={pillar.value} value={pillar.value}>
            <GlassAccordionTrigger>{pillar.title}</GlassAccordionTrigger>
            <GlassAccordionContent>
              <p>
                <span className="font-medium">{pillar.title}.</span> {pillar.text}
              </p>
            </GlassAccordionContent>
          </GlassAccordionItem>
        ))}
      </GlassAccordionList>
      <GlassAccordionClose aria-label="Cerrar" className="absolute end-4 top-4" />
    </GlassAccordion>
  )
}

import { GlassAccordion, GlassAccordionContent, GlassAccordionItem, GlassAccordionTrigger } from '@/components/liquid-glass/glass-accordion'

const COLS = 13
const ROWS = 11

/** 1 alrededor del centro de la cuadrícula, bajando hasta 0 en su borde. */
const fade = (col: number, row: number) => {
  const distance = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 2))
  return Math.min(1, Math.max(0, (1 - distance) / 0.45))
}

const questions = [
  {
    value: 'hours',
    question: '¿Cuándo empieza y termina el ayuno?',
    answer: 'Empieza al alba, con el llamado a la oración del fajr, y termina a la puesta del sol, con el llamado al maghrib.',
  },
  {
    value: 'excused',
    question: '¿Quién puede dejar de ayunar?',
    answer: 'Los enfermos y los viajeros pueden dejar el ayuno y reponer los días después. Quienes no pueden ayunar en absoluto dan de comer a una persona necesitada por cada día.',
  },
  {
    value: 'fitr',
    question: '¿Qué es el zakat al-fitr?',
    answer: 'Una pequeña caridad que se da por cada miembro de la familia antes de la oración del Eid, para que a nadie le falte nada el día del Eid.',
  },
  {
    value: 'zakat',
    question: '¿Cómo se calcula el zakat?',
    answer: 'Es la cuadragésima parte de los ahorros que superan el nisab y que se han tenido durante un año lunar.',
  },
]

// Presiona una pregunta: su mosaico se separa del bloque, sus esquinas se redondean y su altura se
// abre con un resorte un poco más allá de su tamaño mientras la respuesta se aclara desde un
// desenfoque. Presiona otra y las dos se mueven juntas. Detrás de los mosaicos, sólo la cuadrícula
// fina de la demo de Button sobre el color de la propia página, centrada en ellos: DOM simple, cada
// celda dibuja su propia línea superior e izquierda, más tenue hacia el borde.
export default function Demo() {
  return (
    <div className="relative isolate flex h-[30rem] w-full max-w-xl items-center justify-center">
      <div aria-hidden className="absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]">
        {Array.from({ length: COLS * ROWS }, (_, i) => (
          <span key={i} className="relative size-10" style={{ opacity: fade(i % COLS, Math.floor(i / COLS)) }}>
            <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
            <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
          </span>
        ))}
      </div>
      <GlassAccordion variant="tiles" defaultValue={['hours']} className="max-w-md">
        {questions.map((item) => (
          <GlassAccordionItem key={item.value} value={item.value}>
            <GlassAccordionTrigger>{item.question}</GlassAccordionTrigger>
            <GlassAccordionContent>{item.answer}</GlassAccordionContent>
          </GlassAccordionItem>
        ))}
      </GlassAccordion>
    </div>
  )
}

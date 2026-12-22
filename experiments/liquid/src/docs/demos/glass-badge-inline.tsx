import { GlassBadge } from '@/components/liquid-glass'

const plans = [
  { name: 'Inicial', price: '$0', note: 'Un proyecto, soporte de la comunidad' },
  { name: 'Equipo', price: '$449', note: 'Proyectos ilimitados, biblioteca compartida', badge: 'Popular' },
  { name: 'Empresa', price: '$1,799', note: 'Auditoría, SSO y soporte prioritario' },
]

// Sin una clase de posición, la insignia fluye en línea, junto a una etiqueta. Una por lista:
// marca la única fila que merece una segunda mirada. Pasa el puntero sobre esa fila y el texto se acelera.
export default function Demo() {
  return (
    <ul className="flex w-full max-w-md flex-col gap-2">
      {plans.map((plan) => (
        <li key={plan.name} className="relative flex items-center gap-4 rounded-2xl bg-white px-5 py-4 dark:bg-neutral-800">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2.5">
              <span className="text-[17px] font-semibold tracking-tight text-neutral-900 dark:text-white">{plan.name}</span>
              {plan.badge && (
                <GlassBadge className="w-[72px] bg-violet-600" dotColor="#c4b5fd">
                  {plan.badge}
                </GlassBadge>
              )}
            </span>
            <span className="mt-0.5 block text-sm text-neutral-500 dark:text-neutral-400">{plan.note}</span>
          </span>
          <span className="text-xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-white">{plan.price}</span>
        </li>
      ))}
    </ul>
  )
}

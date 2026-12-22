import { Checkbox } from '@/components/liquid-glass/controls/Checkbox'

// `color` es la casilla mientras está marcada. Sin él, la casilla usa el azul del kit.
export default function Demo() {
  return (
    <div className="flex flex-col gap-5">
      <Checkbox label="Azul" />
      <Checkbox label="Verde" color="#34c759" />
      <Checkbox label="Naranja" color="#ff9500" />
      <Checkbox label="Rosa" color="#ff2d55" />
    </div>
  )
}

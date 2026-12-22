import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'

// `color` es la parte llena del riel. Sin él, el control usa el azul del kit.
export default function Demo() {
  return (
    <div className="flex w-full max-w-sm flex-col gap-8">
      <RangeSlider label="Azul" value={30} />
      <RangeSlider label="Verde" color="#34c759" value={45} />
      <RangeSlider label="Naranja" color="#ff9500" value={60} />
      <RangeSlider label="Rosa" color="#ff2d55" value={75} />
    </div>
  )
}

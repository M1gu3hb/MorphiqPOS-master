import { Switch } from '@/components/liquid-glass/controls/Switch'

// `color` es el riel mientras está encendido. Sin él, el interruptor usa el azul del kit.
export default function Demo() {
  return (
    <div className="flex flex-col gap-5">
      <Switch label="Azul" checked />
      <Switch label="Verde" color="#34c759" checked />
      <Switch label="Naranja" color="#ff9500" checked />
      <Switch label="Rosa" color="#ff2d55" checked />
    </div>
  )
}

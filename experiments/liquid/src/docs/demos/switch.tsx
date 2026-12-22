import { useState } from 'react'

import { Switch } from '@/components/liquid-glass/controls/Switch'

export default function Demo() {
  const [on, setOn] = useState(true)
  return <Switch label="Notificaciones" description="Alertas y sonidos" checked={on} onChange={setOn} />
}

import { GlassTuner } from '@/site/glass-tuner'

import { LabHead } from './lab-head'

// El vidrio de GlassCard en perillas: el afinador entero vive en src/site/glass-tuner.tsx. Del sitio original
// (src/routes/{-$locale}/tune.tsx), en español. Allá sólo existía en desarrollo, sin enlaces y fuera de la
// prerrenderización, para borrarse una vez que los valores afinados fueran los de fábrica de la tarjeta.

export default function TuneLab() {
  return <GlassTuner head={<LabHead lab="tune" />} />
}

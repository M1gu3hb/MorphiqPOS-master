import type { SweepFrom } from '../components/liquid-glass/glass-sweep'

/**
 * El giro de la portada: en lo que termina su deslizador. Es `sweepPage` del kit con lo que esta página pone
 * de suyo (src/site/landing-turn.ts del sitio original): un anillo que se abre desde donde terminó el
 * deslizador, en la paleta del kit (`colors: null`), un color que se queda menos en los bordes de la pantalla
 * y el deslizador hundiéndose con la página (`sink`). El golpe espera un compás (`beat`) a que la perilla
 * enseñe su palomita y su luz. Todo lo demás es del kit (`SWEEP`). Se afina en /liquid/sweep-lab, que abre
 * con estos valores.
 */
export const LANDING_TURN = {
  from: 'center' as SweepFrom,
  colors: null as readonly string[] | null,
  tune: { edge: 30, tones: 0.15, linger: 0.3, sink: 1, beat: 380 },
}

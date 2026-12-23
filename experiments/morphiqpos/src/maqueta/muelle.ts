import type { Resorte } from '~/tokens'

/** Un valor que llega a su meta con la física de los resortes de la app. */
export class Muelle {
  valor = 0
  meta = 0
  private v = 0
  constructor(private readonly r: Resorte) {}
  paso(dt: number) {
    const pasos = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / pasos
    for (let i = 0; i < pasos; i++) {
      this.v += ((this.meta - this.valor) * this.r.rigidez - this.v * this.r.amortiguacion) * (h / this.r.masa)
      this.valor += this.v * h
    }
    if (Math.abs(this.meta - this.valor) + Math.abs(this.v) * 0.05 < 0.0008) this.salta(this.meta)
  }
  salta(a: number) {
    this.valor = this.meta = a
    this.v = 0
  }
  get quieto() {
    return this.valor === this.meta && this.v === 0
  }
}

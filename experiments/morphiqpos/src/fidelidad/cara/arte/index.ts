import type { Escena } from '../estilos'
import type { Arte } from './base'
import { botanica } from './botanica'
import { brasa } from './brasa'
import { cafe } from './cafe'
import { coctel } from './coctel'
import { loteria } from './loteria'
import { mar } from './mar'
import { neon } from './neon'
import { onix } from './onix'
import { pasaporte } from './pasaporte'
import { picado } from './picado'
import { rotulo } from './rotulo'
import { setenta } from './setenta'
import { talavera } from './talavera'
import { tornasol } from './tornasol'

/** Los diseños dibujados. Los demás se arman con el material, sus sellos y sus letras (frentes.tsx). */
export const ARTES: Record<Escena, Arte> = { tornasol, talavera, picado, loteria, rotulo, cafe, brasa, mar, coctel, pasaporte, botanica, onix, setenta, neon }

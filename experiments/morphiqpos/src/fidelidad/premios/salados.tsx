import { Luz, Sombra, Vapor, type Dibujo } from './base'

const Taco = ({ id, x = 0, y = 0, k = 1 }: { id: string; x?: number; y?: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M10 66C10 36 28 20 52 20C76 20 92 38 92 66Z" fill="#c98a35" />
    <g>
      {[[20, 44], [31, 33], [44, 26], [58, 26], [71, 33], [82, 45]].map(([a, b], i) => <path key={a} d={`M${a} ${b}m-9 4C${a - 10} ${b - 8} ${a - 2} ${b - 13} ${a + 4} ${b - 8}C${a + 13} ${b - 8} ${a + 12} ${b + 3} ${a + 8} ${b + 7}Z`} fill={i % 2 ? '#7a2f16' : '#96401f'} />)}
      {[[16, 50], [27, 35], [39, 25], [53, 21], [66, 25], [78, 36], [87, 50]].map(([a, b], i) => <path key={a} d={`M${a} ${b}c-5 -6 3 -10 5 -5c5 -4 9 3 3 6c-2 4 -8 3 -8 -1Z`} fill={i % 2 ? '#4f9a3a' : '#73b84c'} />)}
      {[[24, 41], [48, 21], [61, 27], [74, 32]].map(([a, b]) => <rect key={a} x={a} y={b} width="6" height="3.4" rx="1" fill="#fff6ea" transform={`rotate(${a} ${a} ${b})`} />)}
    </g>
    <path d="M6 72C6 44 24 30 48 30C72 30 90 46 90 72C90 76 87 77 84 77H12C9 77 6 76 6 72Z" fill={`url(#${id}t)`} />
    <path d="M10 68C11 47 27 34 48 34" fill="none" stroke="#fff1c4" strokeWidth="2.6" strokeLinecap="round" opacity=".65" />
    {[[30, 58], [52, 48], [66, 64], [42, 68], [74, 54]].map(([a, b], i) => <ellipse key={a} cx={a} cy={b} rx={3.6 - (i % 3)} ry={2.2} fill="#b06a1c" opacity=".4" />)}
  </g>
)
export const taco: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={48} />
    <defs>
      <Luz id={`${id}t`} tipo="r" de={['#ffe9a8', '#f1bd55', '#c5822a']} />
    </defs>
    <Taco id={id} x={24} y={13} k={0.74} />
    <Taco id={id} x={0} y={26} k={0.84} />
    <path d="M66 90C64 78 76 68 90 71C96 74 97 84 92 89C84 95 70 95 66 90Z" fill="#6fb03c" />
    <path d="M69 89C68 80 77 72 88 74C93 77 94 84 90 87.6C83 92 72 92 69 89Z" fill="#d8efa0" />
    <path d="M80 81L70 86M80 81L74 90M80 81L84 90.6M80 81L91 85M80 81L88 75" stroke="#8cc24f" strokeWidth="1.4" />
  </g>
)
export const hamburguesa: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={42} />
    <defs>
      <Luz id={`${id}p`} tipo="r" de={['#ffd48a', '#dd8f35', '#9c5617']} />
      <Luz id={`${id}c`} de={['#7d3a1c', '#401808']} />
    </defs>
    <path d="M14 78H86C87 86 82 91 74 91H26C18 91 13 86 14 78Z" fill={`url(#${id}p)`} />
    <path d="M10 73C10 68 14 66 20 66H80C86 66 90 68 90 73C90 79 86 81 80 81H20C14 81 10 79 10 73Z" fill={`url(#${id}c)`} />
    <path d="M12 62H88L78 68L70 76L62 67H14Z" fill="#ffc93c" />
    <path d="M9 60C14 54 18 62 24 57C30 53 34 61 41 57C47 53 52 61 59 57C65 53 70 61 77 57C83 54 87 58 91 60C89 66 82 62 76 65C70 67 64 61 58 65C52 68 46 62 40 65C34 68 28 61 22 65C16 67 11 65 9 60Z" fill="#6cb545" />
    <path d="M12 52H88V58H12Z" fill="#d4372a" />
    <path d="M11 52C11 30 28 18 50 18C72 18 89 30 89 52C89 55 87 56 84 56H16C13 56 11 55 11 52Z" fill={`url(#${id}p)`} />
    {[[30, 34], [42, 26], [56, 27], [68, 35], [50, 37], [37, 43], [62, 45]].map(([a, b]) => <ellipse key={a} cx={a} cy={b} rx="2.5" ry="1.5" fill="#fff0cf" transform={`rotate(${a * 3} ${a} ${b})`} />)}
    <path d="M18 44C21 32 31 25 42 23" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".45" fill="none" />
  </g>
)
export const pizza: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={34} />
    <defs>
      <Luz id={`${id}q`} de={['#ffdf7a', '#f2a93a']} />
      <Luz id={`${id}o`} tipo="r" de={['#f0b25d', '#c07428', '#874912']} />
      <Luz id={`${id}m`} tipo="r" de={['#e5553c', '#a82416']} />
    </defs>
    <path d="M14 30L52 92L90 30Z" fill={`url(#${id}q)`} />
    <path d="M24 46C24 52 28 55 29 50L34 62C35 70 40 70 41 74L52 92L62 76C62 82 67 80 68 66L78 50Z" fill="#f2a93a" />
    <path d="M8 26C20 10 84 10 96 26C99 32 94 38 87 35C70 28 34 28 17 35C10 38 5 32 8 26Z" fill={`url(#${id}o)`} />
    <path d="M16 25C30 15 70 14 86 23" stroke="#ffe3ab" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity=".7" />
    {[[36, 44, 7.5], [64, 43, 8], [51, 62, 7]].map(([a, b, r]) => <circle key={a} cx={a} cy={b} r={r} fill={`url(#${id}m)`} />)}
    {[[49, 41], [44, 55], [59, 56]].map(([a, b]) => <path key={a} d={`M${a} ${b}c-1 -6 6 -8 8 -4c-1 5 -5 6 -8 4Z`} fill="#3f8a3a" />)}
  </g>
)
export const plato: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={42} />
    <defs>
      <Luz id={`${id}b`} tipo="h" de={['#1f4a43', [0.3, '#4d8f82'], [0.5, '#5fa595'], [1, '#173a34']]} />
      <Luz id={`${id}c`} tipo="r" de={['#f08a3c', '#c84a17', '#8e2b0a']} />
    </defs>
    <Vapor x={50} y={32} />
    <path d="M8 48C8 72 24 86 38 89H62C76 86 92 72 92 48Z" fill={`url(#${id}b)`} />
    <ellipse cx="50" cy="48" rx="42" ry="12.6" fill="#76b8a8" />
    <ellipse cx="50" cy="49" rx="37.4" ry="10.2" fill={`url(#${id}c)`} />
    <path d="M31 46C35 40 46 42 44 48C41 53 31 52 31 46Z" fill="#7fb84a" /><path d="M35 46.6C37 44 41 45 40.6 47.6C39 50 35 49.6 35 46.6Z" fill="#d9c07a" />
    <path d="M55 44L70 41L73 46L58 50Z" fill="#fff1d6" /><path d="M48 53C52 50 60 52 62 55C58 58 50 58 48 53Z" fill="#fff" opacity=".85" />
    {[[52, 45], [64, 53], [40, 55], [73, 51]].map(([a, b]) => <ellipse key={a} cx={a} cy={b} rx="2.6" ry="1.2" fill="#4f9a3a" />)}
    <path d="M16 58C19 71 27 79 35 83" stroke="#c9efe4" strokeWidth="3" strokeLinecap="round" opacity=".5" fill="none" />
  </g>
)

/** El platillo que no tiene dibujo propio: servido y tapado, con su brillo. */
export const campana: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={44} />
    <defs>
      <Luz id={`${id}d`} tipo="h" de={['#8d949c', [0.16, '#e9edf0'], [0.34, '#ffffff'], [0.56, '#c3c9cf'], [0.82, '#8a9199'], [1, '#b9c0c6']]} />
      <Luz id={`${id}b`} de={[[0, '#ffffff', 0.5], [0.45, '#ffffff', 0], [1, '#4c545c', 0.42]]} />
      <Luz id={`${id}p`} tipo="h" de={['#a9afb5', [0.3, '#ffffff'], [0.7, '#d4d9dd'], [1, '#8d949b']]} />
      <Luz id={`${id}o`} tipo="r" de={['#fff3cf', '#e7b84f', '#a8741b']} />
    </defs>
    <path d="M5 80C5 77 27 75 50 75S95 77 95 80C95 86 75 91 50 91S5 86 5 80Z" fill={`url(#${id}p)`} />
    <ellipse cx="50" cy="79.4" rx="41" ry="4.6" fill="#7b838b" opacity=".5" />
    <path d="M13 78C13 50 28 31 50 31S87 50 87 78C87 81.6 70 83.6 50 83.6S13 81.6 13 78Z" fill={`url(#${id}d)`} />
    <path d="M13 78C13 50 28 31 50 31S87 50 87 78C87 81.6 70 83.6 50 83.6S13 81.6 13 78Z" fill={`url(#${id}b)`} />
    <path d="M13 77.4C18 81 33 82.8 50 82.8S82 81 87 77.4" fill="none" stroke="#ffffff" strokeWidth="1.5" opacity=".75" />
    <path d="M24 68C25 53 31 43 41 38" fill="none" stroke="#ffffff" strokeWidth="4.6" strokeLinecap="round" opacity=".85" />
    <path d="M78 71C78 61 75 53 71 47" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity=".5" />
    <path d="M44.6 31.6C45.4 28.6 47 28 50 28S54.6 28.6 55.4 31.6Z" fill="#a8741b" />
    <circle cx="50" cy="23" r="6.4" fill={`url(#${id}o)`} />
    <ellipse cx="47.8" cy="20.6" rx="2" ry="1.4" fill="#ffffff" opacity=".85" />
  </g>
)

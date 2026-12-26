import { Luz, Sombra, Vapor, type Dibujo } from './base'

export const cafe: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={36} />
    <defs>
      <Luz id={`${id}b`} tipo="h" de={['#7d331b', [0.2, '#c8643a'], [0.42, '#e08a5a'], [0.7, '#b4532c'], [1, '#6a2814']]} />
      <Luz id={`${id}c`} de={['#6b3a1e', '#3a1a0c']} />
      <Luz id={`${id}o`} tipo="r" de={['#e08a5a', '#a4461f', '#6a2814']} />
    </defs>
    <Vapor x={45} y={26} />
    <path d="M71 47C89 43 93 71 69 72" fill="none" stroke={`url(#${id}o)`} strokeWidth="7.4" strokeLinecap="round" />
    <path d="M72 45.6C86 43 90 60 80 67" fill="none" stroke="#f3b48c" strokeWidth="1.2" strokeLinecap="round" opacity=".7" />
    <path d="M17 38C13 62 19 84 30 90C38 94 54 94 61 90C72 84 78 62 74 38Z" fill={`url(#${id}b)`} />
    {/* La cenefa pintada a mano. */}
    <path d="M15.6 56C30 62 61 62 75.2 56L74.6 64C60 70 31 70 16.6 64Z" fill="#f7ead6" />
    {[24, 34, 45, 56, 66].map((x, i) => <path key={x} d={`M${x} ${61.5 + [0, 2, 2.6, 2, 0][i]}m-3.6 0q3.6 -5 7.2 0q-3.6 5 -7.2 0Z`} fill={i % 2 ? '#2c6b52' : '#b3361e'} />)}
    <path d="M24 46C22 60 25 76 32 85" fill="none" stroke="#ffd9bd" strokeWidth="3.4" strokeLinecap="round" opacity=".42" />
    <ellipse cx="45.5" cy="38" rx="28.8" ry="9.4" fill="#e79a6d" />
    <ellipse cx="45.5" cy="38.6" rx="25.6" ry="7.6" fill="#7d331b" />
    <ellipse cx="45.5" cy="40.4" rx="24" ry="6" fill={`url(#${id}c)`} />
    <ellipse cx="38" cy="39" rx="9" ry="1.7" fill="#c98a55" opacity=".55" />
    <path d="M57 44L78 20" stroke="#8a4a22" strokeWidth="5" strokeLinecap="round" />
    <path d="M56.4 42.6L77 19" stroke="#c98149" strokeWidth="1.5" strokeLinecap="round" />
  </g>
)
export const postre: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={46} />
    <defs>
      <Luz id={`${id}p`} de={['#ffffff', '#e9e3dc', '#b9afa4']} />
      <Luz id={`${id}f`} tipo="h" de={['#d9932a', [0.25, '#f7cf6a'], [0.5, '#fbdc86'], [0.8, '#e6a63a'], [1, '#b9741c']]} />
      <Luz id={`${id}c`} tipo="r" de={['#e08a2c', '#a24a0e', '#6a2704']} />
    </defs>
    <ellipse cx="50" cy="83" rx="45" ry="10.4" fill={`url(#${id}p)`} />
    <ellipse cx="50" cy="81.4" rx="38" ry="7.8" fill="#f8f4ee" />
    <ellipse cx="50" cy="81.6" rx="35" ry="6.8" fill="#a24a0e" opacity=".9" />
    <path d="M25 46C24 60 20 72 19 79C28 87 72 87 81 79C80 72 76 60 75 46Z" fill={`url(#${id}f)`} />
    <path d="M25 45C24 52 23 58 22.6 61C26 66 29 58 33 63C36 68 38 71 41 66C45 60 49 64 52 69C55 74 59 71 60 65C62 60 66 60 68 64C71 68 76 64 77.2 60C76 54 75.2 50 75 45Z" fill={`url(#${id}c)`} />
    <ellipse cx="50" cy="45" rx="25.2" ry="8.4" fill="#b85a14" />
    <ellipse cx="50" cy="44" rx="23.4" ry="7" fill={`url(#${id}c)`} />
    <ellipse cx="42" cy="41.6" rx="11" ry="2.3" fill="#ffd79a" opacity=".75" />
    <path d="M30 56C29 64 28 70 27 75" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".38" fill="none" />
    {/* Una fresa encima. */}
    <path d="M43 40C40 32 45 26 51 27C57 26 62 32 59 40C57 45 45 45 43 40Z" fill="#d3202c" />
    <path d="M45 33C45 30 48 28.4 50 29" stroke="#ff9a94" strokeWidth="1.8" strokeLinecap="round" fill="none" />
    <path d="M51 28C47 27 45 23 41 24C44 20 49 21 51 25C53 20 58 20 61 23C57 23 55 27 51 28Z" fill="#3f8f3a" />
  </g>
)
export const pan: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={44} />
    <defs>
      <Luz id={`${id}m`} tipo="r" de={['#f3bf73', '#c9802f', '#8a4a14']} />
      <Luz id={`${id}a`} tipo="r" de={['#fffaf0', '#fbe3c4', '#e3ae7c']} />
    </defs>
    <path d="M7 76C7 52 26 34 50 34C74 34 93 52 93 76C93 88 80 91 50 91C20 91 7 88 7 76Z" fill={`url(#${id}m)`} />
    <path d="M12 68C15 49 31 37 50 37C69 37 85 49 88 68C84 77 72 73 66 77C60 81 55 76 50 79C45 76 40 81 34 77C28 73 16 77 12 68Z" fill={`url(#${id}a)`} />
    <g fill="none" stroke="#c98c55" strokeWidth="2.6" strokeLinecap="round" opacity=".8">
      <path d="M50 40C44 52 43 66 46 76" /><path d="M50 40C58 52 60 66 56 76" /><path d="M44 40C33 48 27 60 28 73" /><path d="M56 40C69 48 74 60 72 73" /><path d="M38 41C26 46 17 56 15 69" /><path d="M62 41C75 46 84 56 85 69" />
    </g>
    <ellipse cx="34" cy="47" rx="12" ry="4" fill="#fff" opacity=".55" transform="rotate(-28 34 47)" />
  </g>
)
export const helado: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={20} />
    <defs>
      <Luz id={`${id}1`} tipo="r" de={['#ffd3dc', '#ee7f97', '#b84660']} />
      <Luz id={`${id}2`} tipo="r" de={['#fffdf6', '#f6e4bd', '#cda766']} />
      <Luz id={`${id}k`} tipo="h" de={['#b8742c', '#f0b765', '#a5631f']} />
    </defs>
    <path d="M30 54L50 94L70 54Z" fill={`url(#${id}k)`} />
    <path d="M36 54L56 82M46 54L61 73M58 54L67 60M64 54L44 82M54 54L39 73M42 54L33 60" stroke="#8d5217" strokeWidth="1.5" />
    <circle cx="38" cy="42" r="17.5" fill={`url(#${id}2)`} />
    <circle cx="62" cy="42" r="17.5" fill={`url(#${id}1)`} />
    <circle cx="50" cy="25" r="17" fill="#6b3a20" />
    <path d="M34 24C35 12 44 7 52 8C60 9 66 16 66.6 24C62 31 58 23 54 29C50 35 46 24 42 29C39 32 35 29 34 24Z" fill="#8d5231" />
    <ellipse cx="44" cy="15" rx="5" ry="2.6" fill="#fff" opacity=".5" transform="rotate(-30 44 15)" />
    <ellipse cx="31" cy="36" rx="4.4" ry="2.4" fill="#fff" opacity=".8" transform="rotate(-36 31 36)" />
    <path d="M27 54C34 60 66 60 73 54L71 60C62 64 38 64 29 60Z" fill="#c98438" />
  </g>
)

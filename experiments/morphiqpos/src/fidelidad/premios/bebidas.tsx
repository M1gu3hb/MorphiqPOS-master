import { Luz, Sombra, type Dibujo } from './base'

export const copa: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={24} />
    <defs>
      <Luz id={`${id}l`} de={['#e9f59a', '#b8d63e', '#7fae22']} />
      <Luz id={`${id}v`} tipo="h" de={[[0, '#ffffff', 0.7], [0.25, '#dbeeee', 0.3], [0.7, '#c4dede', 0.25], [1, '#ffffff', 0.65]]} />
    </defs>
    <ellipse cx="50" cy="89" rx="20" ry="4.6" fill="#dfeceb" /><ellipse cx="50" cy="87.6" rx="17" ry="3.2" fill="#fff" opacity=".8" />
    <path d="M47.6 60H52.4L53.4 87H46.6Z" fill={`url(#${id}v)`} stroke="#c3d8d6" strokeWidth=".5" />
    <path d="M14 28C16 42 32 47 38 54C41 60 45 63 50 63C55 63 59 60 62 54C68 47 84 42 86 28Z" fill={`url(#${id}v)`} />
    <path d="M17.4 32C21 42 34 45.6 39.6 53C42.4 58.4 46 60.6 50 60.6C54 60.6 57.6 58.4 60.4 53C66 45.6 79 42 82.6 32Z" fill={`url(#${id}l)`} />
    <ellipse cx="50" cy="32" rx="32.6" ry="6.6" fill="#eef7b4" /><ellipse cx="43" cy="31" rx="13" ry="2.2" fill="#fff" opacity=".6" />
    <ellipse cx="50" cy="28" rx="36" ry="8" fill="none" stroke="#fff" strokeWidth="3.4" strokeDasharray="1.8 1.1" />
    <path d="M22 37C26 43 34 46 38 50" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".7" fill="none" />
    <circle cx="80" cy="22" r="13" fill="#5f9f2f" /><circle cx="80" cy="22" r="10.8" fill="#e4f3b2" />
    {[0, 45, 90, 135].map((g) => <path key={g} d="M80 11.6V32.4" stroke="#9cc95a" strokeWidth="1.5" transform={`rotate(${g} 80 22)`} />)}
  </g>
)
export const cerveza: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={34} />
    <defs>
      <Luz id={`${id}c`} tipo="h" de={['#c97a0c', [0.24, '#f7bb2d'], [0.5, '#ffd257'], [0.8, '#eda31c'], [1, '#a8620a']]} />
      <Luz id={`${id}e`} de={['#ffffff', '#fff3d8']} />
    </defs>
    <path d="M70 42C92 38 94 78 70 76" fill="none" stroke="#e8eef0" strokeWidth="7.6" /><path d="M71 40C88 38 91 62 82 71" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M18 28H72L70 86C70 90 66 91.6 62 91.6H28C24 91.6 20 90 20 86Z" fill="#eef3f4" /><path d="M22 34H68L66.4 82C66.4 85 64 86 61 86H29C26 86 23.6 85 23.6 82Z" fill={`url(#${id}c)`} />
    {[31, 45, 59].map((x) => <rect key={x} x={x - 4.6} y="46" width="9.2" height="33" rx="4.6" fill="#fff" opacity=".2" />)}
    {[[34, 72], [48, 64], [55, 76], [41, 52], [60, 56]].map(([a, b]) => <circle key={a} cx={a} cy={b} r="1.4" fill="#fff" opacity=".8" />)}
    <path d="M14 30C11 21 20 15 27 18C31 9 44 9 48 16C54 10 66 12 67 20C76 19 79 29 73 34C73 44 66 45 65 37C60 41 54 40 51 37C46 42 38 41 35 37C32 44 26 47 25 38C19 40 15 36 14 30Z" fill={`url(#${id}e)`} />
    <path d="M21 26C24 22 28 23 30 25M44 20C48 18 51 20 52 23" stroke="#e8d3a4" strokeWidth="1.8" strokeLinecap="round" fill="none" />
  </g>
)
export const agua: Dibujo = ({ id }) => (
  <g>
    <Sombra id={id} ancho={24} />
    <defs>
      <Luz id={`${id}j`} tipo="h" de={['#8f0f24', [0.25, '#d92b45'], [0.5, '#f0506a'], [0.8, '#c41c38'], [1, '#780b1c']]} />
    </defs>
    <path d="M62 6L50 60" stroke="#fff" strokeWidth="5" strokeLinecap="round" /><path d="M61 10L59.6 17M57.8 25L56.2 32" stroke="#d9303f" strokeWidth="5" />
    <path d="M24 24H76L71 88C70.8 91 68 92 65 92H35C32 92 29.2 91 29 88Z" fill="#eff6f7" opacity=".86" />
    <path d="M26.4 34H73.6L69.4 85C69.2 87.6 67 88.6 64.4 88.6H35.6C33 88.6 30.8 87.6 30.6 85Z" fill={`url(#${id}j)`} />
    <ellipse cx="50" cy="34" rx="23.6" ry="4.4" fill="#f58a9b" />
    {[[36, 38, -14], [54, 36, 12], [45, 50, 28]].map(([a, b, g]) => <g key={a} transform={`rotate(${g} ${a} ${b})`}><rect x={a} y={b} width="12" height="12" rx="2.6" fill="#fff" opacity=".5" /><path d={`M${a + 2} ${b + 9}V${b + 2}H${a + 9}`} stroke="#fff" strokeWidth="1.4" opacity=".9" fill="none" /></g>)}
    <path d="M31 42L34 80" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" opacity=".5" />
    <path d="M72 24C80 14 92 20 88 30C84 36 74 34 72 24Z" fill="#4c9a3f" /><path d="M73 25C79 24 84 25 87 29" stroke="#a4d68a" strokeWidth="1.3" fill="none" />
  </g>
)

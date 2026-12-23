// El plato de «¿Cómo estuvo?»: dibujado, sin una sola imagen que bajar.

/** Cuatro tacos vistos desde arriba. Cada paso hacia arriba se come uno. */
const TACOS = [
  { x: -30, y: -33, g: -24 },
  { x: 34, y: -26, g: 18 },
  { x: -34, y: 30, g: -8 },
  { x: 30, y: 36, g: 30 },
]
export function PlatoDeTacos({ quedan }: { quedan: number }) {
  return (
    <svg className="p-gran-plato" viewBox="-170 -124 340 248" aria-hidden>
      <defs>
        <radialGradient id="pp-fondo" cx="0.42" cy="0.36" r="0.7">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f1ede6" />
        </radialGradient>
        <linearGradient id="pp-tortilla" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffe3a3" />
          <stop offset="1" stopColor="#eab04f" />
        </linearGradient>
        <linearGradient id="pp-metal" x1="0" x2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#d3d3db" />
          <stop offset="1" stopColor="#f0f0f4" />
        </linearGradient>
        <filter id="pp-cae" x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow dx="0" dy="14" stdDeviation="13" floodColor="#3c2840" floodOpacity="0.3" />
        </filter>
        <filter id="pp-poco" x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.6" floodColor="#5a3410" floodOpacity="0.34" />
        </filter>
      </defs>
      <g filter="url(#pp-cae)">
        <circle r="110" fill="url(#pp-fondo)" />
        <circle r="78" fill="none" stroke="#dcd6cb" strokeWidth="1.6" />
        <circle r="79.5" fill="none" stroke="#ffffff" strokeWidth="1.6" />
      </g>
      <g fill="url(#pp-metal)" filter="url(#pp-poco)">
        <path d="M-152-88v34c0 9 4 14 9 16v114a5.5 5.5 0 0 0 11 0V-38c5-2 9-7 9-16v-34h-4.500v32h-4.500v-32h-4.500v32h-4.500v-32h-4.500v32h-4.500v-32z" />
        <path d="M134-88c10 8 14 28 13 52-.4 10-3 14-6 15v97a5.500 5.500 0 0 1-11 0V-84c0-3 2-5.500 4-4z" />
      </g>
      {/* Lo que deja un taco comido: tres migas. */}
      {TACOS.map((t, i) => (
        <g key={`m${i}`} className="p-migas" data-ve={i >= quedan ? '' : undefined} transform={`translate(${t.x} ${t.y}) rotate(${t.g * 3})`}>
          <circle cx="-9" cy="2" r="1.700" fill="#dba048" />
          <circle cx="5" cy="-6" r="1.200" fill="#7fae45" />
          <circle cx="8" cy="7" r="2" fill="#e2ab55" />
        </g>
      ))}
      {TACOS.map((t, i) => (
        <g key={i} transform={`translate(${t.x} ${t.y}) rotate(${t.g})`}>
          <g className="p-taco" data-ve={i < quedan ? '' : undefined} filter="url(#pp-poco)">
            <path d="M-33 9C-30-22 30-24 33 7c-9 3-18-1-26 2s-22 3-40 0z" fill="#c8752f" />
            <path d="M-31 5c5-7 9-3 13-9s9 2 13-4 9 3 13-1 8 3 11 0 7 5 11 5 3 5 3 8z" fill="#8a3d1c" />
            <path d="M-25-3q5-8 10-2t10-4 11 2 10 0 8 5" fill="none" stroke="#86b94a" strokeWidth="4.500" strokeLinecap="round" />
            <circle cx="-12" cy="-6" r="3" fill="#f4f1ea" />
            <circle cx="8" cy="-8" r="2.600" fill="#e2503a" />
            <circle cx="19" cy="-2" r="2.600" fill="#f4f1ea" />
            <path d="M-35 6C-31 32 31 34 35 5 24-3 12 3 0 2s-24-5-35 4z" fill="url(#pp-tortilla)" />
            <g fill="#c98a35" opacity="0.55">
              <ellipse cx="-14" cy="14" rx="4" ry="2.200" />
              <ellipse cx="6" cy="19" rx="3" ry="1.700" />
              <ellipse cx="19" cy="11" rx="3.500" ry="2" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  )
}

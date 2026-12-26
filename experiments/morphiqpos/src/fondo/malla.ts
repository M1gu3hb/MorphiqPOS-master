import { FONDO } from '~/tokens'

// El fondo vivo del POS (ronda 3, 3.5): un shader WebGL pequeño en un <canvas> de baja resolución (1 de cada
// FONDO.escala px; el navegador lo estira: todo es de baja frecuencia y no se nota) a FONDO.fps cuadros por
// segundo. El grano fino no va aquí (a esta resolución se vería borroso): es la capa CSS `.a-fondo-grano`, a
// resolución completa, encima del lienzo.
//
// Cuatro estilos, con los cinco colores de la paleta y su papel:
//   · fluida (por defecto): siete manchas que se mezclan sobre un espacio que se pliega dos veces (torsión
//     de ruido sobre ruido), así que el color FLUYE en lugar de sólo respirar; encima, zonas de luz y de sombra.
//   · grano: un horizonte encendido que nace del canto de abajo y se funde hacia un cielo lavado, como las
//     tarjetas «grainy» de Ron Design Lab; el grano CSS va más fuerte.
//   · aurora: cortinas de color con el canto de abajo definido y rayos verticales que se apagan hacia arriba.
//   · seda: la malla sobre una tela con pliegues anchos que atrapan la luz.
// Todos comparten la revelación desde el papel, el cambio de paleta (en todo el lienzo a la vez, o creciendo
// desde un punto: la paleta nueva llega desde donde pasó algo) y dos pulsos: la luz que se abre desde un punto
// cuando pasa algo (fondo/reaccion.ts decide cuál, de qué color y qué tan lejos llega). Son dos para que uno nuevo
// no corte al anterior: el de antes se sigue apagando a su ritmo mientras el nuevo sube.
// Al cambiar de estilo, el nuevo se funde sobre el anterior (dos pasadas en el mismo lienzo, sólo durante el
// fundido).
//
// El lienzo NO entra en la foto de la página del kit (`.a-fondo` lleva `data-glass-skip`, ver app.css): lo que el
// vidrio refracta es la malla CSS fija de <body> (`mallaCss`), que aproxima cada estilo.

export type Colores = { malla: readonly string[]; papel: string }
export type EstiloFondo = 'fluida' | 'grano' | 'aurora' | 'seda'
export const ESTILOS_FONDO: readonly EstiloFondo[] = ['fluida', 'grano', 'aurora', 'seda']

type RGB = [number, number, number]

const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const CABEZA = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;
uniform vec3 uC[5];
uniform vec3 uD[5];
uniform vec4 uFrente;
uniform vec3 uPapel;
uniform float uT;
uniform float uAsp;
uniform float uRev;
uniform float uRevM;
uniform float uRevL;
uniform vec2 uRevO;
uniform float uAgita;
uniform float uMov;
uniform float uOscuro;
uniform float uAlfa;
uniform vec4 uPulso;
uniform vec4 uPulso2;
uniform vec3 uPulsoC;
uniform vec3 uPulsoC2;
uniform vec3 uPulsoA;
uniform vec3 uPulsoA2;
// Los colores de la malla en este píxel: los de la paleta nueva donde ya llegó, los de antes donde no.
vec3 C[5];

// Ruido de valor con interpolación quíntica y un hash sin seno (estable en GPUs de media precisión).
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float ruido(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
const mat2 GIRO = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * ruido(p);
    p = GIRO * p;
    a *= 0.5;
  }
  return s / 0.9375;
}
float fbm2(vec2 p) {
  return (0.5 * ruido(p) + 0.25 * ruido(GIRO * p)) / 0.75;
}
// Peso de una mancha: cae con la distancia (más alto el exponente, más definida).
float peso(vec2 q, vec2 c, float fuerza, float e) {
  return fuerza / (pow(distance(q, c), e) + 0.015);
}
float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}
// La sombra de un color: más oscuro y con más croma (multiplicar a secas lo agrisa, sobre todo en los pasteles).
vec3 ahondar(vec3 c) {
  return max(mix(vec3(luma(c)), c, 1.4), 0.0) * 0.8;
}
`

/** Lo que cada estilo pinta: `escena(p, t)` en espacio lineal; `p` va de 0 a uAsp en x y de 0 a 1 en y (y hacia arriba). */
const ESCENAS: Record<EstiloFondo, string> = {
  fluida: `
vec3 escena(vec2 p, float t) {
  float a = uMov * (1.0 + uAgita * 1.2);
  // Un campo de flujo de baja frecuencia, plegado sobre sí mismo: el color viaja por esos pliegues (no respira en su sitio).
  vec2 q = vec2(fbm2(p * 0.85 + vec2(0.0, t * 0.05)), fbm2(p * 0.85 + vec2(5.2, 1.3) - vec2(t * 0.042, 0.0)));
  vec2 r = vec2(fbm2(p * 1.05 + 2.4 * q + vec2(1.7, 9.2) + t * 0.032), fbm2(p * 1.05 + 2.4 * q + vec2(8.3, 2.8) - t * 0.027));
  vec2 w = p + a * (0.36 * (q - 0.5) + 0.26 * (r - 0.5));
  // Un giro lento alrededor del centro: lo de afuera se arrastra más que lo de adentro.
  vec2 cen = vec2(0.5 * uAsp, 0.5);
  vec2 dc = w - cen;
  float ang = a * 0.22 * sin(t * 0.06) * exp(-dot(dc, dc) * 1.4);
  w = cen + mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * dc;
  vec2 c0 = vec2(0.08 * uAsp, 0.94) + 0.06 * vec2(sin(t * 0.23), cos(t * 0.19));
  vec2 c1 = vec2(0.92 * uAsp, 0.88) + 0.11 * vec2(sin(t * 0.17 + 1.0), cos(t * 0.21 + 2.0));
  vec2 c2 = vec2(0.9 * uAsp, 0.1) + 0.11 * vec2(sin(t * 0.2 + 3.0), cos(t * 0.15 + 1.0));
  vec2 c3 = vec2(0.08 * uAsp, 0.06) + 0.11 * vec2(sin(t * 0.14 + 5.0), cos(t * 0.24 + 4.0));
  vec2 c4 = vec2(0.5 * uAsp, 0.5) + vec2(0.24 * uAsp * sin(t * 0.11 + 2.0), 0.22 * cos(t * 0.09 + 6.0));
  // Dos manchas más que cruzan despacio: una del tono de arriba, otra del de abajo.
  vec2 c5 = vec2((0.32 + 0.22 * sin(t * 0.07 + 0.6)) * uAsp, 0.68 + 0.16 * cos(t * 0.1 + 1.9));
  vec2 c6 = vec2((0.68 + 0.2 * cos(t * 0.08 + 2.4)) * uAsp, 0.3 + 0.15 * sin(t * 0.12 + 0.3));
  float w0 = peso(w, c0, 1.5, 3.0);
  float w1 = peso(w, c1, 1.0, 3.0);
  float w2 = peso(w, c2, 1.0, 3.0);
  float w3 = peso(w, c3, 1.0, 3.0);
  float w4 = peso(w, c4, 0.45, 3.0);
  float w5 = peso(w, c5, 0.38, 3.2);
  float w6 = peso(w, c6, 0.38, 3.2);
  vec3 col = (uC[0] * w0 + uC[1] * w1 + uC[2] * w2 + uC[3] * w3 + uC[4] * w4 + uC[2] * w5 + uC[1] * w6) / (w0 + w1 + w2 + w3 + w4 + w5 + w6);
  // Dos tonos opuestos mezclados se agrisan: se les devuelve el croma.
  col = max(mix(vec3(luma(col)), col, 1.2), 0.0);
  // Luz y sombra anchas que siguen el mismo plegado. La sombra ahonda el color (no lo agrisa); la luz lo levanta.
  float l = smoothstep(0.35, 0.78, r.x);
  float s = smoothstep(0.42, 0.82, q.y) * (1.0 - l);
  col = mix(col, ahondar(col), s * mix(0.32, 0.45, uOscuro));
  col = mix(col, mix(col, vec3(1.0), 0.4), l * 0.28 * (1.0 - uOscuro));
  col += uOscuro * 0.06 * l * mix(uC[1], uC[3], 0.5);
  return col;
}`,
  grano: `
vec3 escena(vec2 p, float t) {
  float x = p.x / uAsp;
  float a = uMov * (1.0 + uAgita);
  // El horizonte: un arco ancho (más alto al centro, como el borde de un planeta) que ondula despacio.
  float dx = x - 0.5 - 0.08 * sin(t * 0.04);
  float h = 0.27 - 0.42 * dx * dx + a * (0.035 * sin(x * 2.6 + t * 0.21) + 0.05 * (fbm2(vec2(x * 1.7 + 3.0, t * 0.05)) - 0.5));
  float d = v.y - h;
  // Cielo: del tono del canto de arriba al de en medio, que se calienta al bajar.
  vec3 cielo = mix(uC[2], uC[0], smoothstep(0.0, 0.9, d));
  cielo = mix(cielo, uC[3], 0.18 * smoothstep(0.45, 1.0, v.y) * (0.5 + 0.5 * sin(x * 3.1 - t * 0.07)));
  // El horizonte encendido y su resplandor, más fuerte donde lo empuja una ola ancha.
  float ola = 0.7 + 0.3 * fbm2(vec2(x * 2.4 - t * 0.04, 1.0));
  float resplandor = exp(-max(d, 0.0) * 4.2) * ola;
  vec3 col = mix(cielo, uC[1], clamp(resplandor, 0.0, 1.0));
  float ds = distance(vec2(x, v.y), vec2(0.5 + 0.16 * sin(t * 0.05), h)) * 2.2;
  float sol = exp(-ds * ds);
  col = mix(col, mix(uC[1], vec3(1.0), 0.25 * (1.0 - uOscuro)), sol * 0.5);
  // Bajo el horizonte, el suelo (c3) con su borde iluminado.
  float suelo = smoothstep(0.0, -0.05, d);
  col = mix(col, mix(uC[3], uC[1], 0.35 * exp(d * 14.0)), suelo * 0.92);
  col *= 1.0 - 0.12 * smoothstep(-0.05, -0.3, d);
  return col;
}`,
  aurora: `
vec3 escena(vec2 p, float t) {
  float x = p.x / uAsp;
  float a = uMov * (1.0 + uAgita);
  // Debajo, el cielo: del tono de abajo al de arriba.
  vec3 col = mix(mix(uC[3], uC[0], 0.5), uC[0], smoothstep(0.0, 0.9, v.y));
  // Tres cintas de luz que cruzan en diagonal y ondulan. Cada una tiene un alma brillante y se desvanece
  // parejo hacia los dos lados; su ancho respira a lo largo, y adentro lleva estrías finas, como una aurora.
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec3 ck = k == 0 ? uC[1] : (k == 1 ? uC[2] : uC[4]);
    float centro = 0.78 - 0.27 * fk - 0.22 * (x - 0.5) + a * (0.08 * sin(x * (2.1 + 0.6 * fk) + t * (0.13 + 0.04 * fk) + fk * 2.1) + 0.07 * (fbm2(vec2(x * 1.4 + fk * 3.7, t * 0.04)) - 0.5));
    float ancho = 0.085 + 0.07 * fbm2(vec2(x * 1.2 + fk * 5.1 - t * 0.03, fk * 2.0));
    float d = (v.y - centro) / ancho;
    float cinta = exp(-d * d);
    float estria = 0.82 + 0.18 * fbm2(vec2(x * 9.0 + fk * 11.0 + 0.8 * sin(t * 0.05 + fk), t * 0.03 + d * 0.15));
    float f = clamp(cinta * estria, 0.0, 1.0);
    col = mix(col, ck, f * mix(0.85, 0.62, uOscuro));
    col += uOscuro * ck * f * 0.45;
  }
  return col;
}`,
  seda: `
float tela(vec2 p, float t, float a) {
  float f = sin(p.x * 3.4 + p.y * 1.5 + 2.0 * a * fbm2(p * 0.8 + vec2(t * 0.04, -t * 0.03)) + t * 0.11);
  f += 0.55 * sin(p.y * 3.8 - p.x * 1.1 + 1.6 * a * fbm2(p * 1.2 + 4.0 - t * 0.035) - t * 0.08);
  return f;
}
vec3 escena(vec2 p, float t) {
  float a = uMov * (1.0 + uAgita);
  vec2 c0 = vec2(0.1 * uAsp, 0.92) + 0.05 * vec2(sin(t * 0.2), cos(t * 0.17));
  vec2 c1 = vec2(0.9 * uAsp, 0.86) + 0.08 * vec2(sin(t * 0.15 + 1.0), cos(t * 0.19 + 2.0));
  vec2 c2 = vec2(0.88 * uAsp, 0.12) + 0.08 * vec2(sin(t * 0.18 + 3.0), cos(t * 0.13 + 1.0));
  vec2 c3 = vec2(0.1 * uAsp, 0.08) + 0.08 * vec2(sin(t * 0.12 + 5.0), cos(t * 0.21 + 4.0));
  vec2 c4 = vec2(0.5 * uAsp, 0.5) + vec2(0.2 * uAsp * sin(t * 0.09 + 2.0), 0.2 * cos(t * 0.08 + 6.0));
  float w0 = peso(p, c0, 1.4, 2.6);
  float w1 = peso(p, c1, 1.0, 2.6);
  float w2 = peso(p, c2, 1.0, 2.6);
  float w3 = peso(p, c3, 1.0, 2.6);
  float w4 = peso(p, c4, 0.6, 2.6);
  vec3 col = (uC[0] * w0 + uC[1] * w1 + uC[2] * w2 + uC[3] * w3 + uC[4] * w4) / (w0 + w1 + w2 + w3 + w4);
  col = max(mix(vec3(luma(col)), col, 1.15), 0.0);
  // Los pliegues: la pendiente de la tela contra una luz de arriba a la izquierda. Del lado de la sombra el color
  // se ahonda; del de la luz, sube y lleva un brillo de satín.
  float e = 0.01;
  float h0 = tela(p, t, a);
  vec2 g = vec2(tela(p + vec2(e, 0.0), t, a) - h0, tela(p + vec2(0.0, e), t, a) - h0) / e;
  vec3 n = normalize(vec3(-g * 0.34, 1.0));
  float luz = dot(n, normalize(vec3(-0.5, 0.6, 0.62)));
  float lado = clamp((luz - 0.62) * 3.0, -1.0, 1.0);
  col = mix(col, ahondar(ahondar(col)), max(-lado, 0.0) * mix(0.5, 0.6, uOscuro));
  col = mix(col, mix(col, vec3(1.0), 0.55), max(lado, 0.0) * 0.6 * (1.0 - uOscuro));
  float satin = pow(max(luz, 0.0), 24.0);
  col += satin * mix(vec3(0.16), uC[1] * 0.22 + 0.03, uOscuro);
  return col;
}`,
}

const PIE = `
// La luz de un pulso en este punto: un anillo que viaja desde su origen (a.x: qué tan definido) y un brillo que
// se queda cerca (a.y: cuánto; a.z: qué tan lejos llega). El centro mismo no se enciende: ahí está lo que se tocó,
// con su texto.
float luzDe(vec2 p, vec4 pu, vec3 a) {
  vec2 pp = vec2(pu.x * uAsp, pu.y);
  float dp = distance(p, pp);
  float df = (dp - pu.w) * a.x;
  float hueco = smoothstep(0.015, 0.09, dp);
  return clamp(pu.z * (exp(-df * df) + a.y * exp(-dp * 3.0 / a.z)) * hueco, 0.0, 1.0);
}
vec2 empuje(vec2 p, vec4 pu) {
  vec2 pp = vec2(pu.x * uAsp, pu.y);
  return (p - pp) * 0.08 * pu.z * exp(-distance(p, pp) * 2.0) * uMov;
}
void main() {
  vec2 p0 = vec2(v.x * uAsp, v.y);
  // La paleta nueva crece desde su punto con un borde ancho y suave (o, sin punto, ya está en todo el lienzo).
  float kf = 1.0;
  if (uFrente.w > 0.5) kf = 1.0 - smoothstep(uFrente.z - 0.34, uFrente.z, distance(p0, vec2(uFrente.x * uAsp, uFrente.y)));
  for (int i = 0; i < 5; i++) C[i] = mix(uD[i], uC[i], kf);
  // Los pulsos: una luz que se abre desde su punto y empuja un poco el líquido.
  float l1 = luzDe(p0, uPulso, uPulsoA);
  float l2 = luzDe(p0, uPulso2, uPulsoA2);
  vec2 p = p0 + empuje(p0, uPulso) + empuje(p0, uPulso2);
  vec3 col = escena(p, uT);
  // Donde pasa la luz, el color se aviva y toma el tono del pulso (no lo tapa: es la misma malla, más viva). En
  // claro, además, se aclara (luz sobre papel: el texto oscuro de encima gana contraste); en oscuro se enciende,
  // con tope, para que el texto claro de encima se siga leyendo.
  vec3 viva = max(mix(vec3(luma(col)), col, 1.7), 0.0);
  col = mix(col, mix(viva, uPulsoC, 0.4), l1 * 0.6);
  col = mix(col, mix(viva, uPulsoC2, 0.4), l2 * 0.6);
  col = mix(col, vec3(1.0), (1.0 - uOscuro) * 0.42 * clamp(l1 + l2, 0.0, 1.0));
  col += uOscuro * min(uPulsoC * l1 + uPulsoC2 * l2, vec3(0.16)) * 2.0;
  // La revelación: el papel cubre y el gradiente se descubre por un frente desenfocado. Tres formas (uRevM): un domo
  // que sube desde abajo, un iris que se abre desde un punto (uRevO) y una cortina diagonal. La luz va por delante:
  // en el frente el color se aviva (uRevL) y lo recién descubierto llega un poco sobreexpuesto y se asienta.
  float m = 1.0;
  float filo = 0.0;
  if (uRev < 0.999) {
    if (uRevM < 0.5) {
      float x = v.x - 0.5;
      float borde = uRev * 2.05 - 0.5 - 0.9 * x * x;
      m = 1.0 - smoothstep(borde - 0.04, borde + 0.38, v.y);
      float q = (v.y - borde - 0.15) / 0.17;
      filo = exp(-q * q);
    } else if (uRevM < 1.5) {
      vec2 o = vec2(uRevO.x * uAsp, uRevO.y);
      float lejos = length(max(o, vec2(uAsp, 1.0) - o)) + 0.44;
      float d = distance(p0, o);
      // El frente no es de compás: lo ondula la propia malla.
      d += 0.045 * sin(atan(p0.y - o.y, p0.x - o.x) * 3.0 + uT * 0.6) + 0.028 * sin(p0.x * 5.0 - uT * 0.4);
      float borde = uRev * lejos;
      m = 1.0 - smoothstep(borde - 0.36, borde + 0.04, d);
      float q = (d - borde + 0.15) / 0.16;
      filo = exp(-q * q);
    } else if (uRevM > 2.5) {
      // Calma: nada viaja; el gradiente entero asoma o termina de llegar, parejo.
      m = uRev;
    } else {
      vec2 n = normalize(vec2(0.62, 0.78));
      float d = dot(vec2(v.x * uAsp, v.y), n) / (uAsp * n.x + n.y);
      d += 0.03 * sin(v.x * 6.0 + uT * 0.5);
      float borde = uRev * 1.55 - 0.3;
      m = 1.0 - smoothstep(borde - 0.04, borde + 0.3, d);
      float q = (d - borde - 0.12) / 0.13;
      filo = exp(-q * q);
    }
  }
  col = max(col, 0.0);
  vec3 encendida = max(mix(vec3(luma(col)), col, 1.9), 0.0);
  col = mix(col, encendida, 0.45 * uRevL * m);
  col = mix(uPapel, col, m);
  // El filo de luz: en claro tiñe el papel con el color avivado; en oscuro, lo enciende.
  float luzFilo = filo * uRevL;
  col = mix(col, mix(encendida, vec3(1.0), 0.2), (1.0 - uOscuro) * luzFilo * 0.5);
  col += uOscuro * encendida * luzFilo * 0.32;
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), uAlfa);
}`

/** Las escenas leen los colores de este píxel (`C`), no los de la paleta (`uC`): así la paleta nueva puede llegar desde un punto. */
const fragmento = (estilo: EstiloFondo) => CABEZA + ESCENAS[estilo].replaceAll('uC[', 'C[') + PIE

/** Un color «#rrggbb» en RGB lineal (se mezcla en lineal para que los cruces no se ensucien). */
function lineal(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  const canal = (c: number) => Math.pow(c / 255, 2.2)
  return [canal((n >> 16) & 255), canal((n >> 8) & 255), canal(n & 255)]
}

const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const mezcla = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Cuánto se ve el fondo: intensidad (0 papel liso, 1 la malla completa) y saturación (escala del croma, 1 la de la paleta). */
export type AjusteFondo = { intensidad: number; saturacion: number }

const acota = (n: number) => Math.min(1, Math.max(0, n))
const aHex = (c: RGB) =>
  '#' +
  c
    .map((v) =>
      Math.round(255 * Math.pow(acota(v), 1 / 2.2))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')

// OKLab: para escalar el croma sin mover el tono ni la luminosidad (en RGB el gris se cuela y los tonos se corren).
function aOklab([r, g, b]: RGB): RGB {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
function deOklab([L, a, b]: RGB): RGB {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}
const dentro = (c: RGB) => c.every((v) => v >= -0.002 && v <= 1.002)

/** Un color entre `a` y `b` («#rrggbb»), mezclado en OKLab: el paso de un tono a otro no se agrisa por el camino. */
export function mezclarColor(a: string, b: string, t: number) {
  const A = aOklab(lineal(a))
  const B = aOklab(lineal(b))
  const k = acota(t)
  return aHex(deOklab([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]))
}

/** Escala el croma de un color lineal. Si se sale del gamut baja el croma hasta que quepa (así el tono no se corre). */
function saturar(c: RGB, k: number): RGB {
  if (Math.abs(k - 1) < 1e-3) return c
  const [L, a, b] = aOklab(c)
  const con = (f: number) => deOklab([L, a * f, b * f])
  let r = con(k)
  if (dentro(r)) return r
  let lo = 0
  let hi = k
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2
    if (dentro(con(mid))) lo = mid
    else hi = mid
  }
  r = con(lo)
  return r
}

/**
 * Los colores de la paleta con la saturación y la intensidad del fondo aplicadas. Se calcula sólo cuando
 * cambia la paleta o un deslizador (nunca por cuadro). La intensidad mezcla hacia el papel en lineal.
 */
export function ajustarColores(colores: Colores, { intensidad, saturacion }: AjusteFondo): Colores {
  if (intensidad >= 0.999 && Math.abs(saturacion - 1) < 1e-3) return colores
  const papel = lineal(colores.papel)
  const t = 1 - acota(intensidad)
  return {
    papel: colores.papel,
    malla: colores.malla.map((h) => aHex(mezcla(saturar(lineal(h), saturacion), papel, t))),
  }
}

/**
 * Un pulso: dónde (0–1 de la ventana, y hacia abajo como en CSS), qué tan fuerte (0–1) y, si se da, de qué color
 * («#rrggbb»; sin él, la luz de la paleta), qué tan lejos llega su anillo (en altos de ventana; 0.9 por defecto) y
 * cuánto dura (ms). Sube en el primer 18 % de su vida y se apaga despacio.
 */
export type Pulso = { x?: number; y?: number; fuerza?: number; color?: string; alcance?: number; dura?: number }

/** Cómo se descubre el gradiente: un domo que sube, un iris desde un punto o una cortina diagonal. */
export type Revelacion = 'iris' | 'domo' | 'cortina'
export const REVELACIONES: readonly Revelacion[] = ['iris', 'domo', 'cortina']
const MODO_REV: Record<Revelacion | 'fundido', number> = { domo: 0, iris: 1, cortina: 2, fundido: 3 }
/** `fundido` es el de «calma»: sin frente que viaje, el gradiente entero sube o baja de intensidad. */
export type Velo = { modo?: Revelacion | 'fundido'; x?: number; y?: number }

export type Malla = {
  /**
   * Lleva la malla a estos colores en `ms` (0: al momento). Mientras cambia, las manchas se agitan. Con `desde`
   * (0–1 de la ventana), la paleta nueva crece desde ese punto en lugar de cambiar en todo el lienzo a la vez.
   */
  pintar(colores: Colores, ms?: number, desde?: { x: number; y: number }): void
  /** Cubre con el papel y deja subir el gradiente en `ms`. */
  revelar(ms: number): void
  /**
   * Lleva lo descubierto a `hasta` (0: todo papel; 1: todo gradiente) en `ms`, desde donde esté. Con `x`, `y` (0–1 de
   * la ventana) el iris se abre desde ese punto. Es la puerta del POS: entreabierta en el PIN, abierta al entrar.
   */
  velo(hasta: number, ms: number, o?: Velo): void
  /** Velocidad del tiempo (0: quieta). */
  ritmo(n: number): void
  /** Cuánto se pliega el líquido (0 nada, 1 lo de diseño, 1.6 mucho). */
  amplitud(n: number): void
  /** Cambia de estilo; con `ms` > 0 el nuevo se funde sobre el anterior. */
  estilo(e: EstiloFondo, ms?: number): void
  /** Si el tema es oscuro (la luz se suma en lugar de aclarar). */
  oscuro(si: boolean): void
  /** Una luz que se abre desde un punto. */
  pulso(p: Pulso): void
  /** Vuelve a medir el lienzo (cambió la ventana). */
  medir(): void
  destruir(): void
}

/** Lo que dura un pulso, en ms, si no se dice otra cosa: la luz sube rápido y se va despacio. */
const PULSO_MS = 1900
/** Lo más que avanza un color entre un cuadro y el siguiente (ms): lo que dura un cuadro del fondo. */
const AVANCE = 1000 / FONDO.fps

type PulsoVivo = { x: number; y: number; t0: number; fuerza: number; dura: number; alcance: number; color: RGB | null }
const QUIETO: PulsoVivo = { x: 0.5, y: 0.5, t0: 0, fuerza: 0, dura: PULSO_MS, alcance: 0.9, color: null }

/**
 * Monta la malla en `canvas`. Devuelve `null` si no hay WebGL o el shader no compila (el fondo CSS toma su lugar).
 * Los cuadros por segundo de la página los mide fondo.tsx con su propio medidor (no depende de esta malla).
 */
export function crearMalla(canvas: HTMLCanvasElement, inicial: EstiloFondo = 'fluida'): Malla | null {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' })
  if (!gl) return null
  const armar = (tipo: number, fuente: string) => {
    const s = gl.createShader(tipo)
    if (!s) return null
    gl.shaderSource(s, fuente)
    gl.compileShader(s)
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
  }
  const vs = armar(gl.VERTEX_SHADER, VERT)
  if (!vs) return null
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)

  type Programa = { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null>; lugar: number }
  const programas = new Map<EstiloFondo, Programa | null>()
  /** Compila el estilo la primera vez que se pide (los demás no cuestan nada hasta que se eligen). */
  const programa = (e: EstiloFondo): Programa | null => {
    if (programas.has(e)) return programas.get(e)!
    const fs = armar(gl.FRAGMENT_SHADER, fragmento(e))
    const prog = gl.createProgram()
    let r: Programa | null = null
    if (fs && prog) {
      gl.attachShader(prog, vs)
      gl.attachShader(prog, fs)
      gl.linkProgram(prog)
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const u: Programa['u'] = {}
        for (const n of ['uC', 'uD', 'uFrente', 'uPapel', 'uT', 'uAsp', 'uRev', 'uRevM', 'uRevL', 'uRevO', 'uAgita', 'uMov', 'uOscuro', 'uAlfa', 'uPulso', 'uPulso2', 'uPulsoC', 'uPulsoC2', 'uPulsoA', 'uPulsoA2'])
          u[n] = gl.getUniformLocation(prog, n)
        r = { prog, u, lugar: gl.getAttribLocation(prog, 'p') }
      }
    }
    programas.set(e, r)
    return r
  }
  if (!programa(inicial)) return null

  let vivo = true
  let cuadro = 0
  let tiempo = Math.random() * 40
  let ritmo = 1
  let amp = 1
  let oscuro = 0
  let pintado = 0
  /** El último cuadro que hubo, o cuándo se pidió el primero. */
  let visto = 0
  // Colores: de dónde viene, a dónde va y cuánto lleva.
  let desde: RGB[] = []
  let hacia: RGB[] = []
  let ahora: RGB[] = []
  let cambio: { t0: number; ms: number; radial?: { x: number; y: number } } = { t0: 0, ms: 0 }
  // Revelación: de cuánto a cuánto, desde cuándo, de qué forma y desde dónde.
  let rev = { de: 1, a: 1, t0: 0, ms: 0, modo: 0, x: 0.5, y: 0.5, vaiven: false }
  /**
   * Cuánto hay descubierto en `t` y cuánto lleva el viaje (0–1). Un paso corto (un dígito del PIN) arranca rápido y
   * frena. Abrir o cerrar del todo toma impulso, cruza la pantalla y se asienta: el arranque lento es el instante en
   * que suena y las piezas de la entrada se sueltan; lo rápido les pasa por encima cuando ya van en camino.
   */
  const descubierto = (t: number) => {
    // El reloj del cuadro puede ir un pelo atrás del instante en que se pidió el velo: nunca menos de cero.
    const k = rev.ms ? Math.min(1, Math.max(0, (t - rev.t0) / rev.ms)) : 1
    const q = Math.pow(k, 0.85)
    const e = rev.vaiven ? (q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2) : 1 - Math.pow(1 - k, 3)
    return { k, v: rev.de + (rev.a - rev.de) * e }
  }
  // Estilo: el de ahora y, mientras se funde, el anterior.
  let estilo = inicial
  let previo: EstiloFondo | null = null
  let fundido = { t0: 0, ms: 0 }
  // Pulsos: el más nuevo y el anterior, que se sigue apagando.
  let pul: [PulsoVivo, PulsoVivo] = [QUIETO, QUIETO]
  /** Lo que pasó y se tiene que ver en el cuadro siguiente, sin esperar el turno de los 30 cuadros. */
  let urgente = false
  const plano = new Float32Array(15)
  const planoD = new Float32Array(15)

  const medir = () => {
    const ancho = Math.max(64, Math.min(384, Math.round(canvas.clientWidth / FONDO.escala)))
    const alto = Math.max(48, Math.round((ancho * canvas.clientHeight) / Math.max(1, canvas.clientWidth)))
    // Cambiar `width`/`height` de un lienzo borra su dibujo, y la malla sólo se repinta a FONDO.fps: sin
    // más, cada cambio de tamaño (F11, arrastrar la ventana, la barra del navegador en el teléfono) deja
    // uno o dos cuadros en negro. Por eso (1) un cambio chico no reasigna el búfer: el navegador ya
    // estira el lienzo y la malla es de baja frecuencia; y (2) si se reasigna, se vuelve a pintar en el
    // acto, en el mismo cuadro, antes de que el navegador lo presente.
    const poco = (a: number, b: number) => Math.abs(a - b) <= Math.max(2, b * 0.06)
    if (!canvas.width || !poco(ancho, canvas.width) || !poco(alto, canvas.height)) {
      canvas.width = ancho
      canvas.height = alto
      gl.viewport(0, 0, ancho, alto)
      if (ahora.length) dibujar(performance.now())
    }
    pedir()
  }

  type Luz = { pulso: [number, number, number, number]; color: RGB; forma: [number, number, number] }
  /** Una pasada de un estilo con su opacidad (1: tapa; menos: se funde sobre lo que había). */
  const pasada = (e: EstiloFondo, alfa: number, agita: number, r: number, filo: number, luces: [Luz, Luz], frente: [number, number, number, number], antes: RGB[]) => {
    const pr = programa(e)
    if (!pr) return
    gl.useProgram(pr.prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.enableVertexAttribArray(pr.lugar)
    gl.vertexAttribPointer(pr.lugar, 2, gl.FLOAT, false, 0, 0)
    for (let i = 0; i < 5; i++) {
      plano.set(ahora[i] ?? [1, 1, 1], i * 3)
      planoD.set(antes[i] ?? ahora[i] ?? [1, 1, 1], i * 3)
    }
    const papel = ahora[5] ?? [1, 1, 1]
    const u = pr.u
    gl.uniform3fv(u.uC, plano)
    gl.uniform3fv(u.uD, planoD)
    gl.uniform4f(u.uFrente, frente[0], frente[1], frente[2], frente[3])
    gl.uniform3f(u.uPapel, papel[0], papel[1], papel[2])
    gl.uniform1f(u.uT, tiempo)
    gl.uniform1f(u.uAsp, canvas.width / Math.max(1, canvas.height))
    gl.uniform1f(u.uRev, r)
    gl.uniform1f(u.uRevM, rev.modo)
    gl.uniform1f(u.uRevL, filo)
    gl.uniform2f(u.uRevO, rev.x, rev.y)
    gl.uniform1f(u.uAgita, agita)
    gl.uniform1f(u.uMov, amp)
    gl.uniform1f(u.uOscuro, oscuro)
    gl.uniform1f(u.uAlfa, alfa)
    const [a, b] = luces
    gl.uniform4f(u.uPulso, a.pulso[0], a.pulso[1], a.pulso[2], a.pulso[3])
    gl.uniform4f(u.uPulso2, b.pulso[0], b.pulso[1], b.pulso[2], b.pulso[3])
    gl.uniform3f(u.uPulsoC, a.color[0], a.color[1], a.color[2])
    gl.uniform3f(u.uPulsoC2, b.color[0], b.color[1], b.color[2])
    gl.uniform3f(u.uPulsoA, a.forma[0], a.forma[1], a.forma[2])
    gl.uniform3f(u.uPulsoA2, b.forma[0], b.forma[1], b.forma[2])
    if (alfa < 1) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    } else gl.disable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** La luz de un pulso en el instante `t`: dónde, cuánto, de qué color y de qué forma. */
  const luz = (p: PulsoVivo, t: number): Luz => {
    const vida = p.fuerza ? Math.min(1, (t - p.t0) / p.dura) : 1
    if (vida >= 1) p.fuerza = 0
    const sube = Math.min(1, vida / 0.18)
    const envolvente = p.fuerza * (vida < 0.18 ? suave(sube) : Math.pow(1 - (vida - 0.18) / 0.82, 2))
    // El frente arranca rápido y frena (ease-out): la luz sale disparada de donde pasó algo y se asienta.
    const frente = 0.03 + p.alcance * (1 - Math.pow(1 - vida, 2))
    // Un pulso chico (un susurro) tiene el anillo más fino y el brillo más cerca.
    const forma: Luz['forma'] = [p.alcance < 0.6 ? 6.5 : 3.2, 0.5, Math.min(1, Math.max(0.25, p.alcance))]
    const color = p.color ?? (ahora.length ? mezcla(ahora[1], ahora[3], 0.25) : [1, 1, 1])
    return { pulso: [p.x, p.y, envolvente, frente], color, forma }
  }

  const dibujar = (t: number) => {
    const k = cambio.ms ? Math.min(1, (t - cambio.t0) / cambio.ms) : 1
    const { k: kr, v: r } = descubierto(t)
    const f = fundido.ms ? Math.min(1, (t - fundido.t0) / fundido.ms) : 1
    // El cambio de paleta: en todo el lienzo (se mezclan los colores aquí) o creciendo desde un punto (el shader
    // mezcla, por píxel, los de antes y los nuevos; el borde avanza rápido y frena).
    let frente: [number, number, number, number] = [0, 0, 0, 0]
    let antes = ahora
    if (hacia.length) {
      if (cambio.radial && k < 1) {
        const { x, y } = cambio.radial
        const asp = canvas.width / Math.max(1, canvas.height)
        const lejos = Math.hypot(Math.max(x, 1 - x) * asp, Math.max(y, 1 - y)) + 0.36
        frente = [x, y, 0.02 + lejos * (1 - Math.pow(1 - k, 3)), 1]
        antes = desde
        ahora = hacia
      } else {
        ahora = hacia.map((c, i) => mezcla(desde[i] ?? c, c, suave(k)))
        antes = ahora
      }
    }
    if (k >= 1) cambio = { t0: 0, ms: 0 }
    // Cuánto cambia el velo en este viaje: un dígito lo mueve apenas; entrar, todo.
    const tramo = Math.min(1, Math.abs(rev.a - rev.de) * 1.5)
    const viaja = rev.ms ? 1 - kr : 0
    if (kr >= 1) {
      rev.ms = 0
      rev.de = rev.a
    }
    if (f >= 1) {
      fundido.ms = 0
      previo = null
    }
    // Los dos pulsos: suben en 18 % de su vida y se apagan despacio; el frente de luz viaja hacia afuera.
    const luces: [Luz, Luz] = [luz(pul[0], t), luz(pul[1], t)]
    // Mientras cambia de paleta o se revela, la mancha se mueve más: es color en movimiento. Con el fondo quieto
    // («calma», o el movimiento del fondo en cero) no: el color cambia en su sitio.
    const agita = ritmo > 0 ? Math.max(Math.sin(Math.PI * k), viaja * tramo) : 0
    // El filo de luz: fuerte mientras el velo viaja; en reposo, entreabierto, queda un resplandor quieto.
    const filo = r < 0.999 ? Math.max(0.5 * (1 - r), Math.sin(Math.PI * Math.min(1, kr * 1.15)) * tramo * (rev.ms ? 1 : 0)) : 0
    if (previo) {
      pasada(previo, 1, agita, r, filo, luces, frente, antes)
      pasada(estilo, suave(f), agita, r, filo, luces, frente, antes)
    } else pasada(estilo, 1, agita, r, filo, luces, frente, antes)
    return agita + Math.max(luces[0].pulso[2], luces[1].pulso[2]) * 0.6
  }

  const activo = () => ritmo > 0 || cambio.ms > 0 || rev.ms > 0 || fundido.ms > 0 || pul[0].fuerza > 0 || pul[1].fuerza > 0

  /**
   * Al montar una pantalla la página se detiene un momento. Ese rato no cuenta para el color ni la luz que van llegando: si
   * contara, aparecerían casi puestos, de un cuadro a otro. El velo de la entrada sí va con el reloj: se arma a su hora.
   */
  const sinElTiron = (t: number) => {
    const perdido = t - visto - AVANCE
    visto = t
    if (perdido <= 0) return
    for (const c of [cambio, fundido, ...pul]) if (c.t0) c.t0 += Math.max(0, Math.min(perdido, t - c.t0))
  }

  const paso = (t: number) => {
    cuadro = 0
    if (!vivo) return
    sinElTiron(t)
    // Mientras el velo viaja se pinta en cada cuadro: es lo que se está mirando.
    if (urgente || rev.ms > 0 || t - pintado >= 1000 / FONDO.fps - 3) {
      urgente = false
      const dt = pintado ? Math.min(0.1, (t - pintado) / 1000) : 0
      pintado = t
      const agita = dibujar(t)
      if (ritmo > 0) tiempo += dt * FONDO.velocidad * (ritmo + agita * 3 * Math.min(1, ritmo + 0.35))
    }
    if (activo() && document.visibilityState === 'visible') cuadro = requestAnimationFrame(paso)
    else pintado = 0
  }
  function pedir() {
    if (!vivo || cuadro) return
    visto = performance.now()
    cuadro = requestAnimationFrame(paso)
  }
  const visible = () => {
    pintado = 0
    if (document.visibilityState === 'visible') pedir()
  }
  document.addEventListener('visibilitychange', visible)

  return {
    pintar(colores, ms = 0, origen) {
      const destino = [...colores.malla.slice(0, 5), colores.papel].map(lineal)
      // Si llega otro cambio a la mitad de uno que crecía desde un punto, se parte de lo que más se ve.
      const enCurso = cambio.radial && cambio.ms ? (performance.now() - cambio.t0) / cambio.ms : 1
      desde = !ahora.length ? destino : enCurso < 0.5 ? desde : ahora
      hacia = destino
      cambio = ms > 0 && ahora.length ? { t0: performance.now(), ms, radial: origen ? { x: acota(origen.x), y: 1 - acota(origen.y) } : undefined } : { t0: 0, ms: 0 }
      if (!cambio.ms) ahora = destino
      urgente = true
      pedir()
    },
    revelar(ms) {
      rev = { de: 0, a: 1, t0: performance.now(), ms, modo: 0, x: 0.5, y: 0.5, vaiven: false }
      pedir()
    },
    velo(hasta, ms, o = {}) {
      const t = performance.now()
      const de = descubierto(t).v
      rev = {
        de: ms > 0 ? de : acota(hasta),
        a: acota(hasta),
        t0: t,
        ms: ms > 0 ? ms : 0,
        modo: o.modo ? MODO_REV[o.modo] : rev.modo,
        x: o.x === undefined ? rev.x : acota(o.x),
        // y llega hacia abajo (como en CSS); el shader la quiere hacia arriba.
        y: o.y === undefined ? rev.y : 1 - acota(o.y),
        vaiven: ms > 0 && Math.abs(acota(hasta) - de) > 0.45,
      }
      urgente = true
      pedir()
    },
    ritmo(n) {
      ritmo = n
      pedir()
    },
    amplitud(n) {
      amp = n
      pedir()
    },
    estilo(e, ms = 0) {
      if (e === estilo || !programa(e)) return
      previo = ms > 0 && ahora.length ? estilo : null
      estilo = e
      fundido = previo ? { t0: performance.now(), ms } : { t0: 0, ms: 0 }
      if (!previo && ahora.length) dibujar(performance.now())
      pedir()
    },
    oscuro(si) {
      oscuro = si ? 1 : 0
      pedir()
    },
    pulso({ x = 0.5, y = 0.55, fuerza = 1, color, alcance = 0.9, dura = PULSO_MS }) {
      // y llega hacia abajo (como en CSS); el shader la quiere hacia arriba. El pulso de antes no se corta: pasa al
      // segundo lugar y se sigue apagando a su ritmo.
      pul = [{ x: acota(x), y: 1 - acota(y), t0: performance.now(), fuerza: Math.min(1.5, Math.max(0, fuerza)), dura, alcance, color: color ? lineal(color) : null }, pul[0]]
      urgente = true
      pedir()
    },
    medir,
    destruir() {
      vivo = false
      cancelAnimationFrame(cuadro)
      document.removeEventListener('visibilitychange', visible)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

/**
 * El mismo fondo como degradados CSS: la versión ligera, sin WebGL, y lo que el vidrio del kit ve en su foto
 * de la página. Cada estilo con su forma: manchas en las esquinas, horizonte, cortinas o pliegues.
 */
export function mallaCss({ malla, papel }: Colores, estilo: EstiloFondo = 'fluida') {
  const [c0, c1, c2, c3, c4] = malla
  if (estilo === 'grano')
    return [
      `radial-gradient(70% 42% at 50% 92%, ${c1} 0%, transparent 100%)`,
      `linear-gradient(to top, ${c3} 0%, ${c1} 16%, ${c2} 46%, ${c0} 100%)`,
      papel,
    ].join(', ')
  if (estilo === 'aurora')
    return [
      `radial-gradient(90% 26% at 30% 36%, ${c1} 0%, transparent 100%)`,
      `radial-gradient(80% 22% at 70% 52%, ${c2} 0%, transparent 100%)`,
      `radial-gradient(90% 24% at 45% 68%, ${c3} 0%, transparent 100%)`,
      `linear-gradient(${c0}, color-mix(in srgb, ${c0}, ${c4} 35%))`,
      papel,
    ].join(', ')
  if (estilo === 'seda')
    return [
      `linear-gradient(115deg, transparent 20%, color-mix(in srgb, ${c0} 40%, transparent) 34%, transparent 46%, transparent 58%, color-mix(in srgb, ${c0} 30%, transparent) 70%, transparent 82%)`,
      `radial-gradient(78% 82% at 0% 0%, ${c0} 0%, transparent 100%)`,
      `radial-gradient(70% 78% at 100% 0%, ${c1} 0%, transparent 100%)`,
      `radial-gradient(76% 76% at 100% 100%, ${c2} 0%, transparent 100%)`,
      `radial-gradient(70% 72% at 0% 100%, ${c3} 0%, transparent 100%)`,
      `linear-gradient(${c4}, ${c4})`,
      papel,
    ].join(', ')
  return [
    `radial-gradient(78% 82% at 0% 0%, ${c0} 0%, ${c0} 18%, transparent 100%)`,
    `radial-gradient(70% 78% at 100% 0%, ${c1} 0%, transparent 100%)`,
    `radial-gradient(76% 76% at 100% 100%, ${c2} 0%, transparent 100%)`,
    `radial-gradient(70% 72% at 0% 100%, ${c3} 0%, transparent 100%)`,
    `radial-gradient(46% 40% at 38% 62%, ${c4} 0%, transparent 100%)`,
    `linear-gradient(${c4}, ${c4})`,
    papel,
  ].join(', ')
}

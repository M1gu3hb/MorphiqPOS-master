/**
 * Whether two pictures show the same, asked of the GPU without waiting for the answer.
 *
 * The glass compares each new picture of its surroundings with the one before. Reading it back to
 * compare it here made the page stand still until the GPU had finished all it had been given: on a
 * press, when the page has just changed too, that was 50 to 200 ms. So the GPU compares them itself:
 * GLANCE draws only where they differ, a query notes whether anything was drawn, and its answer is
 * collected once it is there.
 */

/**
 * Both pictures at a glance, a quarter of their size each way (a mip level they have already): still
 * finer than the glass ever sees them (the rim reads them blurred over its reach). Alike to within
 * 2 levels of 255, they show the same on the rim.
 */
export const GLANCE_LEVEL = 2
export const GLANCE = `#version 300 es
precision highp float;
uniform sampler2D uWas, uNext;
out vec4 o;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 d = abs(texelFetch(uWas, at, ${GLANCE_LEVEL}) - texelFetch(uNext, at, ${GLANCE_LEVEL}));
  if (max(max(d.r, d.g), max(d.b, d.a)) < 2.5 / 255.0) discard;
  o = vec4(1.0);
}
`
/** It is asked for this often (ms), and given up after this long. */
const EVERY = 8
const GIVE_UP = 1500

/**
 * Notes whether `draw` draws anything. `tell` gets that a few frames later (null: it could not be
 * known). Returns what gives it up: nothing is told then.
 */
export function askDrawn(gl: WebGL2RenderingContext, draw: () => void, tell: (drawn: boolean | null) => void) {
  const query = gl.createQuery()
  if (query) gl.beginQuery(gl.ANY_SAMPLES_PASSED, query)
  draw()
  if (query) gl.endQuery(gl.ANY_SAMPLES_PASSED)

  const until = performance.now() + GIVE_UP
  let timer: ReturnType<typeof setTimeout> | undefined
  let over = false
  const end = () => {
    if (over) return
    over = true
    clearTimeout(timer)
    gl.deleteQuery(query)
  }
  const look = () => {
    if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      const drawn = !!gl.getQueryParameter(query, gl.QUERY_RESULT)
      end()
      return tell(drawn)
    }
    if (!query || gl.isContextLost() || performance.now() > until) {
      end()
      return tell(null)
    }
    timer = setTimeout(look, EVERY)
  }
  timer = setTimeout(look, EVERY)
  return end
}

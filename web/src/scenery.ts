/** The moving backgrounds, drawn by the graphics card: a sea of dots with a stolen line to follow, a cloth, and a name written in dots. They are only decoration, so without WebGL nothing is missing. */

/** Four colours of the page, in the order the shaders know them. */
type Colours = [low: string, mid: string, high: string, mark: string]
interface Scene {
  vertex: string
  fragment: string
  colours: Colours
  /** Three numbers for each dot, for this size. Without them, one triangle covers the whole canvas. */
  dots?: (width: number, height: number) => Float32Array
  /** Pixels drawn for each one of the page, at most. */
  density: number
}

const SHARED = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time, density;
uniform vec3 low, mid, high, mark;
`
const WHOLE = `void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`
const ROUND = `in vec4 tint;
out vec4 colour;
void main() { colour = tint * smoothstep(.5, .36, length(gl_PointCoord - .5)); }`

const SEA = `in vec3 dot;
out vec4 tint;
void main() {
  vec2 p = vec2((dot.x - .5) * 13., dot.y * 6.5);
  float swell = sin(p.x * .95 + time * .32) * .5 + sin(p.x * .5 - p.y * 1.15 + time * .24) * .75 + sin(p.y * 1.9 + p.x * .35 + time * .4) * .25;
  vec2 at = vec2((dot.x - .5) * 2.5 * mix(1.15, .92, dot.y), mix(-1.15, .7, dot.y) + swell * .3);
  // What was stolen: one line that runs through the sea, brightest at its head.
  float behind = fract(time * .045) * 1.5 - dot.x;
  float line = step(abs(dot.y - .46 - .12 * sin(dot.x * 5. + 1.)), .5 / dot.z) * step(0., behind) * max(0., 1. - behind * 2.2);
  // Quiet behind the title.
  float open = smoothstep(.12, .8, abs(at.x)) * .9 + .1;
  float crest = smoothstep(-.7, 1.3, swell);
  float light = open * mix(.14, 1., crest * crest) * smoothstep(1.05, .5, dot.y) * smoothstep(-1.15, -.6, at.y);
  float strength = max(light, line * mix(.35, 1., open));
  tint = vec4(mix(mix(mid, high, crest * crest), mark, min(1., line * 1.6)), 1.) * strength;
  gl_Position = vec4(at, 0., 1.);
  gl_PointSize = density * (mix(1.5, 2.5, crest) + 2.6 * line);
}`

const CLOTH = `out vec4 colour;
void main() {
  vec2 p = gl_FragCoord.xy / size;
  float t = time * .16;
  vec2 q = vec2((p.x - .5) * size.x / size.y, p.y * 1.15);
  q.x += .2 * sin(q.y * 2.4 + t * 1.6) + .08 * sin(q.y * 5.1 - t * 1.2 + q.x * 1.7);
  q.y += .1 * sin(q.x * 2.7 - t);
  float turn = q.x * 2.5 + 1.15 * sin(q.y * 1.7 + t) + .55 * sin(q.x * 3.9 - t * .9 + q.y * .8);
  float fold = .5 + .5 * sin(turn), lit = .5 + .5 * sin(turn + .95);
  vec3 cloth = mix(low, mid, smoothstep(.05, .85, fold));
  cloth = mix(cloth, high, pow(lit, 5.) * smoothstep(.15, .8, fold) * .85);
  // It hangs from above, and its upper edge flutters.
  float edge = .86 + .07 * sin(q.x * 1.9 + t * 1.5) + .04 * sin(q.x * 4.3 - t * 2.);
  float body = smoothstep(edge, edge - .5, p.y) * smoothstep(0., .1, p.x) * smoothstep(1., .9, p.x);
  float grain = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) - .5;
  colour = vec4(mix(low, cloth, body) + grain * .05, 1.);
}`

const NAME = `in vec3 dot;
out vec4 tint;
void main() {
  float wave = .5 + .5 * sin(dot.x * 9. - time * .8 + dot.y * 3.) * sin(dot.x * 3.7 + time * .33);
  float line = dot.z * smoothstep(.09, 0., abs(dot.x - fract(time * .06) * 1.4 + .2 + (dot.y - .5) * .12));
  float strength = mix(.1 + .16 * wave, .5 + .5 * wave, dot.z) * smoothstep(0., .35, dot.y);
  tint = vec4(mix(mix(mid, high, wave * dot.z), mark, line), 1.) * max(strength, line);
  gl_Position = vec4(dot.x * 2. - 1., 1. - dot.y * 2., 0., 1.);
  gl_PointSize = density * mix(1.6 + 1.6 * wave, 4.4 + 2.4 * wave, dot.z);
}`

const scenes = new Set<(still: boolean) => void>()
let still = matchMedia('(prefers-reduced-motion: reduce)').matches
export const isStill = (): boolean => still
/** Stops or starts every background of the page. */
export function setStill(value: boolean): void {
  still = value
  for (const run of scenes) run(value)
}

function show(canvas: HTMLCanvasElement, { vertex, fragment, colours, dots, density }: Scene): void {
  const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' })
  if (!gl) return
  const program = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, SHARED + code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const place = (name: string) => gl.getUniformLocation(program, name)
  if (dots) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    const slot = gl.getAttribLocation(program, 'dot')
    gl.enableVertexAttribArray(slot)
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0)
  }

  let count = 3, frame = 0, visible = false, clock = 9, last = 0
  function paint(): void {
    const style = getComputedStyle(canvas)
    ;(['low', 'mid', 'high', 'mark'] as const).forEach((name, index) => {
      const hex = style.getPropertyValue(colours[index]!).trim()
      gl!.uniform3fv(place(name), [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255))
    })
    draw()
  }
  function draw(): void {
    gl!.uniform1f(place('time'), clock)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    gl!.drawArrays(dots ? gl!.POINTS : gl!.TRIANGLES, 0, count)
  }
  function run(): void {
    cancelAnimationFrame(frame)
    if (still || !visible) return
    last = performance.now()
    const next = (now: number) => {
      clock += Math.min(now - last, 100) / 1000
      last = now
      draw()
      frame = requestAnimationFrame(next)
    }
    frame = requestAnimationFrame(next)
  }
  scenes.add(run)
  new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas, scale = Math.min(devicePixelRatio, 2) * density
    if (!width || !height) return
    canvas.width = width * scale
    canvas.height = height * scale
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(place('size'), canvas.width, canvas.height)
    gl.uniform1f(place('density'), scale)
    if (dots) {
      const all = dots(width, height)
      gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW)
      count = all.length / 3
    }
    paint()
  }).observe(canvas)
  new IntersectionObserver(([entry]) => {
    visible = entry!.isIntersecting
    run()
  }).observe(canvas)
  addEventListener('theme', paint)
}

/** A sea of dots, and the line of stolen ones that crosses it. */
export const sea = (canvas: HTMLCanvasElement): void => show(canvas, {
  vertex: SEA, fragment: ROUND, colours: ['--deep', '--sea', '--foam', '--dot-moving'], density: 1,
  dots(width, height) {
    const across = Math.min(190, Math.ceil(width / 7.5)), rows = Math.min(84, Math.ceil(height / 9))
    return Float32Array.from({ length: across * rows * 3 }, (_, index) => {
      const at = Math.floor(index / 3)
      return [(at % across) / (across - 1), Math.floor(at / across) / (rows - 1), rows][index % 3]!
    })
  },
})

/** A cloth that moves slowly behind other things. It has no detail to lose, so it is drawn small. */
export const cloth = (canvas: HTMLCanvasElement): void => show(canvas, {
  vertex: WHOLE, fragment: CLOTH, colours: ['--cloth-dark', '--cloth', '--cloth-light', '--dot-moving'], density: 0.6,
})

/** A name as wide as the canvas, written in large dots over small ones. */
export const nameInDots = (canvas: HTMLCanvasElement, name: string): void => show(canvas, {
  vertex: NAME, fragment: ROUND, colours: ['--deep', '--strong', '--foam', '--dot-moving'], density: 1,
  dots(width, height) {
    const gap = Math.max(4.5, Math.min(8, width / 150)), across = Math.floor(width / gap), rows = Math.floor(height / gap)
    const pen = Object.assign(document.createElement('canvas'), { width: across, height: rows }).getContext('2d', { willReadFrequently: true })!
    pen.font = "700 100px 'Geist Variable', sans-serif"
    const long = pen.measureText(name).width / 100
    pen.font = `700 ${across * 0.94 / long}px 'Geist Variable', sans-serif`
    pen.textAlign = 'center'
    pen.fillText(name, across / 2, rows * 0.86)
    const { data } = pen.getImageData(0, 0, across, rows)
    return Float32Array.from({ length: across * rows * 3 }, (_, index) => {
      const at = Math.floor(index / 3)
      return [((at % across) + 0.5) / across, (Math.floor(at / across) + 0.5) / rows, data[at * 4 + 3]! > 110 ? 1 : 0][index % 3]!
    })
  },
})

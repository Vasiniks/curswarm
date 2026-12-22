/**
 * The cave-in. Two textures: the sheet you are on and the one underneath. The top sheet is a grid
 * of slabs that sags, cracks and falls away from a point; the floor rises to meet the screen.
 * At c = 0 and c = 1 every pixel lines up with the real page, so the swap cannot be seen.
 */

export interface Look {
  /** Slab size in px, before fitting to the screen. */
  slab: [number, number]
  thick: number
  spin: number
  /** Where the floor gives way, 0 to 1 across and down. */
  at: [number, number]
}

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 a_pos;
layout(location=1) in float a_side;
layout(location=2) in vec2 a_cell;
layout(location=3) in vec4 a_rnd;
uniform vec2 u_grid, u_at;
uniform float u_asp, u_c, u_d, u_thick, u_spin, u_reach, u_floor, u_isFloor;
out vec3 v_world;
out vec2 v_uv;
out float v_side, v_fall;
out vec3 v_n;

float sag(vec2 p){
  vec2 n = vec2(p.x / u_asp, p.y);
  vec2 e = 1. - n * n * n * n;                 // pinned to the edges of the screen
  float r = distance(p, u_at) / u_reach;
  float deep = 1.5 * smoothstep(0., .62, u_c);
  return -deep * max(e.x, 0.) * max(e.y, 0.) * exp(-r * r * 9.);
}
vec3 slope(vec2 p){
  const float h = .01;
  return normalize(vec3(sag(p - vec2(h, 0.)) - sag(p + vec2(h, 0.)), sag(p - vec2(0., h)) - sag(p + vec2(0., h)), 2. * h));
}
mat3 turn(vec3 a, float t){
  float s = sin(t), c = cos(t), o = 1. - c;
  return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s,
              o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s,
              o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c);
}
void main(){
  vec3 w;
  v_side = a_side;
  v_fall = 0.;
  v_n = vec3(0., 0., 1.);
  if (u_isFloor > .5) {
    vec2 p = (a_pos.xy * 2. - 1.) * 9.;
    w = vec3(p, u_floor);
    v_uv = vec2(p.x / u_asp, p.y) * .5 + .5;
    v_side = 0.;
  } else {
    vec2 size = 1. / u_grid;
    vec2 mid = ((a_cell + .5) * size * 2. - 1.) * vec2(u_asp, 1.);
    float r = distance(mid, u_at) / u_reach;
    float when = .1 + .52 * pow(r, .85) + a_rnd.x * .07;
    float f = clamp((u_c - when) / .31, 0., 1.);
    float crack = smoothstep(when - .13, when, u_c) * smoothstep(0., .07, u_c);
    vec2 off = (a_pos.xy - .5) * size * vec2(2. * u_asp, 2.);
    v_uv = (a_cell + a_pos.xy) * size;
    // The slab bends with the sheet until it lets go, then keeps the shape it had.
    vec2 p = mid + off;
    float z = sag(p);
    vec3 centre = vec3(mid, sag(mid));
    vec3 local = vec3(p, z) - centre;
    local.xy *= 1. - .045 * crack;
    local.z += a_pos.z * u_thick * smoothstep(0., .05, u_c);
    vec3 axis = normalize(a_rnd.yzw - .5 + vec3(.001));
    mat3 spin = turn(axis, f * f * u_spin * (1. + a_rnd.x * 2.));
    local = spin * local;
    // Smooth light while the sheet bends, one flat light per slab once it has cracked.
    vec3 face = a_side > .5 ? vec3(sign(a_pos.x - .5) * .6, sign(a_pos.y - .5) * .6, .2) : normalize(mix(slope(p), slope(mid), crack));
    v_n = spin * face;
    centre.xy = mix(centre.xy, u_at, f * f * .42);
    centre.z -= f * f * 9.;
    w = centre + local;
    v_fall = f;
    if (f >= 1.) w = vec3(0., 0., -99.);
  }
  v_world = w;
  float dist = u_d - w.z, n = u_d * .3, far = u_d + 60.;
  gl_Position = vec4(w.x / u_asp * u_d, w.y * u_d, ((far + n) * dist - 2. * far * n) / (far - n), dist);
}`

const FRAG = `#version 300 es
precision highp float;
in vec3 v_world;
in vec2 v_uv;
in float v_side, v_fall;
in vec3 v_n;
uniform sampler2D u_tex;
uniform vec3 u_bg, u_next;
uniform vec2 u_grid;
uniform float u_c, u_floor, u_isFloor;
out vec4 o;
void main(){
  float dusk = mix(.3, 1., smoothstep(.05, .97, u_c));
  if (u_isFloor > .5) {
    vec3 col = u_next;
    vec2 edge = min(v_uv, 1. - v_uv);
    if (min(edge.x, edge.y) >= 0.) col = texture(u_tex, v_uv).rgb;
    else {
      // Outside the next sheet: a plain artboard grid, so the depth can be read.
      vec2 g = v_uv * u_grid * .5, w = fwidth(g);
      vec2 l = smoothstep(w * 1.4, vec2(0.), abs(fract(g - .5) - .5));
      col = mix(col, col * .72, max(l.x, l.y) * (1. - u_c));
    }
    o = vec4(col * dusk, 1.);
    return;
  }
  float lit = clamp(dot(normalize(v_n), vec3(-.3, .5, 1.)), .22, 1.3);
  vec3 col = v_side > .5 ? u_bg * .6 : texture(u_tex, v_uv).rgb;
  col *= mix(1., lit, smoothstep(0., .03, u_c));
  // Fade into the floor as the slab reaches it.
  float deep = clamp(v_world.z / min(u_floor, -.001), 0., 1.);
  col = mix(col, u_next * dusk, deep * deep * step(.0001, v_fall));
  o = vec4(col, 1.);
}`

export class Cave {
  private gl: WebGL2RenderingContext
  private u: Record<string, WebGLUniformLocation | null> = {}
  private textures = new Map<number, WebGLTexture>()
  private instances: WebGLBuffer
  private key = ''
  private count = 0
  private grid: [number, number] = [1, 1]
  private dpr = 1

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    const prog = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'program')
    gl.useProgram(prog)
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(prog, i)!.name
      this.u[name] = gl.getUniformLocation(prog, name)
    }

    // One slab: a top and four sides. Nobody ever sees the underside for long enough to miss it.
    const v: number[] = []
    const quad = (a: number[], b: number[], c: number[], d: number[], side: number) => {
      for (const p of [a, b, c, a, c, d]) v.push(...p, side)
    }
    quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], 0)
    quad([0, 0, -1], [1, 0, -1], [1, 0, 0], [0, 0, 0], 1)
    quad([0, 1, 0], [1, 1, 0], [1, 1, -1], [0, 1, -1], 1)
    quad([0, 0, -1], [0, 0, 0], [0, 1, 0], [0, 1, -1], 1)
    quad([1, 0, 0], [1, 0, -1], [1, 1, -1], [1, 1, 0], 1)
    quad([0, 0, -1], [0, 1, -1], [1, 1, -1], [1, 0, -1], 1)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12)
    this.instances = gl.createBuffer()!
    gl.enable(gl.DEPTH_TEST)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  }

  /** Draw fewer pixels when the graphics hardware cannot keep up. */
  coarser(): void {
    const { canvas } = this
    this.resize(canvas.width / this.dpr, canvas.height / this.dpr, this.dpr * 0.6)
  }

  resize(w: number, h: number, dpr: number): void {
    this.dpr = dpr
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    this.key = ''
  }

  upload(slot: number, source: HTMLCanvasElement): void {
    const { gl } = this
    let t = this.textures.get(slot)
    if (!t) this.textures.set(slot, (t = gl.createTexture()!))
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  private slabs(look: Look, w: number, h: number): void {
    const cols = Math.max(3, Math.round(w / look.slab[0]))
    const rows = Math.max(3, Math.round(h / look.slab[1]))
    const key = `${cols}x${rows}`
    if (key === this.key) return
    this.key = key
    this.grid = [cols, rows]
    this.count = cols * rows
    const d = new Float32Array(this.count * 6)
    let i = 0
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      d[i++] = x; d[i++] = y
      for (let k = 0; k < 4; k++) d[i++] = Math.random()
    }
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 0)
    gl.vertexAttribDivisor(2, 1)
    gl.enableVertexAttribArray(3)
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 24, 8)
    gl.vertexAttribDivisor(3, 1)
  }

  /** `c` runs from 0 (solid) to 1 (landed on the next sheet). `at` is the weak spot, 0 to 1. */
  render(top: number, floor: number, c: number, at: [number, number], look: Look, bg: Rgb, next: Rgb): void {
    const { gl, u, canvas } = this
    const asp = canvas.width / canvas.height
    this.slabs(look, canvas.width / this.dpr, canvas.height / this.dpr)
    const ex = (at[0] * 2 - 1) * asp
    const ey = 1 - at[1] * 2
    const dusk = 0.3 + 0.7 * smooth(0.05, 0.97, c)
    const fz = -6.5 * (1 - c) ** 1.6
    gl.clearColor(next[0] * dusk, next[1] * dusk, next[2] * dusk, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform2f(u.u_grid, ...this.grid)
    gl.uniform2f(u.u_at, ex, ey)
    gl.uniform1f(u.u_asp, asp)
    gl.uniform1f(u.u_c, c)
    gl.uniform1f(u.u_d, 2.3)
    gl.uniform1f(u.u_thick, look.thick)
    gl.uniform1f(u.u_spin, look.spin)
    gl.uniform1f(u.u_reach, Math.hypot(asp + Math.abs(ex), 1 + Math.abs(ey)))
    gl.uniform1f(u.u_floor, fz)
    gl.uniform3f(u.u_bg, ...bg)
    gl.uniform3f(u.u_next, ...next)

    gl.uniform1f(u.u_isFloor, 1)
    gl.bindTexture(gl.TEXTURE_2D, this.textures.get(floor) ?? null)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 1)
    gl.uniform1f(u.u_isFloor, 0)
    gl.bindTexture(gl.TEXTURE_2D, this.textures.get(top) ?? null)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.count)
  }
}

export type Rgb = [number, number, number]
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

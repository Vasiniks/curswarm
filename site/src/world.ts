/**
 * Everything behind the page: the living colour of each layer, the swarm of a few thousand
 * cursors, and the four ways one layer turns into the next. Pages take part as pictures with a
 * transparent ground, laid over the same moving colour, so the swap from page to picture and back
 * cannot be seen. Units: the screen is 2 high, y points up, the page lies at z = 0.
 */
import type { Cloud } from './shapes'

const D = 2.3 // distance from the camera to the page

const COMMON = `
uniform float u_asp, u_t, u_c, u_reach;
uniform vec2 u_at, u_grid;
float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 h3(float n){ return vec3(h1(n + .13), h1(n + 7.7), h1(n + 19.3)); }
mat3 turn(vec3 a, float t){
  float s = sin(t), c = cos(t), o = 1. - c;
  return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s,
              o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s,
              o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c);
}
float sag(vec2 p){
  vec2 n = vec2(p.x / u_asp, p.y);
  vec2 e = 1. - n * n * n * n;
  float r = distance(p, u_at) / u_reach;
  return -1.5 * smoothstep(0., .3, u_c) * max(e.x, 0.) * max(e.y, 0.) * exp(-r * r * 9.);
}
/* One slab of the floor: it falls, turns over in the dark, and is set down again as the next page. */
mat3 slab(vec2 cell, out vec3 centre, out float back, out float gone){
  vec2 mid = ((cell + .5) / u_grid * 2. - 1.) * vec2(u_asp, 1.);
  float r = distance(mid, u_at) / u_reach;
  vec3 h = h3(cell.x * 3.1 + cell.y * 57.);
  float f = clamp((u_c - (.07 + .25 * pow(r, .85) + h.x * .04)) / .17, 0., 1.);
  float g = clamp((u_c - (.44 + .25 * r + h.y * .06)) / .21, 0., 1.);
  back = step(.0001, g);
  gone = step(1., f) * (1. - back);
  if (back < .5) {
    centre = vec3(mix(mid, u_at, f * f * .42), sag(mid) - f * f * 7.5);
    return turn(normalize(h - .5 + .001), f * f * 3.2 * (1. + h.x * 2.));
  }
  float e = 1. - pow(1. - g, 3.), q = 1. - e;
  float a = q * 2.4;
  vec2 d = (mid - u_at) * (1. - q * .5);
  centre = vec3(u_at + mat2(cos(a), sin(a), -sin(a), cos(a)) * d, -7.5 * q * q + sin(e * 3.1416) * .42 * (1. - e * .5));
  return turn(normalize(vec3(1., (h.xy - .5) * .8)), q * 4.2);
}
/* The next page, pulled across the screen like a sheet. */
vec3 cloth(vec2 p){
  float u = (p.x / u_asp * .5 + .5) * .72 + (p.y * .5 + .5) * .28;
  float k = smoothstep(0., 1., clamp(u_c * 1.8 - u * .8, 0., 1.));
  float q = 1. - k, w = q * k * 4.;
  return vec3(p.x + u_asp * 2.9 * q * q, p.y + q * .9 + w * .1 * sin(p.x * 3. + u_t),
    w * (.34 + .13 * sin(p.x * 5. - u_c * 16.) + .1 * sin(p.y * 4. + p.x * 2. + u_t * 1.6)));
}
vec2 around(float s, vec4 r){
  float a = r.z / (r.z + r.w);
  s = fract(s) * 2.;
  float side = s < 1. ? 1. : -1.;
  s = fract(s);
  vec2 p = s < a ? vec2(-1. + 2. * s / a, 1.) : vec2(1., 1. - 2. * (s - a) / (1. - a));
  return r.xy + p * side * r.zw;
}`

const VIEW = `
uniform vec3 u_cam;   // what the camera looks at
uniform float u_dist; // from how far
uniform mat3 u_rot;
vec4 see(vec3 w){
  vec3 e = u_rot * (w - u_cam);
  float dist = u_dist - e.z, n = .35, far = 90.;
  return vec4(e.x / u_asp * ${D.toFixed(1)}, e.y * ${D.toFixed(1)}, ((far + n) * dist - 2. * far * n) / (far - n), dist);
}`

const PAGE_VERT = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 a_pos;
layout(location=1) in float a_side;
${COMMON}${VIEW}
uniform int u_mode; // 0 flat page, 1 slab, 2 cloth, 3 the dark behind everything
uniform vec4 u_place; // x y z scale
out vec2 v_uv;
out vec3 v_n;
out float v_side, v_back, v_z;
void main(){
  v_side = 0.; v_back = 0.; v_n = vec3(0., 0., 1.);
  v_uv = a_pos.xy;
  vec2 p = (a_pos.xy * 2. - 1.) * vec2(u_asp, 1.);
  vec3 w;
  if (u_mode == 0) w = vec3(p * u_place.w + u_place.xy, u_place.z);
  else if (u_mode == 3) { w = vec3((a_pos.xy * 2. - 1.) * 60., u_place.z); v_uv = w.xy; }
  else if (u_mode == 2) {
    w = cloth(p);
    const float h = .02;
    v_n = normalize(cross(cloth(p + vec2(h, 0.)) - w, cloth(p + vec2(0., h)) - w));
  } else {
    float id = float(gl_InstanceID);
    vec2 cell = vec2(mod(id, u_grid.x), floor(id / u_grid.x));
    vec3 centre; float gone;
    mat3 spin = slab(cell, centre, v_back, gone);
    vec2 mid = ((cell + .5) / u_grid * 2. - 1.) * vec2(u_asp, 1.);
    float r = distance(mid, u_at) / u_reach, when = .07 + .25 * pow(r, .85);
    float crack = v_back > .5 ? 1. - smoothstep(.9, 1., u_c) : smoothstep(when - .1, when, u_c) * smoothstep(0., .04, u_c);
    vec2 off = (a_pos.xy - .5) / u_grid * vec2(2. * u_asp, 2.);
    v_uv = (cell + a_pos.xy) / u_grid;
    vec3 loc = vec3(off * (1. - .045 * crack), 0.);
    if (v_back < .5) loc.z = sag(mid + off) - sag(mid);
    loc.z += a_pos.z * .11 * smoothstep(0., .03, u_c) * (1. - smoothstep(.97, 1., u_c));
    const float h = .01;
    vec2 at = mix(mid + off, mid, crack);
    vec3 slope = normalize(vec3(sag(at - vec2(h, 0.)) - sag(at + vec2(h, 0.)), sag(at - vec2(0., h)) - sag(at + vec2(0., h)), 2. * h));
    vec3 face = a_side > 1.5 ? vec3(0., 0., -1.) : a_side > .5 ? vec3(sign(a_pos.x - .5) * .6, sign(a_pos.y - .5) * .6, .2) : v_back > .5 ? vec3(0., 0., 1.) : slope;
    v_side = a_side;
    v_n = spin * face;
    w = centre + spin * loc;
    if (gone > .5) w = vec3(0., 0., 999.);
  }
  v_z = w.z;
  gl_Position = see(w);
}`

const PAGE_FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;
in vec3 v_n;
in float v_side, v_back, v_z;
uniform sampler2D u_tex, u_tex2;
uniform float u_over, u_asp, u_t, u_c, u_doc, u_has, u_dim, u_zoom, u_glow;
uniform int u_mode, u_id, u_id2;
uniform vec4 u_clip;
uniform vec2 u_ptr, u_px;
out vec4 o;
const vec3 INK = vec3(.106, .059, .231), DARK = vec3(.062, .027, .16);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float dots(vec2 p, float pitch, float r){
  vec2 g = (fract(p / pitch) - .5) * pitch;
  float d = length(g), w = min(fwidth(p.y) * 1.2, 14. / u_px.y) + 1e-4;
  return 1. - smoothstep(r - w, r + w, d);
}
/* The ground of every layer. Bright enough everywhere for the text that stands on it. */
vec3 ground(int id, vec2 p){
  float n = noise(p * 1.1 + vec2(u_t * .11, -u_t * .07));
  float m = noise(p * 1.6 + vec2(9. - u_t * .09, u_t * .06));
  float near = exp(-dot(p - u_ptr, p - u_ptr) * 7.);
  if (id == 0) {
    vec3 c = mix(vec3(.6, .69, 1.), vec3(.83, .73, 1.), smoothstep(.2, .85, n));
    c = mix(c, vec3(1., .74, .86), smoothstep(.55, .95, m) * .9);
    return mix(c, INK, dots(p, .062, .0035 + .006 * n + near * .014) * (.13 + near * .3));
  }
  if (id == 1) {
    vec3 c = mix(vec3(1., .52, .22), vec3(1., .42, .5), smoothstep(.25, .85, n + p.x * .12));
    vec2 q = mat2(.7071, .7071, -.7071, .7071) * p;
    return mix(c, vec3(1., .77, .3), dots(q, .07, .036 * smoothstep(.35, .95, m) + near * .02));
  }
  if (id == 2) {
    float v = (n * .65 + m * .45) * 9., w = min(fwidth(v), .22);
    float line = 1. - smoothstep(w * .6, w * 1.8, abs(fract(v) - .5));
    vec3 c = mix(vec3(.13, .045, .37), vec3(.27, .1, .6), n * n + near * .5);
    return c + line * mix(vec3(.24, .11, .52), vec3(.55, .16, .5), m) * .55;
  }
  if (id == 3) {
    float s = sin(p.y * 7. + sin(p.x * 1.7 + u_t * .35) * 1.9 + sin(p.x * .6 - u_t * .2) * 2.2 + u_t * .3), w = min(fwidth(s), .16) + 1e-4;
    vec3 c = mix(vec3(1., .83, .24), vec3(1., .73, .2), smoothstep(-w, w, s));
    return mix(c, vec3(1., .62, .3), smoothstep(.6, 1., m) * .6);
  }
  float k = fract(u_doc) * 3.;
  vec3 a = vec3(1., .7, .87), b = vec3(.7, .76, 1.), g = vec3(.66, .93, .84), y = vec3(1., .85, .45);
  vec3 c = mix(mix(mix(a, b, clamp(k, 0., 1.)), g, clamp(k - 1., 0., 1.)), y, clamp(k - 2., 0., 1.));
  c = mix(c, vec3(1.), smoothstep(.35, .95, n) * .45);
  float r = length(p - vec2(u_asp * .8, .7)) * 7. - u_t * .35, w = min(fwidth(r), .09) + 1e-4;
  return mix(c, vec3(1.), .2 * smoothstep(.5 - w, .5 + w, abs(fract(r) - .5) * 2.));
}
vec3 sheet(int id, sampler2D tex, vec2 uv){
  vec3 g = ground(id, (uv * 2. - 1.) * vec2(u_asp, 1.));
  vec4 t = texture(tex, uv);
  return mix(g, t.rgb + g * (1. - t.a), u_has);
}
void main(){
  if (u_mode == 3) {
    float d = length(v_uv);
    vec2 w = fwidth(v_uv * 2.);
    vec2 l = 1. - smoothstep(w * .7, w * 1.7, abs(fract(v_uv * 2. - .5) - .5));
    float pulse = .5 + .5 * sin(d * 1.6 - u_t * 3.);
    vec3 c = DARK + max(l.x, l.y) * mix(vec3(.2, .1, .5), vec3(.75, .2, .6), pulse) * (.25 + .5 * u_glow) * exp(-d * .07);
    o = vec4(c + vec3(.3, .08, .4) * u_glow * exp(-d * d * .05), 1.);
    return;
  }
  vec2 s = gl_FragCoord.xy / u_px;
  if (s.x < u_clip.x || s.x > u_clip.z || s.y < u_clip.y || s.y > u_clip.w) discard;
  if (u_mode == 0 && max(v_uv.x, v_uv.y) > 1.) discard;
  vec2 uv = (v_uv - .5) / u_zoom + .5;
  if (u_over > 0.) { o = texture(u_tex, uv) * u_over; return; }
  vec3 c;
  float busy = smoothstep(0., .03, u_c) * (1. - smoothstep(.96, 1., u_c));
  if (v_side > .5 && v_side < 1.5) c = ground(v_back > .5 ? u_id2 : u_id, vec2(v_uv)) * .5;
  else if (u_mode == 1 && (v_back > .5) != (v_side > 1.5)) c = sheet(u_id2, u_tex2, uv);
  else c = sheet(u_id, u_tex, uv);
  if (u_mode == 1) {
    c *= mix(1., clamp(dot(normalize(v_n), vec3(-.3, .5, 1.)), .25, 1.3), busy);
    c = mix(c, DARK, smoothstep(-2.5, -8.2, v_z));
  }
  if (u_mode == 2) {
    vec3 nn = normalize(v_n);
    if (nn.z < 0.) c = ground(u_id, v_uv) * .72;
    float lit = dot(nn * sign(nn.z + 1e-5), normalize(vec3(-.45, .5, 1.)));
    c *= mix(1., clamp(.35 + lit * .85, .35, 1.18), smoothstep(0., .05, abs(1. - abs(nn.z)) + abs(v_z)));
  }
  o = vec4(c * u_dim, 1.);
}`

/* Every cursor is pushed towards its place by a spring, off course by the air, and away from you. */
const SIM_VERT = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_vel;
layout(location=2) in vec3 a_col;
layout(location=3) in vec3 a_to;
layout(location=4) in vec4 a_tint;
${COMMON}
uniform int u_how; // 0 a shape, 1 around rectangles, 2 with the slabs, 3 at the hem of the cloth
uniform mat3 u_spin;
uniform vec3 u_off;
uniform vec2 u_move;
uniform vec4 u_rects[4];
uniform float u_scale, u_dt, u_wild, u_count, u_band;
uniform vec3 u_ptr;
uniform vec4 u_shock;
out vec3 o_pos, o_vel, o_col;
const vec3 PAL[6] = vec3[6](vec3(.05, .42, 1.), vec3(1., .3, .18), vec3(1., .82, .24), vec3(.58, .2, 1.), vec3(1., .24, .6), vec3(0., .7, .55));
void main(){
  float id = float(gl_VertexID);
  vec3 h = h3(id * .731);
  vec3 to, col = PAL[int(mod(id, 6.))];
  float k = mix(16., 46., h.y);
  if (u_how == 0) { to = u_off + u_spin * a_to * u_scale; col = a_tint.rgb; }
  else if (u_how == 1) {
    vec4 r = u_rects[int(mod(id, u_count))];
    float out_ = u_band * h.z * h.z;
    float s = h.x + u_t * (h.y > .3 ? .035 : -.05) * (.6 + h.z);
    to = vec3(around(s, vec4(r.xy, r.zw + .012 + out_)), .02 + sin(u_t * 2. + id) * .03);
    k *= 1.6;
  } else if (u_how == 2) {
    if (u_c < .46 || h.x > .72) {
      float a = h.x * 6.283 + u_t * (1.4 + 2. * h.y), deep = smoothstep(.06, .4, u_c) * (1. - smoothstep(.7, 1., u_c));
      to = vec3(u_at + vec2(cos(a), sin(a)) * (.2 + 1.5 * h.z) * mix(1., 1.5, deep), mix(.12, -6.5 * h.y - .3, deep));
      k *= .7;
    } else {
      vec2 cell = vec2(mod(id, u_grid.x), mod(floor(id / u_grid.x), u_grid.y));
      vec3 centre; float back, gone;
      mat3 r = slab(cell, centre, back, gone);
      to = centre + r * vec3(around(h.x / .72, vec4(0., 0., vec2(u_asp, 1.) / u_grid)), .07);
      if (back < .5) to = vec3((h.xy - .5) * 5., -7. + h.z * 2.);
      k = 150.;
    }
  } else {
    float side = h.y < .75 ? around(h.x, vec4(0., 0., 1., 1.)).x : 1.;
    vec2 e = h.y < .55 ? vec2(1., h.x * 2. - 1.) : around(h.x, vec4(0., 0., 1., 1.));
    to = cloth(e * vec2(u_asp, 1.) * .995) + vec3(0., 0., .03 + h.z * .06);
    k = 110.;
  }
  vec3 p = a_pos + vec3(u_move, 0.), v = a_vel;
  float dt = u_dt / 3.;
  for (int i = 0; i < 3; i++) {
    vec3 d = to - p;
    float far = length(d);
    vec3 a = d * k / (1. + far * .55) - v * 1.25 * sqrt(k);
    // Air: smooth, slow turbulence. Stronger while the swarm changes its mind.
    vec3 q = p * 2.3 + u_t * .5 + h * .6;
    a += vec3(sin(q.y * 1.7) + cos(q.z * 2.1), sin(q.z * 1.9) + cos(q.x * 1.6), sin(q.x * 2.2) + cos(q.y * 1.8)) * (.12 + 11. * u_wild);
    // Swoop: fly round the target on the way in, never straight at it.
    a += cross(d / max(far, .001), normalize(vec3(.25, .3, h.x > .5 ? 1. : -1.))) * min(far, 1.3) * (9. + 26. * u_wild) * (.4 + h.z);
    vec2 m = p.xy - u_ptr.xy;
    a.xy += normalize(m + 1e-4) * u_ptr.z * 85. * exp(-dot(m, m) * 26.);
    a.z += u_ptr.z * 24. * exp(-dot(m, m) * 26.);
    vec2 s = p.xy - u_shock.xy;
    float ring = length(s) - u_shock.z;
    a += vec3(normalize(s + 1e-4), .6) * u_shock.w * 120. * exp(-ring * ring * 40.);
    v += a * dt;
    float sp = length(v);
    if (sp > 14.) v *= 14. / sp;
    p += v * dt;
  }
  o_pos = p;
  o_vel = v;
  o_col = mix(a_col, col, 1. - exp(-u_dt * 3.2));
}`

const FLOCK_VERT = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 a_mesh;
layout(location=1) in vec3 a_norm;
layout(location=2) in vec3 i_pos;
layout(location=3) in vec3 i_vel;
layout(location=4) in vec3 i_col;
${COMMON}${VIEW}
uniform float u_size, u_show, u_all;
out vec3 v_col;
void main(){
  float id = float(gl_InstanceID), h = h1(id * .37);
  float sp = length(i_vel.xy);
  const vec2 rest = vec2(-.427, .904);
  vec2 d = normalize(mix(rest, i_vel.xy / max(sp, 1e-4), smoothstep(.1, .8, sp)) + 1e-4);
  vec3 q = a_mesh, n = a_norm;
  float w = sin(u_t * 1.6 + h * 40.) * .6;
  mat3 ry = mat3(cos(w), 0., -sin(w), 0., 1., 0., sin(w), 0., cos(w));
  q = ry * q; n = ry * n;
  q.xy += rest * dot(q.xy, rest) * min(sp * .3, 1.6); // speed draws them out
  mat2 r = mat2(dot(rest, d), rest.x * d.y - rest.y * d.x, -(rest.x * d.y - rest.y * d.x), dot(rest, d));
  q.xy = r * q.xy; n.xy = r * n.xy;
  float size = u_size * (.6 + .8 * h) * smoothstep(u_show, u_show - .06, id / u_all);
  vec3 p = i_pos + q * size;
  float lit = .62 + .5 * max(dot(n, normalize(vec3(-.35, .5, .8))), 0.) + .16 * smoothstep(.93, 1., dot(n, normalize(vec3(-.2, .25, .95))));
  v_col = mix(i_col * lit, vec3(.062, .027, .16), smoothstep(-1.5, -9., p.z) * .8);
  gl_Position = see(p);
}`
const FLOCK_FRAG = `#version 300 es
precision mediump float;
in vec3 v_col;
out vec4 o;
void main(){ o = vec4(v_col, 1.); }`

export interface Flock {
  how: 'shape' | 'around' | 'slabs' | 'hem'
  shape?: string
  /** Centre x, y and half width, half height, in world units. */
  rects?: [number, number, number, number][]
  at?: [number, number, number]
  scale?: number
  turn?: [number, number]
  size: number
  /** Share of the swarm that is out, 0 to 1. */
  show: number
  band?: number
}
export interface Frame {
  t: number
  dt: number
  kind: 'rest' | 'cave' | 'drag' | 'cloth' | 'fly'
  layer: number
  c: number
  /** Pictures of the pages, by layer. */
  pages: number[]
  weak: [number, number]
  /** What the marquee has opened so far: left, top, right, bottom, 0 to 1. */
  open: [number, number, number, number]
  doc: number
  pointer: [number, number, number]
  shock: [number, number, number, number]
  wild: number
  flock: Flock
}

/** Where the pages lie on the big canvas, in screens. */
export const MAP: [number, number][] = [[0, 0], [1.02, -0.3], [2.05, 0.2], [1.62, -1.36], [0.42, -1.42]]
const place = (i: number, asp: number): [number, number] => [MAP[i][0] * 2 * asp * 1.16, MAP[i][1] * 2 * 1.2]

/** The camera on its way from one page to the next over the big canvas. */
export function flight(from: number, c: number, asp: number) {
  const e = c * c * c * (c * (6 * c - 15) + 10)
  const s = Math.sin(Math.PI * c) ** 2
  const a = place(from, asp), b = place(from + 1, asp)
  const mid: [number, number] = [2.05 * asp * 1.16, -1.3]
  const x = (a[0] + (b[0] - a[0]) * e) * (1 - s * 0.75) + mid[0] * s * 0.75
  const y = (a[1] + (b[1] - a[1]) * e) * (1 - s * 0.75) + mid[1] * s * 0.75
  const [cx, sx, cz, sz] = [Math.cos(-0.62 * s), Math.sin(-0.62 * s), Math.cos(0.2 * s), Math.sin(0.2 * s)]
  // Roll, then tilt. Columns first, the way WebGL wants it.
  const rot = [cz, cx * sz, sx * sz, -sz, cx * cz, sx * cz, 0, -sx, cx]
  const dist = D + 8.6 * s * Math.max(1, asp ** -0.62)
  /** From the big canvas to the screen, 0 to 1. */
  const project = (px: number, py: number): [number, number, number] => {
    const [dx, dy] = [px - x, py - y]
    const ex = rot[0] * dx + rot[3] * dy, ey = rot[1] * dx + rot[4] * dy, ez = rot[2] * dx + rot[5] * dy
    const k = D / (dist - ez)
    return [ex * k / asp / 2 + 0.5, 0.5 - ey * k / 2, k]
  }
  return { cam: [x, y, 0] as const, dist, rot, project, corner: (i: number) => { const p = place(i, asp); return project(p[0] - asp, p[1] + 1.12) } }
}

/** The same cloth as in the shader, for the cursors with names that hold its hem. */
export function hem(x: number, y: number, c: number, t: number, asp: number): [number, number] {
  const u = (x / asp * 0.5 + 0.5) * 0.72 + (y * 0.5 + 0.5) * 0.28
  const l = Math.min(1, Math.max(0, c * 1.8 - u * 0.8))
  const k = l * l * (3 - 2 * l), q = 1 - k, w = q * k * 4
  const z = w * (0.34 + 0.13 * Math.sin(x * 5 - c * 16) + 0.1 * Math.sin(y * 4 + x * 2 + t * 1.6))
  const s = D / (D - z)
  return [(x + asp * 2.9 * q * q) * s / asp / 2 + 0.5, 0.5 - (y + q * 0.9 + w * 0.1 * Math.sin(x * 3 + t)) * s / 2]
}

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
const STRIDE = 36

export class World {
  private gl: WebGL2RenderingContext
  private page: Prog
  private sim: Prog
  private draw: Prog
  private quad: WebGLVertexArrayObject
  private whole: WebGLVertexArrayObject
  private net: WebGLVertexArrayObject
  private brick: WebGLVertexArrayObject
  private netSize = 0
  private mesh: WebGLBuffer
  private meshSize = 0
  private state: WebGLBuffer[] = []
  private simVao: WebGLVertexArrayObject
  private drawVao: WebGLVertexArrayObject
  private tf: WebGLTransformFeedback
  private flip = 0
  private shapes = new Map<string, { buf: WebGLBuffer; aspect: number }>()
  private textures = new Map<number, WebGLTexture>()
  private dpr = 1
  private show = 0
  private size = 0.03
  private aloft = false

  constructor(private canvas: HTMLCanvasElement, readonly count: number) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    this.page = this.program(PAGE_VERT, PAGE_FRAG)
    this.sim = this.program(SIM_VERT, '#version 300 es\nprecision mediump float;out vec4 o;void main(){o=vec4(0.);}', ['o_pos', 'o_vel', 'o_col'])
    this.draw = this.program(FLOCK_VERT, FLOCK_FRAG)

    const surface = (v: number[]) => {
      const vao = gl.createVertexArray()!
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 16, 12)
      return vao
    }
    const face = (out: number[], a: number[], b: number[], c: number[], d: number[], side: number) => { for (const p of [a, b, c, a, c, d]) out.push(...p, side) }
    const q: number[] = []
    face(q, [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], 0)
    this.quad = surface(q)
    this.whole = surface([0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0]) // one triangle over the whole screen has no seam
    const b: number[] = []
    face(b, [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], 0)
    face(b, [0, 0, -1], [1, 0, -1], [1, 0, 0], [0, 0, 0], 1)
    face(b, [0, 1, 0], [1, 1, 0], [1, 1, -1], [0, 1, -1], 1)
    face(b, [0, 0, -1], [0, 0, 0], [0, 1, 0], [0, 1, -1], 1)
    face(b, [1, 0, 0], [1, 0, -1], [1, 1, -1], [1, 1, 0], 1)
    face(b, [0, 0, -1], [0, 1, -1], [1, 1, -1], [1, 0, -1], 2)
    this.brick = surface(b)
    const m: number[] = []
    const X = 72, Y = 44
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) face(m, [x / X, y / Y, 0], [(x + 1) / X, y / Y, 0], [(x + 1) / X, (y + 1) / Y, 0], [x / X, (y + 1) / Y, 0], 0)
    this.net = surface(m)
    this.netSize = X * Y * 6

    // One cursor, with a little thickness to catch the light.
    const P = [[0, 0], [0, 16.4], [4.4, 12.5], [7.1, 18.7], [10, 17.4], [7.3, 11.4], [13.2, 11.1]].map(([x, y]) => [(x - 4.6) / 18.7, -(y - 9.5) / 18.7])
    const v: number[] = []
    for (const [z, tris] of [[0.1, 1], [-0.1, -1]] as const) for (const t of [[0, 1, 2], [0, 2, 5], [0, 5, 6], [2, 3, 4], [2, 4, 5]]) for (const i of t) v.push(P[i][0], P[i][1], z, 0, 0, tris)
    P.forEach((a, i) => {
      const e = P[(i + 1) % P.length]
      const l = Math.hypot(e[0] - a[0], e[1] - a[1]), nx = (a[1] - e[1]) / l, ny = (e[0] - a[0]) / l
      for (const [p, z] of [[a, 0.1], [e, 0.1], [e, -0.1], [a, 0.1], [e, -0.1], [a, -0.1]] as [number[], number][]) v.push(p[0], p[1], z, nx, ny, 0)
    })
    this.meshSize = v.length / 6
    this.mesh = gl.createBuffer()!
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW)

    // They come in from all around.
    const s = new Float32Array(count * 9)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, r = 3 + Math.random() * 3
      s.set([Math.cos(a) * r, Math.sin(a) * r, Math.random() * 1.4 - 1, 0, 0, 0, 0.2, 0.1, 0.5], i * 9)
    }
    for (let i = 0; i < 2; i++) {
      const buf = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(gl.ARRAY_BUFFER, s, gl.DYNAMIC_COPY)
      this.state.push(buf)
    }
    this.simVao = gl.createVertexArray()!
    this.drawVao = gl.createVertexArray()!
    this.tf = gl.createTransformFeedback()!
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  }

  private program(vert: string, frag: string, keep?: string[]): Prog {
    const { gl } = this
    const p = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      gl.attachShader(p, s)
    }
    if (keep) gl.transformFeedbackVaryings(p, keep, gl.INTERLEAVED_ATTRIBS)
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program')
    const u: Prog['u'] = {}
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i)!; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name) }
    return { p, u }
  }

  resize(w: number, h: number, dpr: number): void {
    this.dpr = dpr
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
  }

  /** Draw fewer pixels when the graphics hardware cannot keep up. */
  coarser(): void { this.resize(this.canvas.width / this.dpr, this.canvas.height / this.dpr, this.dpr * 0.62) }

  upload(slot: number, source: HTMLCanvasElement): void {
    const { gl } = this
    let t = this.textures.get(slot)
    if (!t) this.textures.set(slot, (t = gl.createTexture()!))
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  learn(name: string, cloud: Cloud): void {
    const { gl } = this
    const data = new ArrayBuffer(this.count * 16)
    const f = new Float32Array(data), b = new Uint8Array(data)
    for (let i = 0; i < this.count; i++) {
      f.set(cloud.at.subarray(i * 3, i * 3 + 3), i * 4)
      b.set(cloud.tint.subarray(i * 4, i * 4 + 4), i * 16 + 12)
    }
    const buf = gl.createBuffer()!
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    this.shapes.set(name, { buf, aspect: cloud.aspect })
  }
  knows(name: string): boolean { return this.shapes.has(name) }
  aspect(name: string): number { return this.shapes.get(name)?.aspect ?? 1 }

  render(f: Frame): void {
    const { gl, canvas } = this
    const asp = canvas.width / canvas.height
    const W = canvas.width / this.dpr, H = canvas.height / this.dpr
    const grid: [number, number] = [Math.max(4, Math.round(W / 112)), Math.max(4, Math.round(H / 112))]
    const at: [number, number] = [(f.weak[0] * 2 - 1) * asp, 1 - f.weak[1] * 2]
    const common = (p: Prog) => {
      gl.useProgram(p.p)
      gl.uniform1f(p.u.u_asp, asp)
      gl.uniform1f(p.u.u_t, f.t)
      gl.uniform1f(p.u.u_c, f.c)
      gl.uniform2f(p.u.u_at, ...at)
      gl.uniform2f(p.u.u_grid, ...grid)
      gl.uniform1f(p.u.u_reach, Math.hypot(asp + Math.abs(at[0]), 1 + Math.abs(at[1])))
    }
    const way = f.kind === 'fly' ? flight(f.layer, f.c, asp) : undefined
    const camera = (p: Prog) => {
      gl.uniform3f(p.u.u_cam, ...(way?.cam ?? [0, 0, 0] as const))
      gl.uniform1f(p.u.u_dist, way?.dist ?? D)
      gl.uniformMatrix3fv(p.u.u_rot, false, way?.rot ?? [1, 0, 0, 0, 1, 0, 0, 0, 1])
    }

    // The big canvas has its own coordinates. The swarm is carried over when the camera takes off and lands.
    let carry: [number, number] = [0, 0]
    if (this.aloft !== (f.kind === 'fly')) {
      this.aloft = !this.aloft
      const p = place(this.aloft ? f.layer + (f.c > 0.5 ? 1 : 0) : Math.max(3, f.layer), asp)
      carry = this.aloft ? p : [-p[0], -p[1]]
    }
    this.move(f, common, carry)

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0.062, 0.027, 0.16, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const { u } = this.page
    common(this.page)
    camera(this.page)
    gl.uniform1i(u.u_tex, 0)
    gl.uniform1i(u.u_tex2, 1)
    gl.uniform1f(u.u_doc, f.doc)
    gl.uniform2f(u.u_ptr, f.pointer[2] ? f.pointer[0] : 99, f.pointer[1])
    gl.uniform2f(u.u_px, canvas.width, canvas.height)
    const sheet = (mode: number, layer: number, o: { bare?: boolean; to?: number; place?: number[]; clip?: number[]; zoom?: number; dim?: number } = {}) => {
      gl.uniform1i(u.u_mode, mode)
      gl.uniform1i(u.u_id, layer)
      gl.uniform1f(u.u_has, o.bare ? 0 : 1)
      gl.uniform4f(u.u_place, ...((o.place ?? [0, 0, 0, 1]) as [number, number, number, number]))
      gl.uniform4f(u.u_clip, ...((o.clip ?? [-9, -9, 9, 9]) as [number, number, number, number]))
      gl.uniform1f(u.u_zoom, o.zoom ?? 1)
      gl.uniform1f(u.u_dim, o.dim ?? 1)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, (o.to !== undefined && this.textures.get(f.pages[o.to])) || null)
      if (o.to !== undefined) gl.uniform1i(u.u_id2, o.to)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, (!o.bare && this.textures.get(f.pages[layer])) || null)
      if (mode === 1) { gl.bindVertexArray(this.brick); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, grid[0] * grid[1]) }
      else if (mode === 2) { gl.bindVertexArray(this.net); gl.drawArrays(gl.TRIANGLES, 0, this.netSize) }
      else if (mode === 0 && !way) { gl.bindVertexArray(this.whole); gl.drawArrays(gl.TRIANGLES, 0, 3) }
      else { gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 6) }
    }
    const dark = (z: number, glow: number) => { gl.uniform1f(u.u_glow, glow); sheet(3, 0, { bare: true, place: [0, 0, z, 1] }) }
    const { c, layer } = f
    if (f.kind === 'rest') sheet(0, layer, { bare: true, place: [0, 0, -0.0, 1] })
    else if (f.kind === 'cave') { dark(-9, 1); sheet(1, layer, { to: layer + 1 }) }
    else if (f.kind === 'cloth') { sheet(0, layer, { dim: 1 - 0.45 * c }); gl.clear(gl.DEPTH_BUFFER_BIT); sheet(2, layer + 1) }
    else if (f.kind === 'drag') {
      dark(-3, 0.4)
      const [l, t, r, b] = f.open
      sheet(0, layer, { place: [0, 0, -0.5 * c, 1], dim: 1 - 0.5 * c })
      gl.clear(gl.DEPTH_BUFFER_BIT)
      if (r > l && b > t) sheet(0, layer + 1, { clip: [l, 1 - b, r, 1 - t], zoom: 1 + 0.35 * (1 - c) ** 2 })
    } else {
      dark(-1.2, 0.35)
      for (let i = 0; i < 5; i++) sheet(0, i, { place: [...place(i, asp), 0, 1] })
    }
    // At rest the colour is only a ground: the swarm may pass behind it and still be seen.
    const edge = Math.max(1 - c / 0.05, 1 - (1 - c) / 0.05)
    if (f.kind === 'rest' || edge > 0) gl.clear(gl.DEPTH_BUFFER_BIT)

    const k = 1 - Math.exp(-f.dt * 3)
    this.show += (f.flock.show - this.show) * k
    this.size += (f.flock.size - this.size) * k
    common(this.draw)
    camera(this.draw)
    gl.uniform1f(this.draw.u.u_size, this.size)
    gl.uniform1f(this.draw.u.u_show, this.show * 1.07)
    gl.uniform1f(this.draw.u.u_all, this.count)
    gl.bindVertexArray(this.drawVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12) }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.state[this.flip])
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, 3, gl.FLOAT, false, STRIDE, i * 12); gl.vertexAttribDivisor(i + 2, 1) }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshSize, Math.min(this.count, Math.ceil(this.count * this.show * 1.07)))
    // The swarm stands behind the words of the page. So it does just before and after a change.
    if (f.kind !== 'rest' && edge > 0) {
      common(this.page)
      camera(this.page)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.disable(gl.DEPTH_TEST)
      gl.uniform1f(u.u_over, edge * edge * (3 - 2 * edge))
      const i = c < 0.5 ? layer : layer + 1
      if (f.kind === 'fly') sheet(0, i, { place: [...place(i, asp), 0, 1] })
      else sheet(0, i)
      gl.uniform1f(u.u_over, 0)
      gl.disable(gl.BLEND)
      gl.enable(gl.DEPTH_TEST)
    }
    gl.bindVertexArray(null)
  }

  private move(f: Frame, common: (p: Prog) => void, carry: [number, number]): void {
    const { gl } = this
    const { u } = this.sim
    const k = f.flock
    common(this.sim)
    gl.uniform1i(u.u_how, ['shape', 'around', 'slabs', 'hem'].indexOf(k.how))
    const [ry, rx] = k.turn ?? [0, 0]
    const [cy, sy, cx, sx] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx)]
    gl.uniformMatrix3fv(u.u_spin, false, [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy])
    gl.uniform3f(u.u_off, ...(k.at ?? [0, 0, 0]))
    gl.uniform1f(u.u_scale, k.scale ?? 1)
    const rects = k.rects?.length ? k.rects : [[0, 0, 1, 1]]
    gl.uniform4fv(u.u_rects, [0, 1, 2, 3].flatMap((i) => rects[i % rects.length]))
    gl.uniform1f(u.u_count, rects.length)
    gl.uniform1f(u.u_band, k.band ?? 0.1)
    gl.uniform1f(u.u_dt, Math.min(f.dt, 0.05))
    gl.uniform1f(u.u_wild, f.wild)
    gl.uniform2f(u.u_move, ...carry)
    gl.uniform3f(u.u_ptr, f.pointer[0], f.pointer[1], this.aloft ? 0 : f.pointer[2])
    gl.uniform4f(u.u_shock, ...f.shock)
    const [from, to] = [this.state[this.flip], this.state[1 - this.flip]]
    gl.bindVertexArray(this.simVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, from)
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, STRIDE, i * 12) }
    const shape = this.shapes.get(k.shape ?? '') ?? this.shapes.values().next().value!
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buf)
    gl.enableVertexAttribArray(3)
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(4)
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 16, 12)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tf)
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, to)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS, 0, this.count)
    gl.endTransformFeedback()
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
    gl.disable(gl.RASTERIZER_DISCARD)
    gl.bindVertexArray(null)
    this.flip = 1 - this.flip
  }
}

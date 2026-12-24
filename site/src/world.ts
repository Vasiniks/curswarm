/**
 * Everything behind the page: the living colour of each layer, the many small cursors that carry
 * the pages about and otherwise keep out of the way, and the four ways one layer turns into the next. Pages take part as pictures with a
 * transparent ground, laid over the same moving colour, so the swap from page to picture and back
 * cannot be seen. Units: the screen is 2 high, y points up, the page lies at z = 0.
 */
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
/* Every square of the floor is cut into two triangles, one way or the other. */
vec2 corner(vec2 cell, float half_, vec2 v){
  if (half_ > .5) v = 1. - v;
  if (mod(cell.x + cell.y, 2.) > .5) v.x = 1. - v.x;
  return v;
}
/* Where a corner of the mesh is now, 0 to 1. Every corner wanders a little; the rim stays shut. */
vec2 knot(vec2 g){
  float a = h1(g.x * 7.1 + g.y * 31.7) * 6.283;
  vec2 off = vec2(cos(a + u_t * .34), sin(a * 1.7 + u_t * .28)) * .2;
  off *= step(.5, g) * step(g, u_grid - .5);
  return (g + off) / u_grid;
}
vec2 heart(vec2 cell, float half_){
  return (knot(cell + corner(cell, half_, vec2(0.))) + knot(cell + corner(cell, half_, vec2(1., 0.))) + knot(cell + corner(cell, half_, vec2(0., 1.)))) / 3.;
}
/* One piece of the floor: it falls, turns over in the dark, and is set down again as the next page. */
mat3 slab(vec2 cell, float half_, out vec3 centre, out float back, out float gone){
  vec2 mid = (heart(cell, half_) * 2. - 1.) * vec2(u_asp, 1.);
  float r = distance(mid, u_at) / u_reach;
  vec3 h = h3(cell.x * 3.1 + cell.y * 57. + half_ * 13.7);
  float f = clamp((u_c - (.07 + .25 * pow(r, .85) + h.x * .04)) / .17, 0., 1.);
  float g = clamp((u_c - (.44 + .25 * r + h.y * .06)) / .21, 0., 1.);
  back = step(.0001, g);
  gone = step(1., f) * (1. - back);
  if (back < .5) {
    centre = vec3(mix(mid, u_at, f * f * .42), sag(mid) - f * f * 7.5);
    return turn(normalize(h - .5 + .001), f * f * 1.7 * (1. + h.x * 1.6));
  }
  float e = 1. - pow(1. - g, 3.), q = 1. - e;
  float a = q * 1.3;
  vec2 d = (mid - u_at) * (1. - q * .5);
  centre = vec3(u_at + mat2(cos(a), sin(a), -sin(a), cos(a)) * d, -7.5 * q * q + sin(e * 3.1416) * .42 * (1. - e * .5));
  return turn(normalize(vec3(1., (h.xy - .5) * .8)), q * 3.1416);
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
    float half_ = float(gl_InstanceID % 2), id = float(gl_InstanceID / 2);
    vec2 cell = vec2(mod(id, u_grid.x), floor(id / u_grid.x));
    vec3 centre; float gone;
    mat3 spin = slab(cell, half_, centre, v_back, gone);
    vec2 spot = knot(cell + corner(cell, half_, a_pos.xy)), core = heart(cell, half_);
    vec2 mid = (core * 2. - 1.) * vec2(u_asp, 1.);
    float r = distance(mid, u_at) / u_reach, when = .07 + .25 * pow(r, .85);
    float crack = v_back > .5 ? 1. - smoothstep(.9, 1., u_c) : smoothstep(when - .1, when, u_c) * smoothstep(0., .04, u_c);
    vec2 off = (spot - core) * vec2(2. * u_asp, 2.);
    v_uv = spot;
    vec3 loc = vec3(off * (1. - .045 * crack), 0.);
    if (v_back < .5) loc.z = sag(mid + off) - sag(mid);
    loc.z += a_pos.z * .035 * smoothstep(0., .03, u_c) * (1. - smoothstep(.97, 1., u_c));
    const float h = .01;
    vec2 at = mix(mid + off, mid, crack);
    vec3 slope = normalize(vec3(sag(at - vec2(h, 0.)) - sag(at + vec2(h, 0.)), sag(at - vec2(0., h)) - sag(at + vec2(0., h)), 2. * h));
    vec3 face = a_side > 1.5 ? vec3(0., 0., -1.) : a_side > .5 ? vec3(normalize(spot - core) * .8, .2) : v_back > .5 ? vec3(0., 0., 1.) : slope;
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
uniform sampler2D u_tex, u_tex2, u_mesh, u_tint;
uniform float u_over, u_asp, u_t, u_c, u_doc, u_has, u_dim, u_zoom, u_glow;
uniform int u_mode, u_id, u_id2;
uniform vec4 u_clip;
uniform vec2 u_px;
out vec4 o;
const vec3 DARK = vec3(.05, .06, .085);
/* The ground of every layer is the same moving mesh, light or dark: red lines, green facets, blue signals. */
vec3 ground(int id, vec2 p){
  vec4 m = texture(u_mesh, p / vec2(u_asp, 1.) * .5 + .5);
  vec4 tint = texture(u_tint, p / vec2(u_asp, 1.) * .5 + .5);
  bool dark = id == 1 || id == 3;
  vec3 a = id == 0 ? vec3(.89, .907, .94) : id == 1 ? vec3(.085, .106, .225) : id == 2 ? vec3(.862, .932, .908) : id == 3 ? vec3(.158, .092, .238) : vec3(.915, .91, .957);
  vec3 b = a + (dark ? vec3(.034, .042, .07) : vec3(.05, .042, .035));
  vec3 c = mix(a, b, m.g);
  // Every layer has one crystal, growing from a corner of its own. The rest of the mesh stays quiet.
  vec2 q = (tint.xy * 2. - 1.) * vec2(u_asp, 1.);
  vec2 from = id == 1 ? vec2(u_asp, 1.) : id == 2 ? vec2(-u_asp, 1.) : id == 4 ? vec2(-u_asp, -1.) : vec2(u_asp, -1.);
  float wide = min(1., u_asp), off = distance(q, from), nigh = 0., full = 0.;
  if (off < 2. * wide) { // most of the screen is far from it
    float way = atan(q.y - from.y, q.x - from.x);
    float reach = (id == 0 ? 1.15 : id == 1 ? (u_asp < 1. ? .7 : .95) : id == 2 ? 1.05 : 1.) * wide + .1 * sin(way * 5. + u_t * .3) + .05 * sin(u_t * .47);
    float far = off + (tint.z - .5) * .34 * wide;
    float grow = smoothstep(reach, reach - .32 * wide, far);
    full = smoothstep(-.02, .06, tint.a - (1. - grow)) * step(.001, grow);
    int ring = int(clamp(far / reach * 3.4 + (fract(tint.z * 7.) - .5) * .9, 0., 2.99));
    vec3 hue = id == 0 ? (ring == 0 ? vec3(.14, .28, 1.) : ring == 1 ? vec3(.353, .635, 1.) : vec3(1., .784, .24))
      : id == 1 ? (ring == 0 ? vec3(1., .48, .36) : ring == 1 ? vec3(.66, .545, 1.) : vec3(.27, .36, .85))
      : id == 2 ? (ring == 0 ? vec3(.05, .47, .36) : ring == 1 ? vec3(.235, .77, .56) : vec3(1., .784, .24))
      : id == 3 ? (ring == 0 ? vec3(1., .784, .24) : ring == 1 ? vec3(1., .5, .7) : vec3(.48, .27, .78))
      : (ring == 0 ? vec3(.48, .33, .92) : ring == 1 ? vec3(.7, .6, 1.) : vec3(1., .62, .52));
    c = mix(c, hue * (.84 + .3 * m.g), full * (dark ? .86 : .92));
    nigh = smoothstep(reach + .55, reach - .1, off);
  }
  c = mix(c, dark ? vec3(.46, .5, .68) : vec3(.46, .5, .64), m.r * mix(.2, dark ? .5 : .45, nigh) * (1. - full * .5));
  return dark ? c + vec3(.24, .34, .7) * m.b * .5 : mix(c, vec3(.14, .28, 1.), m.b * .5);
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
    float pulse = smoothstep(.75, 1., sin(d * 1.3 - u_t * 3.));
    o = vec4(DARK + max(l.x, l.y) * mix(vec3(.13, .15, .2), vec3(.2, .32, .8), pulse) * (.5 + u_glow * .5 + pulse) * exp(-d * .07), 1.);
    return;
  }
  vec2 s = gl_FragCoord.xy / u_px;
  if (s.x < u_clip.x || s.x > u_clip.z || s.y < u_clip.y || s.y > u_clip.w) discard;
  if (u_mode == 0 && max(v_uv.x, v_uv.y) > 1.) discard;
  vec2 uv = (v_uv - .5) / u_zoom + .5;
  // Only what is solid goes over the swarm. Anything see-through is there already and would double.
  if (u_over > 0.) { o = texture(u_tex, uv); o *= u_over * smoothstep(.85, 1., o.a); return; }
  vec3 c;
  float busy = smoothstep(0., .03, u_c) * (1. - smoothstep(.96, 1., u_c));
  if (v_side > .5 && v_side < 1.5) c = ground(v_back > .5 ? u_id2 : u_id, v_uv * 2. - 1.) * .6 + vec3(.0, .02, .07);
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

/* The mesh itself: triangles that lean this way and that, their edges, their corners, and signals running along a few of them. */
const MESH_VERT = `#version 300 es
precision highp float;
precision highp int;
${COMMON}
uniform vec2 u_px;
flat out vec2 v_a, v_b, v_c;
flat out vec3 v_edge, v_flip;
flat out float v_light, v_in;
flat out vec3 v_who;
float lift(vec2 g){ return .34 * sin(g.x * .8 + g.y * .5 - u_t * .45) + .3 * sin(h1(g.x * 3.7 + g.y * 19.1) * 6.283 + u_t * .36); }
void main(){
  float half_ = float(gl_InstanceID % 2), id = float(gl_InstanceID / 2);
  vec2 cell = vec2(mod(id, u_grid.x), floor(id / u_grid.x));
  vec2 a = cell + corner(cell, half_, vec2(0.)), b = cell + corner(cell, half_, vec2(1., 0.)), c = cell + corner(cell, half_, vec2(0., 1.));
  vec2 A = knot(a), B = knot(b), C = knot(c);
  v_a = A * u_px; v_b = B * u_px; v_c = C * u_px;
  // Both neighbours of an edge must agree on its name and its direction.
  vec3 k = vec3(dot(a, vec2(1., 64.)), dot(b, vec2(1., 64.)), dot(c, vec2(1., 64.)));
  v_flip = step(k.yzx, k);
  vec3 lo = min(k, k.yzx), hi = max(k, k.yzx);
  v_edge = vec3(h1(lo.x * 1.7 + hi.x * .37), h1(lo.y * 1.7 + hi.y * .37), h1(lo.z * 1.7 + hi.z * .37));
  vec3 p = vec3(A * u_grid, lift(a)), q = vec3(B * u_grid, lift(b)), r = vec3(C * u_grid, lift(c));
  vec3 n = normalize(cross(q - p, r - p));
  n *= sign(n.z);
  v_light = clamp(.5 + dot(n.xy, vec2(-.6, .8)) * .85, 0., 1.);
  // Which triangle this is: where its middle lies, and a number of its own. The layers colour it as they like.
  v_who = vec3((A + B + C) / 3., h1(id * 1.31 + half_ * 77.7));
  float s1 = distance(v_a, v_b), s2 = distance(v_b, v_c), s3 = distance(v_c, v_a), half_way = (s1 + s2 + s3) * .5;
  v_in = sqrt(max((half_way - s1) * (half_way - s2) * (half_way - s3) / half_way, 0.));
  vec2 at = gl_VertexID == 0 ? A : gl_VertexID == 1 ? B : C;
  gl_Position = vec4(at * 2. - 1., 0., 1.);
}`
const MESH_FRAG = `#version 300 es
precision highp float;
flat in vec2 v_a, v_b, v_c;
flat in vec3 v_edge, v_flip;
flat in float v_light, v_in;
flat in vec3 v_who;
uniform vec2 u_px;
uniform vec3 u_ptr;
uniform float u_t, u_asp, u_dpr;
layout(location=0) out vec4 o;
layout(location=1) out vec4 o_tint;
/* Distance to an edge, and how far along it. */
vec2 edge(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; float s = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return vec2(distance(p, a + d * s), s); }
float signal(vec2 e, float name, float flip){
  float s = mix(e.y, 1. - e.y, flip), head = fract(u_t * (.06 + name * .5) + name * 71.) * 3.2 - .2, d = head - s;
  return step(name, .13) * step(0., d) * smoothstep(.45, 0., d) * (1. - smoothstep(.6 * u_dpr, 1.6 * u_dpr, e.x));
}
void main(){
  vec2 p = gl_FragCoord.xy;
  vec2 x = edge(p, v_a, v_b), y = edge(p, v_b, v_c), z = edge(p, v_c, v_a);
  float near = min(x.x, min(y.x, z.x)), tip = min(distance(p, v_a), min(distance(p, v_b), distance(p, v_c)));
  vec2 m = (p / u_px * 2. - 1.) * vec2(u_asp, 1.) - u_ptr.xy;
  float you = u_ptr.z * exp(-dot(m, m) * 7.);
  float line = (1. - smoothstep(.15 * u_dpr, 1.05 * u_dpr, near)) * (.5 + .5 * you);
  line = max(line, 1. - smoothstep(1.3 * u_dpr, 2.3 * u_dpr, tip));
  o_tint = vec4(v_who, clamp(near / v_in, 0., 1.));
  o = vec4(line, clamp(v_light + you * .25, 0., 1.), max(signal(x, v_edge.x, v_flip.x), max(signal(y, v_edge.y, v_flip.y), signal(z, v_edge.z, v_flip.z))), 1.);
}`

/* Every cursor is pushed towards its place by a spring, off course by the air, and away from you. */
const SIM_VERT = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_vel;
layout(location=2) in vec3 a_col;
${COMMON}
uniform int u_how; // 0 adrift behind the page, 1 with the slabs, 2 at the hem of the cloth
uniform vec3 u_off;
uniform vec2 u_move;
uniform float u_scale, u_dt, u_wild;
uniform vec3 u_ptr;
uniform vec4 u_shock;
out vec3 o_pos, o_vel, o_col;
const vec3 PAL[6] = vec3[6](vec3(.05, .42, 1.), vec3(1., .3, .18), vec3(1., .82, .24), vec3(.58, .2, 1.), vec3(1., .24, .6), vec3(0., .7, .55));
void main(){
  float id = float(gl_VertexID);
  vec3 h = h3(id * .731);
  vec3 to, col = PAL[int(mod(id, 6.))];
  float k = mix(16., 46., h.y);
  if (u_how == 0) {
    // Each sits on a corner of the mesh, and now and then follows an edge to the next one.
    vec2 cell = floor(h.xy * u_grid);
    float n = u_t * (.09 + .08 * h.z) + h.z * 40., way = h.x > .5 ? 1. : -1.;
    float i = floor(n);
    vec2 a = vec2(step(.5, mod(i * way, 4.)) * step(mod(i * way, 4.), 2.5), step(1.5, mod(i * way, 4.)));
    vec2 b = vec2(step(.5, mod((i + 1.) * way, 4.)) * step(mod((i + 1.) * way, 4.), 2.5), step(1.5, mod((i + 1.) * way, 4.)));
    vec2 spot = mix(knot(cell + a), knot(cell + b), smoothstep(.72, 1., fract(n)));
    to = u_off + vec3((spot * 2. - 1.) * vec2(u_asp, 1.) * u_scale, 0.);
    k *= .6;
  }
  else if (u_how == 1) {
    if (u_c < .46 || h.x > .72) {
      float a = h.x * 6.283 + u_t * (1.4 + 2. * h.y), deep = smoothstep(.06, .4, u_c) * (1. - smoothstep(.7, 1., u_c));
      to = vec3(u_at + vec2(cos(a), sin(a)) * (.2 + 1.5 * h.z) * mix(1., 1.5, deep), mix(.12, -6.5 * h.y - .3, deep));
      k *= .7;
    } else {
      float half_ = mod(floor(id / 3.), 2.);
      vec2 cell = vec2(mod(id, u_grid.x), mod(floor(id / u_grid.x), u_grid.y));
      vec3 centre; float back, gone;
      mat3 r = slab(cell, half_, centre, back, gone);
      float s = h.x / .72 * 3., e = fract(s);
      vec2 a = s < 1. ? vec2(0.) : s < 2. ? vec2(1., 0.) : vec2(0., 1.), b = s < 1. ? vec2(1., 0.) : s < 2. ? vec2(0., 1.) : vec2(0.);
      vec2 v = mix(knot(cell + corner(cell, half_, a)), knot(cell + corner(cell, half_, b)), e);
      to = centre + r * vec3((v - heart(cell, half_)) * vec2(u_asp, 1.) * 2., .05);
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
uniform float u_size, u_show, u_all, u_idle;
uniform vec4 u_tone;
out vec4 v_col;
void main(){
  float id = float(gl_InstanceID), h = h1(id * .37);
  float sp = length(i_vel.xy);
  const vec2 rest = vec2(-.427, .904);
  vec2 d = normalize(mix(rest, i_vel.xy / max(sp, 1e-4), smoothstep(.1, .8, sp)) + 1e-4);
  vec3 q = a_mesh, n = a_norm;
  float w = sin(u_t * 1.6 + h * 40.) * .6;
  mat3 ry = mat3(cos(w), 0., -sin(w), 0., 1., 0., sin(w), 0., cos(w));
  q = ry * q; n = ry * n;
  q.xy += rest * dot(q.xy, rest) * min(sp * .3, 1.6) * (1. - u_idle * .8); // speed draws them out
  mat2 r = mat2(dot(rest, d), rest.x * d.y - rest.y * d.x, -(rest.x * d.y - rest.y * d.x), dot(rest, d));
  q.xy = r * q.xy; n.xy = r * n.xy;
  float size = u_size * (.6 + .8 * h) * smoothstep(u_show, u_show - .06, id / u_all);
  vec3 p = i_pos + q * size;
  float lit = .62 + .5 * max(dot(n, normalize(vec3(-.35, .5, .8))), 0.) + .16 * smoothstep(.93, 1., dot(n, normalize(vec3(-.2, .25, .95))));
  // At work they have a colour. With nothing to do they are a tint of the ground, far away.
  v_col = mix(vec4(mix(i_col * lit, vec3(.04, .04, .05), smoothstep(-1.5, -9., p.z) * .8), 1.), u_tone, u_idle);
  gl_Position = see(p);
}`
const FLOCK_FRAG = `#version 300 es
precision mediump float;
in vec4 v_col;
out vec4 o;
void main(){ o = v_col; }`

export interface Flock {
  how: 'mesh' | 'slabs' | 'hem'
  /** Where the mesh they sit on is, and how large. */
  at?: [number, number, number]
  scale?: number
  size: number
  /** Share of the swarm that is out, 0 to 1. */
  show: number
  /** 0 is at work and in colour, 1 is a tint of the background. */
  idle: number
  /** That tint, and how faint it is. */
  tone: [number, number, number, number]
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
  private web: Prog
  private none: WebGLVertexArrayObject
  private woven: WebGLTexture
  private tinted: WebGLTexture
  private loom: WebGLFramebuffer
  private wovenSize = ''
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
  private textures = new Map<number, WebGLTexture>()
  private dpr = 1
  private show = 0
  private size = 0.03
  private idle = 1
  private tone: [number, number, number, number] = [1, 1, 1, 0]
  private aloft = false

  constructor(private canvas: HTMLCanvasElement, readonly count: number) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    this.page = this.program(PAGE_VERT, PAGE_FRAG)
    this.sim = this.program(SIM_VERT, '#version 300 es\nprecision mediump float;out vec4 o;void main(){o=vec4(0.);}', ['o_pos', 'o_vel', 'o_col'])
    this.draw = this.program(FLOCK_VERT, FLOCK_FRAG)
    this.web = this.program(MESH_VERT, MESH_FRAG)
    this.none = gl.createVertexArray()!
    this.woven = gl.createTexture()!
    this.tinted = gl.createTexture()!
    this.loom = gl.createFramebuffer()!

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
    const C = [[0, 0], [1, 0], [0, 1]]
    for (const [z, side] of [[0, 0], [-1, 2]]) for (const p of C) b.push(p[0], p[1], z, side)
    C.forEach((p, k) => { const n = C[(k + 1) % 3]; face(b, [...p, -1], [...n, -1], [...n, 0], [...p, 0], 1) })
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

  render(f: Frame): void {
    const { gl, canvas } = this
    const asp = canvas.width / canvas.height
    const W = canvas.width / this.dpr, H = canvas.height / this.dpr
    const grid: [number, number] = [Math.max(4, Math.round(W / 118)), Math.max(4, Math.round(H / 118))]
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
    this.weave(f, common, grid[0] * grid[1] * 2)

    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0.05, 0.06, 0.085, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const { u } = this.page
    common(this.page)
    camera(this.page)
    gl.uniform1i(u.u_tex, 0)
    gl.uniform1i(u.u_tex2, 1)
    gl.uniform1f(u.u_doc, f.doc)
    gl.uniform1i(u.u_mesh, 2)
    gl.uniform1i(u.u_tint, 3)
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
      if (mode === 1) { gl.bindVertexArray(this.brick); gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, grid[0] * grid[1] * 2) }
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
    this.idle += (f.flock.idle - this.idle) * k
    f.flock.tone.forEach((v, i) => { this.tone[i] += (v - this.tone[i]) * k })
    common(this.draw)
    camera(this.draw)
    gl.uniform1f(this.draw.u.u_size, this.size)
    gl.uniform1f(this.draw.u.u_show, this.show * 1.07)
    gl.uniform1f(this.draw.u.u_all, this.count)
    gl.uniform1f(this.draw.u.u_idle, this.idle)
    gl.uniform4f(this.draw.u.u_tone, ...this.tone)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(this.drawVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh)
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12) }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.state[this.flip])
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, 3, gl.FLOAT, false, STRIDE, i * 12); gl.vertexAttribDivisor(i + 2, 1) }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, this.meshSize, Math.min(this.count, Math.ceil(this.count * this.show * 1.07)))
    gl.disable(gl.BLEND)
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

  /** Draw the mesh once a frame into a picture of its own. Every ground on the screen is coloured from it. */
  private weave(f: Frame, common: (p: Prog) => void, count: number): void {
    const { gl, canvas: { width, height } } = this
    const { u } = this.web
    const both = [this.woven, this.tinted]
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.loom)
    const fresh = this.wovenSize !== `${width} ${height}`
    this.wovenSize = `${width} ${height}`
    both.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE2 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      if (!fresh) return
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
    })
    if (fresh) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    common(this.web)
    gl.uniform2f(u.u_px, width, height)
    gl.uniform1f(u.u_dpr, this.dpr)
    gl.uniform3f(u.u_ptr, ...f.pointer)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(this.none)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, count)
    gl.enable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    // Seen from afar, thin lines need the smaller copies.
    const far = f.kind === 'fly'
    both.forEach((_, i) => {
      gl.activeTexture(gl.TEXTURE2 + i)
      if (far) gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, far ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    })
    gl.activeTexture(gl.TEXTURE0)
  }

  private move(f: Frame, common: (p: Prog) => void, carry: [number, number]): void {
    const { gl } = this
    const { u } = this.sim
    const k = f.flock
    common(this.sim)
    gl.uniform1i(u.u_how, ['mesh', 'slabs', 'hem'].indexOf(k.how))
    gl.uniform3f(u.u_off, ...(k.at ?? [0, 0, 0]))
    gl.uniform1f(u.u_scale, k.scale ?? 1)
    gl.uniform1f(u.u_dt, Math.min(f.dt, 0.05))
    gl.uniform1f(u.u_wild, f.wild)
    gl.uniform2f(u.u_move, ...carry)
    gl.uniform3f(u.u_ptr, f.pointer[0], f.pointer[1], this.aloft ? 0 : f.pointer[2])
    gl.uniform4f(u.u_shock, ...f.shock)
    const [from, to] = [this.state[this.flip], this.state[1 - this.flip]]
    gl.bindVertexArray(this.simVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, from)
    for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, STRIDE, i * 12) }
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

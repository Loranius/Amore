// Вода басейну. Другого проходу сцени для відбитка нема: зала — проста коробка,
// тож куди влучить відбитий промінь, рахує сам піксель. Так само він дивиться
// крізь воду: ламає погляд, знаходить дно під ним і кладе туди плитку, чорні
// доріжки й сонце, яке зайшло крізь справжні вікна.
import { COMMON, FINISH, RIPPLES, SKY } from './shaders';
import { EPOCH, HAZE, OWN_LIFE } from './textured';

export const WATER_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
/** Ванна: x і z від і до. */
uniform vec4 uTank;
/** Дно вздовж ванни: x і висота. */
uniform vec2 uFloor[4];
uniform float uLanes;
/** Зала: довжина, ширина, стеля біля вікон, її нахил. */
uniform vec4 uHall;
/** Скляна стіна: крок колон, ширина колони, низ і відступ верху від стелі. */
uniform vec4 uBays;
/** Два вікна в кожному торці: z від і до. */
uniform vec4 uEnds;
uniform vec2 uTiers;
varying vec3 vWorld;
${COMMON}
${SKY}
${HAZE}
${FINISH}
${EPOCH}
${OWN_LIFE}
${RIPPLES}
float floorAt(float x) {
  float y = uFloor[0].y;
  for (int i = 0; i < 3; i++) y = mix(y, uFloor[i + 1].y, clamp((x - uFloor[i].x) / (uFloor[i + 1].x - uFloor[i].x), 0.0, 1.0));
  return y;
}
/** Чи пройде світло крізь раму: a — уздовж стіни від краю вікна, wide — ширина вікна. */
float pane(float a, float wide, float y, float top, float soft) {
  float n = floor(wide / 1.34 + 0.5);
  float bar = abs(fract(a / wide * n + 0.5) - 0.5) * wide / n;
  float open = smoothstep(0.03, 0.03 + soft, min(a, wide - a)) * smoothstep(0.0, soft, y - uBays.z) * smoothstep(0.0, soft, top - y);
  open *= smoothstep(0.03, 0.03 + soft, bar);
  return open * smoothstep(0.03, 0.03 + soft, min(abs(y - uTiers.x), abs(y - uTiers.y)));
}
float glassWall(vec2 at, float soft) {
  float wide = uBays.x - uBays.y;
  return pane(mod(at.x, uBays.x) - uBays.y * 0.5, wide, at.y, uHall.z - uBays.w, soft);
}
float endWall(vec2 at, float soft) {
  float top = uHall.z - uHall.w * at.x - uBays.w;
  return max(pane(at.x - uEnds.x, uEnds.y - uEnds.x, at.y, top, soft), pane(at.x - uEnds.z, uEnds.w - uEnds.z, at.y, top, soft));
}
/** Скільки сонця долітає до точки крізь скляну стіну. */
float sunAt(vec3 p, float soft) {
  vec3 hit = p + uSunDir * (p.z / -uSunDir.z);
  return step(0.0, hit.x) * step(hit.x, uHall.x) * glassWall(hit.xy, soft);
}
vec3 mirrored(vec3 p, vec3 r) {
  float tx = (r.x > 0.0 ? uHall.x - p.x : -p.x) / (abs(r.x) < 1e-4 ? 1e-4 : r.x);
  float tz = (r.z > 0.0 ? uHall.y - p.z : -p.z) / (abs(r.z) < 1e-4 ? -1e-4 : r.z);
  float up = r.y + uHall.w * r.z;
  float ty = up > 1e-3 ? (uHall.z - uHall.w * p.z - p.y) / up : 1e3;
  float t = min(min(tx, tz), ty);
  vec3 h = p + r * t;
  float soft = 0.02 + t * 0.006;
  vec3 sky = liveSky(r) * 1.25 + vec3(9.0, 6.4, 3.4) * smoothstep(0.9965, 0.9995, dot(r, uSunDir));
  // Стеля: що далі від вікон, то темніша.
  if (t == ty) return mix(vec3(0.40, 0.40, 0.39), vec3(0.20, 0.18, 0.16), smoothstep(1.0, 17.0, h.z)) * (0.94 + 0.06 * step(0.04, fract(h.x / 0.6)));
  if (t == tx) return mix(mix(vec3(0.42, 0.47, 0.48), vec3(0.24, 0.24, 0.23), smoothstep(6.0, 17.0, h.z)), sky, endWall(h.zy, soft));
  if (r.z < 0.0) return mix(vec3(0.17, 0.23, 0.27), sky, glassWall(h.xy, soft));
  float slab = smoothstep(2.45, 2.5, h.y) * smoothstep(3.05, 3.0, h.y);
  return mix(mix(vec3(0.34, 0.33, 0.28), vec3(0.42, 0.39, 0.34), step(3.0, h.y)), vec3(0.62, 0.60, 0.54), slab);
}
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = -toEye / dist;
  float life = ownLife(vWorld);
  // Хвилі від кількох пологих синусів: басейн, а не море. Здалеку вони стихають, інакше мерехтіли б.
  vec2 q = vWorld.xz;
  vec2 slope = vec2(cos(dot(q, vec2(1.9, 0.7)) + uTime * 1.1), cos(dot(q, vec2(-0.6, 2.3)) - uTime * 1.3)) * 0.014;
  slope += vec2(cos(dot(q, vec2(4.3, 3.1)) - uTime * 1.9), cos(dot(q, vec2(3.4, -4.9)) + uTime * 2.2)) * 0.012;
  slope += vec2(cos(dot(q, vec2(-8.7, 5.3)) + uTime * 2.9), cos(dot(q, vec2(6.1, 9.4)) - uTime * 3.1)) * 0.009 * exp(-dist * 0.08);
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));

  // ── Під водою ──
  vec3 down = refract(view, n, 0.752);
  float deep = (vWorld.y - floorAt(vWorld.x)) / -down.y;
  deep = (vWorld.y - floorAt(clamp(vWorld.x + down.x * deep, uTank.x, uTank.z))) / -down.y;
  float sideX = (down.x > 0.0 ? uTank.z - vWorld.x : uTank.x - vWorld.x) / (abs(down.x) < 1e-4 ? 1e-4 : down.x);
  float sideZ = (down.z > 0.0 ? uTank.w - vWorld.z : uTank.y - vWorld.z) / (abs(down.z) < 1e-4 ? 1e-4 : down.z);
  float path = min(deep, min(sideX, sideZ));
  vec3 bed = vWorld + down * path;
  vec2 tile = path == deep ? bed.xz : path == sideX ? bed.zy : bed.xy;
  float lane = abs(fract((bed.z - uTank.y) / (uTank.w - uTank.y) * uLanes) - 0.5) * (uTank.w - uTank.y) / uLanes;
  float line = path == sideZ ? 0.0 : smoothstep(0.15, 0.12, lane) * (path == deep ? step(uTank.x + 1.6, bed.x) * step(bed.x, uTank.z - 1.6) : 1.0);
  vec3 base = texture2D(uMap, tile / 2.4).rgb * mix(vec3(1.0), vec3(0.05, 0.06, 0.08), line);
  float sun = sunAt(bed, 0.10 + path * 0.05);
  vec3 light = vec3(0.27, 0.40, 0.46) + vec3(1.5, 1.25, 0.90) * sun * (0.22 + ripples(bed.xz * 1.15, uTime) * 0.9);
  vec3 under = base * light * exp(-vec3(0.62, 0.075, 0.055) * (path + 0.8));
  under = mix(under, vec3(0.015, 0.25, 0.32) * (0.75 + 0.6 * sunAt(vWorld, 0.3)), 1.0 - exp(-0.13 * path));

  // ── На поверхні ──
  vec3 r = reflect(view, n);
  r.y = abs(r.y);
  float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, -view), 0.0), 5.0);
  vec3 c = mix(under, mirrored(vWorld, r), fresnel);
  c = haze(c, view, dist, vWorld.y, life) + seamGlow(vWorld);
  gl_FragColor = vec4(finish(c, life), 1.0);
}
`;

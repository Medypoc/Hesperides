export interface V3 { x: number; y: number; z: number }
export interface Q4 { x: number; y: number; z: number; w: number }
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };
export const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export function rotate(q: Q4, v: V3): V3 {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + q.y * tz - q.z * ty,
    y: v.y + q.w * ty + q.z * tx - q.x * tz,
    z: v.z + q.w * tz + q.x * ty - q.y * tx,
  };
}
export const conj = (q: Q4): Q4 => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
export const yawQuat = (yaw: number): Q4 => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
/** Как близко прошёл отрезок от `a` к `b` возле точки `p`, если пройти только долю `part` пути. */
export function near(a: V3, b: V3, p: V3, part = 1): number { const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, q = x * x + y * y + z * z || 1, t = clamp(((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / q, 0, part); return Math.hypot(a.x + x * t - p.x, a.y + y * t - p.y, a.z + z * t - p.z); }

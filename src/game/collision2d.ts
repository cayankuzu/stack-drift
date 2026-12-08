// Rigid-body contact for top-down vehicles: oriented-box overlap (SAT) with a
// contact point, and an impulse solver with restitution, Coulomb friction and
// rotational inertia. Replaces the old "push both cars N units per frame"
// collisions that dragged the player sideways and spun it out.

export interface OBB {
  x: number;
  y: number;
  angle: number;
  /** Half length (along heading) and half width. */
  hl: number;
  hw: number;
}

export interface Contact {
  /** Unit normal pointing from A to B. */
  nx: number;
  ny: number;
  depth: number;
  /** World contact point. */
  cx: number;
  cy: number;
}

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Yaw rate (rad/s, + = angle increasing). */
  w: number;
  /** kg; Infinity for static geometry. */
  mass: number;
  /** kg·unit²; Infinity disables rotation. */
  inertia: number;
}

function corners(b: OBB): [number, number][] {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const fx = c * b.hl;
  const fy = s * b.hl;
  const lx = -s * b.hw;
  const ly = c * b.hw;
  return [
    [b.x + fx + lx, b.y + fy + ly],
    [b.x + fx - lx, b.y + fy - ly],
    [b.x - fx - lx, b.y - fy - ly],
    [b.x - fx + lx, b.y - fy + ly],
  ];
}

function project(pts: [number, number][], ax: number, ay: number): [number, number] {
  let mn = Infinity;
  let mx = -Infinity;
  for (const p of pts) {
    const d = p[0] * ax + p[1] * ay;
    if (d < mn) mn = d;
    if (d > mx) mx = d;
  }
  return [mn, mx];
}

/** Separating-axis test between two oriented rectangles. Null when apart. */
export function obbContact(a: OBB, b: OBB): Contact | null {
  const reach = Math.hypot(a.hl, a.hw) + Math.hypot(b.hl, b.hw);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * dx + dy * dy > reach * reach) return null;
  const pa = corners(a);
  const pb = corners(b);
  const axes: [number, number, boolean][] = [
    [Math.cos(a.angle), Math.sin(a.angle), true],
    [-Math.sin(a.angle), Math.cos(a.angle), true],
    [Math.cos(b.angle), Math.sin(b.angle), false],
    [-Math.sin(b.angle), Math.cos(b.angle), false],
  ];
  let best = Infinity;
  let nx = 0;
  let ny = 0;
  let refIsA = true;
  for (const [ax, ay, isA] of axes) {
    const [amin, amax] = project(pa, ax, ay);
    const [bmin, bmax] = project(pb, ax, ay);
    const overlap = Math.min(amax, bmax) - Math.max(amin, bmin);
    if (overlap <= 0) return null;
    if (overlap < best - 1e-6) {
      best = overlap;
      const sgn = dx * ax + dy * ay >= 0 ? 1 : -1;
      nx = ax * sgn;
      ny = ay * sgn;
      refIsA = isA;
    }
  }
  // Contact point: the incident box's deepest vertex (averaged with a near-equal one for edge contacts).
  const inc = refIsA ? pb : pa;
  const dir = refIsA ? 1 : -1; // B's vertices most "into" A have the smallest n·p
  const scored = inc.map((p) => ({ p, d: (p[0] * nx + p[1] * ny) * dir })).sort((u, v) => u.d - v.d);
  let cx = scored[0].p[0];
  let cy = scored[0].p[1];
  if (scored[1].d - scored[0].d < 1.2) {
    cx = (cx + scored[1].p[0]) / 2;
    cy = (cy + scored[1].p[1]) / 2;
  }
  return { nx, ny, depth: best, cx, cy };
}

/** Axis-aligned rectangle (centre + half extents) as an OBB. */
export function rectObb(x: number, y: number, halfW: number, halfH: number): OBB {
  return { x, y, angle: 0, hl: halfW, hw: halfH };
}

export interface ImpulseResult {
  /** Closing speed along the normal before the hit (units/s, ≥ 0). */
  closing: number;
  /** Velocity change of A and B (units/s). */
  dvA: number;
  dvB: number;
}

/**
 * Resolve one contact between A and B (normal A→B): positional split by inverse
 * mass, then a normal impulse with restitution and a friction impulse capped by
 * the Coulomb cone. Mutates both bodies.
 */
export function resolveContact(A: Body, B: Body, c: Contact, restitution = 0.2, friction = 0.3): ImpulseResult {
  const invMA = A.mass === Infinity ? 0 : 1 / A.mass;
  const invMB = B.mass === Infinity ? 0 : 1 / B.mass;
  const invIA = A.inertia === Infinity ? 0 : 1 / A.inertia;
  const invIB = B.inertia === Infinity ? 0 : 1 / B.inertia;
  const invSum = invMA + invMB;
  if (invSum === 0) return { closing: 0, dvA: 0, dvB: 0 };

  // Positional correction (no velocity): each body moves by its share of the overlap.
  const slop = 0.15;
  const corr = Math.max(0, c.depth - slop) / invSum;
  A.x -= c.nx * corr * invMA;
  A.y -= c.ny * corr * invMA;
  B.x += c.nx * corr * invMB;
  B.y += c.ny * corr * invMB;

  const rax = c.cx - A.x;
  const ray = c.cy - A.y;
  const rbx = c.cx - B.x;
  const rby = c.cy - B.y;
  // Point velocities (ω × r in 2D = ω·(-ry, rx))
  const vax = A.vx - A.w * ray;
  const vay = A.vy + A.w * rax;
  const vbx = B.vx - B.w * rby;
  const vby = B.vy + B.w * rbx;
  const rvx = vax - vbx;
  const rvy = vay - vby;
  const vn = rvx * c.nx + rvy * c.ny; // > 0 → approaching
  if (vn <= 0) return { closing: 0, dvA: 0, dvB: 0 };

  const raN = rax * c.ny - ray * c.nx;
  const rbN = rbx * c.ny - rby * c.nx;
  const kN = invSum + raN * raN * invIA + rbN * rbN * invIB;
  // Hard hits bounce less (crumple zones absorb the energy).
  const e = restitution * Math.max(0.25, 1 - vn / 900);
  const jn = ((1 + e) * vn) / kN;

  // Friction along the tangent, capped by μ·jn
  let tx = rvx - vn * c.nx;
  let ty = rvy - vn * c.ny;
  const tl = Math.hypot(tx, ty);
  let jt = 0;
  if (tl > 1e-4) {
    tx /= tl;
    ty /= tl;
    const raT = rax * ty - ray * tx;
    const rbT = rbx * ty - rby * tx;
    const kT = invSum + raT * raT * invIA + rbT * rbT * invIB;
    jt = Math.min(tl / kT, friction * jn);
  }
  const jx = -(c.nx * jn + tx * jt);
  const jy = -(c.ny * jn + ty * jt);
  // A receives J, B receives -J
  const vaxBefore = A.vx;
  const vayBefore = A.vy;
  const vbxBefore = B.vx;
  const vbyBefore = B.vy;
  A.vx += jx * invMA;
  A.vy += jy * invMA;
  A.w += (rax * jy - ray * jx) * invIA;
  B.vx -= jx * invMB;
  B.vy -= jy * invMB;
  B.w -= (rbx * jy - rby * jx) * invIB;
  return {
    closing: vn,
    dvA: Math.hypot(A.vx - vaxBefore, A.vy - vayBefore),
    dvB: Math.hypot(B.vx - vbxBefore, B.vy - vbyBefore),
  };
}

/**
 * Computational geometry, where a wrong sign is not a wrong number.
 *
 * Every predicate in this file reduces to one question: given three points, does the path
 * a → b → c turn left, turn right, or go straight? That is the sign of a 2×2 determinant, and
 * almost every geometric algorithm — convex hull, triangulation, point location, segment
 * intersection — is built on it.
 *
 * The determinant is a difference of two products, so it cancels, and near-collinear points make
 * the two products nearly equal. What comes back is then not an inaccurate angle; it is the wrong
 * *answer to a yes-or-no question*. And an algorithm that has been told "left" where the truth is
 * "right" does not return a slightly wrong hull. It returns a non-convex hull, or loses points, or
 * loops forever — because its invariants were derived assuming the predicate is consistent, and an
 * inconsistent predicate is not a small error in the data, it is a contradiction in the premises.
 *
 * Kettner, Mehlhorn, Pion, Schirra and Yap, "Classroom examples of robustness problems in
 * geometric computations" (2008), is the paper that made this concrete, and the coordinates in the
 * tests here are in its spirit: ordinary decimal numbers, no adversarial construction.
 *
 * The fix is not more care. It is exact arithmetic for the predicate alone — which is cheap,
 * because the inputs are doubles and a double is an integer times a power of two, so the
 * determinant of doubles is an exactly computable integer.
 */

export class GeometryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeometryError'
  }
}

export interface Vertex {
  readonly x: number
  readonly y: number
}

export const vertex = (x: number, y: number): Vertex => ({ x, y })

function requireFinite(point: Vertex, label: string): void {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new GeometryError(`${label} is not a finite point`)
  }
}

/* -------------------------------------------------------------------------------------------
 * Exact arithmetic on doubles
 * ---------------------------------------------------------------------------------------- */

/**
 * A double as an exact integer: the value times 2^1074.
 *
 * Every finite double is an integer multiple of 2^-1074, the smallest subnormal, so scaling by
 * 2^1074 makes every one of them a whole number — a very large one, which is what BigInt is for.
 * This is not an approximation of the double and it is not a decimal conversion: it is the same
 * number, written where the arithmetic can be exact.
 */
export function toExactInteger(value: number): bigint {
  if (!Number.isFinite(value)) throw new GeometryError('only finite doubles have an exact integer form')
  if (value === 0) return 0n

  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, value)
  const high = view.getUint32(0)
  const low = view.getUint32(4)

  const sign = high >>> 31 ? -1n : 1n
  const exponentField = (high >>> 20) & 0x7ff
  const fraction = ((BigInt(high) & 0xfffffn) << 32n) | BigInt(low)

  // A normal number is (2^52 + fraction) · 2^(field − 1075); a subnormal is fraction · 2^-1074.
  // Scaling both by 2^1074 leaves (2^52 + fraction) · 2^(field − 1) and fraction respectively, and
  // field ≥ 1 for every normal, so the shift is never negative and the result is always an integer.
  if (exponentField === 0) return sign * fraction
  const significand = fraction | (1n << 52n)
  return sign * significand * 2n ** (BigInt(exponentField) - 1n)
}

/* -------------------------------------------------------------------------------------------
 * The predicate
 * ---------------------------------------------------------------------------------------- */

/**
 * The signed area of the triangle a, b, c, times two — in ordinary floating point.
 *
 * Positive for a left turn (counter-clockwise), negative for a right turn, zero for collinear.
 * The expression is the textbook one, and the subtraction of two products is where it fails.
 */
export function orientationValue(a: Vertex, b: Vertex, c: Vertex): number {
  requireFinite(a, 'a')
  requireFinite(b, 'b')
  requireFinite(c, 'c')
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

/** The sign of that value: −1 right, 0 collinear, +1 left. */
export function orientation(a: Vertex, b: Vertex, c: Vertex): number {
  return Math.sign(orientationValue(a, b, c))
}

/**
 * The same sign, computed exactly.
 *
 * Each coordinate becomes an exact integer, the subtractions and products are integer operations
 * that cannot round, and the sign that comes out is the sign of the real determinant. No tolerance,
 * no epsilon, no tuning — and this is why the tolerance approach is the wrong fix: a tolerance
 * turns a wrong answer into an "I don't know", which most algorithms have no branch for.
 */
export function orientationExact(a: Vertex, b: Vertex, c: Vertex): number {
  requireFinite(a, 'a')
  requireFinite(b, 'b')
  requireFinite(c, 'c')

  const ax = toExactInteger(a.x)
  const ay = toExactInteger(a.y)
  const bx = toExactInteger(b.x)
  const by = toExactInteger(b.y)
  const cx = toExactInteger(c.x)
  const cy = toExactInteger(c.y)

  const determinant = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  if (determinant > 0n) return 1
  if (determinant < 0n) return -1
  return 0
}

/**
 * How many of the six orderings of three points the floating-point predicate gets wrong.
 *
 * Orientation has a symmetry the real number version always obeys: swapping two points flips the
 * sign, so the six permutations of a triple must give three of one sign and three of the other
 * (or six zeros). Counting the violations needs no knowledge of the true answer, which makes it a
 * check that can run on real data.
 */
export function permutationDisagreements(a: Vertex, b: Vertex, c: Vertex): number {
  const triples: [Vertex, Vertex, Vertex][] = [
    [a, b, c],
    [b, c, a],
    [c, a, b],
    [c, b, a],
    [a, c, b],
    [b, a, c],
  ]
  let disagreements = 0
  for (const [p, q, r] of triples) {
    if (orientation(p, q, r) !== orientationExact(p, q, r)) disagreements += 1
  }
  return disagreements
}

/* -------------------------------------------------------------------------------------------
 * Area
 * ---------------------------------------------------------------------------------------- */

/**
 * The shoelace formula: half the sum of the cross products around a polygon.
 *
 * Exact in real arithmetic, and sensitive to translation in floating point in exactly the way the
 * one-pass variance is: every term is a product of two large coordinates, and the sum of those
 * products is a small number. Move a one-metre square to an easting of ten million and the digits
 * that described the square are gone before the subtraction starts.
 */
export function shoelaceArea(polygon: readonly Vertex[]): number {
  if (polygon.length < 3) throw new GeometryError('a polygon needs at least three vertices')
  let total = 0
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i]!
    const next = polygon[(i + 1) % polygon.length]!
    requireFinite(current, `vertex ${i}`)
    total += current.x * next.y - next.x * current.y
  }
  return total / 2
}

/**
 * The same formula with the first vertex subtracted from every coordinate first.
 *
 * One subtraction per coordinate, and the cancellation moves from the sum to a place where it is
 * exact: differences of nearby coordinates are exactly representable when the coordinates share an
 * exponent. Identical in real arithmetic, and the only version that survives real-world data.
 */
export function shoelaceAreaShifted(polygon: readonly Vertex[]): number {
  if (polygon.length < 3) throw new GeometryError('a polygon needs at least three vertices')
  const origin = polygon[0]!
  let total = 0
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i]!
    const next = polygon[(i + 1) % polygon.length]!
    const cx = current.x - origin.x
    const cy = current.y - origin.y
    const nx = next.x - origin.x
    const ny = next.y - origin.y
    total += cx * ny - nx * cy
  }
  return total / 2
}

/** Move every vertex of a polygon by the same offset. The area does not change; the computed one does. */
export function translate(polygon: readonly Vertex[], dx: number, dy: number): Vertex[] {
  return polygon.map((point) => vertex(point.x + dx, point.y + dy))
}

/* -------------------------------------------------------------------------------------------
 * Point in polygon
 * ---------------------------------------------------------------------------------------- */

/**
 * Ray casting: count how many edges a ray to the right crosses.
 *
 * The usual implementation, with the usual edge cases. The half-open comparison
 * `(yi > y) !== (yj > y)` is not a style choice: it counts a vertex exactly once when the ray
 * passes through it, which the symmetric `>=` version does not. Getting that wrong gives a routine
 * that reports a point as outside its own polygon whenever the point happens to share a y with a
 * vertex — which, on a grid, is most of them.
 */
export function pointInPolygon(point: Vertex, polygon: readonly Vertex[]): boolean {
  if (polygon.length < 3) throw new GeometryError('a polygon needs at least three vertices')
  requireFinite(point, 'the point')

  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    const straddles = a.y > point.y !== b.y > point.y
    if (straddles) {
      const crossing = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
      if (point.x < crossing) inside = !inside
    }
  }
  return inside
}

/** The same with the symmetric comparison, kept so the lesson can show it double-counting a vertex. */
export function pointInPolygonSymmetric(point: Vertex, polygon: readonly Vertex[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!
    const b = polygon[j]!
    const straddles = (a.y >= point.y && b.y <= point.y) || (b.y >= point.y && a.y <= point.y)
    if (straddles && b.y !== a.y) {
      const crossing = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
      if (point.x < crossing) inside = !inside
    }
  }
  return inside
}

/* -------------------------------------------------------------------------------------------
 * Convex hull
 * ---------------------------------------------------------------------------------------- */

/**
 * Andrew's monotone chain, parameterised by the predicate it trusts.
 *
 * Sort by x then y, sweep once for the lower hull and once for the upper, popping any point that
 * does not turn the right way. The algorithm is four lines of logic and is entirely at the mercy
 * of `turn`: every invariant it has — that the stack holds a convex chain, that a popped point is
 * interior — is a statement about the predicate being consistent.
 */
export function convexHull(
  points: readonly Vertex[],
  turn: (a: Vertex, b: Vertex, c: Vertex) => number = orientationExact,
): Vertex[] {
  if (points.length < 3) throw new GeometryError('a hull needs at least three points')

  const sorted = [...points].sort((p, q) => (p.x === q.x ? p.y - q.y : p.x - q.x))

  const build = (sequence: readonly Vertex[]): Vertex[] => {
    const chain: Vertex[] = []
    for (const point of sequence) {
      while (chain.length >= 2 && turn(chain[chain.length - 2]!, chain[chain.length - 1]!, point) <= 0) {
        chain.pop()
      }
      chain.push(point)
    }
    chain.pop()
    return chain
  }

  return [...build(sorted), ...build([...sorted].reverse())]
}

/**
 * Whether a closed polygon is actually convex, under the exact predicate.
 *
 * The check a hull algorithm's output has to pass, and the one that catches the failure: a hull
 * built with the floating-point predicate can come back non-convex, and nothing in the algorithm
 * notices, because the thing that would have noticed is the predicate.
 */
export function isConvex(polygon: readonly Vertex[]): boolean {
  if (polygon.length < 3) return false
  let sign = 0
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!
    const b = polygon[(i + 1) % polygon.length]!
    const c = polygon[(i + 2) % polygon.length]!
    const turn = orientationExact(a, b, c)
    if (turn === 0) continue
    if (sign === 0) sign = turn
    else if (turn !== sign) return false
  }
  return true
}

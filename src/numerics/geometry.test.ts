import { describe, expect, it } from 'vitest'

import {
  GeometryError,
  convexHull,
  isConvex,
  orientation,
  orientationExact,
  orientationValue,
  permutationDisagreements,
  pointInPolygon,
  pointInPolygonSymmetric,
  shoelaceArea,
  shoelaceAreaShifted,
  toExactInteger,
  translate,
  vertex,
  type Vertex,
} from './geometry'

const SQUARE = [vertex(0, 0), vertex(1, 0), vertex(1, 1), vertex(0, 1)]
const DIAMOND = [vertex(0, 0), vertex(2, 2), vertex(4, 0), vertex(2, -2)]
const STEP = 2 ** -53

/** The lattice around the midpoint of (0.5, 0.5) → (12, 12), where the predicate comes apart. */
function lattice(radius: number): Vertex[] {
  const points: Vertex[] = []
  for (let i = -radius; i <= radius; i += 1) {
    for (let j = -radius; j <= radius; j += 1) {
      points.push(vertex(6.25 + i * STEP, 6.25 + j * STEP))
    }
  }
  return points
}

describe('a double as an exact integer', () => {
  it('scales every double to a whole number without changing it', () => {
    // The scaling is by 2^1074, the smallest subnormal, so the smallest subnormal itself becomes 1.
    // Every relation between doubles has to survive the conversion, and these are the relations
    // that would break first if the bit extraction were wrong.
    expect(toExactInteger(0)).toBe(0n)
    expect(toExactInteger(5e-324)).toBe(1n)
    expect(toExactInteger(0.5) * 2n).toBe(toExactInteger(1))
    expect(toExactInteger(-3)).toBe(-3n * toExactInteger(1))
    expect(toExactInteger(0.1) * 10n).not.toBe(toExactInteger(1))
    expect(toExactInteger(2 ** 52) / toExactInteger(1)).toBe(2n ** 52n)
  })

  it('and refuses what has no exact integer form', () => {
    expect(() => toExactInteger(Number.POSITIVE_INFINITY)).toThrow(GeometryError)
    expect(() => toExactInteger(Number.NaN)).toThrow(GeometryError)
  })
})

describe('the orientation predicate, which answers a yes-or-no question wrongly', () => {
  it('is exactly right where the arithmetic happens to be exact', () => {
    // My first attempt to break it failed, and the reason is worth keeping: three points on y = x
    // with coordinates like 0.5, 12 and 6.25 give a determinant of exactly zero in floating point
    // too, because the differences and products are all exactly representable. A predicate is not
    // unreliable everywhere; it is unreliable where the rounding is, and finding that place takes
    // a search rather than an example.
    const a = vertex(0.5, 0.5)
    const b = vertex(12, 12)
    expect(orientation(a, b, vertex(6.25, 6.25))).toBe(0)
    expect(orientationExact(a, b, vertex(6.25, 6.25))).toBe(0)
    expect(orientation(a, b, vertex(6, 7))).toBe(1)
    expect(orientation(a, b, vertex(7, 6))).toBe(-1)
    expect(orientationExact(a, b, vertex(6, 7))).toBe(1)
  })

  it('and gets 3.8 per cent of a lattice wrong, in both directions', () => {
    // The search. Step the third point over an 81 × 81 lattice of spacing 2^-53 around the midpoint
    // of the segment: 252 of the 6,561 positions get the wrong answer. Not "an imprecise angle" —
    // the wrong answer to "which side of this line is this point on", split exactly evenly: 126
    // where the truth is left and 126 where it is right, and in every one of the 252 the floating
    // point version reports *collinear*.
    const a = vertex(0.5, 0.5)
    const b = vertex(12, 12)

    let wrong = 0
    let saysLeft = 0
    let saysRight = 0
    for (const c of lattice(40)) {
      const float = orientation(a, b, c)
      const exact = orientationExact(a, b, c)
      if (float === exact) continue
      wrong += 1
      expect(float).toBe(0)
      if (exact === 1) saysLeft += 1
      else saysRight += 1
    }

    expect(wrong).toBe(252)
    expect(saysLeft).toBe(126)
    expect(saysRight).toBe(126)
    expect(wrong / 6561).toBeCloseTo(0.0384, 4)
  })

  it('and when it is wrong, four of the six orderings disagree — not all six', () => {
    // The symmetry a real-arithmetic orientation always obeys: swapping two points flips the sign,
    // so the six permutations of a triple must split three and three. I expected a disagreeing
    // triple to fail all six and measured four, uniformly, for all 252 of them — two orderings
    // happen to multiply the coordinates in a sequence that rounds to the right sign.
    //
    // Four is the worse answer to have. All six wrong would at least be a consistent predicate
    // answering a different question; four means the same three points are collinear seen one way
    // and not collinear seen another. That is not an inaccuracy, it is a contradiction, and every
    // algorithm downstream was proved correct on the assumption that it cannot arise.
    const a = vertex(0.5, 0.5)
    const b = vertex(12, 12)
    const c = vertex(6.249999999999998, 6.249999999999999)

    expect(orientation(a, b, c)).toBe(0)
    expect(orientationExact(a, b, c)).toBe(1)
    expect(orientationValue(a, b, c)).toBe(0)
    expect(permutationDisagreements(a, b, c)).toBe(4)
    expect(permutationDisagreements(a, b, vertex(6, 7))).toBe(0)

    // And it is four for every one of them, which is itself a measurement rather than a guess.
    const counts = new Set(
      lattice(40)
        .filter((point) => orientation(a, b, point) !== orientationExact(a, b, point))
        .map((point) => permutationDisagreements(a, b, point)),
    )
    expect([...counts]).toEqual([4])
  })
})

describe('what one wrong sign does to a convex hull', () => {
  it('returns two vertices for a set whose hull is a triangle', () => {
    // The point of the whole file. Forty points where the predicate says "collinear" and the truth
    // says otherwise, plus the two that define the line: the exact predicate builds a triangle, and
    // the floating-point predicate returns a hull of *two* vertices. A convex hull of forty-two
    // points that is not a polygon at all — and nothing in the algorithm notices, because the thing
    // that would have noticed is the predicate.
    const a = vertex(0.5, 0.5)
    const b = vertex(12, 12)
    const disagreeing = lattice(40)
      .filter((c) => orientation(a, b, c) !== orientationExact(a, b, c))
      .slice(0, 40)
    expect(disagreeing).toHaveLength(40)

    const all = [a, b, ...disagreeing]
    const floatHull = convexHull(all, orientation)
    const exactHull = convexHull(all, orientationExact)

    expect(floatHull).toHaveLength(2)
    expect(isConvex(floatHull)).toBe(false)
    expect(exactHull).toHaveLength(3)
    expect(isConvex(exactHull)).toBe(true)
  })

  it('while both agree on a set where the predicate holds', () => {
    // The control, and the reason this is not an argument against the algorithm: given a consistent
    // predicate, monotone chain is correct, and on ordinary coordinates the floating-point predicate
    // is consistent.
    const points = [
      vertex(0, 0),
      vertex(4, 0),
      vertex(4, 4),
      vertex(0, 4),
      vertex(2, 2),
      vertex(1, 3),
      vertex(3, 1),
    ]
    const floatHull = convexHull(points, orientation)
    const exactHull = convexHull(points, orientationExact)
    expect(floatHull).toHaveLength(4)
    expect(exactHull).toEqual(floatHull)
    expect(isConvex(floatHull)).toBe(true)
    expect(floatHull).not.toContainEqual(vertex(2, 2))
  })

  it('refuses a set too small to have one', () => {
    expect(() => convexHull([vertex(0, 0), vertex(1, 1)])).toThrow(GeometryError)
  })
})

describe('the area of a polygon, and where it is standing', () => {
  it('is signed, so a clockwise polygon has a negative area', () => {
    // Not a defect: the shoelace sum is twice the *signed* area, and the sign is the winding
    // direction, which is information every triangulation and every fill rule needs. It is also the
    // reason a routine that reports an area without deciding what to do about the sign returns −8
    // for a diamond of area 8 — and the usual fix, wrapping the whole thing in Math.abs, throws away
    // the only part of the answer the caller could not have computed itself.
    expect(shoelaceArea(SQUARE)).toBe(1)
    expect(shoelaceArea(DIAMOND)).toBe(-8)
    expect(shoelaceArea([...DIAMOND].reverse())).toBe(8)
    expect(shoelaceAreaShifted(SQUARE)).toBe(1)
    expect(shoelaceAreaShifted(DIAMOND)).toBe(-8)
  })

  it('and comes back as zero at an easting of 1e8 and as −16,384 at 1e10', () => {
    // The same failure as the one-pass variance, in a different costume: every term of the sum is a
    // product of two large coordinates, and their difference is small. Measured on a unit square
    // moved along the diagonal — at 1e8 the computed area is exactly 0, and at 1e10 it is −16,384,
    // which is a negative area for a square. UTM eastings are seven digits and Web Mercator metres
    // are eight, so this is not a contrived offset.
    expect(shoelaceArea(translate(SQUARE, 1e6, 1e6))).toBe(1)
    expect(shoelaceArea(translate(SQUARE, 1e8, 1e8))).toBe(0)
    expect(shoelaceArea(translate(SQUARE, 1e10, 1e10))).toBe(-16_384)

    // And the one-line repair holds at every offset: subtract the first vertex before summing.
    for (const offset of [1e6, 1e8, 1e10, 1e12]) {
      expect(shoelaceAreaShifted(translate(SQUARE, offset, offset))).toBe(1)
    }
  })

  it('refuses a polygon that is not one', () => {
    expect(() => shoelaceArea([vertex(0, 0), vertex(1, 1)])).toThrow(GeometryError)
    expect(() => shoelaceAreaShifted([vertex(0, 0)])).toThrow(GeometryError)
  })
})

describe('point in polygon, where the comparison is the algorithm', () => {
  it('places the centre of a diamond inside it', () => {
    expect(pointInPolygon(vertex(2, 0), DIAMOND)).toBe(true)
    expect(pointInPolygon(vertex(1, 0), DIAMOND)).toBe(true)
    expect(pointInPolygon(vertex(5, 0), DIAMOND)).toBe(false)
    expect(pointInPolygon(vertex(2, 1.9999), DIAMOND)).toBe(true)
  })

  it('while the symmetric comparison places it outside', () => {
    // The half-open test `(yi > y) !== (yj > y)` counts a vertex exactly once when the ray passes
    // through it. The symmetric `>=` and `<=` version counts it twice, the two crossings cancel, and
    // the routine reports that the centre of the polygon is outside the polygon. Measured: (2, 0)
    // and (1, 0) are both inside and both reported outside — and the point at y = 1.9999, which is
    // not level with any vertex, is reported correctly by both. The bug fires only on the y values
    // that a vertex happens to share, which on a grid is most of them.
    expect(pointInPolygonSymmetric(vertex(2, 0), DIAMOND)).toBe(false)
    expect(pointInPolygonSymmetric(vertex(1, 0), DIAMOND)).toBe(false)
    expect(pointInPolygonSymmetric(vertex(2, 1.9999), DIAMOND)).toBe(true)
    expect(pointInPolygonSymmetric(vertex(5, 0), DIAMOND)).toBe(false)
  })

  it('and the disagreement is exactly on the shared y', () => {
    let disagreements = 0
    let shared = 0
    for (let y = -2; y <= 2; y += 0.5) {
      const point = vertex(2, y)
      if (pointInPolygon(point, DIAMOND) !== pointInPolygonSymmetric(point, DIAMOND)) {
        disagreements += 1
        if (DIAMOND.some((corner) => corner.y === y)) shared += 1
      }
    }
    expect(disagreements).toBe(1)
    expect(shared).toBe(1)
  })

  it('refuses a polygon that is not one', () => {
    expect(() => pointInPolygon(vertex(0, 0), [vertex(1, 1)])).toThrow(GeometryError)
    expect(() => pointInPolygon(vertex(Number.NaN, 0), DIAMOND)).toThrow(GeometryError)
  })
})

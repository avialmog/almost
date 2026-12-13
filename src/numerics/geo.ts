/**
 * Navigation on a sphere, and then on the shape the Earth actually is.
 *
 * Three distinct errors are usually collapsed into one complaint that "the distance is wrong":
 *
 *  - **Formula error.** The spherical law of cosines is algebraically exact and numerically
 *    useless at short range, because it asks `acos` for the angle of a cosine that is within an
 *    ulp of 1. The haversine identity is the same geometry rearranged so that the small quantity
 *    is computed as a small quantity.
 *  - **Model error.** The Earth is not a sphere. Any spherical formula, computed perfectly, is
 *    wrong by up to about half a per cent — which is 50 km on a 10,000 km leg.
 *  - **Convergence error.** The standard ellipsoidal method, Vincenty's, is iterative, and for
 *    nearly antipodal points it does not converge at all. It returns a number anyway unless
 *    somebody checks.
 *
 * All angles in this module are degrees on the way in and out, radians inside. Mixing the two is
 * the most common bug in geographic code and the convention here is to make it loud: every
 * exported parameter is degrees, every local is radians, and nothing crosses the boundary
 * without passing through `toRadians`.
 */

export class GeoError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GeoError'
  }
}

export interface Point {
  /** Degrees north, −90 to 90. */
  lat: number
  /** Degrees east, −180 to 180 (values outside are wrapped). */
  lon: number
}

/** Mean Earth radius in metres, as used by every spherical formula here. */
export const MEAN_RADIUS = 6_371_008.8

/** The WGS-84 reference ellipsoid: the one GPS reports positions on. */
export const WGS84 = {
  /** Equatorial radius, metres. */
  a: 6_378_137,
  /** Polar radius, metres. */
  b: 6_356_752.314245,
  /** Flattening, (a − b) / a. About 1/298.26 — the whole model error lives in this number. */
  f: 1 / 298.257223563,
} as const

const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

function check(point: Point, label: string): void {
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon))
    throw new GeoError(`${label} is not a position`)
  if (Math.abs(point.lat) > 90) throw new GeoError(`${label} has a latitude outside ±90`)
}

/**
 * Wrap a longitude difference into (−180, 180].
 *
 * The antimeridian bug in one function. Tokyo at 139.7°E and Honolulu at 157.9°W are 62.4° apart,
 * not 297.6°, and every formula that uses a raw difference of longitudes gets the wrong one for
 * any pair that straddles the date line — including, famously, several flight-planning tools.
 */
export function wrapLongitude(difference: number): number {
  const wrapped = ((difference + 180) % 360 + 360) % 360 - 180
  return wrapped === -180 ? 180 : wrapped
}

/* -------------------------------------------------------------------------------------------
 * Distance on a sphere
 * ---------------------------------------------------------------------------------------- */

/**
 * The spherical law of cosines. Correct algebra, and unusable at short range.
 *
 * `cos d = sin φ1 sin φ2 + cos φ1 cos φ2 cos Δλ`. For two points a metre apart, that cosine is
 * 1 − 1.2e-14, which a double stores with about two significant digits of the interesting part;
 * `acos` then turns those two digits into the whole answer.
 *
 * Measured against `haversine` on the same pair of points: the relative error is 3e-13 at 100 km,
 * 1e-9 at a kilometre, 4.6e-7 at 100 m, 0.4% at a metre, 5% at ten centimetres, and 100% at one
 * centimetre — at which point the function reports a distance of exactly zero. The two points are
 * still distinct doubles; it is the cosine of the angle between them that is not.
 */
export function lawOfCosines(from: Point, to: Point, radius = MEAN_RADIUS): number {
  check(from, 'from')
  check(to, 'to')
  const φ1 = toRadians(from.lat)
  const φ2 = toRadians(to.lat)
  const Δλ = toRadians(wrapLongitude(to.lon - from.lon))
  const cosine = Math.sin(φ1) * Math.sin(φ2) + Math.cos(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return Math.acos(Math.min(1, Math.max(-1, cosine))) * radius
}

/**
 * The haversine formula: the same great-circle distance, computed through half-angle sines.
 *
 * The rearrangement replaces `1 − cos θ` with `2 sin²(θ/2)`. Those are equal in exact arithmetic
 * and they are not equal in floating point: the first subtracts two nearly equal numbers and the
 * second does not. Everything good about haversine is that one substitution.
 *
 * It has its own weak point, at the antipodes, where `asin` is asked about an argument near 1 —
 * the identical disease at the other end. `atan2` in place of `asin` cures that, and is what the
 * implementation uses.
 */
export function haversine(from: Point, to: Point, radius = MEAN_RADIUS): number {
  check(from, 'from')
  check(to, 'to')
  const φ1 = toRadians(from.lat)
  const φ2 = toRadians(to.lat)
  const Δφ = toRadians(to.lat - from.lat)
  const Δλ = toRadians(wrapLongitude(to.lon - from.lon))

  const h =
    Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2
  return 2 * radius * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

/**
 * The flat-Earth approximation, which is the right answer to a different question.
 *
 * Scaling longitude by `cos(mean latitude)` and applying Pythagoras is wrong by a fraction of a
 * per cent over a city and absurd over a continent. It is also about ten times cheaper than
 * haversine and perfectly adequate for sorting nearby results by distance — a case where the
 * approximate formula is the correct engineering choice and the lesson is to know the range.
 */
export function equirectangular(from: Point, to: Point, radius = MEAN_RADIUS): number {
  check(from, 'from')
  check(to, 'to')
  const Δλ = toRadians(wrapLongitude(to.lon - from.lon))
  const Δφ = toRadians(to.lat - from.lat)
  const meanφ = toRadians((from.lat + to.lat) / 2)
  return radius * Math.hypot(Δλ * Math.cos(meanφ), Δφ)
}

/* -------------------------------------------------------------------------------------------
 * Direction
 * ---------------------------------------------------------------------------------------- */

/**
 * The initial bearing of the great circle from one point to another, in degrees from north.
 *
 * "Initial" is the whole subtlety. A great circle does not hold a constant bearing: fly the
 * shortest route from Tel Aviv to New York and your compass heading changes the entire way. The
 * bearing *back* is therefore not the forward bearing plus 180, and a navigation system that
 * assumes it is will put the return leg somewhere else.
 */
export function initialBearing(from: Point, to: Point): number {
  check(from, 'from')
  check(to, 'to')
  const φ1 = toRadians(from.lat)
  const φ2 = toRadians(to.lat)
  const Δλ = toRadians(wrapLongitude(to.lon - from.lon))
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (toDegrees(Math.atan2(y, x)) + 360) % 360
}

/** The bearing on arrival: the reverse route's initial bearing, turned around. */
export function finalBearing(from: Point, to: Point): number {
  return (initialBearing(to, from) + 180) % 360
}

/**
 * The point a given distance away along a given initial bearing.
 *
 * The inverse of `haversine` + `initialBearing`, and the test that catches sign errors in both:
 * going out and coming back must land on the point you left.
 */
export function destination(
  from: Point,
  distance: number,
  bearing: number,
  radius = MEAN_RADIUS,
): Point {
  check(from, 'from')
  const φ1 = toRadians(from.lat)
  const λ1 = toRadians(from.lon)
  const θ = toRadians(bearing)
  const δ = distance / radius

  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
      Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2),
    )
  return { lat: toDegrees(φ2), lon: wrapLongitude(toDegrees(λ2)) }
}

/**
 * The midpoint of the great circle between two points.
 *
 * Not the average of the coordinates. Averaging latitude and longitude gives a point that is on
 * neither the great circle nor, in general, anywhere useful — at high latitudes it can be
 * hundreds of kilometres off the actual halfway point, and across the date line it lands on the
 * opposite side of the planet.
 */
export function midpoint(from: Point, to: Point): Point {
  check(from, 'from')
  check(to, 'to')
  const φ1 = toRadians(from.lat)
  const φ2 = toRadians(to.lat)
  const λ1 = toRadians(from.lon)
  const Δλ = toRadians(wrapLongitude(to.lon - from.lon))

  const bx = Math.cos(φ2) * Math.cos(Δλ)
  const by = Math.cos(φ2) * Math.sin(Δλ)
  const φm = Math.atan2(
    Math.sin(φ1) + Math.sin(φ2),
    Math.hypot(Math.cos(φ1) + bx, by),
  )
  const λm = λ1 + Math.atan2(by, Math.cos(φ1) + bx)
  return { lat: toDegrees(φm), lon: wrapLongitude(toDegrees(λm)) }
}

/** The naive midpoint, kept so the lesson can measure how far off it is. */
export function averagedMidpoint(from: Point, to: Point): Point {
  return { lat: (from.lat + to.lat) / 2, lon: (from.lon + to.lon) / 2 }
}

/* -------------------------------------------------------------------------------------------
 * The Earth's actual shape
 * ---------------------------------------------------------------------------------------- */

export interface VincentyResult {
  /** Distance in metres along the ellipsoid's geodesic, or NaN when the iteration failed. */
  distance: number
  /** How many iterations it used. */
  iterations: number
  /** False when the iteration ran out — which happens for nearly antipodal points. */
  converged: boolean
}

/**
 * Vincenty's inverse method: the distance along the WGS-84 ellipsoid.
 *
 * This is the reference the spherical formulas are wrong against, accurate to a fraction of a
 * millimetre — when it converges. It is a fixed-point iteration on the longitude difference
 * projected onto an auxiliary sphere, and for points within about 0.01° of antipodal the
 * iteration oscillates and never settles. Vincenty documented this in 1975; it is the reason
 * Karney's 2013 algorithm exists, and the reason this function reports `converged` instead of
 * just handing back whatever the last iterate happened to be.
 */
export function vincenty(from: Point, to: Point, maxIterations = 200): VincentyResult {
  check(from, 'from')
  check(to, 'to')
  const { a, b, f } = WGS84

  const L = toRadians(wrapLongitude(to.lon - from.lon))
  const U1 = Math.atan((1 - f) * Math.tan(toRadians(from.lat)))
  const U2 = Math.atan((1 - f) * Math.tan(toRadians(to.lat)))
  const sinU1 = Math.sin(U1)
  const cosU1 = Math.cos(U1)
  const sinU2 = Math.sin(U2)
  const cosU2 = Math.cos(U2)

  let λ = L
  let iterations = 0
  let sinσ = 0
  let cosσ = 1
  let σ = 0
  let cos2σm = 1
  let cosSqα = 1

  for (; iterations < maxIterations; iterations += 1) {
    const sinλ = Math.sin(λ)
    const cosλ = Math.cos(λ)
    sinσ = Math.hypot(cosU2 * sinλ, cosU1 * sinU2 - sinU1 * cosU2 * cosλ)
    if (sinσ === 0) return { distance: 0, iterations, converged: true } // coincident points
    cosσ = sinU1 * sinU2 + cosU1 * cosU2 * cosλ
    σ = Math.atan2(sinσ, cosσ)
    const sinα = (cosU1 * cosU2 * sinλ) / sinσ
    cosSqα = 1 - sinα * sinα
    cos2σm = cosSqα === 0 ? 0 : cosσ - (2 * sinU1 * sinU2) / cosSqα // 0 on the equator
    const C = (f / 16) * cosSqα * (4 + f * (4 - 3 * cosSqα))
    const previous = λ
    λ =
      L +
      (1 - C) *
        f *
        sinα *
        (σ + C * sinσ * (cos2σm + C * cosσ * (-1 + 2 * cos2σm * cos2σm)))
    if (Math.abs(λ - previous) < 1e-12) {
      iterations += 1
      const uSq = (cosSqα * (a * a - b * b)) / (b * b)
      const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)))
      const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)))
      const Δσ =
        B *
        sinσ *
        (cos2σm +
          (B / 4) *
            (cosσ * (-1 + 2 * cos2σm * cos2σm) -
              (B / 6) * cos2σm * (-3 + 4 * sinσ * sinσ) * (-3 + 4 * cos2σm * cos2σm)))
      return { distance: b * A * (σ - Δσ), iterations, converged: true }
    }
  }
  return { distance: Number.NaN, iterations, converged: false }
}

/** A few places, so the lessons and tests measure the same legs. */
export const PLACES = {
  telAviv: { lat: 32.0853, lon: 34.7818 },
  jerusalem: { lat: 31.7683, lon: 35.2137 },
  newYork: { lat: 40.7128, lon: -74.006 },
  tokyo: { lat: 35.6762, lon: 139.6503 },
  honolulu: { lat: 21.3069, lon: -157.8583 },
  quito: { lat: -0.1807, lon: -78.4678 },
  /** Chosen for the Vincenty failure: very nearly antipodal to Quito. */
  nearQuitoAntipode: { lat: 0.1807, lon: 101.5322 },
} as const satisfies Record<string, Point>

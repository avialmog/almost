import { describe, expect, it } from 'vitest'

import {
  GeoError,
  PLACES,
  averagedMidpoint,
  destination,
  equirectangular,
  finalBearing,
  haversine,
  initialBearing,
  lawOfCosines,
  midpoint,
  vincenty,
  wrapLongitude,
} from './geo'

describe('the antimeridian, which is one subtraction', () => {
  it('turns a 297° difference into the 62° it really is', () => {
    // Tokyo 139.65°E to Honolulu 157.86°W. The raw subtraction gives −297.51, which any formula
    // reading it as an angular separation converts into a route the long way round the planet.
    expect(PLACES.honolulu.lon - PLACES.tokyo.lon).toBeCloseTo(-297.5086, 4)
    expect(wrapLongitude(PLACES.honolulu.lon - PLACES.tokyo.lon)).toBeCloseTo(62.4914, 4)
  })

  it('and maps the boundary cases onto one convention', () => {
    expect(wrapLongitude(0)).toBe(0)
    expect(wrapLongitude(181)).toBe(-179)
    expect(wrapLongitude(-181)).toBe(179)
    expect(wrapLongitude(360)).toBe(0)
    expect(wrapLongitude(-359.5)).toBe(0.5)
    // ±180 are the same meridian; this module names it +180 so the result is never −0.
    expect(wrapLongitude(180)).toBe(180)
    expect(wrapLongitude(-180)).toBe(180)
  })
})

describe('the spherical law of cosines, measured until it breaks', () => {
  const base = PLACES.telAviv
  const at = (metres: number) => destination(base, metres, 45)

  it('agrees with haversine at continental range', () => {
    expect(lawOfCosines(base, at(100_000))).toBeCloseTo(100_000, 4)
    const relative = Math.abs(lawOfCosines(base, at(100_000)) - 100_000) / 100_000
    expect(relative).toBeLessThan(1e-12)
  })

  it('and loses a digit for every factor of ten the distance drops', () => {
    // The progression is the lesson; each row is one order of magnitude closer and roughly two
    // orders of magnitude worse, because `acos` near 1 halves the digits and the cancellation in
    // `1 − cos` eats the rest.
    const relative = (metres: number) =>
      Math.abs(lawOfCosines(base, at(metres)) - metres) / metres
    expect(relative(10_000)).toBeLessThan(1e-10)
    expect(relative(1_000)).toBeGreaterThan(1e-10)
    expect(relative(100)).toBeGreaterThan(1e-7)
    expect(relative(10)).toBeGreaterThan(1e-5)
    expect(relative(1)).toBeGreaterThan(1e-3)
  })

  it('and at a centimetre reports a distance of exactly zero', () => {
    // The end of the progression, and the reason this is a correctness bug and not a precision
    // one: two distinct positions, a centimetre apart, at a distance of 0. Haversine, given the
    // identical inputs, gets it right to a part in 1e12.
    const near = at(0.01)
    expect(near.lat).not.toBe(base.lat)
    expect(lawOfCosines(base, near)).toBe(0)
    expect(haversine(base, near)).toBeCloseTo(0.01, 6)
  })

  it('while both agree that a point is zero metres from itself', () => {
    expect(haversine(base, base)).toBe(0)
    expect(lawOfCosines(base, base)).toBe(0)
  })

  it('refuses a position that is not one', () => {
    expect(() => haversine({ lat: 91, lon: 0 }, base)).toThrow(GeoError)
    expect(() => haversine(base, { lat: Number.NaN, lon: 0 })).toThrow(GeoError)
    expect(() => lawOfCosines(base, { lat: -90.5, lon: 0 })).toThrow(GeoError)
  })
})

describe('the Earth is not a sphere, and the difference is kilometres', () => {
  it('is negligible across a country', () => {
    // Tel Aviv to Jerusalem, 53.9 km: the sphere and the ellipsoid disagree by 60 centimetres.
    const sphere = haversine(PLACES.telAviv, PLACES.jerusalem)
    const ellipsoid = vincenty(PLACES.telAviv, PLACES.jerusalem)
    expect(ellipsoid.converged).toBe(true)
    expect(sphere / 1000).toBeCloseTo(53.887, 2)
    expect(Math.abs(ellipsoid.distance - sphere)).toBeLessThan(1)
  })

  it('and twenty kilometres across an ocean', () => {
    // Tel Aviv to New York: haversine 9115.0 km, WGS-84 9134.9 km. The spherical answer is short
    // by 19.9 km — more than two hours of a cyclist's day, on a figure quoted to the metre.
    const sphere = haversine(PLACES.telAviv, PLACES.newYork)
    const ellipsoid = vincenty(PLACES.telAviv, PLACES.newYork)
    expect(sphere / 1000).toBeCloseTo(9115.0, 1)
    expect(ellipsoid.distance / 1000).toBeCloseTo(9134.913, 2)
    expect(ellipsoid.distance - sphere).toBeGreaterThan(19_000)
    expect((ellipsoid.distance - sphere) / ellipsoid.distance).toBeCloseTo(0.00218, 5)
  })

  it('and the flat approximation is right over a city and absurd over an ocean', () => {
    // The point of keeping equirectangular: it is not a worse formula, it is a formula with a
    // range. Over Tel Aviv to Jerusalem it is within 0.0002% of haversine — far better than the
    // model error of the sphere itself, so using anything heavier is wasted work. Over an ocean
    // it is 7.3% out, which is 670 km.
    const near = Math.abs(
      equirectangular(PLACES.telAviv, PLACES.jerusalem) /
        haversine(PLACES.telAviv, PLACES.jerusalem) -
        1,
    )
    const far = Math.abs(
      equirectangular(PLACES.telAviv, PLACES.newYork) / haversine(PLACES.telAviv, PLACES.newYork) -
        1,
    )
    expect(near).toBeLessThan(1e-5)
    expect(far).toBeGreaterThan(0.07)
  })
})

describe('Vincenty, which does not always converge', () => {
  it('settles in a handful of iterations on an ordinary leg', () => {
    const result = vincenty(PLACES.tokyo, PLACES.honolulu)
    expect(result.converged).toBe(true)
    expect(result.iterations).toBeLessThan(10)
    expect(result.distance / 1000).toBeCloseTo(6218.965, 2)
  })

  it('and does not converge at all for antipodal points', () => {
    // The documented failure, 1975, and the reason a 2013 replacement exists. Two hundred
    // iterations and the longitude iterate is still oscillating. The function returns NaN and
    // says so; the danger is the implementation that returns the last iterate instead.
    const exact = vincenty({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })
    expect(exact.converged).toBe(false)
    expect(Number.isNaN(exact.distance)).toBe(true)
    expect(exact.iterations).toBe(200)

    const nearly = vincenty(PLACES.quito, PLACES.nearQuitoAntipode)
    expect(nearly.converged).toBe(false)
    expect(Number.isNaN(nearly.distance)).toBe(true)

    // And haversine answers the same question without hesitating — correctly for a sphere, which
    // at the antipodes is where the sphere is least like the Earth. A confident wrong answer and
    // an honest NaN, side by side.
    expect(haversine(PLACES.quito, PLACES.nearQuitoAntipode) / 1000).toBeCloseTo(20_015.1, 0)
  })

  it('returns zero for coincident points rather than dividing by a zero sine', () => {
    const same = vincenty(PLACES.telAviv, PLACES.telAviv)
    expect(same.converged).toBe(true)
    expect(same.distance).toBe(0)
  })

  it('and handles the equator, where cos²α is zero', () => {
    // One degree of longitude on the equator: the special case that divides by cos²α, guarded in
    // the implementation. 111.319 km is the right answer and a NaN is what an unguarded version
    // returns.
    const equator = vincenty({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })
    expect(equator.converged).toBe(true)
    expect(equator.distance).toBeCloseTo(111_319.49, 1)
  })
})

describe('bearings, which do not reverse the way anyone expects', () => {
  const [from, to] = [PLACES.telAviv, PLACES.newYork]

  it('change along the route, so the return bearing is not the forward one plus 180', () => {
    // Fly the great circle from Tel Aviv to New York on an initial heading of 313.6°. Arrive on a
    // heading of 234.1°: the route has turned 79° under you. The bearing back to Tel Aviv is
    // 54.1°, and "313.6 + 180" would say 133.6 — wrong by 79.5 degrees, which is not a rounding
    // disagreement, it is a different continent.
    expect(initialBearing(from, to)).toBeCloseTo(313.556, 3)
    expect(finalBearing(from, to)).toBeCloseTo(234.1009, 3)
    expect(initialBearing(to, from)).toBeCloseTo(54.1009, 3)

    const naive = (initialBearing(from, to) + 180) % 360
    expect(Math.abs(initialBearing(to, from) - naive)).toBeCloseTo(79.455, 2)
  })

  it('and a leg flown out and measured back lands where it started', () => {
    // The round trip that catches sign errors in both functions at once.
    const distance = haversine(from, to)
    const arrived = destination(from, distance, initialBearing(from, to))
    expect(haversine(arrived, to)).toBeLessThan(1e-6)
    expect(arrived.lat).toBeCloseTo(to.lat, 9)
    expect(arrived.lon).toBeCloseTo(to.lon, 9)
  })

  it('and due north from the equator stays on its meridian', () => {
    const north = destination({ lat: 0, lon: 30 }, 1_000_000, 0)
    expect(north.lon).toBeCloseTo(30, 9)
    expect(north.lat).toBeGreaterThan(0)
    expect(initialBearing({ lat: 0, lon: 30 }, north)).toBeCloseTo(0, 6)
  })
})

describe('the midpoint that is not the average', () => {
  it('splits a transatlantic leg into two equal halves', () => {
    const mid = midpoint(PLACES.telAviv, PLACES.newYork)
    expect(haversine(PLACES.telAviv, mid)).toBeCloseTo(haversine(mid, PLACES.newYork), 6)
    expect(haversine(PLACES.telAviv, mid) / 1000).toBeCloseTo(4557.5, 1)
  })

  it('while the averaged coordinates are 1700 km off', () => {
    // Averaging latitude and longitude gives 36.4°N 19.6°W, off the coast of Portugal. The actual
    // halfway point is 51.6°N 15.2°W, in the North Atlantic. 1728 km apart.
    const mid = midpoint(PLACES.telAviv, PLACES.newYork)
    const averaged = averagedMidpoint(PLACES.telAviv, PLACES.newYork)
    expect(mid.lat).toBeCloseTo(51.6174, 3)
    expect(averaged.lat).toBeCloseTo(36.399, 3)
    expect(haversine(mid, averaged) / 1000).toBeCloseTo(1728.2, 0)
  })

  it('and across the date line it is 13,000 km off, on the wrong side of the planet', () => {
    // Tokyo to Honolulu. The true midpoint is at 173.3°E, in the mid-Pacific. The average of
    // 139.65 and −157.86 is −9.10, which is in the Atlantic off Morocco — the averaging has
    // routed the great circle through Africa. This is the antimeridian bug arriving by a second
    // route, in a function that never subtracts two longitudes.
    const mid = midpoint(PLACES.tokyo, PLACES.honolulu)
    const averaged = averagedMidpoint(PLACES.tokyo, PLACES.honolulu)
    expect(mid.lon).toBeCloseTo(173.273, 3)
    expect(averaged.lon).toBeCloseTo(-9.104, 3)
    expect(haversine(mid, averaged) / 1000).toBeCloseTo(13_241.1, 0)
    expect(haversine(PLACES.tokyo, mid)).toBeCloseTo(haversine(mid, PLACES.honolulu), 6)
  })
})

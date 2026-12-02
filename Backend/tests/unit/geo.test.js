import { describe, expect, it } from "vitest";

import { haversineKm, isValidLatLng, proximity, readPoint, roundCoordinate, toPoint } from "../../src/utils/geo.js";

describe("geo utilities", () => {
  it("computes great-circle distances (Delhi to Noida about 18 km, Delhi to Mumbai about 1150 km)", () => {
    const delhi = { lat: 28.6139, lng: 77.209 };
    expect(haversineKm(delhi, { lat: 28.5355, lng: 77.391 })).toBeCloseTo(19.6, 0);
    expect(haversineKm(delhi, { lat: 19.076, lng: 72.8777 })).toBeGreaterThan(1100);
    expect(haversineKm(delhi, delhi)).toBe(0);
  });

  it("validates ranges", () => {
    expect(isValidLatLng(28.6, 77.2)).toBe(true);
    expect(isValidLatLng(91, 0)).toBe(false);
    expect(isValidLatLng(0, -181)).toBe(false);
    expect(isValidLatLng(Number.NaN, 0)).toBe(false);
  });

  it("stores [lng, lat] rounded to about a metre and reads it back", () => {
    const point = toPoint(28.6139123, 77.2090456);
    expect(point).toEqual({ type: "Point", coordinates: [77.20905, 28.61391] });
    expect(readPoint(point)).toEqual({ lat: 28.61391, lng: 77.20905 });
    expect(readPoint(null)).toBeNull();
    expect(readPoint({ coordinates: [500, 10] })).toBeNull();
    expect(roundCoordinate(1.234567)).toBe(1.23457);
  });

  it("proximity falls from 1 at the centre to 0 at the radius edge and stays 0 beyond", () => {
    expect(proximity(0, 50)).toBe(1);
    expect(proximity(25, 50)).toBe(0.5);
    expect(proximity(80, 50)).toBe(0);
    expect(proximity(10, 0)).toBe(0);
  });
});

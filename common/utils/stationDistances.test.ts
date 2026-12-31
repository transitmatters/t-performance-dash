import { describe, expect, it } from 'vitest';
import { getStationDistance } from './stationDistances';

describe('getStationDistance', () => {
  it('gives each direction its own length', () => {
    // Brigham Circle and Fenwood Road's stops sit across an intersection from each other.
    expect(getStationDistance('Green', 'place-brmnl', 'place-fenwd')).toBeCloseTo(0.0751);
    expect(getStationDistance('Green', 'place-fenwd', 'place-brmnl')).toBeCloseTo(0.1536);
  });

  it('measures on the line asked for, where two lines share stations', () => {
    expect(getStationDistance('Orange', 'place-haecl', 'place-north')).toBeCloseTo(0.2361);
    expect(getStationDistance('Green', 'place-haecl', 'place-north')).toBeCloseTo(0.2346);
  });

  it('covers trips across several stations, out along a branch', () => {
    expect(getStationDistance('Red', 'place-alfcl', 'place-brntn')).toBeCloseTo(17.61, 1);
  });

  it('has no distance between stations on different branches, or off the line', () => {
    expect(getStationDistance('Red', 'place-shmnl', 'place-nqncy')).toBeUndefined();
    expect(getStationDistance('Orange', 'place-alfcl', 'place-davis')).toBeUndefined();
  });
});

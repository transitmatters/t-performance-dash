import { describe, expect, it } from 'vitest';
import { sumTrips } from './busTripCounts';

describe('sumTrips', () => {
  it('adds up each count, reading a missing one as none', () => {
    expect(
      sumTrips([
        { scheduled_trips: 100, unobserved_trips: 3 },
        { scheduled_trips: 50, unobserved_trips: 2 },
        {},
      ])
    ).toEqual({ scheduled: 150, dropped: 5 });
  });
});

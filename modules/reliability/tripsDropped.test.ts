import { describe, expect, it } from 'vitest';
import type { ReliabilityEntry } from '../../common/types/dataPoints';
import {
  busTripPeriods,
  commuterRailTripPeriods,
  droppedPercent,
  totalTrips,
} from './tripsDropped';

describe('busTripPeriods', () => {
  it('reads a period without trip counts as nothing scheduled', () => {
    expect(
      busTripPeriods([
        { date: '2025-12-15' },
        {
          date: '2025-12-22',
          scheduled_trips: 200,
          unobserved_trips: 4,
          unobserved_waived_trips: 1,
        },
      ])
    ).toEqual([
      { date: '2025-12-15', scheduled: 0, dropped: 0, waived: 0 },
      { date: '2025-12-22', scheduled: 200, dropped: 4, waived: 1 },
    ]);
  });
});

describe('commuterRailTripPeriods', () => {
  it('counts cancelled trains out of every train scheduled', () => {
    const entries: ReliabilityEntry[] = [
      { date: '2026-10-05', days: 7, otpNumerator: 900, otpDenominator: 1000, cancelled: 5 },
    ];
    expect(commuterRailTripPeriods(entries)).toEqual([
      { date: '2026-10-05', scheduled: 1000, dropped: 5 },
    ]);
  });
});

describe('droppedPercent', () => {
  it('is undefined when nothing was scheduled, so the chart shows a gap', () => {
    expect(droppedPercent({ scheduled: 0, dropped: 0 })).toBeUndefined();
    expect(droppedPercent({ scheduled: 200, dropped: 5 })).toBe(2.5);
  });
});

describe('totalTrips', () => {
  it('pools trips rather than averaging the periods', () => {
    const totals = totalTrips([
      { date: '2026-10-05', scheduled: 100, dropped: 10, waived: 2 },
      { date: '2026-10-12', scheduled: 900, dropped: 0, waived: 0 },
      { date: '2026-10-19', scheduled: 0, dropped: 0 },
    ]);
    // Averaging the two weeks would give 5%
    expect(totals).toEqual({ scheduled: 1000, dropped: 10, waived: 2, share: 1 });
  });

  it('has no share when nothing was counted', () => {
    expect(totalTrips([]).share).toBeUndefined();
  });
});

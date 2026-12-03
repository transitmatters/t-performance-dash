import { describe, expect, it } from 'vitest';
import { getBusServicePeriods, getBusServiceStats } from './busService';

const counts = (...rows: [string, number][]) => ({
  counts: rows.map(([date, count]) => ({ date, count })),
});

const trips = (date: string, scheduled: number, dropped: number, waived = 0) => ({
  date,
  scheduled_trips: scheduled,
  unobserved_trips: dropped,
  unobserved_waived_trips: waived,
});

describe('getBusServicePeriods', () => {
  it('takes trips run from the schedule less the dropped trips, day by day', () => {
    const periods = getBusServicePeriods(
      counts(['2026-11-03', 215], ['2026-11-04', 215]),
      [trips('2026-11-03', 215, 7), trips('2026-11-04', 215, 0)],
      'daily'
    );

    expect(periods.map(({ date, scheduled, run }) => ({ date, scheduled, run }))).toEqual([
      { date: '2026-11-03', scheduled: 215, run: 208 },
      { date: '2026-11-04', scheduled: 215, run: 215 },
    ]);
  });

  it("applies a week's pooled share of dropped trips to its median day", () => {
    // Route 1, week of 2026-11-02: a 215-trip median weekday, 28 of 1,503 trips dropped.
    const [week] = getBusServicePeriods(
      counts(['2026-11-02', 215]),
      [trips('2026-11-02', 1503, 28, 3)],
      'weekly'
    );

    expect(week.run).toBeCloseTo(215 * (1 - 28 / 1503));
    expect(week.trips).toEqual({ scheduled: 1503, dropped: 28, waived: 3 });
  });

  it('matches scheduled months (dated last day) to trip counts (dated first day)', () => {
    const periods = getBusServicePeriods(
      counts(['2026-01-31', 215], ['2026-02-28', 215]),
      [trips('2026-01-01', 6560, 0), trips('2026-02-01', 5935, 59)],
      'monthly'
    );

    expect(periods.map(({ date, run }) => ({ date, run }))).toEqual([
      { date: '2026-01-01', run: 215 },
      { date: '2026-02-01', run: 215 * (1 - 59 / 5935) },
    ]);
  });

  it('leaves trips run blank before the trip counts start, keeping the schedule', () => {
    const periods = getBusServicePeriods(
      counts(['2025-12-22', 210], ['2025-12-29', 205]),
      [
        // A row from before the counts start carries no scheduled_trips.
        { date: '2025-12-22' },
        trips('2025-12-29', 1200, 12),
      ],
      'weekly'
    );

    expect(periods[0].scheduled).toBe(210);
    expect(periods[0].run).toBeNaN();
    expect(periods[0].trips).toBeNull();
    expect(periods[1].run).toBeCloseTo(205 * 0.99);
  });
});

describe('getBusServiceStats', () => {
  const periods = getBusServicePeriods(
    counts(['2026-11-01', 200], ['2026-11-02', 210], ['2026-11-03', 220], ['2026-11-04', 230]),
    [
      trips('2026-11-01', 200, 0),
      trips('2026-11-02', 210, 10),
      trips('2026-11-03', 220, 20),
      trips('2026-11-04', 230, 0),
    ],
    'daily'
  );

  it('averages scheduled trips and compares the two halves of the range', () => {
    const stats = getBusServiceStats(periods);

    expect(stats.avgScheduled).toBe(215);
    expect(stats.scheduledBefore).toBe(205);
    expect(stats.scheduledAfter).toBe(225);
    expect(stats.peakScheduled).toBe(230);
  });

  it('pools service delivered over the trips, not the days', () => {
    const stats = getBusServiceStats(periods);

    expect(stats.delivered).toBeCloseTo(1 - 30 / 860);
    expect(stats.deliveredBefore).toBeCloseTo(1 - 10 / 410);
    expect(stats.deliveredAfter).toBeCloseTo(1 - 20 / 450);
    expect(stats.totals).toEqual({ scheduled: 860, dropped: 30, waived: 0 });
  });

  it('has no service delivered when no period has trip counts', () => {
    const stats = getBusServiceStats(
      getBusServicePeriods(counts(['2025-06-02', 215]), [], 'daily')
    );

    expect(stats.avgScheduled).toBe(215);
    expect(stats.delivered).toBeNaN();
    expect(stats.deliveredBefore).toBeNaN();
  });
});

import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { SlowZoneAllSlowResponse, SlowZoneResponse } from '../../common/types/dataPoints';
import {
  type SlowZoneStats,
  countActiveZonesByLine,
  getBusiestLine,
  getLastEndedZone,
  getMapDay,
  getSlowZoneStats,
  slowTimeBadge,
  zonesBadge,
} from './utils';

dayjs.extend(utc);

const zone = (fr_id: string, to_id: string, start: string, end: string, delay: number) =>
  ({
    color: 'Red',
    fr_id,
    to_id,
    start: `${start}T00:00:00`,
    end: `${end}T00:00:00`,
    delay,
    mean_metric: 0,
    duration: 0,
    baseline: 0,
    latest_delay: delay,
    previous_delay: delay,
  }) satisfies SlowZoneResponse;

// Southbound JFK/UMass (Braintree) to North Quincy, still slow on the last day of data.
const jfkToNorthQuincy = zone('70095', '70097', '2026-11-01', '2026-11-18', 27);
// Southbound Alewife to Davis, cleared the day before.
const alewifeToDavis = zone('70061', '70063', '2026-11-01', '2026-11-17', 90);

// What the site had at 00:10 ET on Nov 20: the run on the morning of Nov 19, covering service
// through Nov 18. The next run, at about 5 AM ET, adds Nov 19.
const allSlow: SlowZoneAllSlowResponse = {
  updated_on: '2026-11-19T10:06:00+00:00',
  data: [jfkToNorthQuincy, alewifeToDavis],
};
const delayTotals = [
  { date: '2026-11-17', Red: 117, Orange: 0, Blue: 0, Green: 0, Mattapan: 0 },
  { date: '2026-11-18', Red: 27, Orange: 0, Blue: 0, Green: 0, Mattapan: 0 },
];

// getSlowZoneStats reads neither the clock nor local time. The time zones and the clock, at the
// moment of the bug, guard against logic like that coming back; constants computed at import, like
// those in dates.ts, are out of their reach.
describe.each(['America/New_York', 'Europe/Paris'])('getSlowZoneStats, viewed in %s', (tz) => {
  beforeAll(() => {
    vi.stubEnv('TZ', tz);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-11-20T05:10:00Z');
  });
  afterAll(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const statsFor = (startDate: string, endDate: string) =>
    getSlowZoneStats(delayTotals, allSlow, dayjs.utc(startDate), dayjs.utc(endDate), 'Red');

  it('counts zones still slow on the last day of data, before the morning run', () => {
    expect(statsFor('2026-11-14', '2026-11-20')).toMatchObject({
      currentSlowTime: 27,
      activeZones: 1,
      worstSegment: { title: 'JFK–N. Quincy', delay: 27 },
    });
  });

  it("counts zones on the data's last day for a range that starts after it", () => {
    const expected = { activeZones: 1, worstSegment: { title: 'JFK–N. Quincy', delay: 27 } };
    expect(statsFor('2026-11-19', '2026-11-20')).toMatchObject(expected);
    expect(statsFor('2026-11-20', '2026-11-20')).toMatchObject(expected);
  });

  it('counts zones active on a past end date', () => {
    expect(statsFor('2026-11-10', '2026-11-17')).toMatchObject({
      activeZones: 2,
      worstSegment: { title: 'Alewife–Davis', delay: 90 },
    });
  });
});

const stats = (overrides: Partial<SlowZoneStats>): SlowZoneStats => ({
  currentSlowTime: 0,
  slowTimeDelta: 0,
  activeZones: 0,
  zonesDelta: 0,
  worstSegment: null,
  ...overrides,
});

describe('slowTimeBadge', () => {
  it('compares the first and last day of the range', () => {
    expect(slowTimeBadge(stats({ currentSlowTime: 300, slowTimeDelta: 120 }))).toEqual({
      label: '+2m 00s · worse',
      sentiment: 'bad',
      detail: '3m 00s → 5m 00s, start vs end of the selected dates',
    });
  });

  it('reads less slow time as better', () => {
    expect(slowTimeBadge(stats({ currentSlowTime: 30, slowTimeDelta: -90 }))).toMatchObject({
      label: '−1m 30s · better',
      sentiment: 'good',
    });
  });

  it('reads a change of a minute or less as flat', () => {
    expect(slowTimeBadge(stats({ currentSlowTime: 100, slowTimeDelta: 45 }))?.sentiment).toBe(
      'flat'
    );
  });
});

describe('zonesBadge', () => {
  it('compares the zone count at the start and end of the range', () => {
    expect(zonesBadge(stats({ activeZones: 3, zonesDelta: 2 }))).toEqual({
      label: '+2 · worse',
      sentiment: 'bad',
      detail: '1 → 3, start vs end of the selected dates',
    });
  });

  it('reads no change as flat', () => {
    expect(zonesBadge(stats({ activeZones: 3, zonesDelta: 0 }))).toMatchObject({
      label: '0 · flat',
      sentiment: 'flat',
    });
  });
});

describe('getMapDay', () => {
  it('is the end date while the data reaches it', () => {
    expect(getMapDay('2026-11-17', allSlow.updated_on)).toBe('2026-11-17');
    expect(getMapDay('2026-11-18', allSlow.updated_on)).toBe('2026-11-18');
  });

  it("is the data's last day for an end date past it", () => {
    expect(getMapDay('2026-11-20', allSlow.updated_on)).toBe('2026-11-18');
  });
});

describe('countActiveZonesByLine', () => {
  const orangeZone = { ...jfkToNorthQuincy, color: 'Orange' as const };

  it("counts each line's zones on the day, first and last days included", () => {
    expect(countActiveZonesByLine([...allSlow.data, orangeZone], '2026-11-17')).toEqual({
      Red: 2,
      Orange: 1,
      Blue: 0,
      Green: 0,
      Mattapan: 0,
    });
    expect(countActiveZonesByLine(allSlow.data, '2026-11-18').Red).toBe(1);
    expect(countActiveZonesByLine(allSlow.data, '2026-11-01').Red).toBe(2);
  });

  it('leaves out zones that ended before the day or start after it', () => {
    expect(countActiveZonesByLine(allSlow.data, '2026-11-19').Red).toBe(0);
    expect(countActiveZonesByLine(allSlow.data, '2026-10-31').Red).toBe(0);
  });
});

describe('getBusiestLine', () => {
  const none = { Red: 0, Orange: 0, Blue: 0, Green: 0, Mattapan: 0 };

  it('is the line with the most zones', () => {
    expect(getBusiestLine({ ...none, Green: 3, Mattapan: 1 })).toBe('Green');
  });

  it('breaks ties by the picker order, and is Red when no line has any', () => {
    expect(getBusiestLine({ ...none, Blue: 2, Green: 2 })).toBe('Blue');
    expect(getBusiestLine(none)).toBe('Red');
  });
});

describe('getLastEndedZone', () => {
  it("is the line's latest zone to end before the day", () => {
    expect(getLastEndedZone(allSlow.data, 'Red', '2026-11-20')).toBe(jfkToNorthQuincy);
    expect(getLastEndedZone(allSlow.data, 'Red', '2026-11-18')).toBe(alewifeToDavis);
  });

  it("skips zones still slow on the day, and other lines' zones", () => {
    expect(getLastEndedZone(allSlow.data, 'Red', '2026-11-17')).toBeUndefined();
    expect(getLastEndedZone(allSlow.data, 'Orange', '2026-11-20')).toBeUndefined();
  });
});

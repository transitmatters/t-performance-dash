import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LineData, LineKind, SummaryData } from '../types';
import { LineGrid } from './LineGrid';
import { sortFunctions } from './sorting';

vi.mock('../LineCard', () => ({
  LineCard: ({ lineData }: { lineData: LineData }) => <article>{lineData.id}</article>,
}));

const line = (id: string, lineKind: LineKind, routeIds: string[]): LineData => {
  const day = { cancelled: false, tripsPerHour: null, totalTrips: 0 };
  const regime = { weekday: day, saturday: day, sunday: day };
  return {
    id,
    lineKind,
    routeIds,
    shortName: id,
    longName: id,
    startDate: '2020-01-01',
    serviceRegimes: { current: regime, oneYearAgo: regime, baseline: regime },
  };
};

const ferry = line('ferry', 'boat', ['Boat-F1']);
const bus7 = line('bus-7', 'bus', ['7']);
const bus4 = line('bus-4', 'bus', ['4']);
const fitchburg = line('fitchburg', 'regional-rail', ['CR-Fitchburg']);
const bus39 = line('bus-39', 'bus', ['39']);
const bus1 = line('bus-1', 'bus', ['1']);
const silver = line('silver', 'silver', ['741']);
const red = line('red', 'red', ['Red']);
const lines = [ferry, bus7, bus4, fitchburg, bus39, bus1, silver, red];

const summaryData: SummaryData = {
  totalRidershipPercentage: 0,
  totalServicePercentage: 0,
  totalPassengers: 0,
  totalTrips: 0,
  totalRoutesCancelled: 0,
  totalReducedService: 0,
  totalIncreasedService: 0,
  startDate: '2020-01-01',
  endDate: '2026-11-08',
};

const render = (data: LineData[], filter?: (line: LineData) => boolean) =>
  renderToStaticMarkup(
    <LineGrid
      lineData={Object.fromEntries(data.map((item) => [item.id, item]))}
      summaryData={summaryData}
      filter={filter}
    />
  );
const cards = (html: string) =>
  [...html.matchAll(/<article>([^<]+)<\/article>/g)].map((match) => match[1]);

describe('LineGrid', () => {
  it('orders subway, Silver Line, frequent buses, Commuter Rail, other buses, then ferries', () => {
    expect(cards(render(lines))).toEqual([
      'red',
      'silver',
      'bus-1',
      'bus-39',
      'fitchburg',
      'bus-4',
      'bus-7',
      'ferry',
    ]);
  });

  it('counts the lines under each mode, with the Silver Line as rapid transit', () => {
    const counts = [...render(lines).matchAll(/tabular-nums">(\d+)</g)].map((match) => match[1]);
    // All, rapid transit, bus, Commuter Rail, ferry
    expect(counts).toEqual(['8', '2', '4', '1', '1']);
  });

  it('shows the first 12 lines until the reader scrolls', () => {
    const buses = Array.from({ length: 15 }, (_, i) => line(`b${i}`, 'bus', [`${200 + i}`]));
    expect(cards(render(buses))).toHaveLength(12);
  });

  it('applies the filter, and says so when nothing matches', () => {
    expect(cards(render(lines, (item) => item.lineKind === 'boat'))).toEqual(['ferry']);
    expect(render(lines, () => false)).toContain('No routes or lines match.');
  });
});

describe('kind sort', () => {
  it('places a line with several routes by its lowest route number', () => {
    expect(sortFunctions.kind(line('combined', 'bus', ['62', '7']))).toBe(sortFunctions.kind(bus7));
  });
});

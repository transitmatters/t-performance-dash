import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { QueryParams } from '../../common/types/router';
import {
  getBusSpeedMapEmbedSnippet,
  getBusSpeedMapPageUrl,
  getRankingsEmbedSnippet,
  parseRankingsEmbedRows,
} from './embed';

const srcOf = (snippet: string) => snippet.match(/src="([^"]+)"/)?.[1];
const heightOf = (snippet: string) => Number(snippet.match(/height="(\d+)"/)?.[1]);

const speedMap: QueryParams = {
  busRoute: '28',
  date: '2026-12-09',
  period: 'monthly',
  dayType: 'business_day',
  band: 'pm_peak',
  direction: 'outbound',
  speed: 'running',
  colorBy: 'delay',
  ttDays: 'weekday',
};

const rankings = {
  date: '2026-12-09',
  period: 'monthly',
  rank: 'speed',
  viewMode: 'route',
  dayType: 'business_day',
  band: 'am_peak',
  frequent: false,
} as const;

describe('bus speed map and Rankings embeds', () => {
  beforeAll(() => {
    vi.stubGlobal('window', { location: { origin: 'https://dashboard.transitmatters.org' } });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("keeps the map's filters, and only the ones the delay card uses", () => {
    expect(srcOf(getBusSpeedMapEmbedSnippet('map', speedMap))).toBe(
      'https://dashboard.transitmatters.org/embed/bus/speedmap/map/?busRoute=28&date=2026-12-09&period=monthly&dayType=business_day&band=pm_peak&direction=outbound&speed=running&colorBy=delay'
    );
    expect(srcOf(getBusSpeedMapEmbedSnippet('delay', speedMap))).toBe(
      'https://dashboard.transitmatters.org/embed/bus/speedmap/delay/?busRoute=28&date=2026-12-09&period=monthly&dayType=business_day&direction=outbound'
    );
  });

  it('titles the map after the route and what it colors by', () => {
    expect(getBusSpeedMapEmbedSnippet('map', speedMap)).toContain(
      'title="Route 28 delay between stops — TransitMatters"'
    );
    expect(getBusSpeedMapEmbedSnippet('map', { ...speedMap, colorBy: 'speed' })).toContain(
      'title="Route 28 bus speeds'
    );
    expect(getBusSpeedMapEmbedSnippet('delay', speedMap)).toContain(
      'title="Route 28 delay vs light-traffic time'
    );
  });

  it("names a retired route without the '-legacy' it's filed under", () => {
    expect(getBusSpeedMapEmbedSnippet('map', { ...speedMap, busRoute: '60/65-legacy' })).toContain(
      'title="Route 60/65 delay between stops'
    );
  });

  it('links back to the speed map', () => {
    expect(getBusSpeedMapPageUrl('delay', speedMap)).toBe(
      'https://dashboard.transitmatters.org/bus/speedmap/?busRoute=28&date=2026-12-09&period=monthly&dayType=business_day&direction=outbound'
    );
  });

  it('writes out the top 10, and leaves segment filters off a route list', () => {
    const snippet = getRankingsEmbedSnippet(rankings, 'MBTA bus rankings: Slowest routes');
    expect(srcOf(snippet)).toBe(
      'https://dashboard.transitmatters.org/embed/bus/leaderboard/?date=2026-12-09&period=monthly&rank=speed&top=10'
    );
    const segments = getRankingsEmbedSnippet(
      { ...rankings, viewMode: 'segment', frequent: true },
      'MBTA bus rankings: Slowest segments'
    );
    expect(srcOf(segments)).toBe(
      'https://dashboard.transitmatters.org/embed/bus/leaderboard/?date=2026-12-09&period=monthly&rank=speed&rankView=segment&dayType=business_day&band=am_peak&frequent=1&top=10'
    );
    expect(heightOf(segments)).toBeGreaterThan(heightOf(snippet));
  });

  it("keeps a segment list's route, but not on a route list", () => {
    const segRoute = 'SL4/SL5';
    expect(
      srcOf(getRankingsEmbedSnippet({ ...rankings, viewMode: 'segment', segRoute }, 'Slowest'))
    ).toContain('&segRoute=SL4%2FSL5&');
    expect(srcOf(getRankingsEmbedSnippet({ ...rankings, segRoute }, 'Slowest'))).not.toContain(
      'segRoute'
    );
  });

  it('reads top as a whole number of rows, or 10', () => {
    expect(parseRankingsEmbedRows(undefined)).toBe(10);
    expect(parseRankingsEmbedRows('25')).toBe(25);
    expect(parseRankingsEmbedRows('0')).toBe(10);
    expect(parseRankingsEmbedRows('2.5')).toBe(10);
    expect(parseRankingsEmbedRows('ten')).toBe(10);
    expect(parseRankingsEmbedRows('5000')).toBe(200);
  });
});

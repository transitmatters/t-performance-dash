import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Route } from '../../common/types/router';
import { getReliabilityEmbedSnippet, getReliabilityPageUrl } from './embed';

const red: Route = {
  line: 'line-red',
  linePath: 'red',
  lineShort: 'Red',
  page: 'reliability',
  tab: 'Subway',
  colorKey: 'line-red',
  color: '',
  query: { startDate: '2025-01-01', endDate: '2025-12-31', relDir: '1', ttDays: 'weekday' },
};

const bus: Route = {
  line: 'line-bus',
  linePath: 'bus',
  lineShort: 'Bus',
  page: 'reliability',
  tab: 'Bus',
  colorKey: 'line-bus',
  color: '',
  query: { startDate: '2026-01-01', endDate: '2026-06-30', busRoute: '1', relDir: '0' },
};

const srcOf = (snippet: string) => snippet.match(/src="([^"]+)"/)?.[1];

describe('reliability embed snippets', () => {
  beforeAll(() => {
    vi.stubGlobal('window', { location: { origin: 'https://dashboard.transitmatters.org' } });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the dates and direction, and nothing from other pages', () => {
    expect(srcOf(getReliabilityEmbedSnippet('on-time', red))).toBe(
      'https://dashboard.transitmatters.org/embed/red/reliability/on-time/?startDate=2025-01-01&endDate=2025-12-31&relDir=1'
    );
  });

  it('keeps the bus route, and drops the direction from charts that have none', () => {
    expect(srcOf(getReliabilityEmbedSnippet('dropped', bus))).toBe(
      'https://dashboard.transitmatters.org/embed/bus/reliability/dropped/?startDate=2026-01-01&endDate=2026-06-30&busRoute=1'
    );
  });

  it("titles the embed after the route and its mode's measure", () => {
    expect(getReliabilityEmbedSnippet('on-time', red)).toContain(
      'title="Red Line headways on time — TransitMatters"'
    );
    expect(getReliabilityEmbedSnippet('dropped', bus)).toContain('title="Route 1 dropped trips');
    const cr: Route = {
      ...bus,
      line: 'line-commuter-rail',
      linePath: 'commuter-rail',
      lineShort: 'Commuter Rail',
      tab: 'Commuter Rail',
      colorKey: 'line-commuter-rail',
      query: { crRoute: 'CR-Fitchburg' },
    };
    expect(getReliabilityEmbedSnippet('on-time', cr)).toContain(
      'title="Fitchburg Line trains on time'
    );
    expect(getReliabilityEmbedSnippet('dropped', cr)).toContain(
      'title="Fitchburg Line cancelled trains'
    );
  });

  it('links back to the Reliability page', () => {
    expect(getReliabilityPageUrl('excess-time', red)).toBe(
      'https://dashboard.transitmatters.org/red/reliability/?startDate=2025-01-01&endDate=2025-12-31&relDir=1'
    );
  });
});

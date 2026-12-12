import { describe, expect, it } from 'vitest';
import { overlaysParam, parseOverlaysParam } from './useChartOverlays';

describe('the overlays param', () => {
  it('lists the overlays that are on, or none', () => {
    expect(overlaysParam(['events', 'otherShutdowns'])).toBe('events,otherShutdowns');
    expect(overlaysParam([])).toBe('none');
  });

  it('turns on only the overlays the page offers, in menu order', () => {
    expect(
      parseOverlaysParam('weather,events,slowZones', ['events', 'otherShutdowns', 'weather'])
    ).toEqual(['events', 'weather']);
    expect(parseOverlaysParam('none', ['events', 'weather'])).toEqual([]);
  });

  it('leaves the saved settings in charge without the param', () => {
    expect(parseOverlaysParam(undefined, ['events'])).toBeUndefined();
  });
});

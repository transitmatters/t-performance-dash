import { describe, expect, it } from 'vitest';
import { LINE_COLORS } from '../constants/colors';
import { LINE_OBJECTS } from '../constants/lines';
import { getMetaTagEntries, getMetaTags, getOgCard, ogImageSlug } from './metaTags';
import { objectEntries } from './objects';

describe('getMetaTags', () => {
  it('names the line and page', () => {
    expect(getMetaTags('/red/speed/')).toEqual({
      title: 'Red Line | Speed | Data Dashboard',
      description: 'Red Line speed data on the TransitMatters Data Dashboard.',
      canonicalUrl: 'https://dashboard.transitmatters.org/red/speed/',
      image: 'https://dashboard.transitmatters.org/static/og/red/speed.png',
    });
  });

  it('describes a trip with its dates', () => {
    const tags = getMetaTags(
      '/red/trips/single/',
      { date: '2024-01-01' },
      'Davis to Porter',
      '?x=1'
    );
    expect(tags.title).toBe('Red Line | Davis to Porter | Data Dashboard');
    expect(tags.description).toBe(
      'Davis to Porter on 2024-01-01 on the Red Line, from the TransitMatters Data Dashboard.'
    );
    expect(tags.canonicalUrl).toBe('https://dashboard.transitmatters.org/red/trips/single/?x=1');
  });

  it('names system pages as the header does', () => {
    expect(getMetaTags('/system/slowzones/').title).toBe('System | Slow zones | Data Dashboard');
    expect(getMetaTags('/system/ridership/').title).toBe(
      'System | Service and ridership | Data Dashboard'
    );
  });

  it('takes page names from the page registry', () => {
    expect(getMetaTags('/red/').title).toBe('Red Line | Line overview | Data Dashboard');
    expect(getMetaTags('/red/').description).toBe(
      'Red Line performance data on the TransitMatters Data Dashboard.'
    );
    expect(getMetaTags('/bus/speedmap/').title).toBe('Buses | Bus speed map | Data Dashboard');
    expect(getMetaTags('/red/trips/multi/').title).toBe(
      'Red Line | Multi-day trips | Data Dashboard'
    );
    expect(getMetaTags('/opensource/').title).toBe('Attributions | Data Dashboard');
    expect(getMetaTags('/').title).toBe('TransitMatters Data Dashboard');
  });
});

describe('og cards', () => {
  it('slugs paths into card file names', () => {
    expect(ogImageSlug('/')).toBe('index');
    expect(ogImageSlug('/red/')).toBe('red');
    expect(ogImageSlug('/red/trips/single/')).toBe('red/trips/single');
  });

  it('points prerendered pages at their card, with its size', () => {
    const entries = getMetaTagEntries(getMetaTags('/orange/slowzones/'));
    const content = (key: string) => entries.find(([, k]) => k === key)?.[2];
    expect(content('og:image')).toBe(
      'https://dashboard.transitmatters.org/static/og/orange/slowzones.png'
    );
    expect(content('twitter:image')).toBe(content('og:image'));
    expect(content('og:image:width')).toBe('1200');
    expect(content('og:image:height')).toBe('630');
  });

  it('uses the committed fallback card for 404s and paths without one', () => {
    for (const path of ['/404/', '/blue/leaderboard/']) {
      const entries = getMetaTagEntries(getMetaTags(path));
      expect(entries.find(([, k]) => k === 'og:image')?.[2]).toBe(
        'https://dashboard.transitmatters.org/og-card.png'
      );
    }
  });

  it('labels line, system and other pages', () => {
    expect(getOgCard('/red/slowzones/')).toEqual({
      slug: 'red/slowzones',
      path: '/red/slowzones/',
      lineKey: 'line-red',
      page: 'slowzones',
      heading: 'Red Line',
      subheading: 'Slow zones',
      color: '#da291c',
    });
    expect(getOgCard('/green/')).toMatchObject({ page: '', subheading: 'Line overview' });
    expect(getOgCard('/system/slowzones/')).toMatchObject({
      lineKey: null,
      page: 'system/slowzones',
      heading: 'System',
      subheading: 'Slow zones',
    });
    expect(getOgCard('/')).toMatchObject({
      heading: 'Data Dashboard',
      subheading: 'MBTA subway, bus and commuter rail performance',
    });
    expect(getOgCard('/opensource/')).toMatchObject({ heading: 'Attributions', subheading: null });
  });

  it("paints each line's card in that line's color", () => {
    for (const [key, line] of objectEntries(LINE_OBJECTS)) {
      expect(line.color, key).toBe(LINE_COLORS[key]);
    }
    expect(getOgCard('/the-ride/reliability/').color).toBe('#FFC72C');
  });
});

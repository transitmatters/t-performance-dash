import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LINE_TEXT_COLORS } from '../../common/constants/colors';
import type { Location } from '../../common/types/charts';
import { LocationTitle } from './LocationTitle';

const location: Location = { from: 'Alewife', to: 'Braintree', direction: 'southbound' };
const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

describe('LocationTitle', () => {
  it('names both stations for a trip between two stops', () => {
    const html = renderToStaticMarkup(<LocationTitle location={location} both line="line-red" />);
    expect(textOf(html)).toBe('Alewife to Braintree');
  });

  it('names one station and the direction for a single-stop chart', () => {
    const html = renderToStaticMarkup(
      <LocationTitle location={location} both={false} line="line-red" />
    );
    expect(textOf(html)).toBe('Alewife southbound');
  });

  it("uses the line's light and dark text colors", () => {
    const html = renderToStaticMarkup(<LocationTitle location={location} both line="line-blue" />);
    const { light, dark } = LINE_TEXT_COLORS['line-blue'];
    expect(html).toContain(`--station-light:${light}`);
    expect(html).toContain(`--station-dark:${dark}`);
  });

  it('falls back to TransitMatters red without a line', () => {
    const html = renderToStaticMarkup(<LocationTitle location={location} both />);
    expect(html).toContain('text-tm-red');
    expect(html).not.toContain('--station-light');
  });
});

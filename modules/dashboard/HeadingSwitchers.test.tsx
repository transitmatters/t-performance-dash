import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HeadingSwitchers } from './HeadingSwitchers';

const page = vi.hoisted(() => ({ controls: {}, heading: {} }));

vi.mock('../../common/hooks/usePageControls', () => ({ usePageControls: () => page.controls }));
vi.mock('../../common/hooks/usePageHeading', () => ({ usePageHeading: () => page.heading }));
vi.mock('../navigation/LineSwitcher', () => ({
  LineSwitcher: ({ compact }: { compact?: boolean | 'belowLg' }) => `[line compact=${compact}]`,
}));
vi.mock('../../common/components/controls/RouteSelector', () => ({
  RouteSelector: () => '[route picker]',
}));

const render = () => renderToStaticMarkup(<HeadingSwitchers compact="belowLg" />);

describe('HeadingSwitchers', () => {
  beforeEach(() => {
    page.controls = { line: 'line-red', showRouteSelector: false };
    page.heading = { lineName: 'Red Line', routeName: undefined, allCrLines: false };
  });

  it('shows a plain name on pages without a line', () => {
    page.controls = { line: undefined, showRouteSelector: false };
    page.heading = { lineName: 'System', allCrLines: false };
    expect(render()).toBe('<span>System</span>');
  });

  it('shows only a full-size line switcher on lines without routes', () => {
    expect(render()).toBe('[line compact=false]');
  });

  it('compacts the line switcher to make room for a route picker', () => {
    page.controls = { line: 'line-bus', showRouteSelector: true };
    page.heading = { lineName: 'Route 1', routeName: 'Route 1', allCrLines: false };
    expect(render()).toBe('[line compact=belowLg][route picker]');
  });

  it('names the route where it cannot be switched', () => {
    page.controls = { line: 'line-bus', showRouteSelector: false };
    page.heading = { lineName: 'Route 1', routeName: 'Route 1', allCrLines: false };
    const html = render();
    expect(html).toContain('title="Route 1"');
    expect(html).not.toContain('[route picker]');
  });

  it('replaces the route picker when every Commuter Rail line is charted together', () => {
    page.controls = { line: 'line-commuter-rail', showRouteSelector: true };
    page.heading = { lineName: 'Fitchburg', routeName: 'Fitchburg', allCrLines: true };
    const html = render();
    expect(html).toContain('[line compact=false]');
    expect(html).toContain('All lines');
    expect(html).not.toContain('[route picker]');
    expect(html).not.toContain('Fitchburg');
  });
});

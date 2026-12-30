import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AggregateDataPoint,
  AggregateDataResponse,
  DayFilter,
  SingleDayDataPoint,
} from '../../common/types/charts';
import type { Station } from '../../common/types/stations';
import { DwellsAggregateWrapper } from './DwellsAggregateWrapper';
import { DwellsSingleWrapper } from './DwellsSingleWrapper';

const charted = vi.hoisted((): { data: { service_date?: string }[] } => ({ data: [] }));

vi.mock('../../common/hooks/usePageParams', () => ({
  useDateRange: () => ({ startDate: '2026-11-02', endDate: '2026-11-08' }),
  useSingleDate: () => ({ date: '2026-11-03' }),
  useLinePage: () => ({ linePath: 'red' }),
}));
vi.mock('../../common/components/charts/AggregateLineChart', () => ({
  AggregateLineChart: ({ data }: { data: { service_date?: string }[] }) => {
    charted.data = data;
    return '[chart]';
  },
}));
vi.mock('../../common/components/charts/SingleDayLineChart', () => ({
  SingleDayLineChart: () => '[chart]',
}));
vi.mock('../../common/components/widgets/StatStrip', () => ({ StatStrip: () => '[stats]' }));
vi.mock('../../common/components/graphics/ChartPlaceHolder', () => ({
  ChartPlaceHolder: () => '[placeholder]',
}));
vi.mock('../../common/components/notices/NoDataNotice', () => ({
  NoDataNotice: ({ filtered = false }: { filtered?: boolean }) => `[no data filtered=${filtered}]`,
}));
vi.mock('../../common/components/notices/PartialDataNotice', () => ({
  PartialDataNotice: () => null,
}));

/** A real query result, without fetching: loading without `data`, failed with `failed`. */
const queryResult = <T,>(data?: T, failed = false) => {
  const client = new QueryClient();
  const queryKey = ['dwells'];
  if (data !== undefined) client.setQueryData(queryKey, data);
  if (failed) {
    client
      .getQueryCache()
      .build(client, { queryKey })
      .setState({ status: 'error', error: new Error('failed') });
  }
  return new QueryObserver<T>(client, { queryKey, enabled: false }).getCurrentResult();
};

const station = (stop_name: string, order: number, terminus = false): Station => ({
  stop_name,
  station: `place-${order}`,
  branches: null,
  order,
  stops: { '0': [`${order}0`], '1': [`${order}1`] },
  terminus,
});
const davis = station('Davis', 2);
const porter = station('Porter', 3);
const alewife = station('Alewife', 1, true);

describe('DwellsSingleWrapper', () => {
  const dwell: SingleDayDataPoint = {
    route_id: 'Red',
    direction: 0,
    arr_dt: '2026-11-03T08:00:00',
    dep_dt: '2026-11-03T08:00:45',
    dwell_time_sec: 45,
  };
  const render = (data?: SingleDayDataPoint[], { from = davis, failed = false } = {}) =>
    renderToStaticMarkup(
      <DwellsSingleWrapper
        query={queryResult(data, failed)}
        fromStation={from}
        toStation={porter}
      />
    );

  it('charts the dwells with their stats', () => {
    const html = render([dwell]);
    expect(html).toContain('[chart]');
    expect(html).toContain('[stats]');
  });

  it('explains missing dwells at a terminus, even when there is data', () => {
    const html = render([dwell], { from: alewife });
    expect(html).toContain('shown at the end of the line');
    expect(html).not.toContain('[chart]');
  });

  it('tells loading and failed queries apart from empty ones', () => {
    expect(render()).toBe('[placeholder]');
    expect(render([dwell], { failed: true })).toBe('[placeholder]');
    expect(render([])).toBe('[no data filtered=false]');
  });
});

describe('DwellsAggregateWrapper', () => {
  const day = (
    service_date: string,
    overrides: Partial<AggregateDataPoint> = {}
  ): AggregateDataPoint => ({
    service_date,
    peak: 'all',
    weekend: false,
    holiday: false,
    '25%': 30,
    '50%': 40,
    '75%': 50,
    count: 100,
    max: 90,
    mean: 42,
    min: 20,
    std: 5,
    ...overrides,
  });
  const tuesday = day('2026-11-03');
  const holiday = day('2026-11-11', { holiday: true });
  const saturday = day('2026-11-07', { weekend: true });
  const peakOnly = day('2026-11-03', { peak: 'am_peak' });

  const render = (
    by_date: AggregateDataPoint[] | undefined,
    {
      dayFilter = 'all',
      from = davis,
      pending = 0,
    }: { dayFilter?: DayFilter; from?: Station; pending?: number } = {}
  ) => {
    const range = { startDate: '2026-11-02', endDate: '2026-11-08' };
    const query = {
      ...queryResult<AggregateDataResponse>(by_date && { by_date, by_time: [] }),
      chunks: {
        total: 2,
        loaded: 2 - pending,
        failed: 0,
        pending,
        pendingRanges: [],
        byTimeRange: range,
        byTimeStatus: 'success' as const,
      },
    };
    return renderToStaticMarkup(
      <DwellsAggregateWrapper
        query={query}
        fromStation={from}
        toStation={porter}
        dayFilter={dayFilter}
      />
    );
  };
  const chartedDates = () => charted.data.map((point) => point.service_date);

  beforeEach(() => {
    charted.data = [];
  });

  it('charts whole days only, leaving out the peak-period rows', () => {
    expect(render([tuesday, peakOnly, saturday])).toContain('[chart]');
    expect(chartedDates()).toEqual(['2026-11-03', '2026-11-07']);
  });

  it('counts holidays with weekends', () => {
    render([tuesday, saturday, holiday], { dayFilter: 'weekday' });
    expect(chartedDates()).toEqual(['2026-11-03']);
    render([tuesday, saturday, holiday], { dayFilter: 'weekend' });
    expect(chartedDates()).toEqual(['2026-11-07', '2026-11-11']);
  });

  it('says whether the day filter is what emptied the chart', () => {
    expect(render([tuesday], { dayFilter: 'weekend' })).toBe('[no data filtered=true]');
    expect(render([])).toBe('[no data filtered=false]');
  });

  it('holds the stats back until every chunk has loaded', () => {
    expect(render([tuesday], { pending: 1 })).not.toContain('[stats]');
    expect(render([tuesday])).toContain('[stats]');
  });

  it('explains missing dwells at a terminus and waits for data elsewhere', () => {
    expect(render([tuesday], { from: alewife })).toContain('shown at the end of the line');
    expect(render(undefined)).toBe('[placeholder]');
  });
});

import dayjs from 'dayjs';
import { useMemo } from 'react';

import { Link } from '../../common/components/general/Link';
import {
  useSlowzoneAllData,
  useSlowzoneDelayTotalData,
  useSlowzoneZoneDelays,
  useSpeedRestrictionData,
} from '../../common/api/hooks/slowzones';
import { useDateRange } from '../../common/hooks/usePageParams';
import { Widget } from '../../common/components/widgets';
import { filterAllSlow, formatSegments } from '../../common/utils/slowZoneUtils';
import { useBreakpoint } from '../../common/hooks/useBreakpoint';
import { useChartToggle } from '../../common/hooks/useChartToggle';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { formatDateTodayCheck } from '../../common/state/utils/dateStoreUtils';
import { usePageRoute, useSetQueryParam } from '../../common/utils/router';
import { TotalSlowTime } from './charts/TotalSlowTime';
import { LineSegments } from './charts/LineSegments';
import {
  DIRECTION_OPTIONS,
  DirectionObject,
  SLOW_ZONES_LINE_KEYS,
  SLOW_ZONES_LINE_OPTIONS,
} from './constants/constants';
import { SlowZonesMap } from './map';
import { SlowZonesLinePicker } from './SlowZonesLinePicker';
import { countActiveZonesByLine, getBusiestLine, getMapDay } from './utils';

interface SystemSlowZonesDetailsProps {
  showTitle?: boolean;
}

export function SystemSlowZonesDetails({ showTitle = false }: SystemSlowZonesDetailsProps) {
  const delayTotals = useSlowzoneDelayTotalData();
  const allData = useSlowzoneAllData();
  const { value: direction, control: directionControl } = useChartToggle(
    'northbound',
    DIRECTION_OPTIONS
  );

  const isDesktop = useBreakpoint('lg');
  const { startDate, endDate } = useDateRange();

  const counts = useMemo(
    () =>
      allData.data
        ? countActiveZonesByLine(allData.data.data, getMapDay(endDate, allData.data.updated_on))
        : undefined,
    [allData.data, endDate]
  );
  // A picked line is always in the URL, so a link opens on the line it showed. Unpicked, the map
  // opens on the line with the most slow zones, once they've loaded, rather than on an empty line.
  const { query } = usePageRoute();
  const setQueryParam = useSetQueryParam();
  const pickedLine = SLOW_ZONES_LINE_OPTIONS.find(([key]) => key === query.mapLine)?.[0];
  const lineShort = pickedLine ?? (counts && getBusiestLine(counts));
  const setLineShort = (next: string) => setQueryParam('mapLine', next);
  const line = lineShort && SLOW_ZONES_LINE_KEYS[lineShort];

  const speedRestrictions = useSpeedRestrictionData({ lineId: line, date: endDate });
  const zoneDelays = useSlowzoneZoneDelays(lineShort);

  const startDateUTC = dayjs.utc(startDate).startOf('day');
  const endDateUTC = dayjs.utc(endDate).startOf('day');

  const graphData = useMemo(() => {
    if (allData.data) {
      const fitleredData = filterAllSlow(allData.data.data, startDateUTC, endDateUTC);
      return formatSegments(fitleredData, startDateUTC, direction);
    } else return [];
  }, [allData.data, endDateUTC, startDateUTC, direction]);

  return (
    <>
      <ChartPageDiv>
        {/* The map first, so the two charts over time sit together */}
        <Widget
          title="Line map"
          // The segment tooltip opens above the map and would be cut off by the card
          className="overflow-visible"
          subtitle={`${lineShort ? `${lineShort} Line, as` : 'As'} of ${formatDateTodayCheck(endDate).replace('Today', 'today')}`}
          action={<SlowZonesLinePicker value={lineShort} onChange={setLineShort} counts={counts} />}
          ready={[allData, speedRestrictions]}
        >
          {lineShort && (
            <SlowZonesMap
              key={lineShort}
              slowZones={allData.data!}
              zoneDelays={zoneDelays.data}
              speedRestrictions={speedRestrictions.data}
              lineName={lineShort}
              direction={isDesktop ? 'horizontal' : 'vertical'}
            />
          )}
        </Widget>
        <Widget
          title="Total slow time"
          subtitle={
            <Link href="https://transitmatters.org/blog/slowzonesupdate" target="_blank">
              Time over baseline across the line
            </Link>
          }
          ready={[delayTotals]}
        >
          {delayTotals.data && (
            <TotalSlowTime
              data={delayTotals.data.data}
              startDateUTC={startDateUTC}
              endDateUTC={endDateUTC}
              showTitle={showTitle}
              embedLine="system"
            />
          )}
        </Widget>
        <Widget
          title="Slow zone timeline"
          subtitle={`${DirectionObject[direction]} time over baseline, by segment`}
          action={directionControl}
          ready={[allData]}
        >
          <LineSegments
            data={graphData}
            startDateUTC={startDateUTC}
            endDateUTC={endDateUTC}
            direction={direction}
          />
        </Widget>
      </ChartPageDiv>
    </>
  );
}

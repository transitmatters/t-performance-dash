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
import { useChartToggle, useOption } from '../../common/hooks/useChartToggle';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { formatDateTodayCheck } from '../../common/state/utils/dateStoreUtils';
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

  // In the URL, so a link to the map opens on the line it showed
  const { value: lineShort, setValue: setLineShort } = useOption(
    'Red',
    SLOW_ZONES_LINE_OPTIONS,
    'mapLine'
  );
  const line = SLOW_ZONES_LINE_KEYS[lineShort];
  const isDesktop = useBreakpoint('lg');

  const { startDate, endDate } = useDateRange();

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
        {/* Current slow zones first, so the two charts over time sit together */}
        <Widget
          title="Current slow zones"
          // The segment tooltip opens above the map and would be cut off by the card
          className="overflow-visible"
          subtitle={`${lineShort} Line, as of ${formatDateTodayCheck(endDate).replace('Today', 'today')}`}
          details={<SlowZonesLinePicker value={lineShort} onChange={setLineShort} />}
          ready={[allData, speedRestrictions]}
        >
          <SlowZonesMap
            key={lineShort}
            slowZones={allData.data!}
            zoneDelays={zoneDelays.data}
            speedRestrictions={speedRestrictions.data}
            lineName={lineShort}
            direction={isDesktop ? 'horizontal' : 'vertical'}
          />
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

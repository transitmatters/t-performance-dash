import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useSpeedMapDays, useSpeedMapGeometry } from '../../common/api/hooks/speedMap';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { Badge } from '../../common/components/ui/badge';
import { WidgetDiv } from '../../common/components/widgets/WidgetDiv';
import { WidgetTitle } from '../../common/components/widgets/WidgetTitle';
import { YESTERDAY_STRING } from '../../common/constants/dates';
import { useLinePage, useSingleDate } from '../../common/hooks/usePageParams';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { DIRECTION_IDS } from '../busspeedmap/constants';
import { periodEnd } from '../busspeedmap/utils';
import { useDayType, useShownPeriod, useTimeBand } from '../busspeedmap/useBusSpeedParams';
import { SubwaySpeedDataNotes } from './SubwaySpeedDataNotes';
import { SubwaySpeedMapPanel } from './SubwaySpeedMapPanel';
import { useSubwayDirection } from './useSubwaySpeedParams';
import { isRapidTransitLineShort, periodDays, speedMapSummary, summarizeSegments } from './utils';

export function SubwaySpeedMapDetails() {
  const { lineShort, color } = useLinePage();
  if (!isRapidTransitLineShort(lineShort)) return null;
  return <SubwaySpeedMap line={lineShort} color={color} />;
}

const SubwaySpeedMap = ({ line, color }: { line: RapidTransitLineShort; color: string }) => {
  const { date } = useSingleDate();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const direction = useSubwayDirection(line);

  const days = useMemo(() => periodDays(date, period, YESTERDAY_STRING), [date, period]);
  const result = useSpeedMapDays(line, days);
  const geometry = useSpeedMapGeometry();
  const speeds = useMemo(
    () =>
      result.status === 'success'
        ? summarizeSegments(result.days, { line, period, dayType, timeBand })
        : undefined,
    [result, line, period, dayType, timeBand]
  );

  const summary = speedMapSummary({
    direction: direction.options.find(([key]) => key === direction.value)?.[1],
    date,
    period,
    dayType,
    timeBand,
  });
  const lastDay = days.at(-1);
  const inProgressThrough =
    period === 'weekly' && lastDay && lastDay < periodEnd(date, period) ? lastDay : undefined;

  return (
    <ChartPageDiv>
      <WidgetDiv>
        <WidgetTitle
          title={
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {summary}
              {inProgressThrough && (
                <Badge variant="warning">
                  In progress · through {dayjs(inProgressThrough).format('MMM D')}
                </Badge>
              )}
            </span>
          }
        />
        <div className="flex flex-col gap-3">
          <SubwaySpeedMapPanel
            line={line}
            stationColor={color}
            directionId={DIRECTION_IDS[direction.value]}
            failed={result.status === 'error' || geometry.isError}
            geometry={geometry.data}
            speeds={speeds}
          />
        </div>
      </WidgetDiv>
      <SubwaySpeedDataNotes />
    </ChartPageDiv>
  );
};

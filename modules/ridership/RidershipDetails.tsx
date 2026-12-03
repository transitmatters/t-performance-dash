import { useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { useDateRange, useLinePage } from '../../common/hooks/usePageParams';
import { useRidershipData, useStationRidershipData } from '../../common/api/hooks/ridership';
import {
  useRidershipBaseline,
  useRidershipBaselineWindow,
  useSeasonalRidershipMaximums,
} from '../../common/api/hooks/baselines';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { Widget } from '../../common/components/widgets';
import { StatCard, StatCardGrid } from '../../common/components/widgets/StatCard';
import { SPEED_RANGE_PARAM_MAP } from '../speed/constants/speeds';
import { PRETTY_DATE_FORMAT } from '../../common/constants/dates';
import { formatShare } from '../../common/utils/percent';
import { getRidershipLineId } from '../../common/utils/ridership';
import { getStationById } from '../../common/utils/stations';
import { useBreakpoint } from '../../common/hooks/useBreakpoint';
import { Button } from '../../common/components/inputs/Button';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { RidershipGraphWrapper } from './RidershipGraphWrapper';
import {
  baselineWindowSpan,
  getRidershipStats,
  ridershipDelta,
  seasonalPeakWhen,
} from './utils/utils';
import { StationRidershipMap } from './map';
import { BusStopRidership } from './BusStopRidership';
import { getStationAverages, getStationSeries, isStationRidershipLine } from './map/utils';

export function RidershipDetails() {
  const { line, lineShort, busRoute, crRoute, ferryRoute } = useLinePage();
  const { startDate, endDate } = useDateRange();
  const config = SPEED_RANGE_PARAM_MAP.week;
  const lineId = getRidershipLineId(line, busRoute, crRoute, ferryRoute);
  const enabled = Boolean(lineId);

  const ridership = useRidershipData(
    {
      line_id: lineId,
      start_date: startDate,
      end_date: endDate,
    },
    enabled
  );

  const hasStationMap = isStationRidershipLine(lineShort);
  const stationRidership = useStationRidershipData(
    {
      line_id: lineId,
      start_date: startDate,
      end_date: endDate,
    },
    enabled && hasStationMap
  );
  const stationAverages = useMemo(
    () => getStationAverages(stationRidership.data ?? []),
    [stationRidership.data]
  );
  const isDesktop = useBreakpoint('lg');

  // Keyed by line so switching lines clears the selection, while changing dates keeps it
  const [selection, setSelection] = useState<{ lineId?: string; stationId: null | string }>({
    stationId: null,
  });
  const selectedStationId =
    selection.lineId === lineId && selection.stationId && selection.stationId in stationAverages
      ? selection.stationId
      : null;
  const selectStation = (stationId: null | string) => setSelection({ lineId, stationId });
  const selectedStationName = selectedStationId && getStationById(selectedStationId)?.stop_name;

  const peakRidership = useRidershipBaseline(line, busRoute, crRoute, ferryRoute);
  const peakWindow = useRidershipBaselineWindow(line, busRoute, crRoute, ferryRoute);
  const seasonal = useSeasonalRidershipMaximums(line, busRoute, crRoute, ferryRoute);
  const stats = ridership.data
    ? getRidershipStats(ridership.data, peakRidership, seasonal.maximumFor)
    : null;

  return (
    <>
      <ChartPageDiv>
        {stats && Number.isFinite(stats.average) && (
          <StatCardGrid>
            <StatCard
              label="Average weekday riders"
              value={Math.round(stats.average).toLocaleString('en-us')}
              delta={ridershipDelta(stats.averageBefore, stats.averageAfter)}
            />
            {/* Wait for the seasonal maximum rather than flash the all-time one. A line with no
                maximum at all, as when its baseline is held back, gets no card. */}
            {seasonal.isPending ? (
              <StatCard label="Of historical maximum" value="—" />
            ) : (
              Number.isFinite(stats.percentage) && (
                <StatCard
                  label={
                    stats.seasonalPeak
                      ? `Of the maximum for ${stats.seasonalPeak.season} · ${seasonalPeakWhen(stats.seasonalPeak)}`
                      : peakWindow
                        ? `Of historical maximum · ${baselineWindowSpan(peakWindow)}`
                        : 'Of historical maximum'
                  }
                  value={formatShare(stats.percentage)}
                />
              )
            )}
            <StatCard
              label={
                // Each point is a week's average weekday ridership, so the peak is a week, not a day.
                stats.peakDate
                  ? `Peak week · ${dayjs(stats.peakDate).format(PRETTY_DATE_FORMAT)}`
                  : 'Peak week'
              }
              value={
                stats.peakCount != null ? Math.round(stats.peakCount).toLocaleString('en-us') : '—'
              }
              unit="riders"
            />
          </StatCardGrid>
        )}
        <Widget
          title={
            selectedStationName ? `Weekday ridership · ${selectedStationName}` : 'Weekday ridership'
          }
          action={
            selectedStationId && (
              <Button onClick={() => selectStation(null)}>Show line total</Button>
            )
          }
          ready={[ridership, lineId]}
        >
          <RidershipGraphWrapper
            data={
              selectedStationId && stationRidership.data
                ? getStationSeries(stationRidership.data, selectedStationId)
                : ridership.data!
            }
            stationName={selectedStationName || undefined}
            config={config}
            startDate={startDate}
            endDate={endDate}
            busRoute={busRoute}
            crRoute={crRoute}
          />
        </Widget>
        {hasStationMap && (
          <Widget
            title="Station ridership"
            subtitle="Average weekday fare validations"
            ready={[stationRidership]}
          >
            {Object.keys(stationAverages).length > 0 ? (
              <StationRidershipMap
                key={lineShort}
                lineName={lineShort}
                averages={stationAverages}
                direction={isDesktop ? 'horizontal' : 'vertical'}
                selectedStationId={selectedStationId}
                onSelectStation={selectStation}
              />
            ) : (
              <NoDataNotice isLineMetric />
            )}
          </Widget>
        )}
        {line === 'line-bus' && busRoute && <BusStopRidership key={busRoute} busRoute={busRoute} />}
      </ChartPageDiv>
    </>
  );
}

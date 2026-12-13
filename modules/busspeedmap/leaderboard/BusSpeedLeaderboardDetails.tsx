'use client';

import { EmbedButton } from '../../../common/components/buttons/EmbedButton';
import { ChartActions } from '../../../common/components/charts/ChartActions';
import { ChartPageDiv } from '../../../common/components/charts/ChartPageDiv';
import { ToggleSwitch } from '../../../common/components/inputs/ToggleSwitch';
import { WidgetDiv } from '../../../common/components/widgets/WidgetDiv';
import { WidgetTitle } from '../../../common/components/widgets/WidgetTitle';
import { SelectedBusRouteScope } from '../../../common/hooks/useChartBusRoute';
import { ToggleControl } from '../../../common/hooks/useChartToggle';
import { useLinePage, useSingleDate } from '../../../common/hooks/usePageParams';
import { BusSpeedDataNotes } from '../BusSpeedDataNotes';
import { getRankingsEmbedSnippet } from '../embed';
import { InProgressBadge } from '../InProgressBadge';
import {
  useDayType,
  useFrequentRoutesOnly,
  useRankings,
  useSegmentRoute,
  useShownPeriod,
  useTimeBand,
} from '../useBusSpeedParams';
import { BusSpeedRouteLeaderboardSection } from './BusSpeedRouteLeaderboardSection';
import { BusSpeedSegmentLeaderboardSection } from './BusSpeedSegmentLeaderboardSection';
import { RankByTabs } from './RankByTabs';
import { useRankingsHeading } from './useRankingsHeading';

export function BusSpeedLeaderboardDetails() {
  const { date } = useSingleDate();
  const { colorKey } = useLinePage();

  const { rankBy, view, metric, hasSegmentView, viewMode } = useRankings();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const { enabled: frequentRoutesOnly, setEnabled: setFrequentRoutesOnly } =
    useFrequentRoutesOnly();
  const { title, subtitle } = useRankingsHeading();
  const { value: segRoute } = useSegmentRoute();
  const actions = (
    <ChartActions
      datasetName="bus-rankings"
      embed={
        <EmbedButton
          getSnippet={() =>
            getRankingsEmbedSnippet(
              {
                date,
                period,
                rank: metric.key,
                viewMode,
                dayType,
                band: timeBand,
                frequent: frequentRoutesOnly && !metric.frequentOnly,
                segRoute,
              },
              `MBTA bus rankings: ${title}`
            )
          }
        />
      }
    />
  );

  return (
    <>
      {/* Ranks every route, so no chart here is about the route picked in the header. */}
      <SelectedBusRouteScope shown={false}>
        <ChartPageDiv>
          <WidgetDiv>
            <WidgetTitle
              title={
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {title}
                  <InProgressBadge date={date} period={period} />
                </span>
              }
              subtitle={subtitle || undefined}
              action={
                // Metrics that rank frequent routes only have nothing for the toggle to change.
                !metric.frequentOnly && (
                  <ToggleSwitch
                    enabled={frequentRoutesOnly}
                    setEnabled={setFrequentRoutesOnly}
                    label="Frequent bus routes only"
                    colorKey={colorKey}
                  />
                )
              }
            />
            <div className="flex flex-col gap-3">
              {/* Rank by comes first, so it stays put when the view toggle after it is hidden. */}
              <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
                <RankByTabs
                  value={rankBy.value}
                  options={rankBy.options}
                  onChange={rankBy.setValue}
                />
                {hasSegmentView && (
                  <ToggleControl
                    variant="toggle"
                    value={view.value}
                    options={view.options}
                    onChange={view.setValue}
                  />
                )}
              </div>
              {viewMode === 'route' ? (
                <BusSpeedRouteLeaderboardSection
                  date={date}
                  period={period}
                  metric={metric}
                  frequentRoutesOnly={frequentRoutesOnly || Boolean(metric.frequentOnly)}
                  actions={actions}
                />
              ) : (
                <BusSpeedSegmentLeaderboardSection
                  date={date}
                  period={period}
                  dayType={dayType}
                  timeBand={timeBand}
                  frequentRoutesOnly={frequentRoutesOnly}
                  actions={actions}
                />
              )}
            </div>
          </WidgetDiv>
          <BusSpeedDataNotes />
        </ChartPageDiv>
      </SelectedBusRouteScope>
    </>
  );
}

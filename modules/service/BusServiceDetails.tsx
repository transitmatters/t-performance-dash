import React, { useMemo } from 'react';
import dayjs from 'dayjs';
import { useDelimitatedRoute } from '../../common/utils/router';
import { useScheduledService } from '../../common/api/hooks/service';
import { getBusScheduledServiceRouteId } from '../../common/utils/scheduledService';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { CarouselGraphDiv } from '../../common/components/charts/CarouselGraphDiv';
import { WidgetCarousel } from '../../common/components/general/WidgetCarousel';
import { WidgetForCarousel } from '../../common/components/widgets/internal/WidgetForCarousel';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { Widget } from '../../common/components/widgets';
import { TripsWidgetValue } from '../../common/types/basicWidgets';
import { getSpeedGraphConfig } from '../speed/constants/speeds';
import { BusScheduledServiceGraph } from './BusScheduledServiceGraph';
import { DailyServiceHistogram } from './DailyServiceHistogram';

// Buses only have scheduled service for now; delivered trips would need new data in the backend.
export const BusServiceDetails: React.FC = () => {
  const {
    query: { startDate, endDate, busRoute },
  } = useDelimitatedRoute();
  const config = getSpeedGraphConfig(dayjs(startDate), dayjs(endDate));
  const routeId = busRoute ? getBusScheduledServiceRouteId(busRoute) : undefined;

  const scheduledService = useScheduledService(
    { start_date: startDate, end_date: endDate, route_id: routeId, agg: config.agg },
    Boolean(startDate && endDate && routeId && config.agg)
  );

  const { average, peak } = useMemo(() => {
    const counts = (scheduledService.data?.counts ?? []).filter(({ count }) => count > 0);
    if (!counts.length) return { average: undefined, peak: undefined };
    const total = counts.reduce((sum, { count }) => sum + count, 0);
    const peak = counts.reduce((max, point) => (point.count > max.count ? point : max));
    return { average: total / counts.length / 2, peak: { ...peak, count: peak.count / 2 } };
  }, [scheduledService.data]);

  if (!busRoute) {
    return <p>Select a bus route to load graphs.</p>;
  }
  if (!startDate || !endDate) {
    return <p>Select a date range to load graphs.</p>;
  }

  return (
    <ChartPageDiv>
      <Widget title="Scheduled round trips" ready={[scheduledService]}>
        {peak ? (
          <CarouselGraphDiv>
            <WidgetCarousel>
              <WidgetForCarousel
                analysis="Average"
                sentimentDirection="positiveOnIncrease"
                layoutKind="no-delta"
                widgetValue={new TripsWidgetValue(average)}
              />
              <WidgetForCarousel
                analysis={`Max - ${config.getWidgetTitle(peak.date)}`}
                sentimentDirection="positiveOnIncrease"
                layoutKind="no-delta"
                widgetValue={new TripsWidgetValue(peak.count)}
              />
            </WidgetCarousel>
            <BusScheduledServiceGraph
              scheduledService={scheduledService.data!}
              config={config}
              startDate={startDate}
              endDate={endDate}
            />
          </CarouselGraphDiv>
        ) : (
          <NoDataNotice isLineMetric />
        )}
      </Widget>
      <Widget title="Scheduled service by hour" subtitle="Round trips" ready={[scheduledService]}>
        <DailyServiceHistogram scheduledService={scheduledService.data!} />
      </Widget>
    </ChartPageDiv>
  );
};

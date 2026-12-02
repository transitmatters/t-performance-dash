import React, { useMemo } from 'react';

import type { ScheduledService } from '../../common/types/dataPoints';
import type { ParamsType } from '../speed/constants/speeds';
import { TimeSeriesChart } from '../../common/components/charts/TimeSeriesChart';
import { ChartBorder } from '../../common/components/charts/ChartBorder';
import { useDelimitatedRoute } from '../../common/utils/router';

interface BusScheduledServiceGraphProps {
  scheduledService: ScheduledService;
  config: ParamsType;
  startDate: string;
  endDate: string;
}

// Buses have no delivered trip data yet, so this shows scheduled service on its own.
export const BusScheduledServiceGraph: React.FC<BusScheduledServiceGraphProps> = ({
  scheduledService,
  config,
  startDate,
  endDate,
}) => {
  const { color } = useDelimitatedRoute();

  const data = useMemo(
    () => [
      {
        label: 'Scheduled round trips',
        data: scheduledService.counts.map(({ date, count }) => ({ date, value: count / 2 })),
        style: {
          tooltipLabel: (point) => `Scheduled: ${point.value} round trips`,
        },
      },
    ],
    [scheduledService]
  );

  return (
    <ChartBorder>
      <TimeSeriesChart
        data={data}
        valueAxis={{ min: 0, label: 'Round trips' }}
        timeAxis={{ agg: config.agg, from: startDate, to: endDate }}
        style={{ color, stepped: true, fill: true }}
      />
    </ChartBorder>
  );
};

import React, { useMemo, useState } from 'react';

import type { DayKind, ScheduledService } from '../../common/types/dataPoints';
import { ByHourHistogram } from '../../common/components/charts/ByHourHistogram';
import { useDelimitatedRoute } from '../../common/utils/router';
import { prettyDate } from '../../common/utils/date';
import { ButtonGroup } from '../../common/components/general/ButtonGroup';
import { CarouselGraphDiv } from '../../common/components/charts/CarouselGraphDiv';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';

interface Props {
  scheduledService: ScheduledService;
}

export const DailyServiceHistogram: React.FC<Props> = (props) => {
  const { scheduledService } = props;
  const [dayKind, setDayKind] = useState<DayKind>('weekday');
  const { color, line } = useDelimitatedRoute();

  const data = useMemo(() => {
    // A day kind is null when the date range contains no day of that kind.
    const start = scheduledService.start_date_service_levels?.[dayKind];
    const end = scheduledService.end_date_service_levels?.[dayKind];
    if (!start?.service_levels || !end?.service_levels) return [];
    return [
      {
        label: prettyDate(start.date),
        data: start.service_levels.map((value) => value / 2),
        style: { opacity: 0.5 },
      },
      {
        label: prettyDate(end.date),
        data: end.service_levels.map((value) => value / 2),
      },
    ];
  }, [scheduledService, dayKind]);

  return (
    <>
      <CarouselGraphDiv>
        {data.length ? (
          <ByHourHistogram
            data={data}
            style={{ color }}
            valueAxis={{ title: 'Scheduled round trips', tooltipItemLabel: 'round trips' }}
            datasetRoundTrips
          />
        ) : (
          <NoDataNotice isLineMetric />
        )}
      </CarouselGraphDiv>
      <div className={'flex w-full justify-center pt-2'}>
        <ButtonGroup
          line={line}
          pressFunction={setDayKind}
          options={[
            ['weekday', 'Weekday'],
            ['saturday', 'Saturday'],
            ['sunday', 'Sunday'],
          ]}
          additionalDivClass="md:w-auto"
          additionalButtonClass="md:w-fit"
        />
      </div>
    </>
  );
};

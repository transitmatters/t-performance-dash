import { useMemo } from 'react';

import type { LineData } from '../types';

import type { Dataset } from '../../../common/components/charts/TimeSeriesChart';
import { TimeSeriesChart } from '../../../common/components/charts/TimeSeriesChart';
import { formatShare } from '../../../common/utils/percent';
import styles from './LineCard.module.css';

type Props = {
  ridershipHistory: LineData['ridershipHistory'];
  serviceHistory: LineData['serviceHistory'];
  color: string;
  startDate: undefined | string;
  endDate: undefined | string;
  lineId: string;
};

const getRidershipNoun = (lineId: string) => {
  if (['line-Red', 'line-Orange', 'line-Blue', 'line-Green'].includes(lineId)) {
    return 'faregate validations';
  }
  return 'riders';
};

const formatCount = (value: number) => Math.round(value).toLocaleString('en-us');

// Axis ticks stay whole: formatShare would print the 0 tick as "0.0%".
const formatTick = (share: number) => `${Math.round(share * 100)}%`;

// Scales a series to its own highest week in the range, so it tops out at 100%. The chart's caption
// says so because readers took 100% to mean pre-COVID levels (#1710).
const getNormalizedData = (
  data: Record<string, number>,
  startDate: undefined | string,
  endDate: undefined | string
) => {
  const dateStringsWithinRange = Object.keys(data)
    .filter((date) => {
      if (!startDate || !endDate) {
        return true;
      }
      return date >= startDate && date <= endDate;
    })
    .toSorted();
  const baseline = Math.max(...dateStringsWithinRange.map((date) => data[date]));
  return dateStringsWithinRange.map((date) => ({
    date,
    value: data[date] / baseline,
    actualValue: data[date],
  }));
};

export const ServiceRidershipChart = (props: Props) => {
  const { color, serviceHistory, ridershipHistory, startDate, endDate, lineId } = props;

  const data = useMemo((): Dataset[] => {
    const serviceData = getNormalizedData(serviceHistory ?? {}, startDate, endDate);
    const service: Dataset = {
      label: 'Service levels',
      data: serviceData,
      style: {
        fillPattern: 'striped' as const,
        tooltipLabel(_point, { dataIndex }) {
          const { value, actualValue } = serviceData[dataIndex];
          return `Service levels: ${formatShare(value)} (${formatCount(actualValue)} trips/day)`;
        },
      },
    };
    if (ridershipHistory) {
      const ridershipData = getNormalizedData(ridershipHistory, startDate, endDate);
      return [
        service,
        {
          label: 'Ridership',
          data: ridershipData,
          style: {
            tooltipLabel(_point, { dataIndex }) {
              const { value, actualValue } = ridershipData[dataIndex];
              const noun = getRidershipNoun(lineId);
              return `Ridership: ${formatShare(value)} (${formatCount(actualValue)} ${noun}/day)`;
            },
          },
        },
      ];
    }
    return [service];
  }, [serviceHistory, startDate, endDate, ridershipHistory, lineId]);

  const scaleNote =
    data.length > 1
      ? 'Each as a % of its own highest week in the dates shown, not of pre-COVID levels.'
      : 'As a % of the highest week in the dates shown, not of pre-COVID levels.';

  return (
    <div className={styles.serviceAndRidershipChartContainer}>
      <p className="mb-1 text-xs text-stone-500 dark:text-stone-400">{scaleNote}</p>
      <TimeSeriesChart
        data={data}
        valueAxis={{
          renderTickLabel: formatTick,
          min: 0,
          label: '% of highest week',
        }}
        timeAxis={{ granularity: 'week' }}
        legend={{ visible: true, align: 'end', position: 'top' }}
        style={{ color, stepped: true, fill: true }}
      />
    </div>
  );
};

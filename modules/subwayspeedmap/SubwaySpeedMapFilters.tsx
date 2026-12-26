import { LabeledControl } from '../../common/components/controls/LabeledControl';
import { ToggleControl } from '../../common/hooks/useChartToggle';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { DayTypeFilter, TimeBandFilter } from '../busspeedmap/controls/BusSpeedFilters';
import { useShownPeriod } from '../busspeedmap/useBusSpeedParams';
import { useSubwayDirection } from './useSubwaySpeedParams';

export const SubwaySpeedMapFilters = ({ line }: { line: RapidTransitLineShort }) => {
  const { shown } = useShownPeriod();
  const direction = useSubwayDirection(line);
  return (
    <>
      {shown !== 'daily' && <DayTypeFilter />}
      <TimeBandFilter />
      <LabeledControl label="Direction">
        <ToggleControl variant="toggle" {...direction} onChange={direction.setValue} />
      </LabeledControl>
    </>
  );
};

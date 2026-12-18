import { LabeledControl } from '../../common/components/controls/LabeledControl';
import { ToggleControl } from '../../common/hooks/useChartToggle';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { useDayType, useShownPeriod, useTimeBand } from '../busspeedmap/useBusSpeedParams';
import { useSubwayDirection } from './useSubwaySpeedParams';

export const SubwaySpeedMapFilters = ({ line }: { line: RapidTransitLineShort }) => {
  const { shown } = useShownPeriod();
  const dayType = useDayType();
  const band = useTimeBand();
  const direction = useSubwayDirection(line);
  return (
    <>
      {shown !== 'daily' && (
        <LabeledControl label="Days">
          <ToggleControl variant="toggle" {...dayType} onChange={dayType.setValue} />
        </LabeledControl>
      )}
      <LabeledControl label="Time of day">
        <ToggleControl variant="select" {...band} onChange={band.setValue} />
      </LabeledControl>
      <LabeledControl label="Direction">
        <ToggleControl variant="toggle" {...direction} onChange={direction.setValue} />
      </LabeledControl>
    </>
  );
};

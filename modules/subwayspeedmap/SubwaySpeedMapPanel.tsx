import { ErrorBoundary } from 'react-error-boundary';
import { ErrorNotice } from '../../common/components/notices/ErrorNotice';
import { NoDataNotice } from '../../common/components/notices/NoDataNotice';
import { Skeleton } from '../../common/components/ui/skeleton';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { SubwaySpeedMapViewLazy as SubwaySpeedMapView } from './map/SubwaySpeedMapViewLazy';
import { SubwaySpeedLegend } from './SubwaySpeedLegend';
import type { SegmentKey, SegmentSpeed, SpeedMapGeometry } from './types';

const MAP_BOX = 'h-[28rem] w-full overflow-hidden rounded-sm md:h-[36rem]';

interface SubwaySpeedMapPanelProps {
  line: RapidTransitLineShort;
  stationColor: string;
  directionId: number;
  failed: boolean;
  /** Unset while loading, with `speeds`. */
  geometry: SpeedMapGeometry | undefined;
  speeds: Map<SegmentKey, SegmentSpeed> | undefined;
}

/** The map and its legend, or why there's no map. */
export const SubwaySpeedMapPanel = ({
  line,
  stationColor,
  directionId,
  failed,
  geometry,
  speeds,
}: SubwaySpeedMapPanelProps) => {
  if (failed) return <ErrorNotice />;
  if (!geometry || !speeds) return <Skeleton className={MAP_BOX} />;
  if (speeds.size === 0) return <NoDataNotice isLineMetric />;
  return (
    <>
      <div className={MAP_BOX}>
        {/* A browser without usable WebGL throws while rendering the map. */}
        <ErrorBoundary fallbackRender={() => <ErrorNotice />}>
          <SubwaySpeedMapView
            line={line}
            stationColor={stationColor}
            geometry={geometry}
            directionId={directionId}
            speeds={speeds}
          />
        </ErrorBoundary>
      </div>
      <SubwaySpeedLegend />
    </>
  );
};

import { Suspense, lazy } from 'react';
import type { ComponentProps } from 'react';
import { Skeleton } from '../../../common/components/ui/skeleton';
import { useThemeStore } from '../../../common/state/themeStore';

// MapLibre stays in a chunk of its own, loaded only once a map is drawn.
const SubwaySpeedMapView = lazy(() =>
  import('./SubwaySpeedMapView').then((module) => ({ default: module.SubwaySpeedMapView }))
);

export const SubwaySpeedMapViewLazy = (props: ComponentProps<typeof SubwaySpeedMapView>) => {
  // A new map for a new theme, as on the bus map: swapping the basemap in place drops the arrows.
  const theme = useThemeStore((state) => state.theme);
  return (
    <Suspense fallback={<Skeleton className="h-full w-full" />}>
      <SubwaySpeedMapView key={theme} {...props} />
    </Suspense>
  );
};

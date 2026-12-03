'use client';
import { useLinePage } from '../../common/hooks/usePageParams';
import { BusServiceDetails } from './BusServiceDetails';
import { ServiceDetails } from './ServiceDetails';
import { CommuterRailService } from './regionalRail/CommuterRailService';

/**
 * Rapid transit compares delivered trips to the schedule, and bus does too where LAMP counts them;
 * Commuter Rail measures the schedule against Regional Rail.
 */
export function ServicePage() {
  const { line } = useLinePage();
  if (line === 'line-commuter-rail') return <CommuterRailService />;
  if (line === 'line-bus') return <BusServiceDetails />;
  return <ServiceDetails />;
}

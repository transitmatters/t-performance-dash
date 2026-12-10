import dayjs from 'dayjs';

import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '../../common/components/ui/card';
import { Badge } from '../../common/components/ui/badge';
import { Button } from '../../common/components/ui/button';
import { Skeleton } from '../../common/components/ui/skeleton';
import { useAccessibilityAlertsData } from '../../common/api/hooks/alerts';
import { AlertEffect } from '../../common/types/alerts';
import EscalatorIcon from '../../public/Icons/EscalatorIcon.svg?react';
import ElevatorIcon from '../../public/Icons/ElevatorIcon.svg?react';
import { rtStations } from '../../common/constants/stations';
import type { LineShort } from '../../common/types/lines';
import { hasKey } from '../../common/utils/hasKey';
import { getRelevantAlerts } from './alerts';

interface AccessibilityCardProps {
  lineShort: LineShort;
}

export const AccessibilityCard = ({ lineShort }: AccessibilityCardProps) => {
  const accessibilityAlerts = useAccessibilityAlertsData(lineShort);
  const notTracked = lineShort === 'Commuter Rail' || lineShort === 'Bus';
  const isLoading = !notTracked && accessibilityAlerts.isLoading;
  const isError = !notTracked && accessibilityAlerts.isError;
  const current =
    notTracked || !accessibilityAlerts.data
      ? []
      : getRelevantAlerts(accessibilityAlerts.data, 'current');

  const lineStations = hasKey(rtStations, lineShort) ? rtStations[lineShort].stations : [];

  const affectedStops = new Set(current.flatMap((alert) => alert.stops));
  const affectedStationCount = lineStations.filter((station) =>
    affectedStops.has(station.station)
  ).length;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <CardTitle>Accessibility</CardTitle>
          <CardDescription className="tabular-nums">
            {notTracked
              ? 'Elevator status not tracked for this line'
              : isLoading
                ? 'Checking elevator and escalator status…'
                : isError
                  ? 'Couldn’t load accessibility status'
                  : affectedStationCount
                    ? `${affectedStationCount} of ${lineStations.length} stations have equipment out of service`
                    : 'No elevator or escalator outages reported'}
          </CardDescription>
        </div>
        <Badge
          variant={
            notTracked || isLoading
              ? 'outline'
              : isError
                ? 'destructive'
                : affectedStationCount
                  ? 'warning'
                  : 'success'
          }
          className="shrink-0"
        >
          {notTracked
            ? 'Not tracked'
            : isLoading
              ? 'Checking…'
              : isError
                ? 'Couldn’t load'
                : affectedStationCount
                  ? `${affectedStationCount} affected`
                  : 'All clear'}
        </Badge>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {isLoading && (
          <div className="flex flex-col gap-3 py-1">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        )}
        {isError && (
          <div className="py-2">
            <Button variant="outline" size="sm" onClick={() => void accessibilityAlerts.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {current.length > 0 && (
          // Busy lines (Red has 15+ outages) outgrow the card, so the list scrolls. Focusable so
          // keyboard users can scroll it too, and labelled for screen readers.
          <section
            aria-label="Out-of-service elevators and escalators"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            className="-mx-1 flex max-h-80 flex-col divide-y overflow-y-auto overscroll-contain rounded-md px-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
          >
            {current.map((alert) => {
              const start = alert.relevantTimes[0]?.start;
              const days = start ? dayjs().diff(start, 'day') : null;
              const stopsText = alert.stops
                .map((stop) => lineStations.find((station) => station.station === stop)?.stop_name)
                .filter(Boolean)
                .join(', ');
              const Icon =
                alert.type === AlertEffect.ESCALATOR_CLOSURE ? EscalatorIcon : ElevatorIcon;
              return (
                <div key={alert.id} className="flex items-start gap-3 py-3 first:pt-0">
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="flex flex-1 flex-col gap-1">
                    <span className="text-sm">
                      {alert.type === AlertEffect.ESCALATOR_CLOSURE ? 'Escalator' : 'Elevator'} out
                      of service · <span className="font-semibold">{stopsText}</span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {days !== null ? `${days} day${days === 1 ? '' : 's'} · ` : ''}
                      {start ? `since ${dayjs(start).format('MMM D, YYYY')}` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </section>
        )}
        {!notTracked && !isLoading && !isError && !current.length && (
          <p className="py-2 text-sm text-muted-foreground">No open accessibility alerts.</p>
        )}
      </CardContent>
    </Card>
  );
};

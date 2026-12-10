import { useMemo } from 'react';
import classNames from 'classnames';
import type { TooltipSide } from '@transitmatters/stripmap';

import { getParentStationForStopId, getStationById } from '../../../common/utils/stations';
import { LINE_OBJECTS } from '../../../common/constants/lines';
import { rtStations } from '../../../common/constants/stations';
import type { RapidTransitLineShort } from '../../../common/types/stations';

import { BasicWidgetDataLayout } from '../../../common/components/widgets/internal/BasicWidgetDataLayout';
import { DeltaTimeWidgetValue } from '../../../common/types/basicWidgets';
import type { SlowZoneResponse, SpeedRestriction } from '../../../common/types/dataPoints';
import type { Line } from '../../../common/types/lines';
import { prettyDate } from '../../../common/utils/date';

import { DIRECTIONS } from './segment';
import type { ByDirection, SlowZoneDirection, SlowZonesSegment } from './segment';
import { DirectionIndicator } from './DirectionIndicator';

import styles from './SlowZonesTooltip.module.css';

interface SlowZonesTooltipProps {
  segment: SlowZonesSegment;
  line: Line;
  color: string;
  side: TooltipSide;
}

const isRapidTransitShort = (short: string): short is RapidTransitLineShort => short in rtStations;

// Slow zone direction '0' runs in station order, which stations.json keys '1' (and '1' is key '0')
const directionName = (line: Line, direction: SlowZoneDirection) => {
  const { short } = LINE_OBJECTS[line];
  const name = isRapidTransitShort(short)
    ? rtStations[short].direction[direction === '0' ? '1' : '0']
    : direction === '0'
      ? 'southbound'
      : 'northbound';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
};

const getOrderedStationNames = (
  slowZones: ByDirection<SlowZoneResponse[]>,
  speedRestrictions: ByDirection<SpeedRestriction[]>
) => {
  const {
    ['0']: [zeroSide],
    ['1']: [oneSide],
  } = slowZones;
  if (zeroSide) {
    const { fr_id, to_id } = zeroSide;
    return {
      fromStationName: getParentStationForStopId(fr_id).stop_name,
      toStationName: getParentStationForStopId(to_id).stop_name,
    };
  }
  if (oneSide) {
    const { fr_id, to_id } = oneSide;
    return {
      fromStationName: getParentStationForStopId(to_id).stop_name,
      toStationName: getParentStationForStopId(fr_id).stop_name,
    };
  }
  // Fall back to speed restrictions if no slow zones
  // Note: Speed restrictions use parent station IDs, so we use getStationById
  const {
    ['0']: [zeroSideRestriction],
    ['1']: [oneSideRestriction],
  } = speedRestrictions;
  if (zeroSideRestriction && zeroSideRestriction.fromStopId && zeroSideRestriction.toStopId) {
    const fromStation = getStationById(zeroSideRestriction.fromStopId);
    const toStation = getStationById(zeroSideRestriction.toStopId);
    if (fromStation && toStation) {
      return {
        fromStationName: fromStation.stop_name,
        toStationName: toStation.stop_name,
      };
    }
  }
  if (oneSideRestriction && oneSideRestriction.fromStopId && oneSideRestriction.toStopId) {
    const fromStation = getStationById(oneSideRestriction.toStopId);
    const toStation = getStationById(oneSideRestriction.fromStopId);
    if (fromStation && toStation) {
      return {
        fromStationName: fromStation.stop_name,
        toStationName: toStation.stop_name,
      };
    }
  }
  return {};
};

export const SlowZonesTooltip = (props: SlowZonesTooltipProps) => {
  const {
    side,
    color,
    line,
    segment: { slowZones, speedRestrictions },
  } = props;

  const isHorizontal = side === 'top';

  const { fromStationName, toStationName } = useMemo(
    () => getOrderedStationNames(slowZones, speedRestrictions),
    [slowZones, speedRestrictions]
  );

  if (!fromStationName || !toStationName) {
    return null;
  }

  const renderSpeedRestrictions = (restrictions: SpeedRestriction[]) => {
    if (restrictions.length) {
      const minimumSpeed = restrictions.reduce((min, sr) => Math.min(min, sr.speedMph), Infinity);
      const totalFeet = restrictions.reduce((sum, sr) => sum + sr.trackFeet, 0);
      const [oldest] = restrictions
        .filter((sr) => sr.reported)
        .map((sr) => sr.reported)
        .toSorted();
      const oldestString = prettyDate(oldest, false);
      return (
        <div className={classNames(styles.speedRestriction, 'stone bg-slate-200 text-xs')}>
          <span className="font-semibold">MBTA speed restrictions</span>
          <div className={classNames(styles.speedRestrictionStats, 'tabular-nums')}>
            <div>
              <i>Total:</i> {totalFeet} feet
            </div>
            <div>
              <i>Slowest:</i> {minimumSpeed} mph
            </div>
            <div>
              <i>Since:</i> {oldestString}
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  const renderSlowZoneForDirection = (direction: SlowZoneDirection) => {
    const [slowZone] = slowZones[direction];
    const speedRestrictionsForDirection = speedRestrictions[direction];

    // Show nothing if there's neither a slow zone nor speed restrictions for this direction
    if (!slowZone && speedRestrictionsForDirection.length === 0) {
      return null;
    }

    if (slowZone) {
      // We have a detected slow zone - show full delay info
      const delayVal = slowZone.dayDelay;
      return (
        <div className={styles.direction}>
          <BasicWidgetDataLayout
            widgetValue={new DeltaTimeWidgetValue(delayVal + slowZone.baseline, delayVal)}
            key={`${slowZone.fr_id}${slowZone.to_id}`}
            title={
              <div className={styles.directionTitle}>
                <DirectionIndicator
                  color={color}
                  size={10}
                  isHorizontal={isHorizontal}
                  direction={direction}
                />
                {directionName(line, direction)}
              </div>
            }
            line={line}
            layoutKind="delta-and-percent-change"
            analysis="compared to best"
          />
          {renderSpeedRestrictions(speedRestrictionsForDirection)}
        </div>
      );
    }

    // Speed restriction only (no detected slow zone)
    return (
      <div className={styles.direction}>
        <div className="flex flex-col items-start p-2">
          <div className={styles.directionTitle}>
            <DirectionIndicator
              color={color}
              size={10}
              isHorizontal={isHorizontal}
              direction={direction}
            />
            {directionName(line, direction)}
          </div>
          <div className={classNames('mb-1 max-w-[200px] text-xs text-stone-500 italic')}>
            TransitMatters hasn’t detected a slow zone here, though the MBTA lists a speed
            restriction on this segment.
          </div>
        </div>
        {renderSpeedRestrictions(speedRestrictionsForDirection)}
      </div>
    );
  };

  return (
    <div
      style={{ '--tooltip-accent-color': color }}
      className={classNames(
        styles.slowZonesTooltip,
        isHorizontal && styles.horizontal,
        side === 'left' && styles.reverseVertical
      )}
    >
      <div
        className={classNames(
          isHorizontal ? styles.triangleHorizontal : styles.triangle,
          side === 'left' && styles.triangleReverse
        )}
      ></div>
      <div className={classNames(styles.content, 'shadow-dataBox')}>
        <div className={classNames(styles.title)}>
          {fromStationName} – {toStationName}
        </div>
        <div className={styles.body} style={{ flexDirection: isHorizontal ? 'row' : 'column' }}>
          {DIRECTIONS.map((direction) => renderSlowZoneForDirection(direction))}
        </div>
      </div>
    </div>
  );
};

import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { Popover, PopoverContent, PopoverTrigger } from '../../common/components/ui/popover';
import { FOCUS_RING_ON_SURFACE } from '../../common/styles/general';
import { NO_SPEED_COLOR } from '../busspeedmap/constants';
import { MIN_TRIPS, SUBWAY_SPEED_COLOR_STOPS } from './constants';

export const SubwaySpeedLegend = () => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-600 dark:text-stone-400">
    <div className="flex items-center gap-2">
      <span>Speed between stations, mph</span>
      <div className="flex overflow-hidden rounded-sm">
        {SUBWAY_SPEED_COLOR_STOPS.map(([value, color]) => (
          <div key={value} className="flex w-9 flex-col items-center">
            <div className="h-2.5 w-full" style={{ backgroundColor: color }} />
            <span className="text-xs leading-tight tabular-nums">{value}</span>
          </div>
        ))}
      </div>
    </div>
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden
        className="h-1 w-6 rounded-full"
        style={{ backgroundColor: NO_SPEED_COLOR }}
      />
      Fewer than {MIN_TRIPS} trips
    </span>
    <Popover>
      <PopoverTrigger
        className={`flex size-5 items-center justify-center rounded-full text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 ${FOCUS_RING_ON_SURFACE}`}
        aria-label="How these speeds are measured"
      >
        <FontAwesomeIcon icon={faCircleInfo} className="size-3.5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        className="w-80 text-sm text-muted-foreground"
      >
        <p>
          Median speed from leaving one station to arriving at the next. Time stopped at stations is
          left out.
        </p>
        <p>
          The MBTA records arrivals and departures at points on the track near each station, not at
          the platform. On some short stretches, like Charles/MGH to Kendall/MIT, part of the trip
          gets counted as time at the station, so the speed reads too high.
        </p>
      </PopoverContent>
    </Popover>
  </div>
);

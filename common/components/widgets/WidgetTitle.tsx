import type { ReactNode } from 'react';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { Link } from '../general/Link';
import type { Href } from '../general/Link';
import type { Location } from '../../types/charts';
import type { Line } from '../../types/lines';
import { useLineColorKey } from '../../utils/router';
import { LINE_COLORS } from '../../constants/colors';
import { mbtaTextConfig } from '../../styles/general';
import { LocationTitle } from '../../../modules/dashboard/LocationTitle';
import { CardDescription, CardHeader, CardTitle } from '../ui/card';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { BusRouteBadge } from './BusRouteBadge';

interface WidgetTitle {
  title: ReactNode;
  subtitle?: ReactNode;
  location?: Location;
  both?: boolean;
  line?: Line;
  /** A control that acts on this card's chart — a view switch or a filter. */
  action?: ReactNode;
  /** When set, the title becomes a chevron link to this href, colored by line. */
  titleHref?: null | Href;
}

/** Type comes from CardTitle; only the wrapping behaviour is ours. */
const titleClassName = 'text-balance md:whitespace-nowrap';

export const WidgetTitle = ({
  title,
  subtitle,
  both = false,
  location,
  line,
  action,
  titleHref,
}: WidgetTitle) => {
  const colorKey = useLineColorKey(line);
  const isMobile = !useBreakpoint('md');
  const linkHref = titleHref ?? null;

  const titleElement = linkHref ? (
    <Link href={linkHref} className="flex items-center">
      <CardTitle
        as="h2"
        className={classNames(
          titleClassName,
          colorKey ? mbtaTextConfig[colorKey] : 'text-card-foreground'
        )}
      >
        {title}
      </CardTitle>
      <FontAwesomeIcon
        icon={faChevronRight}
        style={colorKey ? { color: LINE_COLORS[colorKey] } : undefined}
        className={classNames('h-4 w-auto pl-2', !colorKey && 'text-card-foreground')}
      />
    </Link>
  ) : (
    <CardTitle as="h2" className={classNames(titleClassName, 'text-card-foreground')}>
      {title}
    </CardTitle>
  );

  if (isMobile) {
    // The control shares the title's row, so the header is three short lines over the chart rather
    // than four; it wraps under the title only when the two can't fit side by side.
    return (
      <CardHeader className="flex w-full flex-col gap-y-1 px-0">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
            <BusRouteBadge />
            {titleElement}
          </div>
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
        {subtitle && <CardDescription>{subtitle}</CardDescription>}
        {location && <LocationTitle location={location} both={both} line={colorKey} />}
      </CardHeader>
    );
  }

  return (
    // CardHeader supplies the slot and the horizontal padding token; the grid it ships with places
    // an action in a fixed second column, which cannot wrap, so the layout stays flex here.
    <CardHeader className="flex w-full flex-row items-baseline justify-between gap-x-4 gap-y-1 px-0">
      <div className="flex w-auto flex-col gap-1">
        <div className="flex flex-nowrap items-baseline gap-x-2 gap-y-1">
          <BusRouteBadge />
          {titleElement}
        </div>
        {subtitle && <CardDescription className="whitespace-nowrap">{subtitle}</CardDescription>}
      </div>
      <div className="flex w-full min-w-0 shrink flex-col items-end gap-y-1">
        {action && (
          <div className="flex w-full min-w-0 flex-row flex-wrap items-center justify-end gap-2">
            {action}
          </div>
        )}
        {location && <LocationTitle location={location} both={both} line={colorKey} />}
      </div>
    </CardHeader>
  );
};

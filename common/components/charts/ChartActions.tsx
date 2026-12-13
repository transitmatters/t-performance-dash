import type { ComponentProps, ReactNode, RefObject } from 'react';
import type { Chart } from 'chart.js';
import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShareNodes } from '@fortawesome/free-solid-svg-icons';
import type { Location } from '../../types/charts';
import type { ChartDatasetName } from '../../utils/chartTitles';
import { useIsEmbed } from '../../utils/router';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { CopyLinkButton } from '../buttons/CopyLinkButton';
import { DownloadButton } from '../buttons/DownloadButton';
import { SaveChartImageButton } from '../buttons/SaveChartImageButton';
import { Button } from '../ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

interface ChartActionsProps {
  /** Names the PNG and CSV files, and titles a PNG saved from outside a card. */
  datasetName: ChartDatasetName;
  /** The Chart.js chart to save as a PNG. */
  chartRef?: RefObject<Chart | null>;
  /** Or the element holding an SVG chart, such as a line map, to save instead. With neither, there's no PNG. */
  svgRef?: RefObject<HTMLElement | null>;
  /** The rows behind the chart, offered as a CSV. */
  csv?: ComponentProps<typeof DownloadButton>['data'];
  /** Names the CSV file instead of `datasetName`, when its rows cover more than this chart. */
  csvName?: string;
  /** The chart's embed button, from its page's module. */
  embed?: ReactNode;
  /** Dates the files cover. Without a start date or period there's nothing to name them by, so only the link and embed show. */
  startDate?: string;
  endDate?: string;
  /** For a chart of a period rather than a date range, such as a season: shown in the PNG and used in file names. */
  period?: string;
  location?: Location;
  includeBothStopsForLocation?: boolean;
  /** Overrides the card's title in the PNG. */
  chartTitle?: string;
  /** Overrides the card's subtitle in the PNG. */
  chartSubtitle?: string;
  className?: string;
}

/**
 * The row of buttons under a chart: copy link, PNG, CSV and embed. Every chart card uses it, so
 * each offers the same set in the same order. Embeds leave it out, since the host page frames the
 * chart. On a phone the set folds into one Share button, so it doesn't add a busy row per chart.
 */
export const ChartActions = ({
  datasetName,
  chartRef,
  svgRef,
  csv,
  csvName,
  embed,
  startDate,
  endDate,
  period,
  location,
  includeBothStopsForLocation = false,
  chartTitle,
  chartSubtitle,
  className,
}: ChartActionsProps) => {
  const isEmbed = useIsEmbed();
  const isMobile = !useBreakpoint('md');
  if (isEmbed) return null;
  const fileDate = startDate ?? (period && period.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  const actions = (
    <>
      <CopyLinkButton />
      {fileDate && (chartRef ?? svgRef) && (
        <SaveChartImageButton
          chartRef={chartRef}
          svgRef={svgRef}
          datasetName={datasetName}
          location={location}
          includeBothStopsForLocation={includeBothStopsForLocation}
          startDate={fileDate}
          endDate={endDate}
          period={period}
          chartTitle={chartTitle}
          chartSubtitle={chartSubtitle}
        />
      )}
      {fileDate && csv && (
        <DownloadButton
          data={csv}
          datasetName={csvName ?? datasetName}
          location={location}
          includeBothStopsForLocation={includeBothStopsForLocation}
          startDate={fileDate}
          endDate={endDate}
        />
      )}
      {embed}
    </>
  );

  if (isMobile) {
    return (
      <div className={classNames('-mr-2.5 flex justify-end', className)}>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm">
              <FontAwesomeIcon icon={faShareNodes} aria-hidden />
              Share
            </Button>
          </PopoverTrigger>
          {/* A popover rather than a menu: it stays open, so a copy button can show "Copied". The
              icons differ in width, so each gets the same box and the labels line up. */}
          <PopoverContent
            align="end"
            className="w-44 gap-0.5 p-1 *:w-full *:justify-start [&_svg]:w-4"
          >
            {actions}
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    // The negative margin lines the last label up with the card's edge rather than its padding
    <div
      className={classNames(
        '-mr-2.5 flex flex-row flex-wrap items-center justify-end gap-x-0.5',
        className
      )}
    >
      {actions}
    </div>
  );
};

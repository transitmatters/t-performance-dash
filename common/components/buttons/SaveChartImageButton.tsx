import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent, RefObject } from 'react';
import type { Chart } from 'chart.js';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileImage } from '@fortawesome/free-solid-svg-icons';
import type { Location } from '../../types/charts';
import { usePageRoute } from '../../utils/router';
import { useChartBusRoute } from '../../hooks/useChartBusRoute';
import { Button } from '../ui/button';
import { getImageFilename } from '../../utils/csv';
import { downloadChartAsImage } from '../../utils/image';
import { svgToCanvas } from '../../utils/svgImage';
import { resolveChartHeading } from '../../utils/chartTitles';
import type { CardHeading, ChartDatasetName } from '../../utils/chartTitles';

interface SaveChartImageButtonProps {
  /** The Chart.js chart to save. */
  chartRef?: RefObject<Chart | null>;
  /** Or an element holding an SVG chart, such as a line map. */
  svgRef?: RefObject<HTMLElement | null>;
  datasetName: ChartDatasetName;
  startDate: string;
  /** Shown in the image in place of the dates, for a chart of a period such as a season. */
  period?: string;
  includeBothStopsForLocation?: boolean;
  location?: Location;
  endDate?: string;
  /** Overrides the title of the widget card the chart sits in. */
  chartTitle?: string;
  /** Overrides the subtitle of the widget card the chart sits in. */
  chartSubtitle?: string;
}

/**
 * An element's text as it shows on screen. A title's info button carries its description as hidden
 * text for screen readers, which `textContent` would run into the title.
 */
const visibleText = (element: Element | null) => {
  if (!element) return undefined;
  const copy = element.cloneNode(true);
  if (!(copy instanceof Element)) return undefined;
  copy.querySelectorAll('[hidden], .sr-only').forEach((node) => node.remove());
  return copy.textContent?.trim() || undefined;
};

/** Reads the title and subtitle the enclosing widget card shows on screen. */
const readCardHeading = (element: Element): CardHeading | undefined => {
  const header = element
    .closest('[data-slot="card"]')
    ?.querySelector(':scope > [data-slot="card-header"]');
  if (!header) return undefined;
  const text = (slot: string) => visibleText(header.querySelector(`[data-slot="${slot}"]`));
  return { title: text('card-title'), subtitle: text('card-description') };
};

export const SaveChartImageButton = ({
  chartRef,
  svgRef,
  datasetName,
  startDate,
  period,
  includeBothStopsForLocation,
  location,
  endDate,
  chartTitle,
  chartSubtitle,
}: SaveChartImageButtonProps) => {
  const { line, colorKey } = usePageRoute();
  const busRoute = useChartBusRoute();
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const showFailure = useCallback(() => {
    setFailed(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFailed(false), 2000);
  }, []);

  const handleClick = useCallback(
    async (event: MouseEvent<HTMLButtonElement>) => {
      // Read the card before awaiting: React clears currentTarget once the handler yields. Start
      // from the chart, which sits in its card even when this button is in a popover's portal.
      const card = readCardHeading(
        chartRef?.current?.canvas ?? svgRef?.current ?? event.currentTarget
      );
      const canvas =
        chartRef?.current?.canvas ??
        (svgRef?.current ? await svgToCanvas(svgRef.current).catch(() => null) : null);
      if (!canvas) {
        showFailure();
        return;
      }
      const filename = getImageFilename({
        datasetName,
        includeBothStopsForLocation,
        startDate,
        line,
        location,
        endDate,
      });
      const { title, subtitle } = resolveChartHeading({
        datasetName,
        chartTitle,
        chartSubtitle,
        card,
      });
      const saved = downloadChartAsImage(
        canvas,
        {
          title,
          subtitle,
          startDate,
          endDate,
          period,
          location,
          line: colorKey,
          busRoute,
          includeBothStopsForLocation,
        },
        filename
      );
      if (!saved) showFailure();
    },
    [
      showFailure,
      chartRef,
      svgRef,
      period,
      datasetName,
      includeBothStopsForLocation,
      startDate,
      line,
      colorKey,
      busRoute,
      location,
      endDate,
      chartTitle,
      chartSubtitle,
    ]
  );

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={(event) => void handleClick(event)}
      aria-label="Save chart as PNG image"
    >
      <FontAwesomeIcon icon={faFileImage} aria-hidden />
      {failed ? 'Couldn’t save' : 'PNG'}
      <span aria-live="polite" className="sr-only">
        {failed ? 'Couldn’t save the chart image' : ''}
      </span>
    </Button>
  );
};

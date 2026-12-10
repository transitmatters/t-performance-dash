import dayjs from 'dayjs';
import type { Location } from '../types/charts';
import { LINE_COLORS, LINE_COLORS_ON_DARK } from '../constants/colors';
import { PRETTY_DATE_FORMAT } from '../constants/dates';
import { useThemeStore } from '../state/themeStore';
import { hasKey } from './hasKey';

/**
 * The chart is copied out of a canvas Chart.js has already painted, using whichever theme was
 * active. Composited onto a fixed white sheet, a dark-theme plot arrived with ~2.3:1 axis labels
 * and gridlines that had vanished entirely — a broken image the author only finds out about from a
 * reader. The sheet follows the theme instead, so what gets exported is what was on screen.
 */
interface ImageTheme {
  background: string;
  title: string;
  subtitle: string;
  meta: string;
  footer: string;
  lineColors: typeof LINE_COLORS;
}

const IMAGE_LIGHT: ImageTheme = {
  background: '#ffffff',
  title: '#1c1917',
  subtitle: '#57534e',
  meta: '#44403c',
  footer: '#78716c',
  lineColors: LINE_COLORS,
};

const IMAGE_DARK: ImageTheme = {
  background: '#171717',
  title: '#fafaf9',
  subtitle: '#a8a29e',
  meta: '#d6d3d1',
  footer: '#a8a29e',
  lineColors: LINE_COLORS_ON_DARK,
};

const getImageTheme = (): ImageTheme =>
  useThemeStore.getState().theme === 'dark' ? IMAGE_DARK : IMAGE_LIGHT;

/** Shortens text with an ellipsis until it fits maxWidth in the context's current font. */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > maxWidth) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

function formatDateForImage(startDate: string, endDate?: string): string {
  const start = dayjs(startDate).format(PRETTY_DATE_FORMAT);
  if (endDate) {
    return `${start} – ${dayjs(endDate).format(PRETTY_DATE_FORMAT)}`;
  }
  return start;
}

export interface ChartImageOptions {
  title: string;
  subtitle?: string;
  startDate: string;
  endDate?: string;
  /** Shown in place of the dates, for a chart of a period rather than a range, like a season. */
  period?: string;
  location?: Location;
  line?: string;
  busRoute?: string;
  includeBothStopsForLocation?: boolean;
}

/**
 * Export a chart's canvas (a Chart.js chart's, or one svgToCanvas drew) as a PNG image with a
 * header matching the on-screen WidgetTitle layout and a URL footer. False if it couldn't draw one.
 */
export function downloadChartAsImage(
  canvas: HTMLCanvasElement,
  options: ChartImageOptions,
  filename: string
): boolean {
  const {
    title,
    subtitle,
    startDate,
    endDate,
    location,
    line,
    busRoute,
    includeBothStopsForLocation,
  } = options;
  const { width, height } = canvas;

  // Chart.js renders at devicePixelRatio, so canvas dimensions are already
  // scaled (e.g. 2x on retina). Scale our text/spacing to match.
  const dpr = window.devicePixelRatio || 1;

  // The second row holds a subtitle or a location; without either, the chart moves up into it.
  const headerHeight = (subtitle || location ? 72 : 52) * dpr;
  const headerPadding = 16 * dpr;
  const footerHeight = 36 * dpr;
  const footerPadding = 8 * dpr;

  const titleFontSize = 20 * dpr;
  const badgeFontSize = 16 * dpr;
  const subtitleFontSize = 14 * dpr;
  const dateFontSize = 14 * dpr;
  const locationFontSize = 16 * dpr;
  const footerFontSize = 12 * dpr;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = headerHeight + height + footerHeight;

  const ctx = offscreen.getContext('2d');
  if (!ctx) return false;

  const theme = getImageTheme();

  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, offscreen.width, offscreen.height);

  // --- Header: Right side (date) ---
  const dateStr = options.period ?? formatDateForImage(startDate, endDate);
  ctx.fillStyle = theme.meta;
  ctx.font = `${dateFontSize}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(dateStr, width - headerPadding, headerPadding);
  const dateWidth = ctx.measureText(dateStr).width;

  // --- Header: Right side (location) ---
  let locationWidth = 0;
  if (location) {
    const lineColor =
      (line && hasKey(theme.lineColors, line) ? theme.lineColors[line] : undefined) ??
      theme.lineColors.default;
    const locationY = headerPadding + dateFontSize + 4 * dpr;
    const rightEdge = width - headerPadding;

    if (includeBothStopsForLocation) {
      const toText = ' to ';

      // Measure segments right-to-left
      ctx.font = `bold ${locationFontSize}px system-ui, sans-serif`;
      const toStationWidth = ctx.measureText(location.to).width;
      const fromWidth = ctx.measureText(location.from).width;
      ctx.font = `${locationFontSize}px system-ui, sans-serif`;
      const toTextWidth = ctx.measureText(toText).width;

      // Draw "to" station (bold, line color)
      ctx.font = `bold ${locationFontSize}px system-ui, sans-serif`;
      ctx.fillStyle = lineColor;
      ctx.textAlign = 'left';
      ctx.fillText(location.to, rightEdge - toStationWidth, locationY);

      // Draw " to " (normal weight, dark)
      ctx.font = `${locationFontSize}px system-ui, sans-serif`;
      ctx.fillStyle = theme.meta;
      ctx.fillText(toText, rightEdge - toStationWidth - toTextWidth, locationY);

      // Draw "from" station (bold, line color)
      ctx.font = `bold ${locationFontSize}px system-ui, sans-serif`;
      ctx.fillStyle = lineColor;
      ctx.fillText(location.from, rightEdge - toStationWidth - toTextWidth - fromWidth, locationY);
      locationWidth = toStationWidth + toTextWidth + fromWidth;
    } else {
      // Single station (headways, dwells) — show origin + direction
      ctx.font = `${locationFontSize}px system-ui, sans-serif`;
      const dirWidth = ctx.measureText(` ${location.direction}`).width;
      ctx.font = `bold ${locationFontSize}px system-ui, sans-serif`;
      const fromWidth = ctx.measureText(location.from).width;

      // Draw direction (normal weight, dark)
      ctx.font = `${locationFontSize}px system-ui, sans-serif`;
      ctx.fillStyle = theme.meta;
      ctx.textAlign = 'left';
      ctx.fillText(` ${location.direction}`, rightEdge - dirWidth, locationY);

      // Draw station name (bold, line color)
      ctx.font = `bold ${locationFontSize}px system-ui, sans-serif`;
      ctx.fillStyle = lineColor;
      ctx.fillText(location.from, rightEdge - dirWidth - fromWidth, locationY);
      locationWidth = dirWidth + fromWidth;
    }
  }

  // --- Header: Left side (title + subtitle) ---
  // Widget headings can be long, so each row stops short of the date or location beside it.
  const leftMaxWidth = (rightWidth: number) => width - 3 * headerPadding - rightWidth;

  // Route tile before the title, matching BusRouteBadge (#114). Every bus route shares one colour,
  // so without it an exported bus chart can't say which route it shows. Dark text on bus yellow
  // reads in both themes, so the badge ignores the theme.
  let titleX = headerPadding;
  if (busRoute) {
    const label = busRoute;
    const badgePaddingX = 6 * dpr;
    const badgeHeight = 24 * dpr;
    const badgeY = headerPadding + titleFontSize / 2 - badgeHeight / 2;
    ctx.font = `bold ${badgeFontSize}px system-ui, sans-serif`;
    const badgeWidth = Math.max(28 * dpr, ctx.measureText(label).width + 2 * badgePaddingX);

    ctx.fillStyle = LINE_COLORS['line-bus'];
    ctx.beginPath();
    ctx.roundRect(headerPadding, badgeY, badgeWidth, badgeHeight, 4 * dpr);
    ctx.fill();

    ctx.fillStyle = IMAGE_LIGHT.title;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(label, headerPadding + badgeWidth / 2, badgeY + badgeHeight / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    titleX += badgeWidth + 8 * dpr;
  }

  ctx.fillStyle = theme.title;
  ctx.font = `bold ${titleFontSize}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(
    fitText(ctx, title, leftMaxWidth(dateWidth) - (titleX - headerPadding)),
    titleX,
    headerPadding
  );

  if (subtitle) {
    ctx.fillStyle = theme.subtitle;
    ctx.font = `italic ${subtitleFontSize}px system-ui, sans-serif`;
    ctx.fillText(
      fitText(ctx, subtitle, leftMaxWidth(locationWidth)),
      headerPadding,
      headerPadding + titleFontSize + 4 * dpr
    );
  }

  // --- Chart ---
  ctx.drawImage(canvas, 0, headerHeight);

  // --- Footer: URL ---
  const url = window.location.href;
  ctx.fillStyle = theme.footer;
  ctx.font = `${footerFontSize}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const footerY = headerHeight + height + footerPadding + footerHeight / 2 - footerPadding / 2;
  ctx.fillText(url, width / 2, footerY);

  // Trigger download
  const link = document.createElement('a');
  link.download = filename;
  link.href = offscreen.toDataURL('image/png');
  link.click();
  return true;
}

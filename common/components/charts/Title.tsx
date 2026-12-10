import type { Chart } from 'chart.js';
import { FONT_SANS } from '../../constants/typography';
import { getChartTheme } from '../../utils/chartTheme';

const titleColor = 'gray';

/** The title role (DESIGN.md): 16px, medium weight. */
function font(size_px = 16) {
  return `500 ${size_px}px ${FONT_SANS}`;
}

export const drawSimpleTitle = (title: string, chart: Chart) => {
  const { ctx } = chart;
  ctx.save();

  const leftMargin = chart.scales.x.left;
  const rightMargin = chart.width - chart.scales.x.right;
  const minGap = 10;
  const vpos_row1 = 25;
  const vpos_row2 = 50;

  const fontSize = 16;
  ctx.font = font(fontSize);
  const titleWidth = ctx.measureText(title).width;

  if (leftMargin + titleWidth + minGap + rightMargin > chart.width) {
    // small screen: centered title stacks vertically
    ctx.textAlign = 'center';
    ctx.fillStyle = titleColor;
    ctx.fillText(title, chart.width / 2, vpos_row1);
  } else {
    // larger screen
    // Primary chart title goes left
    ctx.textAlign = 'left';
    ctx.fillStyle = titleColor;
    ctx.fillText(title, leftMargin, vpos_row2);
  }
  ctx.restore();
};

/** Clears the canvas and centers a muted message in it, for a chart with nothing to plot. */
export const drawEmptyChartMessage = (chart: Chart, message = 'No data for these dates') => {
  const { ctx, width, height } = chart;
  chart.clear();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `14px ${FONT_SANS}`;
  ctx.fillStyle = getChartTheme().tick;
  ctx.fillText(message, width / 2, height / 2);
  ctx.restore();
};

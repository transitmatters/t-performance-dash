import dayjs from 'dayjs';
import { Card } from '../../../common/components/ui/card';
import { useThemeStore } from '../../../common/state/themeStore';
import { cn } from '../../../common/utils/cn';
import { formatChange } from '../format';
import { RECENT_WEEKS, ridersText, trendOf } from '../ridershipHero';
import type { RidershipSummary, RidershipTrend } from '../ridershipHero';
import { useRidershipHero } from '../useRidershipHero';
import { Placeholder } from './Placeholder';
import { RidershipGapChart } from './RidershipGapChart';

// Blue for more riders, orange for fewer: told apart by lightness too, without red-green vision.
const COLORS = {
  light: { up: '#1d4ed8', down: '#c2410c', flat: '#404040' },
  dark: { up: '#60a5fa', down: '#fb923c', flat: '#d4d4d4' },
};

const HEADLINE: Record<RidershipTrend, { big?: string; text: string; detail: string }> = {
  up: { text: 'more people are riding the T than a year ago.', detail: 'up from' },
  down: { text: 'fewer people are riding the T than a year ago.', detail: 'down from' },
  flat: {
    big: 'Steady',
    text: 'About as many people are riding the T as a year ago.',
    detail: 'against',
  },
};

const Loading = () => (
  <Card className="h-[24rem] px-4 sm:px-6" aria-busy="true">
    <Placeholder className="h-20 w-40" />
    <Placeholder className="h-5 w-72 max-w-full" />
    <Placeholder className="mt-2 h-full w-full" />
  </Card>
);

const Headline = ({ summary, color }: { summary: RidershipSummary; color: string }) => {
  const trend = trendOf(summary.change);
  const { big, text, detail } = HEADLINE[trend];
  return (
    <div className="flex flex-col gap-3">
      <p className="flex flex-col gap-2">
        <span
          className="text-7xl leading-none font-extrabold tracking-tighter tabular-nums sm:text-8xl"
          style={{ color }}
        >
          {big ?? formatChange(summary.change)}
        </span>
        <span className="text-xl leading-snug font-semibold tracking-tight text-pretty">
          {text}
        </span>
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {ridersText(summary.recent)} riders a weekday, {detail} {ridersText(summary.lastYear)}.
      </p>
      <a href="#card" className="mt-1 text-sm font-semibold no-underline hover:underline lg:mt-3">
        <span className="text-foreground">Dig below to find out why ↓</span>
      </a>
    </div>
  );
};

/**
 * The page's opening answer: are more people riding the T than a year ago? One number, and the
 * year of weeks behind it.
 */
export const RidershipHero = () => {
  const { summary, state } = useRidershipHero();
  const theme = useThemeStore((s) => s.theme);
  if (state === 'empty') return null;
  if (!summary) return <Loading />;

  const palette = COLORS[theme === 'dark' ? 'dark' : 'light'];
  const color = palette[trendOf(summary.change)];
  const asOf = dayjs(summary.weeks.at(-1)?.date).format('MMMM D, YYYY');
  return (
    <Card className="tm-fade-in gap-5 px-4 sm:px-6">
      <div
        className={cn(
          'grid items-center gap-x-10 gap-y-6',
          'lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]'
        )}
      >
        <Headline summary={summary} color={color} />
        <RidershipGapChart
          weeks={summary.weeks}
          colors={{ line: color, above: palette.up, below: palette.down }}
          label={`Average weekday riders each week for the last year, against the same weeks a year earlier. ${formatChange(summary.change)} over the last ${RECENT_WEEKS} weeks.`}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Average weekday riders on the subway and buses, week by week, through the week of {asOf}.
        The change compares the last {RECENT_WEEKS} weeks with the same weeks a year earlier.
        Commuter Rail and ferry counts arrive months later, so they’re left out.
      </p>
    </Card>
  );
};

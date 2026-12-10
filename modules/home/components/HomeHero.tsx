import dayjs from 'dayjs';
import { LINE_COLORS } from '../../../common/constants/colors';
import type { LineColorKey } from '../../../common/types/lines';
import { Placeholder } from './Placeholder';

// The strip across the top: one segment per mode, in the T's own colors.
const STRIPE: LineColorKey[] = [
  'line-red',
  'line-orange',
  'line-blue',
  'line-green',
  'line-commuter-rail',
  'line-bus',
  'line-ferry',
];

interface HomeHeroProps {
  lede?: { lead: string; rest?: string };
  generatedAt?: string;
  failed?: boolean;
}

/**
 * The top of the page: the title and a one-line answer from the report card.
 */
export const HomeHero = ({ lede, generatedAt, failed }: HomeHeroProps) => (
  <header className="flex flex-col gap-6">
    <div className="flex h-1.5 overflow-hidden rounded-full" aria-hidden="true">
      {STRIPE.map((line) => (
        <span key={line} className="flex-1" style={{ backgroundColor: LINE_COLORS[line] }} />
      ))}
    </div>
    <div className="flex flex-col gap-5">
      <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* The charcoal wordmark disappears on the dark background, so swap in the white one. */}
        <img
          src="/Logo_wordmark.png"
          alt="TransitMatters"
          width={3204}
          height={301}
          fetchPriority="high"
          className="h-5 w-auto sm:h-7 dark:hidden"
        />
        <img
          src="/Logo_wordmark_white.png"
          alt="TransitMatters"
          width={3204}
          height={301}
          fetchPriority="high"
          className="hidden h-5 w-auto sm:h-7 dark:block"
        />
        {/* Light caps at the wordmark's letter height, so the two read as one name. */}
        <span className="text-[1.625rem] leading-none font-light tracking-[0.04em] text-muted-foreground uppercase sm:text-4xl">
          Data Dashboard
        </span>
      </h1>
      <div className="flex flex-col gap-3">
        <p className="text-3xl leading-[1.1] font-bold tracking-tight text-balance sm:text-4xl lg:text-[2.75rem]">
          How is the T doing?
        </p>
        <div className="flex flex-col gap-1">
          <p className="max-w-[48ch] text-lg leading-snug text-pretty sm:text-xl">
            {lede ? (
              <span className="tm-fade-in">
                {lede.lead}
                {lede.rest && <span className="text-muted-foreground"> {lede.rest}</span>}
              </span>
            ) : (
              <span className="text-muted-foreground">
                Every line and mode, measured against the best it has done and the service riders
                need.
              </span>
            )}
          </p>
          <p className="text-sm text-muted-foreground">
            {generatedAt ? (
              <span className="tm-fade-in">
                Updated {dayjs(generatedAt).format('MMMM D, YYYY')}.
              </span>
            ) : (
              <Placeholder className="h-3.5 w-36" pulse={!failed} />
            )}
          </p>
        </div>
      </div>
    </div>
  </header>
);

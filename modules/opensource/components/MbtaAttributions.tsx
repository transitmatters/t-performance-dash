import { ExternalLink } from 'lucide-react';
import type { DataSource } from '../mbta';
import { MASSDOT_LICENSE_URL, MBTA_DATA_SOURCES, MBTA_OPEN_SOURCE } from '../mbta';
import { PackageRow } from './PackageRow';

const listClass = 'overflow-hidden rounded-md bg-card text-sm ring-1 ring-foreground/10';

const SourceRow = ({ source }: { source: DataSource }) => (
  <li className="flex flex-col gap-0.5 border-b border-border px-4 py-2.5 last:border-0">
    {source.url ? (
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 self-start font-medium hover:underline"
      >
        {source.name}
        <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
      </a>
    ) : (
      <span className="font-medium">{source.name}</span>
    )}
    <span className="text-xs text-muted-foreground">{source.description}</span>
  </li>
);

export const MbtaAttributions = () => (
  <div className="flex flex-col gap-4">
    <section className="flex flex-col gap-2 rounded-md bg-card px-4 py-4 text-sm ring-1 ring-foreground/10">
      <p>
        Transit data on this dashboard is provided by the Massachusetts Department of Transportation
        (MassDOT) and the Massachusetts Bay Transportation Authority (MBTA), and used under the{' '}
        <a
          href={MASSDOT_LICENSE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium"
        >
          {/* On the span: the global link styles beat utility classes on the link itself. */}
          <span className="underline underline-offset-2">MassDOT Developers License Agreement</span>
        </a>
        .
      </p>
      <p className="text-muted-foreground">
        TransitMatters is an independent nonprofit, not affiliated with or endorsed by the MBTA or
        MassDOT. Neither guarantees that the data is accurate, complete, or current.
      </p>
    </section>

    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Data sources</h3>
      <ul className={listClass}>
        {MBTA_DATA_SOURCES.map((source) => (
          <SourceRow key={source.name} source={source} />
        ))}
      </ul>
    </section>

    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">MBTA open source</h3>
      <ul className={listClass}>
        {MBTA_OPEN_SOURCE.map((pkg) => (
          <PackageRow key={pkg.name} pkg={pkg} />
        ))}
      </ul>
    </section>
  </div>
);

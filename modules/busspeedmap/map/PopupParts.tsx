import type { ReactNode } from 'react';

/** Pieces shared by the map's hover popups, which always sit on maplibre's white popup box. */

export const RouteChip = ({ name }: { name: string }) => (
  <span className="rounded-sm bg-stone-200 px-1.5 py-px font-semibold text-stone-900 tabular-nums">
    {name}
  </span>
);

/** "Routes [SL4] [SL5]", the word kept so a bare number on a chip still reads as a route. */
export const RouteChips = ({ names }: { names: string[] }) => (
  <span className="inline-flex flex-wrap items-center gap-1">
    <span className="text-stone-600">{names.length > 1 ? 'Routes' : 'Route'}</span>
    {names.map((name) => (
      <RouteChip key={name} name={name} />
    ))}
  </span>
);

/** A label beside its value, in a two-column `<dl>` (see StatList). */
export const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-stone-500">{label}</dt>
    <dd className="text-stone-900">{children}</dd>
  </>
);

export const StatList = ({ children }: { children: ReactNode }) => (
  <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">{children}</dl>
);

/** Divides a popup's header from its figures. */
export const PopupSection = ({ children }: { children: ReactNode }) => (
  <div className="mt-2 border-t border-stone-200 pt-2">{children}</div>
);

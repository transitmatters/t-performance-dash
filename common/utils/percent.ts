/**
 * The number in a percentage as the dashboard prints it: whole, but to a tenth under 10%, where a
 * whole percent would read most dropped trips or bunched headways as 0% or 1%. Only 0 and 100
 * print as themselves: a sliver above 0 reads "<0.1", and 99.5 up to 100 reads ">99", so a route
 * that dropped any trip never shows 100% delivered.
 *
 * For a level such as a share or a percent of peak. Changes keep their own whole-number signs.
 */
export const percentText = (percent: number) => {
  if (percent > 0 && percent < 0.05) return '<0.1';
  const tenths = Math.round(percent * 10) / 10;
  if (Math.abs(tenths) < 10) return tenths.toFixed(1);
  const whole = Math.round(percent);
  return whole === 100 && percent < 100 ? '>99' : `${whole}`;
};

/** A 0–100 percentage, e.g. 79.37 → "79%" and 2.29 → "2.3%", or a dash when there's none. */
export const formatPercent = (percent?: number | null) =>
  percent == null || !Number.isFinite(percent) ? '—' : `${percentText(percent)}%`;

/** A 0–1 share as a percentage, e.g. 0.7937 → "79%" and 0.0229 → "2.3%". */
export const formatShare = (share?: number | null) =>
  formatPercent(share == null ? share : share * 100);

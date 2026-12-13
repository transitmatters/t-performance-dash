import type { ReactNode } from 'react';
import { Button } from '../../../common/components/ui/button';

interface LeaderboardFooterProps {
  /** The "Show all" toggle's label, or undefined when the whole list is already on show. */
  showAllLabel?: string;
  onToggleShowAll: () => void;
  /** The card's link and embed buttons, right-aligned on the same row. */
  actions?: ReactNode;
}

/** Under a ranked list: "Show all" in the middle, the card's actions at the right. */
export const LeaderboardFooter = ({
  showAllLabel,
  onToggleShowAll,
  actions,
}: LeaderboardFooterProps) => {
  if (!showAllLabel && !actions) return null;
  return (
    // On phones the actions go under "Show all", where there's no room beside it.
    <div className="mt-3 flex flex-col items-center gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr]">
      <span className="hidden sm:block" />
      {showAllLabel ? (
        <Button variant="outline" size="sm" onClick={onToggleShowAll}>
          {showAllLabel}
        </Button>
      ) : (
        <span className="hidden sm:block" />
      )}
      <div className="self-end sm:justify-self-end">{actions}</div>
    </div>
  );
};

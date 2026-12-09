import classNames from 'classnames';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faSliders } from '@fortawesome/free-solid-svg-icons';
import type { ChartOverlay } from '../../constants/pages';
import { useDisplayOptions } from '../../state/displayStore';
import { FOCUS_RING_ON_SURFACE } from '../../styles/general';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';

/** Context the page's charts can draw over their data. Remembered per browser. */
export const DisplayMenu = ({ overlays }: { overlays: ChartOverlay[] }) => {
  const options = useDisplayOptions(overlays);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={classNames(
          'flex h-8 items-center gap-x-2 rounded-md border border-stone-200 px-3 text-sm text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800',
          FOCUS_RING_ON_SURFACE
        )}
      >
        <FontAwesomeIcon icon={faSliders} className="size-3.5" aria-hidden />
        Chart overlays
        <FontAwesomeIcon icon={faChevronDown} className="size-3 opacity-70" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {options.map(({ key, label, description, checked, setChecked }) => (
          <DropdownMenuCheckboxItem
            key={key}
            checked={checked}
            onCheckedChange={setChecked}
            // Keep the menu open so the change can be seen on the charts behind it.
            onSelect={(event) => event.preventDefault()}
            className="items-start"
          >
            <span className="flex flex-col">
              <span>{label}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

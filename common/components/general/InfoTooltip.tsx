import { useId } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';

import { Tooltip, TooltipContent, TooltipTrigger } from '@/common/components/ui/tooltip';

interface InfoTooltipProps {
  info: string;
  /** What the info is about, to name the button: "About Travel time". */
  title?: string;
  className?: string;
}

export const InfoTooltip = ({ info, title, className }: InfoTooltipProps) => {
  // The tooltip only describes the button while it's open; this copy describes it all the time.
  const descriptionId = useId();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={title ? `About ${title}` : 'More information'}
          aria-describedby={descriptionId}
          className={className}
        >
          <FontAwesomeIcon icon={faCircleInfo} size="sm" className="rounded-sm" aria-hidden />
          <span id={descriptionId} hidden>
            {info}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{info}</TooltipContent>
    </Tooltip>
  );
};

/** A card title with an info pill beside it. */
export const TitleWithInfo = ({ title, info }: { title: string; info: string }) => (
  <span className="inline-flex items-center gap-2">
    {title}
    <InfoTooltip info={info} title={title} className="leading-none text-muted-foreground" />
  </span>
);

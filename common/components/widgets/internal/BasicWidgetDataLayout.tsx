import type { ReactNode } from 'react';
import classNames from 'classnames';
import type { WidgetValueInterface } from '../../../types/basicWidgets';
import type { Line } from '../../../types/lines';
import { LoadingSpinner } from '../../graphics/LoadingSpinner';
import { Delta } from './Delta';

export type LayoutKind = 'total-and-delta' | 'delta-and-percent-change' | 'no-delta';
export type SentimentDirection = 'positiveOnIncrease' | 'negativeOnIncrease';

export type BasicWidgetDataLayoutProps = {
  title: ReactNode;
  analysis: ReactNode;
  widgetValue: WidgetValueInterface;
  sentimentDirection?: SentimentDirection;
  layoutKind?: LayoutKind;
  /** Colors the loading spinner. */
  line?: Line;
};

export const BasicWidgetDataLayout = ({
  title,
  analysis,
  widgetValue,
  layoutKind = 'total-and-delta',
  sentimentDirection = 'negativeOnIncrease',
  line,
}: BasicWidgetDataLayoutProps) => {
  return (
    <>
      <div className={classNames('relative flex')}>
        {widgetValue.value === undefined && <LoadingSpinner isWidget line={line} />}
        <div className={classNames('flex flex-col items-start p-2 tabular-nums')}>
          <p className={classNames('text-muted-foreground text-base')}>{title}</p>
          <div className="flex flex-row items-baseline gap-x-1">
            {widgetValue.getFormattedValue(true)}
          </div>
          <div className="mt-1 flex flex-row items-baseline gap-x-1">
            {layoutKind !== 'no-delta' && (
              <Delta
                widgetValue={widgetValue}
                sentimentDirection={sentimentDirection}
                usePercentChange={layoutKind === 'delta-and-percent-change'}
              />
            )}
            <p
              className={classNames('text-design-subtitleGrey truncate text-xs sm:text-sm')}
              title={typeof analysis === 'string' ? analysis : undefined}
            >
              {analysis}
            </p>
          </div>
        </div>
      </div>
    </>
  );
};

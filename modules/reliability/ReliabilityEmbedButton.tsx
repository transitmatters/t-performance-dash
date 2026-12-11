import { useSearch } from '@tanstack/react-router';
import { EmbedButton } from '../../common/components/buttons/EmbedButton';
import type { ReliabilityEmbedChart } from '../../common/constants/staticRoutes';
import { useLinePage } from '../../common/hooks/usePageParams';
import { getReliabilityEmbedSnippet } from './embed';

/** Copies an `<iframe>` of this Reliability chart, for the route, dates and direction on screen. */
export const ReliabilityEmbedButton = ({ chart }: { chart: ReliabilityEmbedChart }) => {
  const { line, linePath } = useLinePage();
  const query = useSearch({ strict: false });
  return (
    <EmbedButton getSnippet={() => getReliabilityEmbedSnippet(chart, { line, linePath, query })} />
  );
};

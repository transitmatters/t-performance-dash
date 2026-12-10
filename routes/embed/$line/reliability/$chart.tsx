import { createFileRoute, notFound } from '@tanstack/react-router';
import { isReliabilityEmbed } from '../../../../common/constants/staticRoutes';
import { validateReliabilityEmbedSearch } from '../../../../common/utils/searchSchemas';
import { ReliabilityChartEmbed } from '../../../../modules/reliability/ReliabilityChartEmbed';

function ReliabilityChartEmbedPage() {
  const { line, chart } = Route.useParams();
  // beforeLoad 404s any other chart
  if (!isReliabilityEmbed(line, chart)) return null;
  return <ReliabilityChartEmbed chart={chart} />;
}

export const Route = createFileRoute('/embed/$line/reliability/$chart')({
  validateSearch: validateReliabilityEmbedSearch,
  beforeLoad: ({ params }) => {
    if (!isReliabilityEmbed(params.line, params.chart)) throw notFound();
  },
  staticData: { embed: true },
  component: ReliabilityChartEmbedPage,
});

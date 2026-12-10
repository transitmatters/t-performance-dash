import { createFileRoute, notFound } from '@tanstack/react-router';
import { isBusSpeedMapEmbed } from '../../../../common/constants/staticRoutes';
import { validateBusSpeedEmbedSearch } from '../../../../common/utils/searchSchemas';
import { BusSpeedMapEmbed } from '../../../../modules/busspeedmap/BusSpeedMapEmbed';

function BusSpeedMapEmbedPage() {
  const { line, chart } = Route.useParams();
  // beforeLoad 404s any other chart
  if (!isBusSpeedMapEmbed(line, chart)) return null;
  return <BusSpeedMapEmbed chart={chart} />;
}

export const Route = createFileRoute('/embed/$line/speedmap/$chart')({
  validateSearch: validateBusSpeedEmbedSearch,
  beforeLoad: ({ params }) => {
    if (!isBusSpeedMapEmbed(params.line, params.chart)) throw notFound();
  },
  staticData: { embed: true },
  component: BusSpeedMapEmbedPage,
});

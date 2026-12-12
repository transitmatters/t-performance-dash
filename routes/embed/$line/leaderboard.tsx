import { createFileRoute, notFound } from '@tanstack/react-router';
import { LINE_PAGE_LINES } from '../../../common/constants/staticRoutes';
import { validateBusSpeedEmbedSearch } from '../../../common/utils/searchSchemas';
import { RankingsEmbed } from '../../../modules/busspeedmap/leaderboard/RankingsEmbed';

export const Route = createFileRoute('/embed/$line/leaderboard')({
  validateSearch: validateBusSpeedEmbedSearch,
  beforeLoad: ({ params }) => {
    if (!LINE_PAGE_LINES.leaderboard.includes(params.line)) throw notFound();
  },
  staticData: { embed: true },
  component: RankingsEmbed,
});

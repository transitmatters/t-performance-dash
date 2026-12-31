import { createFileRoute } from '@tanstack/react-router';
import { Layout } from '../../common/layouts/layoutTypes';
import { requireLine } from '../../common/utils/lineRoute';
import { validateBusSpeedSearch } from '../../common/utils/searchSchemas';
import { BusSpeedMapDetails } from '../../modules/busspeedmap/BusSpeedMapDetails';
import { SubwaySpeedMapDetails } from '../../modules/subwayspeedmap/SubwaySpeedMapDetails';

const SpeedMapPage = () => {
  const { line } = Route.useParams();
  return line === 'bus' ? <BusSpeedMapDetails /> : <SubwaySpeedMapDetails />;
};

export const Route = createFileRoute('/$line/speedmap')({
  validateSearch: validateBusSpeedSearch,
  beforeLoad: requireLine('speedmap'),
  staticData: { layout: Layout.Dashboard },
  component: SpeedMapPage,
});

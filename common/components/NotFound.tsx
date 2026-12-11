import { useCommandPaletteStore } from '../../modules/commandPalette/store';
import { LandingLayout } from '../layouts/LandingLayout';
import { Link } from './general/Link';
import { Button } from './ui/button';

export const NotFound = () => {
  const openPalette = useCommandPaletteStore((state) => state.setOpen);
  return (
    <LandingLayout>
      <title>Page not found | Data Dashboard</title>
      <div className="flex w-full flex-col items-center gap-3 bg-background px-4 pt-20 pb-24 text-center text-foreground">
        <h1 className="text-xl font-bold">Page not found</h1>
        <p className="text-sm text-muted-foreground">
          The link may be out of date, or the page may have moved.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href="/">Go to the dashboard home</Link>
          </Button>
          <Button variant="outline" onClick={() => openPalette(true)}>
            Search lines and stations
          </Button>
        </div>
      </div>
    </LandingLayout>
  );
};

import { LandingLayout } from '../layouts/LandingLayout';
import { Button } from './ui/button';

/** The router's fallback when a page throws while rendering or loading. */
export const AppError = () => (
  <LandingLayout>
    <title>Error | Data Dashboard</title>
    <div className="flex w-full flex-col items-center gap-3 bg-background px-4 pt-20 pb-24 text-center text-foreground">
      <h1 className="text-xl font-bold">This page hit a problem.</h1>
      <p className="text-sm text-muted-foreground">Reload to try again.</p>
      <div className="mt-2">
        <Button onClick={() => window.location.reload()}>Reload page</Button>
      </div>
    </div>
  </LandingLayout>
);

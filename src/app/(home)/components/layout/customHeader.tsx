'use client';

import { getCustomData, IGNORED_ROUTE_KEYS } from '@/app/lib/routes/customData';
import type { IAppRoute } from '@/app/lib/routes/getRoutes';
import { AppHeader } from '@repo/app-shell';

export default function CustomHeader({ routes }: { routes: IAppRoute[] }) {
  return (
    <AppHeader
      routes={routes}
      resolveRouteMeta={getCustomData}
      ignoredRouteKeys={IGNORED_ROUTE_KEYS}
      className="h-14 px-4"
    />
  );
}

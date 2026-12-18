'use client';

import { IGNORED_ROUTE_KEYS } from '@/app/lib/routes/customData';
import { AppBreadcrumb, type ICustomRoute } from '@repo/app-shell';

export default function Breadcrumb({ routes }: { routes: ICustomRoute[] }) {
  return <AppBreadcrumb routes={routes} ignoredRouteKeys={IGNORED_ROUTE_KEYS} />;
}

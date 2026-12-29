import { AppShell } from '@repo/app-shell';
import { RecoveryProvider } from '@/contexts/RecoveryContext';
import { getAppRoutes } from '../lib/routes/getRoutes';
import Header from './components/layout/customHeader';
import Sidebar from './components/layout/navSidebar';
import { StoreAuthBridge } from './components/StoreAuthBridge';

export default function HomeLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const routes = getAppRoutes();

  return (
    <AppShell
      sidebar={<Sidebar initialRoutes={routes} />}
      header={<Header routes={routes} />}
      beforeShell={<StoreAuthBridge />}
      recoveryWrapper={(shell) => <RecoveryProvider>{shell}</RecoveryProvider>}
    >
      {children}
    </AppShell>
  );
}

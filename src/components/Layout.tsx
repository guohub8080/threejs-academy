import { Outlet } from 'react-router-dom';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import AppSidebar from '@/components/AppSidebar';
import Header from '@/components/Header';

export function Layout() {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="flex min-h-screen flex-col min-w-0 overflow-x-hidden bg-background">
        <Header />
        <main className="flex-1 w-full">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

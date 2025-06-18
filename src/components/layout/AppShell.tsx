'use client';

import React, { useState, useEffect } from 'react';
import { Header } from '@/components/layout/Header';
import { SidebarNav } from '@/components/layout/SidebarNav';
import { NAV_LINKS, APP_NAME } from '@/config/site';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarInset,
  useSidebar,
} from "@/components/ui/sidebar"; // Using ShadCN Sidebar

interface AppShellProps {
  children: React.ReactNode;
  pageTitle?: string;
}

function AppShellContent({ children, pageTitle }: AppShellProps) {
  const { isMobile, state: sidebarState } = useSidebar();
  const isCollapsed = !isMobile && sidebarState === "collapsed";

  return (
    <>
      <Sidebar side="left" variant="sidebar" collapsible="icon">
        <SidebarHeader className="p-4">
          <div className="flex items-center gap-2">
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8 text-primary"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            {!isCollapsed && <h2 className="text-xl font-bold text-primary">{APP_NAME}</h2>}
          </div>
        </SidebarHeader>
        <SidebarContent>
          <ScrollArea className="h-full px-2">
            <SidebarNav navLinks={NAV_LINKS} isCollapsed={isCollapsed} />
          </ScrollArea>
        </SidebarContent>
        <SidebarFooter className="p-4">
          {/* Footer content if any, e.g., version */}
          {!isCollapsed && <p className="text-xs text-muted-foreground">&copy; {new Date().getFullYear()} {APP_NAME}</p>}
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <Header pageTitle={pageTitle} />
        <main className="flex-1 p-4 md:p-6 overflow-auto">
          {children}
        </main>
      </SidebarInset>
    </>
  );
}


export function AppShell({ children, pageTitle }: AppShellProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (isClient && !isLoading && !isAuthenticated) {
      // router.push('/login'); // TODO: Uncomment when login page exists
      console.log("User not authenticated, redirect to login (mocked for now)");
    }
  }, [isAuthenticated, isLoading, router, isClient]);

  if (!isClient || isLoading || !isAuthenticated) { // Keep showing loader until client-side auth check is complete
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }
  
  // Default open state for sidebar can be controlled here, or from cookie via SidebarProvider
  const [sidebarOpen, setSidebarOpen] = useState(true); 
  useEffect(() => {
    const storedSidebarState = document.cookie
      .split('; ')
      .find(row => row.startsWith('sidebar_state='))
      ?.split('=')[1];
    if (storedSidebarState) {
      setSidebarOpen(storedSidebarState === 'true');
    }
  }, []);


  return (
    <SidebarProvider open={sidebarOpen} onOpenChange={setSidebarOpen}>
       <AppShellContent pageTitle={pageTitle}>
         {children}
       </AppShellContent>
    </SidebarProvider>
  );
}
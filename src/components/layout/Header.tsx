
import React from 'react';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationBell } from '@/components/NotificationBell';
import { UserProfileDropdown } from '@/components/UserProfileDropdown';
import { APP_NAME } from '@/config/site';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar'; // Assuming this is correctly exported

interface HeaderProps {
  pageTitle?: string;
}

export function Header({ pageTitle }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between max-w-full px-4 md:px-6">
        <div className="flex items-center gap-2 md:gap-4">
          <div className="md:hidden">
             {/* This assumes SidebarTrigger is designed to work with the ShadCN Sidebar for mobile */}
            <SidebarTrigger />
          </div>
          <Link href="/" className="flex items-center gap-2">
            {/* Optional: Add a logo here */}
            {/* <img src="/logo.svg" alt="ANKA Smart Flow Logo" className="h-6 w-6" /> */}
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6 text-primary"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path></svg>
            <h1 className="text-lg font-bold text-primary hidden sm:block">{APP_NAME}</h1>
          </Link>
          {pageTitle && (
            <>
              <span className="hidden md:block mx-2 text-muted-foreground">|</span>
              <h2 className="text-md font-semibold text-foreground hidden md:block">{pageTitle}</h2>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <NotificationBell />
          <UserProfileDropdown />
        </div>
      </div>
    </header>
  );
}

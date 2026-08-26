
import { AppShell } from '@/components/layout/AppShell';
import React from 'react';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Page title can be passed dynamically from child pages if needed
  // For now, it can be handled within AppShell or individual pages
  return <AppShell>{children}</AppShell>;
}

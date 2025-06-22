'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import type { NavItem } from '@/types';
import { cn } from '@/lib/utils';
import {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubButton,
} from '@/components/ui/sidebar';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { ChevronDownIcon } from 'lucide-react';

interface SidebarNavProps {
  navLinks: NavItem[];
  isCollapsed?: boolean; // From ShadCN Sidebar context
}

export function SidebarNav({ navLinks, isCollapsed }: SidebarNavProps) {
  const pathname = usePathname();
  const { user } = useAuth();

  if (!user) return null;

  const renderNavItem = (item: NavItem, isSubItem = false) => {
    if (!item.roles.includes(user.role)) {
      return null;
    }

    const isActive = item.href === '/' ? pathname === item.href : pathname.startsWith(item.href);

    if (item.children && item.children.length > 0) {
      const isParentActive = item.children.some(child => child.href === '/' ? pathname === child.href : pathname.startsWith(child.href));
      return (
        <SidebarMenuItem key={item.href}>
          <Accordion type="single" collapsible className="w-full" defaultValue={isParentActive ? item.href : undefined}>
            <AccordionItem value={item.href} className="border-b-0">
              <AccordionTrigger
                className={cn(
                  "flex items-center justify-between w-full p-2 rounded-md hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-sm",
                  isParentActive && "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
                  isCollapsed && "h-10 w-10 p-0 justify-center",
                  "data-[state=open]:[&>svg:last-child]:rotate-180"
                )}
                disabled={item.disabled}
                aria-label={item.label}
              >
                 <div className={cn("flex items-center gap-2", isCollapsed && "w-full justify-center")}>
                  <item.icon className={cn("h-5 w-5 shrink-0", isParentActive ? "text-sidebar-primary" : "text-sidebar-foreground/70")} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                 </div>
                 {!isCollapsed &&  <ChevronDownIcon className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200" />}
              </AccordionTrigger>
              <AccordionContent className="pt-1 pb-0">
                {!isCollapsed && (
                  <SidebarMenuSub className="ml-3.5 border-l-sidebar-border"> {/* Updated class for sub-menu styling */}
                    {item.children.map(child => renderNavItem(child, true))}
                  </SidebarMenuSub>
                )}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </SidebarMenuItem>
      );
    }

    const ButtonComponent = isSubItem ? SidebarMenuSubButton : SidebarMenuButton;

    return (
      <SidebarMenuItem key={item.href}>
        <ButtonComponent
          asChild
          isActive={isActive}
          disabled={item.disabled}
          tooltip={isCollapsed ? item.label : undefined}
          className={cn(isSubItem && "pl-6", isCollapsed && "h-10 w-10 p-0 justify-center")} // Indent sub-items
        >
          <Link href={item.href} target={item.external ? '_blank' : undefined} className={cn(isCollapsed && "flex justify-center w-full")}>
            <item.icon className={cn("h-5 w-5 shrink-0", isActive ? "text-sidebar-primary" : "text-sidebar-foreground/70")} />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </Link>
        </ButtonComponent>
      </SidebarMenuItem>
    );
  };

  return (
    <SidebarMenu>
      {navLinks.map(item => renderNavItem(item))}
    </SidebarMenu>
  );
}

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
import { ChevronDownIcon, ChevronRight } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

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

    // Handle items with children (Collapsible sections like Tickets, Admin)
    if (item.children && item.children.length > 0) {
      const isParentActive = item.children.some(child => child.href === '/' ? pathname === child.href : pathname.startsWith(child.href));
      
      // When Collapsed: Show as a Dropdown Menu
      if (isCollapsed) {
        return (
          <SidebarMenuItem key={item.href}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  isActive={isActive || isParentActive}
                  tooltip={item.label}
                  className="h-10 w-10 p-0 justify-center group relative"
                >
                  <item.icon className={cn(
                    "h-5 w-5 shrink-0 transition-colors", 
                    (isActive || isParentActive) ? "text-sidebar-primary" : "text-sidebar-foreground/70 group-hover:text-sidebar-foreground"
                  )} />
                  {/* Subtle indicator that this icon has sub-items */}
                  <div className="absolute right-0.5 top-1/2 -translate-y-1/2 opacity-30 group-hover:opacity-100 transition-opacity">
                    <ChevronRight className="h-2.5 w-2.5" />
                  </div>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="start" sideOffset={12} className="w-56 shadow-xl border-sidebar-border">
                <DropdownMenuLabel className="flex items-center gap-2 py-2.5 bg-muted/30">
                   <item.icon className="h-4 w-4 text-primary" />
                   <span className="font-semibold">{item.label}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {item.children.map(child => (
                  <DropdownMenuItem key={child.href} asChild>
                    <Link href={child.href} className="flex items-center gap-2 cursor-pointer py-2 hover:bg-sidebar-accent/50">
                      <child.icon className={cn(
                        "h-4 w-4",
                        pathname.startsWith(child.href) ? "text-primary" : "opacity-70"
                      )} />
                      <span className={cn(pathname.startsWith(child.href) && "font-medium text-primary")}>
                        {child.label}
                      </span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        );
      }

      // When Expanded: Standard Accordion behavior
      return (
        <SidebarMenuItem key={item.href}>
          <Accordion type="single" collapsible className="w-full" defaultValue={isParentActive ? item.href : undefined}>
            <AccordionItem value={item.href} className="border-b-0">
              <AccordionTrigger
                className={cn(
                  "flex items-center justify-between w-full p-2 rounded-md hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-sm",
                  isParentActive && "bg-sidebar-accent/50 text-sidebar-accent-foreground font-medium",
                  "data-[state=open]:[&>svg:last-child]:rotate-180"
                )}
                disabled={item.disabled}
                aria-label={item.label}
              >
                 <div className="flex items-center gap-2">
                  <item.icon className={cn("h-5 w-5 shrink-0", isParentActive ? "text-sidebar-primary" : "text-sidebar-foreground/70")} />
                  <span className="truncate">{item.label}</span>
                 </div>
                 <ChevronDownIcon className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200" />
              </AccordionTrigger>
              <AccordionContent className="pt-1 pb-0">
                <SidebarMenuSub className="ml-3.5 border-l border-sidebar-border">
                  {item.children.map(child => renderNavItem(child, true))}
                </SidebarMenuSub>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </SidebarMenuItem>
      );
    }

    // Standard Nav Item (no children)
    const ButtonComponent = isSubItem ? SidebarMenuSubButton : SidebarMenuButton;

    return (
      <SidebarMenuItem key={item.href}>
        <ButtonComponent
          asChild
          isActive={isActive}
          disabled={item.disabled}
          tooltip={isCollapsed ? item.label : undefined}
          className={cn(
            isSubItem && "pl-6", 
            isCollapsed && "h-10 w-10 p-0 justify-center"
          )}
        >
          <Link href={item.href} target={item.external ? '_blank' : undefined} className={cn(isCollapsed && "flex justify-center w-full")}>
            <item.icon className={cn(
              "h-5 w-5 shrink-0 transition-colors", 
              isActive ? "text-sidebar-primary" : "text-sidebar-foreground/70"
            )} />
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

import type { NavItem, Role } from '@/types';
import { LayoutDashboard, TicketPlus, Settings, Users, Group, ListChecks, Bell, BarChart3, UserCircle, LifeBuoy, FileText, Search, Home } from 'lucide-react';

export const APP_NAME = 'ANKA Smart Flow';

export const ALL_ROLES: Role[] = ['Agent', 'Supervisor', 'Admin', 'Owner'];
export const ADMIN_ROLES: Role[] = ['Admin', 'Owner'];
export const SUPERVISOR_ROLES: Role[] = ['Supervisor', 'Admin', 'Owner'];

export const NAV_LINKS: NavItem[] = [
  { label: 'Dashboard', href: '/app', icon: LayoutDashboard, roles: ALL_ROLES },
  { label: 'Overview', href: '/app/overview', icon: Home, roles: ALL_ROLES },
  { label: 'Create Ticket', href: '/app/tickets/new', icon: TicketPlus, roles: ['Agent', 'Supervisor', 'Admin', 'Owner'] },
  {
    label: 'Tickets',
    href: '/app/tickets',
    icon: FileText,
    roles: ALL_ROLES,
    children: [
      { label: 'My Created Tickets', href: '/app/tickets/my-created', icon: ListChecks, roles: ALL_ROLES },
      { label: 'Unassigned Pool', href: '/app/tickets/unassigned', icon: Search, roles: ['Agent', 'Supervisor', 'Admin', 'Owner'] },
      { label: 'All Tickets', href: '/app/tickets/all', icon: ListChecks, roles: SUPERVISOR_ROLES },
    ],
  },
  { label: 'Notifications', href: '/app/notifications', icon: Bell, roles: ALL_ROLES },
  {
    label: 'Admin',
    href: '/app/admin',
    icon: Settings,
    roles: ADMIN_ROLES, 
    children: [
      { label: 'User Management', href: '/app/admin/users', icon: Users, roles: ADMIN_ROLES },
      { label: 'CTI Mappings', href: '/app/admin/cti-mappings', icon: ListChecks, roles: ADMIN_ROLES },
      { label: 'System Lists', href: '/app/admin/settings', icon: ListChecks, roles: ADMIN_ROLES },
      { label: 'Reports', href: '/app/admin/reports', icon: BarChart3, roles: ADMIN_ROLES, disabled: true },
    ],
  },
];

export const USER_NAV_LINKS: NavItem[] = [
   { label: 'Profile', href: '/app/profile', icon: UserCircle, roles: ALL_ROLES },
   { label: 'Help', href: '/app/help', icon: LifeBuoy, roles: ALL_ROLES, disabled: true },
];

export const TICKET_REASONS = ['Login Issue', 'Payment Failed', 'Software Bug', 'How-to Question', 'Service Outage', 'Missing Items'];
export const TICKET_STATUSES: string[] = ['New', 'Open', 'Pending', 'On Hold', 'Resolved', 'Closed', 'Assigned']; // Added 'Assigned' from image

// Adding mock workgroups here if they are generally used, or they can be fetched from Firestore
export const MOCK_WORKGROUPS = ['Delivery & Assembly', 'Technical Support', 'Billing Questions', 'General Inquiry', 'Product Experts', 'Support Team Alpha', 'Billing Crew', 'Tech Ops'];

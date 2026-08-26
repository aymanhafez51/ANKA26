export type Role = 'Agent' | 'Supervisor' | 'Admin' | 'Owner';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId?: string | null; // ID of the company
  workgroup?: string | null; // ID of the workgroup
  location?: string | null;
  status: 'Active' | 'Inactive';
  createdAt: any; // ISO date string or ServerTimestamp
  updatedAt?: any; // ISO date string or ServerTimestamp
  avatar?: string; // URL to avatar image
}

export type TicketStatus =
  | 'Open'
  | 'On Hold'
  | 'Resolved'
  | 'Closed';

export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type CustomerSatisfactionStatus =
  | 'Satisfied'
  | 'Not Satisfied'
  | 'Not Reachable'
  | null;

export interface TicketAttachment {
  id: string;
  name: string;
  type: string;
  size: number;
  downloadURL: string;
  storagePath: string;
  uploadedAt: string; // ISO date string
}

export interface TicketComment {
  id: string;
  userId: string; // ID of user who commented
  userName: string;
  comment: string;
  createdAt: any; // Firestore ServerTimestamp on write, string (ISO) on read
  isInternal: boolean;
  type?: 'comment' | 'status_change' | 'assignment_change' | 'attachment_added' | 'system_event'; // To differentiate history entry types
}

export interface Ticket {
  id: string; // Firestore document ID
  customerName: string;
  customerPhone: string;
  description: string;
  category: string;
  type: string;
  reason: string;
  orderNumber?: string;
  articleNumber?: string;
  source: string;
  serviceProduct: string;
  address?: string;
  status: TicketStatus;
  priority: TicketPriority;
  companyId: string; // Added for multi-tenancy
  assignedToUserId?: string | null;
  assignedToUserName?: string | null;
  assignedToWorkgroupId?: string | null;
  createdByUserId: string;
  createdByUserName?: string;
  createdAt: any; // Firestore ServerTimestamp on write, string (ISO) on read
  updatedAt: any; // Firestore ServerTimestamp on write, string (ISO) on read
  resolvedAt?: string | null; // ISO date string
  closedAt?: string | null; // ISO date string
  slaDueDate?: string | null; // ISO date string
  slaStatus: 'On Track' | 'At Risk' | 'Breached' | 'Met' | null;
  attachments: TicketAttachment[];
  history: TicketComment[];
  customerSatisfaction?: CustomerSatisfactionStatus;
  closerFeedback?: string;
}

export interface Notification {
  id: string;
  userId: string; // ID of the user this notification is for
  title: string;
  description: string;
  createdAt: any; // Firestore ServerTimestamp on write, string (ISO) on read
  isRead: boolean;
  link?: string;
  type: 'ticket' | 'system' | 'user';
}

export interface Workgroup {
  id: string;
  name: string;
  companyId: string;
  description?: string | null;
  memberIds: string[]; // IDs of users in this workgroup
  createdAt?: any;
  updatedAt?: any;
}

export interface CTIMapping {
  id: string; // Firestore document ID
  reason: string;
  category: string;
  type: string;
  companyId: string;
  defaultWorkgroupId?: string | null;
  slaDurationHours?: number | null;
  breachEscalationEmail?: string | null;
  createdAt?: any; // Firestore ServerTimestamp
  updatedAt?: any; // Firestore ServerTimestamp
}

export interface Company {
  id: string;
  name: string;
  domain?: string | null;
  address?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  status: 'Active' | 'Inactive';
  createdAt: any;
  updatedAt: any;
}

export interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: Role[];
  children?: NavItem[];
  disabled?: boolean;
  external?: boolean;
}

export interface TicketSourceItem {
    id: string;
    name: string;
    companyId: string;
    createdAt?: any;
    updatedAt?: any;
}

export interface TicketServiceProductItem {
    id: string;
    name: string;
    companyId: string;
    createdAt?: any;
    updatedAt?: any;
}

export interface TicketCategoryItem {
    id: string;
    name: string;
    companyId: string;
    createdAt?: any;
    updatedAt?: any;
}

export interface TicketTypeItem {
    id: string;
    name: string;
    companyId: string;
    createdAt?: any;
    updatedAt?: any;
}

export interface LocationItem {
    id: string;
    name: string;
    companyId: string;
    createdAt?: any;
    updatedAt?: any;
}

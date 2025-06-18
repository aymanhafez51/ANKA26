
export type Role = 'Agent' | 'Supervisor' | 'Admin' | 'Owner';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  workgroup?: string; // ID of the workgroup
  location?: string; // Added location field
  status: 'Active' | 'Inactive';
  createdAt: string; // ISO date string
  avatar?: string; // URL to avatar image
}

export type TicketStatus =
  | 'New'
  | 'Open'
  | 'Pending'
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
  id: string; // Or use filename as id if unique within ticket context
  name: string;
  type: string;
  size: number;
  downloadURL: string;
  storagePath: string; // Full path in Firebase Storage
  uploadedAt: string; // ISO date string
}

export interface TicketComment {
  id: string;
  userId: string; // ID of user who commented
  userName: string;
  comment: string;
  createdAt: string; // ISO date string
  isInternal: boolean;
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
  source: string; // e.g., 'Email', 'Phone', 'Web Form'
  serviceProduct: string;
  address?: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignedToUserId?: string | null; // ID of assigned agent
  assignedToWorkgroupId?: string | null; // ID of assigned workgroup
  createdByUserId: string;
  createdAt: any; // Firestore ServerTimestamp
  updatedAt: any; // Firestore ServerTimestamp
  resolvedAt?: string | null; // ISO date string
  closedAt?: string | null; // ISO date string
  slaDueDate?: string | null; // ISO date string
  slaStatus: 'On Track' | 'At Risk' | 'Breached' | 'Met' | null;
  attachments: TicketAttachment[]; // Array of attachment metadata
  history: TicketComment[]; // Simplified activity log as comments
  customerSatisfaction?: CustomerSatisfactionStatus;
  closerFeedback?: string;
}

export interface Notification {
  id: string;
  title: string;
  description: string;
  createdAt: string; // ISO date string
  isRead: boolean;
  link?: string; // Link to relevant page, e.g., ticket detail
  type: 'ticket' | 'system' | 'user';
}

export interface Workgroup {
  id: string;
  name: string;
  description?: string;
  memberIds: string[]; // IDs of users in this workgroup
}

export interface CTIMapping {
  id: string;
  reason: string;
  category: string;
  type: string;
  defaultWorkgroupId?: string;
  slaDurationHours?: number; // Overrides global/category SLA
  breachEscalationEmail?: string;
}

export interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  roles: Role[]; // Roles that can see this nav item
  children?: NavItem[]; // For sub-menus
  disabled?: boolean;
  external?: boolean; // Added for completeness if needed
}


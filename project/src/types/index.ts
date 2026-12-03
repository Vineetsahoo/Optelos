export type UserRole = 'admin' | 'manager' | 'analyst' | 'viewer';

export type Permission =
  | 'view_dashboard'
  | 'view_inventory'
  | 'view_recommendations'
  | 'approve_optimizations'
  | 'execute_playbooks'
  | 'manage_settings'
  | 'manage_users'
  | 'view_audit_logs';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  permissions: Permission[];
  createdAt: Date;
  lastLoginAt?: Date;
  isActive: boolean;
}

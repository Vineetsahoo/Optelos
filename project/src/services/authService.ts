import { User, UserRole, Permission, AuditLog } from '../types';

export interface IAuthService {
  login(email: string, password: string): Promise<{ user: User; token: string }>;
  logout(): Promise<void>;
  register(userData: RegisterUserData): Promise<User>;
  refreshToken(): Promise<string>;
  getCurrentUser(): Promise<User | null>;
  updateProfile(userId: string, updates: Partial<User>): Promise<User>;
}

export interface RegisterUserData {
  email: string;
  name: string;
  password: string;
  role?: UserRole;
}

export interface IPermissionService {
  hasPermission(user: User, permission: Permission): boolean;
  getRolePermissions(role: UserRole): Permission[];
  checkResourceAccess(user: User, resourceId: string, action: string): boolean;
}

export interface IAuditService {
  logAction(userId: string, action: string, resource: string, details?: any): Promise<void>;
  getAuditLogs(filters?: AuditLogFilters): Promise<AuditLog[]>;
  generateAuditReport(startDate: Date, endDate: Date): Promise<AuditReport>;
}

export interface AuditLogFilters {
  userId?: string;
  action?: string;
  resource?: string;
  startDate?: Date;
  endDate?: Date;
  outcome?: 'success' | 'failure';
}

export interface AuditReport {
  period: { start: Date; end: Date };
  totalActions: number;
  successfulActions: number;
  failedActions: number;
  topUsers: Array<{ userId: string; actionCount: number }>;
  topActions: Array<{ action: string; count: number }>;
  securityEvents: AuditLog[];
  riskScore: number;
}

export class AuthService implements IAuthService {
  private tokenKey = 'auth_token';
  private userKey = 'current_user';

  constructor(private _apiUrl: string = '/api/auth') {
    // apiUrl parameter for future API integration
  }

  async login(email: string, password: string): Promise<{ user: User; token: string }> {
    try {
      // Mock authentication - In production, this would call the backend API
      if (this.isValidCredentials(email, password)) {
        const user = this.getMockUser(email);
        const token = this.generateMockToken(user);
        
        // Store in localStorage
        localStorage.setItem(this.tokenKey, token);
        localStorage.setItem(this.userKey, JSON.stringify(user));
        
        return { user, token };
      } else {
        throw new Error('Invalid credentials');
      }
    } catch (error) {
      throw new Error('Authentication failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  async logout(): Promise<void> {
    try {
      // Clear local storage
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.userKey);
      
      // In production, would call API to invalidate token
      console.log('User logged out successfully');
    } catch (error) {
      console.error('Logout error:', error);
      // Force clear even if API call fails
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.userKey);
    }
  }

  async register(userData: RegisterUserData): Promise<User> {
    try {
      // Mock registration - In production, this would call the backend API
      const user: User = {
        id: `user_${Date.now()}`,
        email: userData.email,
        name: userData.name,
        role: userData.role || 'analyst',
        permissions: this.getRolePermissions(userData.role || 'analyst'),
        createdAt: new Date(),
        isActive: true
      };

      return user;
    } catch (error) {
      throw new Error('Registration failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  async refreshToken(): Promise<string> {
    try {
      const currentToken = localStorage.getItem(this.tokenKey);
      if (!currentToken) {
        throw new Error('No token found');
      }

      // Mock token refresh - In production, would call API
      const user = await this.getCurrentUser();
      if (!user) {
        throw new Error('Invalid token');
      }

      const newToken = this.generateMockToken(user);
      localStorage.setItem(this.tokenKey, newToken);
      
      return newToken;
    } catch (error) {
      throw new Error('Token refresh failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  async getCurrentUser(): Promise<User | null> {
    try {
      const token = localStorage.getItem(this.tokenKey);
      const userStr = localStorage.getItem(this.userKey);
      
      if (!token || !userStr) {
        return null;
      }

      const user = JSON.parse(userStr) as User;
      
      // Validate token (mock validation)
      if (this.isTokenValid(token)) {
        return user;
      }
      
      return null;
    } catch (error) {
      console.error('Get current user error:', error);
      return null;
    }
  }

  async updateProfile(userId: string, updates: Partial<User>): Promise<User> {
    try {
      const currentUser = await this.getCurrentUser();
      if (!currentUser || currentUser.id !== userId) {
        throw new Error('Unauthorized');
      }

      const updatedUser = { ...currentUser, ...updates };
      localStorage.setItem(this.userKey, JSON.stringify(updatedUser));
      
      return updatedUser;
    } catch (error) {
      throw new Error('Profile update failed: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  private isValidCredentials(email: string, password: string): boolean {
    // Mock credential validation
    return email.includes('@') && password.length >= 6;
  }

  private getMockUser(email: string): User {
    const roleMap: Record<string, UserRole> = {
      'admin@company.com': 'admin',
      'manager@company.com': 'manager',
      'analyst@company.com': 'analyst'
    };

    const role = roleMap[email] || 'viewer';
    
    return {
      id: `user_${email.split('@')[0]}`,
      email,
      name: email.split('@')[0].replace('.', ' ').toUpperCase(),
      role,
      permissions: this.getRolePermissions(role),
      createdAt: new Date(),
      lastLoginAt: new Date(),
      isActive: true
    };
  }

  private generateMockToken(user: User): string {
    const payload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      exp: Date.now() + (24 * 60 * 60 * 1000) // 24 hours
    };
    
    return btoa(JSON.stringify(payload));
  }

  private isTokenValid(token: string): boolean {
    try {
      const payload = JSON.parse(atob(token));
      return payload.exp > Date.now();
    } catch {
      return false;
    }
  }

  private getRolePermissions(role: UserRole): Permission[] {
    const permissions: Record<UserRole, Permission[]> = {
      admin: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations',
        'approve_optimizations',
        'execute_playbooks',
        'manage_settings',
        'manage_users',
        'view_audit_logs'
      ],
      manager: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations',
        'approve_optimizations',
        'execute_playbooks',
        'manage_settings',
        'view_audit_logs'
      ],
      analyst: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations',
        'approve_optimizations',
        'view_audit_logs'
      ],
      viewer: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations'
      ]
    };

    return permissions[role] || [];
  }
}

export class PermissionService implements IPermissionService {
  hasPermission(user: User, permission: Permission): boolean {
    return user.permissions.includes(permission);
  }

  getRolePermissions(role: UserRole): Permission[] {
    const permissions: Record<UserRole, Permission[]> = {
      admin: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations',
        'approve_optimizations',
        'execute_playbooks',
        'manage_settings',
        'manage_users',
        'view_audit_logs'
      ],
      manager: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations',
        'approve_optimizations',
        'execute_playbooks',
        'manage_settings',
        'view_audit_logs'
      ],
      analyst: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations',
        'approve_optimizations',
        'view_audit_logs'
      ],
      viewer: [
        'view_dashboard',
        'view_inventory',
        'view_recommendations'
      ]
    };

    return permissions[role] || [];
  }

  checkResourceAccess(user: User, _resourceId: string, action: string): boolean {
    // Basic access control logic
    switch (action) {
      case 'read':
        return this.hasPermission(user, 'view_inventory');
      case 'execute':
        return this.hasPermission(user, 'execute_playbooks');
      case 'approve':
        return this.hasPermission(user, 'approve_optimizations');
      case 'delete':
        return user.role === 'admin';
      default:
        return false;
    }
  }
}

export class AuditService implements IAuditService {
  private logs: AuditLog[] = [];

  async logAction(userId: string, action: string, resource: string, details?: any): Promise<void> {
    try {
      const auditLog: AuditLog = {
        id: `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId,
        action,
        resource,
        resourceId: details?.resourceId,
        timestamp: new Date(),
        ipAddress: '127.0.0.1', // Would get from request in production
        userAgent: navigator.userAgent,
        outcome: details?.outcome || 'success',
        details: details || {}
      };

      this.logs.push(auditLog);
      
      // In production, would send to backend
      console.log('Audit log created:', auditLog);
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }

  async getAuditLogs(filters?: AuditLogFilters): Promise<AuditLog[]> {
    let filteredLogs = [...this.logs];

    if (filters) {
      if (filters.userId) {
        filteredLogs = filteredLogs.filter(log => log.userId === filters.userId);
      }
      
      if (filters.action) {
        filteredLogs = filteredLogs.filter(log => log.action.includes(filters.action!));
      }
      
      if (filters.resource) {
        filteredLogs = filteredLogs.filter(log => log.resource.includes(filters.resource!));
      }
      
      if (filters.startDate) {
        filteredLogs = filteredLogs.filter(log => log.timestamp >= filters.startDate!);
      }
      
      if (filters.endDate) {
        filteredLogs = filteredLogs.filter(log => log.timestamp <= filters.endDate!);
      }
      
      if (filters.outcome) {
        filteredLogs = filteredLogs.filter(log => log.outcome === filters.outcome);
      }
    }

    return filteredLogs.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  async generateAuditReport(startDate: Date, endDate: Date): Promise<AuditReport> {
    const logs = await this.getAuditLogs({ startDate, endDate });
    
    const totalActions = logs.length;
    const successfulActions = logs.filter(log => log.outcome === 'success').length;
    const failedActions = totalActions - successfulActions;

    // Top users by action count
    const userActionCounts = logs.reduce((acc, log) => {
      acc[log.userId] = (acc[log.userId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topUsers = Object.entries(userActionCounts)
      .map(([userId, actionCount]) => ({ userId, actionCount }))
      .sort((a, b) => b.actionCount - a.actionCount)
      .slice(0, 10);

    // Top actions
    const actionCounts = logs.reduce((acc, log) => {
      acc[log.action] = (acc[log.action] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const topActions = Object.entries(actionCounts)
      .map(([action, count]) => ({ action, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Security events (failed logins, unauthorized access, etc.)
    const securityEvents = logs.filter(log => 
      log.outcome === 'failure' || 
      log.action.includes('login') || 
      log.action.includes('unauthorized')
    );

    // Calculate risk score based on failed actions and security events
    const failureRate = totalActions > 0 ? (failedActions / totalActions) * 100 : 0;
    const securityEventRate = totalActions > 0 ? (securityEvents.length / totalActions) * 100 : 0;
    const riskScore = Math.min(100, Math.round(failureRate + securityEventRate));

    return {
      period: { start: startDate, end: endDate },
      totalActions,
      successfulActions,
      failedActions,
      topUsers,
      topActions,
      securityEvents,
      riskScore
    };
  }
}

// Multi-Factor Authentication Service
export class MFAService {
  async enableMFA(userId: string): Promise<{ qrCode: string; backupCodes: string[] }> {
    // Mock MFA setup
    const secret = this.generateSecret();
    const qrCode = this.generateQRCode(userId, secret);
    const backupCodes = this.generateBackupCodes();

    return { qrCode, backupCodes };
  }

  async verifyMFA(_userId: string, code: string): Promise<boolean> {
    // Mock MFA verification
    return code.length === 6 && /^\d+$/.test(code);
  }

  async disableMFA(_userId: string, password: string): Promise<boolean> {
    // Mock MFA disable
    return password.length >= 6;
  }

  private generateSecret(): string {
    return Array.from({ length: 16 }, () => 
      Math.floor(Math.random() * 36).toString(36)
    ).join('').toUpperCase();
  }

  private generateQRCode(userId: string, secret: string): string {
    // Mock QR code URL
    return `https://api.qrserver.com/v1/create-qr-code/?data=otpauth://totp/CloudOptimizer:${userId}?secret=${secret}&issuer=CloudOptimizer`;
  }

  private generateBackupCodes(): string[] {
    return Array.from({ length: 10 }, () => 
      Math.random().toString(36).substr(2, 8).toUpperCase()
    );
  }
}

// Session Management
export class SessionService {
  private sessions: Map<string, SessionData> = new Map();

  createSession(userId: string): string {
    const sessionId = this.generateSessionId();
    const session: SessionData = {
      id: sessionId,
      userId,
      createdAt: new Date(),
      lastActivity: new Date(),
      ipAddress: '127.0.0.1',
      userAgent: navigator.userAgent,
      isActive: true
    };

    this.sessions.set(sessionId, session);
    return sessionId;
  }

  validateSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session || !session.isActive) {
      return false;
    }

    // Check for session timeout (24 hours)
    const now = new Date();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    
    if (now.getTime() - session.lastActivity.getTime() > maxAge) {
      this.invalidateSession(sessionId);
      return false;
    }

    // Update last activity
    session.lastActivity = now;
    return true;
  }

  invalidateSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isActive = false;
    }
  }

  getUserSessions(userId: string): SessionData[] {
    return Array.from(this.sessions.values()).filter(
      session => session.userId === userId && session.isActive
    );
  }

  private generateSessionId(): string {
    return `sess_${Date.now()}_${Math.random().toString(36).substr(2, 16)}`;
  }
}

interface SessionData {
  id: string;
  userId: string;
  createdAt: Date;
  lastActivity: Date;
  ipAddress: string;
  userAgent: string;
  isActive: boolean;
}

// Security utilities
export class SecurityUtils {
  static sanitizeInput(input: string): string {
    return input
      .replace(/[<>]/g, '') // Remove potential XSS
      .replace(/['"]/g, '') // Remove quotes
      .trim();
  }

  static validatePassword(password: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    if (password.length < 8) {
      errors.push('Password must be at least 8 characters long');
    }
    
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }
    
    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }
    
    if (!/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }
    
    if (!/[!@#$%^&*]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    return { valid: errors.length === 0, errors };
  }

  static hashPassword(password: string): string {
    // Mock password hashing - In production, use bcrypt or similar
    let hash = 0;
    for (let i = 0; i < password.length; i++) {
      const char = password.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(16);
  }

  static generateCSRFToken(): string {
    return Array.from({ length: 32 }, () => 
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
  }
}
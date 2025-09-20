import { create } from 'zustand';
import { 
  CloudProvider, 
  CloudResource, 
  AIRecommendation, 
  AnsiblePlaybook, 
  PlaybookExecution, 
  Alert, 
  CostMetric,
  User 
} from '../types';

// Main application store
interface AppState {
  // UI State
  activeSection: string;
  isLoading: boolean;
  error: string | null;
  theme: 'light' | 'dark' | 'auto';
  
  // User State
  user: User | null;
  isAuthenticated: boolean;
  
  // Cloud Resources
  resources: CloudResource[];
  selectedProvider: CloudProvider | 'all';
  
  // AI Recommendations
  recommendations: AIRecommendation[];
  recommendationFilter: 'all' | 'high' | 'medium' | 'low';
  
  // Playbooks
  playbooks: AnsiblePlaybook[];
  executions: PlaybookExecution[];
  
  // Monitoring
  alerts: Alert[];
  costMetrics: CostMetric[];
  
  // Actions
  setActiveSection: (section: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  setTheme: (theme: 'light' | 'dark' | 'auto') => void;
  setUser: (user: User | null) => void;
  setResources: (resources: CloudResource[]) => void;
  setSelectedProvider: (provider: CloudProvider | 'all') => void;
  setRecommendations: (recommendations: AIRecommendation[]) => void;
  setRecommendationFilter: (filter: 'all' | 'high' | 'medium' | 'low') => void;
  addAlert: (alert: Alert) => void;
  updateCostMetrics: (metrics: CostMetric[]) => void;
}

export const useAppStore = create<AppState>((set: any) => ({
  // Initial state
  activeSection: 'dashboard',
  isLoading: false,
  error: null,
  theme: 'auto',
  user: null,
  isAuthenticated: false,
  resources: [],
  selectedProvider: 'all',
  recommendations: [],
  recommendationFilter: 'all',
  playbooks: [],
  executions: [],
  alerts: [],
  costMetrics: [],

  // Actions
  setActiveSection: (section: string) => set({ activeSection: section }),
  setLoading: (loading: boolean) => set({ isLoading: loading }),
  setError: (error: string | null) => set({ error }),
  setTheme: (theme: 'light' | 'dark' | 'auto') => set({ theme }),
  setUser: (user: User | null) => set({ user, isAuthenticated: !!user }),
  setResources: (resources: CloudResource[]) => set({ resources }),
  setSelectedProvider: (provider: CloudProvider | 'all') => set({ selectedProvider: provider }),
  setRecommendations: (recommendations: AIRecommendation[]) => set({ recommendations }),
  setRecommendationFilter: (filter: 'all' | 'high' | 'medium' | 'low') => set({ recommendationFilter: filter }),
  addAlert: (alert: Alert) => set((state: AppState) => ({ alerts: [...state.alerts, alert] })),
  updateCostMetrics: (metrics: CostMetric[]) => set({ costMetrics: metrics }),
}));

// Cloud provider credentials store
interface CloudCredentialsState {
  credentials: Record<CloudProvider, any>;
  connectionStatus: Record<CloudProvider, 'connected' | 'disconnected' | 'connecting' | 'error'>;
  
  updateCredentials: (provider: CloudProvider, credentials: any) => void;
  setConnectionStatus: (provider: CloudProvider, status: 'connected' | 'disconnected' | 'connecting' | 'error') => void;
}

export const useCloudCredentialsStore = create<CloudCredentialsState>((set: any) => ({
  credentials: {
    aws: null,
    azure: null,
    gcp: null,
    digitalocean: null
  },
  connectionStatus: {
    aws: 'disconnected',
    azure: 'disconnected',
    gcp: 'disconnected',
    digitalocean: 'disconnected'
  },
  
  updateCredentials: (provider: CloudProvider, credentials: any) => 
    set((state: CloudCredentialsState) => ({
      credentials: { ...state.credentials, [provider]: credentials }
    })),
    
  setConnectionStatus: (provider: CloudProvider, status: 'connected' | 'disconnected' | 'connecting' | 'error') =>
    set((state: CloudCredentialsState) => ({
      connectionStatus: { ...state.connectionStatus, [provider]: status }
    }))
}));

// Dashboard metrics store
interface DashboardState {
  totalCost: number;
  monthlySavings: number;
  optimizationScore: number;
  resourceCount: number;
  
  // Filters and view options
  timeRange: '7d' | '30d' | '90d' | '1y';
  chartType: 'line' | 'bar' | 'pie';
  
  updateMetrics: (metrics: {
    totalCost: number;
    monthlySavings: number;
    optimizationScore: number;
    resourceCount: number;
  }) => void;
  setTimeRange: (range: '7d' | '30d' | '90d' | '1y') => void;
  setChartType: (type: 'line' | 'bar' | 'pie') => void;
}

export const useDashboardStore = create<DashboardState>((set: any) => ({
  totalCost: 0,
  monthlySavings: 0,
  optimizationScore: 0,
  resourceCount: 0,
  timeRange: '30d',
  chartType: 'line',
  
  updateMetrics: (metrics: {
    totalCost: number;
    monthlySavings: number;
    optimizationScore: number;
    resourceCount: number;
  }) => set(metrics),
  setTimeRange: (range: '7d' | '30d' | '90d' | '1y') => set({ timeRange: range }),
  setChartType: (type: 'line' | 'bar' | 'pie') => set({ chartType: type })
}));

// Notifications store
interface NotificationState {
  notifications: Array<{
    id: string;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
    timestamp: Date;
    read: boolean;
    autoClose?: boolean;
  }>;
  
  addNotification: (notification: Omit<NotificationState['notifications'][0], 'id' | 'timestamp' | 'read'>) => void;
  markAsRead: (id: string) => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;
}

export const useNotificationStore = create<NotificationState>((set: any) => ({
  notifications: [],
  
  addNotification: (notification: Omit<NotificationState['notifications'][0], 'id' | 'timestamp' | 'read'>) =>
    set((state: NotificationState) => ({
      notifications: [
        {
          ...notification,
          id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          timestamp: new Date(),
          read: false
        },
        ...state.notifications
      ]
    })),
    
  markAsRead: (id: string) =>
    set((state: NotificationState) => ({
      notifications: state.notifications.map((n: NotificationState['notifications'][0]) =>
        n.id === id ? { ...n, read: true } : n
      )
    })),
    
  removeNotification: (id: string) =>
    set((state: NotificationState) => ({
      notifications: state.notifications.filter((n: NotificationState['notifications'][0]) => n.id !== id)
    })),
    
  clearAll: () => set({ notifications: [] })
}));

// Settings store
interface SettingsState {
  preferences: {
    theme: 'light' | 'dark';
    autoRefresh: boolean;
    refreshInterval: number;
    defaultTimeRange: '7d' | '30d' | '90d' | '1y';
    enableNotifications: boolean;
    enableSounds: boolean;
  };
  
  apiConfig: {
    baseUrl: string;
    timeout: number;
    retryAttempts: number;
  };
  
  updatePreferences: (preferences: Partial<SettingsState['preferences']>) => void;
  updateApiConfig: (config: Partial<SettingsState['apiConfig']>) => void;
  resetToDefaults: () => void;
}

const defaultPreferences = {
  theme: 'dark' as const,
  autoRefresh: true,
  refreshInterval: 300000, // 5 minutes
  defaultTimeRange: '30d' as const,
  enableNotifications: true,
  enableSounds: false
};

const defaultApiConfig = {
  baseUrl: import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000',
  timeout: 30000,
  retryAttempts: 3
};

export const useSettingsStore = create<SettingsState>((set: any) => ({
  preferences: defaultPreferences,
  apiConfig: defaultApiConfig,
  
  updatePreferences: (preferences: Partial<SettingsState['preferences']>) =>
    set((state: SettingsState) => ({
      preferences: { ...state.preferences, ...preferences }
    })),
    
  updateApiConfig: (config: Partial<SettingsState['apiConfig']>) =>
    set((state: SettingsState) => ({
      apiConfig: { ...state.apiConfig, ...config }
    })),
    
  resetToDefaults: () =>
    set({
      preferences: defaultPreferences,
      apiConfig: defaultApiConfig
    })
}));

// WebSocket connection store
interface WebSocketState {
  isConnected: boolean;
  connectionAttempts: number;
  lastHeartbeat: Date | null;
  
  setConnected: (connected: boolean) => void;
  incrementConnectionAttempts: () => void;
  resetConnectionAttempts: () => void;
  updateHeartbeat: () => void;
}

export const useWebSocketStore = create<WebSocketState>((set: any) => ({
  isConnected: false,
  connectionAttempts: 0,
  lastHeartbeat: null,
  
  setConnected: (connected: boolean) => 
    set({ 
      isConnected: connected,
      connectionAttempts: connected ? 0 : undefined 
    }),
    
  incrementConnectionAttempts: () =>
    set((state: WebSocketState) => ({
      connectionAttempts: state.connectionAttempts + 1
    })),
    
  resetConnectionAttempts: () =>
    set({ connectionAttempts: 0 }),
    
  updateHeartbeat: () =>
    set({ lastHeartbeat: new Date() })
}));
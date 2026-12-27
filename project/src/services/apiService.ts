import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { COOKIE_MODE, session } from './session';
import type { AuditEvent } from '../utils/auditText';
import type { OptimizerSummary, SyncSummary } from '../utils/awsText';

export interface AwsConnection {
  role_arn: string | null;
  external_id: string;
  status: 'pending' | 'connected' | 'failed';
  account_id: string | null;
  last_checked_at: string | null;
  error: string | null;
  sync_regions: string[] | null;
  last_sync_at: string | null;
  last_sync_status: 'ok' | 'failed' | null;
  last_sync_error: string | null;
  last_sync_summary: (SyncSummary & { scheduled: boolean; compute_optimizer?: OptimizerSummary }) | null;
}
export interface AwsConnectionView { connection: AwsConnection | null; server_configured: boolean; template: string | null }
export interface AwsCost { period_start: string; period_end: string; total: number; currency: string; by_service: { service: string; amount: number }[]; fetched_at: string }
export type AwsSyncResult = SyncSummary & { regions: string[]; compute_optimizer?: OptimizerSummary };

// Shape of AIRecommendation as returned by backend/main.py
export interface DryRunStep { resource: string; resource_id: string; action: string; from: string; to: string }
export interface DryRun { id: string; recommendation_id: string; steps: DryRunStep[]; playbook: string; lint: string[]; contacts_cloud: boolean; expires_at: string }

export interface Evidence {
  metric: string;
  value: string;
  rule: string;
  window: string;
  price_source: string;
  monthly_before: number;
  monthly_after: number;
}

export interface BackendRecommendation {
  id: string;
  title: string;
  description: string;
  impact: number;
  confidence: number;
  priority: string;
  category: string;
  resource_ids: string[];
  reasoning: string;
  risks: string[];
  estimated_time_hours: number;
  playbook_template: string;
  created_at: string;
  status: string;
  evidence?: Evidence | null;
}

export interface NotificationPrefs { cost_alerts: boolean; recommendations: boolean; security_alerts: boolean }

export class ApiService {
  private api: AxiosInstance;

  constructor(baseUrl: string = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api') {
    this.api = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      withCredentials: COOKIE_MODE, // send the session cookie
      headers: {
        'Content-Type': 'application/json',
        'X-Optelos-Client': 'web', // the server wants this on cookie writes; a cross-site form cannot set it
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request interceptor to add auth token
    this.api.interceptors.request.use(
      (config) => {
        const token = session.token();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor for error handling
    this.api.interceptors.response.use(
      (response) => {
        // A proxy or a wrong server can answer 200 with an HTML page; every endpoint here returns JSON, so treat text as a failure
        if (typeof response.data === 'string') return Promise.reject(new Error('The server sent an unexpected response'));
        return response;
      },
      (error) => {
        console.error('API Error:', error.response?.data || error.message);
        
        // A failed login is a wrong password, not an expired session: let the login form show it
        if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
          // Idle or absolute timeout, or signed out elsewhere: go back to sign-in and say why
          session.end('expired');
          window.location.href = '/';
        }
        
        return Promise.reject(error);
      }
    );
  }

  // Generic HTTP methods
  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.get(url, config);
    return response.data;
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.post(url, data, config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.put(url, data, config);
    return response.data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.api.delete(url, config);
    return response.data;
  }

  // Specific API methods
  async getResources(provider?: string, status?: string) {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.append('provider', provider);
    if (status) params.append('status', status);
    
    return this.get(`/resources?${params.toString()}`);
  }

  async syncResources(provider?: string) {
    return this.post('/resources/sync', undefined, { params: { provider } });
  }

  async getRecommendations(priority?: string, category?: string) {
    const params = new URLSearchParams();
    if (priority) params.append('priority', priority);
    if (category) params.append('category', category);
    
    return this.get<BackendRecommendation[]>(`/recommendations?${params.toString()}`);
  }

  async generateRecommendations() {
    return this.post('/recommendations/generate');
  }

  async dryRunRecommendation(recommendationId: string) {
    return this.post<DryRun>(`/recommendations/${recommendationId}/dry-run`);
  }

  async applyRecommendation(recommendationId: string, dryRunId: string) {
    return this.post(`/recommendations/${recommendationId}/apply`, { dry_run_id: dryRunId });
  }

  async getExecutions(status?: string) {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    
    return this.get(`/executions?${params.toString()}`);
  }

  async getExecution(executionId: string) {
    return this.get(`/executions/${executionId}`);
  }

  async getAlerts(severity?: string, resolved?: boolean) {
    const params = new URLSearchParams();
    if (severity) params.append('severity', severity);
    if (resolved !== undefined) params.append('resolved', resolved.toString());
    
    return this.get(`/alerts?${params.toString()}`);
  }

  async acknowledgeAlert(alertId: string) {
    return this.post(`/alerts/${alertId}/acknowledge`);
  }

  async resolveAlert(alertId: string) {
    return this.post(`/alerts/${alertId}/resolve`);
  }

  async getCostMetrics(provider?: string, days: number = 30) {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.append('provider', provider);
    params.append('days', days.toString());
    
    return this.get(`/analytics/cost-metrics?${params.toString()}`);
  }

  async getCostBreakdown(provider?: string) {
    const params = new URLSearchParams();
    if (provider && provider !== 'all') params.append('provider', provider);
    
    return this.get(`/analytics/cost-breakdown?${params.toString()}`);
  }

  async getOptimizationImpact() {
    return this.get('/analytics/optimization-impact');
  }

  async getSavingsForecast(months: number = 12) {
    return this.get(`/analytics/savings-forecast?months=${months}`);
  }

  async getDashboardOverview() {
    return this.get('/dashboard/overview');
  }

  async getPlaybooks() {
    return this.get('/playbooks');
  }

  async getPlaybook(playbookId: string) {
    return this.get(`/playbooks/${playbookId}`);
  }


  async getAudit(before?: string) {
    const params = new URLSearchParams({ limit: '50' });
    if (before) params.set('before', before);
    return this.get<AuditEvent[]>(`/audit?${params.toString()}`);
  }

  async getAwsConnection() {
    return this.get<AwsConnectionView>('/aws/connection');
  }

  async saveAwsConnection(roleArn?: string) {
    return this.put<AwsConnectionView>('/aws/connection', roleArn === undefined ? {} : { role_arn: roleArn });
  }

  async testAwsConnection() {
    return this.post<AwsConnectionView>('/aws/connection/test');
  }

  async deleteAwsConnection() {
    return this.delete('/aws/connection');
  }

  async syncAws(regions: string[]) {
    return this.post<AwsSyncResult>('/aws/sync', { regions });
  }

  async getAwsCosts() {
    return this.get<{ cost: AwsCost | null }>('/aws/costs');
  }

  async refreshAwsCosts() {
    return this.post<{ cost: AwsCost }>('/aws/costs/refresh');
  }

  async getProviders() {
    return this.get('/providers');
  }

  async connectProvider(provider: string, credentials: unknown) {
    return this.post(`/providers/${provider}/connect`, credentials);
  }

  async disconnectProvider(provider: string) {
    return this.delete(`/providers/${provider}/disconnect`);
  }

  // Personal settings
  async updateName(userId: string, name: string) {
    return this.put<{ name: string }>(`/users/${userId}`, { name });
  }

  async getNotificationPrefs() {
    return this.get<NotificationPrefs>('/settings/notifications');
  }

  async saveNotificationPrefs(prefs: NotificationPrefs) {
    return this.put<NotificationPrefs>('/settings/notifications', prefs);
  }

  // Authentication methods
  async login(email: string, password: string) {
    return this.post('/auth/login', { email, password });
  }

  async register(email: string, name: string, password: string, role: string = 'viewer') {
    return this.post('/auth/register', { email, name, password, role });
  }

  async getCurrentUser() {
    return this.get('/auth/me');
  }

  async logout() {
    return this.post('/auth/logout');
  }

  async logoutAll() {
    return this.post('/auth/logout-all');
  }
}

// Create a singleton instance
export const apiService = new ApiService();
import { io, Socket } from 'socket.io-client';
import { Alert, WebSocketEvent, CostMetric } from '../types';

export interface IMonitoringService {
  connect(): void;
  disconnect(): void;
  subscribeToAlerts(callback: (alert: Alert) => void): void;
  subscribeToCostUpdates(callback: (metrics: CostMetric[]) => void): void;
  subscribeToExecutionUpdates(callback: (event: WebSocketEvent) => void): void;
  sendHeartbeat(): void;
}

export class MonitoringService implements IMonitoringService {
  private socket: Socket | null = null;
  private reconnectInterval = 5000;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private alertCallbacks: ((alert: Alert) => void)[] = [];
  private costCallbacks: ((metrics: CostMetric[]) => void)[] = [];
  private executionCallbacks: ((event: WebSocketEvent) => void)[] = [];

  constructor(private wsUrl: string = 'ws://localhost:8000') {}

  connect(): void {
    try {
      this.socket = io(this.wsUrl, {
        transports: ['websocket'],
        autoConnect: true,
        reconnection: true,
        reconnectionDelay: this.reconnectInterval,
        reconnectionAttempts: 5
      });

      this.setupEventListeners();
      this.startHeartbeat();
      
      console.log('WebSocket connection initiated');
    } catch (error) {
      console.error('Failed to connect to WebSocket:', error);
    }
  }

  disconnect(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    
    console.log('WebSocket disconnected');
  }

  subscribeToAlerts(callback: (alert: Alert) => void): void {
    this.alertCallbacks.push(callback);
  }

  subscribeToCostUpdates(callback: (metrics: CostMetric[]) => void): void {
    this.costCallbacks.push(callback);
  }

  subscribeToExecutionUpdates(callback: (event: WebSocketEvent) => void): void {
    this.executionCallbacks.push(callback);
  }

  sendHeartbeat(): void {
    if (this.socket && this.socket.connected) {
      this.socket.emit('heartbeat', {
        timestamp: new Date(),
        clientId: this.getClientId()
      });
    }
  }

  private setupEventListeners(): void {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('WebSocket connected successfully');
      this.socket?.emit('subscribe', {
        topics: ['alerts', 'cost_updates', 'execution_updates']
      });
    });

    this.socket.on('disconnect', () => {
      console.log('WebSocket disconnected');
    });

    this.socket.on('reconnect', () => {
      console.log('WebSocket reconnected');
    });

    this.socket.on('alert', (data: Alert) => {
      console.log('Received alert:', data);
      this.alertCallbacks.forEach(callback => callback(data));
    });

    this.socket.on('cost_update', (data: CostMetric[]) => {
      console.log('Received cost update:', data);
      this.costCallbacks.forEach(callback => callback(data));
    });

    this.socket.on('execution_update', (data: WebSocketEvent) => {
      console.log('Received execution update:', data);
      this.executionCallbacks.forEach(callback => callback(data));
    });

    this.socket.on('error', (error: any) => {
      console.error('WebSocket error:', error);
    });
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeat();
    }, 30000); // Send heartbeat every 30 seconds
  }

  private getClientId(): string {
    // Generate or retrieve unique client ID
    let clientId = localStorage.getItem('ws_client_id');
    if (!clientId) {
      clientId = `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      localStorage.setItem('ws_client_id', clientId);
    }
    return clientId;
  }
}

// Enhanced metrics collection service
export class MetricsCollectionService {
  private metrics: Map<string, CostMetric[]> = new Map();
  private collectionInterval: NodeJS.Timeout | null = null;

  constructor(
    private monitoringService: MonitoringService,
    private updateInterval: number = 300000 // 5 minutes
  ) {}

  startCollection(): void {
    this.collectMetrics(); // Initial collection
    
    this.collectionInterval = setInterval(() => {
      this.collectMetrics();
    }, this.updateInterval);
  }

  stopCollection(): void {
    if (this.collectionInterval) {
      clearInterval(this.collectionInterval);
      this.collectionInterval = null;
    }
  }

  private async collectMetrics(): Promise<void> {
    try {
      // Mock metrics collection - In production, this would call cloud APIs
      const newMetrics: CostMetric[] = [
        {
          timestamp: new Date(),
          provider: 'aws',
          service: 'EC2',
          cost: 850 + Math.random() * 200,
          utilization: 60 + Math.random() * 30,
          resourceCount: 45
        },
        {
          timestamp: new Date(),
          provider: 'azure',
          service: 'Virtual Machines',
          cost: 650 + Math.random() * 150,
          utilization: 70 + Math.random() * 20,
          resourceCount: 28
        },
        {
          timestamp: new Date(),
          provider: 'gcp',
          service: 'Compute Engine',
          cost: 350 + Math.random() * 100,
          utilization: 65 + Math.random() * 25,
          resourceCount: 18
        }
      ];

      // Store metrics
      newMetrics.forEach(metric => {
        const key = `${metric.provider}-${metric.service}`;
        const existing = this.metrics.get(key) || [];
        existing.push(metric);
        
        // Keep only last 24 hours of metrics
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const filtered = existing.filter(m => m.timestamp > oneDayAgo);
        this.metrics.set(key, filtered);
      });

      // Notify subscribers
      this.monitoringService.subscribeToCostUpdates((metrics) => {
        console.log('Processed cost metrics update:', metrics);
      });

    } catch (error) {
      console.error('Error collecting metrics:', error);
    }
  }

  getMetrics(provider?: string, service?: string): CostMetric[] {
    const allMetrics: CostMetric[] = [];
    
    for (const [key, metrics] of this.metrics.entries()) {
      const [keyProvider, keyService] = key.split('-');
      
      if (provider && keyProvider !== provider) continue;
      if (service && keyService !== service) continue;
      
      allMetrics.push(...metrics);
    }
    
    return allMetrics.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }
}

// Alert management service
export class AlertService {
  private alerts: Alert[] = [];
  private thresholds = {
    costSpike: 1.2, // 20% increase
    lowUtilization: 30, // Below 30%
    highCost: 1000 // Above $1000
  };

  constructor(private monitoringService: MonitoringService) {}

  checkCostSpike(currentMetrics: CostMetric[], historicalMetrics: CostMetric[]): void {
    const currentTotal = currentMetrics.reduce((sum, m) => sum + m.cost, 0);
    const historicalAvg = historicalMetrics.reduce((sum, m) => sum + m.cost, 0) / historicalMetrics.length;

    if (currentTotal > historicalAvg * this.thresholds.costSpike) {
      const alert: Alert = {
        id: `alert-${Date.now()}`,
        type: 'cost_spike',
        severity: 'high',
        title: 'Cost Spike Detected',
        message: `Current costs (${currentTotal.toFixed(2)}) exceed historical average by ${((currentTotal / historicalAvg - 1) * 100).toFixed(1)}%`,
        createdAt: new Date(),
        metadata: {
          currentCost: currentTotal,
          historicalAverage: historicalAvg,
          increase: ((currentTotal / historicalAvg - 1) * 100).toFixed(1)
        }
      };
      
      this.createAlert(alert);
    }
  }

  checkUnderutilization(metrics: CostMetric[]): void {
    const underutilizedServices = metrics.filter(m => 
      m.utilization < this.thresholds.lowUtilization && m.cost > 100
    );

    underutilizedServices.forEach(metric => {
      const alert: Alert = {
        id: `alert-underutil-${Date.now()}-${metric.service}`,
        type: 'underutilization',
        severity: 'medium',
        title: 'Underutilized Resource Detected',
        message: `${metric.provider} ${metric.service} showing ${metric.utilization}% utilization`,
        createdAt: new Date(),
        metadata: {
          provider: metric.provider,
          service: metric.service,
          utilization: metric.utilization,
          cost: metric.cost
        }
      };
      
      this.createAlert(alert);
    });
  }

  private createAlert(alert: Alert): void {
    // Prevent duplicate alerts
    const existing = this.alerts.find(a => 
      a.type === alert.type && 
      a.message === alert.message && 
      !a.resolvedAt
    );

    if (existing) return;

    this.alerts.push(alert);
    console.log('Alert created:', alert);
    
    // Notify through monitoring service
    if (this.monitoringService) {
      // Simulate WebSocket emission
      setTimeout(() => {
        this.monitoringService.subscribeToAlerts((receivedAlert) => {
          console.log('Alert broadcasted:', receivedAlert);
        });
      }, 100);
    }
  }

  getAlerts(severity?: Alert['severity'], resolved?: boolean): Alert[] {
    return this.alerts.filter(alert => {
      if (severity && alert.severity !== severity) return false;
      if (resolved !== undefined) {
        const isResolved = !!alert.resolvedAt;
        if (resolved !== isResolved) return false;
      }
      return true;
    });
  }

  acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert && !alert.acknowledgedAt) {
      alert.acknowledgedAt = new Date();
      return true;
    }
    return false;
  }

  resolveAlert(alertId: string): boolean {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert && !alert.resolvedAt) {
      alert.resolvedAt = new Date();
      return true;
    }
    return false;
  }
}

// Performance monitoring service
export class PerformanceMonitoringService {
  private performanceMetrics: Map<string, number[]> = new Map();

  trackOptimizationPerformance(optimizationId: string, duration: number): void {
    const existing = this.performanceMetrics.get(optimizationId) || [];
    existing.push(duration);
    
    // Keep only last 100 executions
    if (existing.length > 100) {
      existing.shift();
    }
    
    this.performanceMetrics.set(optimizationId, existing);
  }

  getAverageExecutionTime(optimizationId: string): number {
    const durations = this.performanceMetrics.get(optimizationId);
    if (!durations || durations.length === 0) return 0;
    
    return durations.reduce((sum, d) => sum + d, 0) / durations.length;
  }

  getSystemHealth(): {
    avgResponseTime: number;
    successRate: number;
    activeConnections: number;
    memoryUsage: number;
  } {
    // Mock system health metrics
    return {
      avgResponseTime: 125 + Math.random() * 50,
      successRate: 95 + Math.random() * 4,
      activeConnections: Math.floor(Math.random() * 50) + 10,
      memoryUsage: 60 + Math.random() * 20
    };
  }
}
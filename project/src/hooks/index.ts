import { useState, useEffect, useCallback, useRef } from 'react';
import { CloudResource, AIRecommendation, CostMetric, Alert, CloudProvider } from '../types';
import { CloudProviderFactory } from '../services/cloudProviders';
import { AIService, MockAIService } from '../services/aiService';
import { PlaybookService } from '../services/playbookService';
import { MonitoringService } from '../services/monitoringService';
import { useAppStore } from '../stores';

// Hook for cloud provider management
export const useCloudProviders = () => {
  const [providers, setProviders] = useState<CloudProvider[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connectProvider = useCallback(async (provider: CloudProvider, credentials: any) => {
    setLoading(true);
    setError(null);
    
    try {
      const service = CloudProviderFactory.createService(provider, credentials);
      const success = await service.authenticate(credentials);
      
      if (success) {
        setProviders(prev => [...prev.filter(p => p !== provider), provider]);
        return true;
      } else {
        throw new Error('Authentication failed');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
      setError(errorMessage);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const disconnectProvider = useCallback((provider: CloudProvider) => {
    setProviders(prev => prev.filter(p => p !== provider));
  }, []);

  return {
    providers,
    loading,
    error,
    connectProvider,
    disconnectProvider
  };
};

// Hook for resource management
export const useResources = (autoRefresh = true, refreshInterval = 300000) => {
  const { resources, setResources, setLoading, setError } = useAppStore();
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchResources = useCallback(async (providers: CloudProvider[] = ['aws', 'azure', 'gcp']) => {
    setLoading(true);
    setError(null);
    
    try {
      const allResources: CloudResource[] = [];
      
      for (const provider of providers) {
        const service = CloudProviderFactory.createService(provider);
        const providerResources = await service.getResources();
        allResources.push(...providerResources);
      }
      
      setResources(allResources);
      setLastSync(new Date());
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch resources';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [setResources, setLoading, setError]);

  const refreshResources = useCallback(() => {
    fetchResources();
  }, [fetchResources]);

  useEffect(() => {
    fetchResources();
  }, [fetchResources]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(refreshResources, refreshInterval);
      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
        }
      };
    }
  }, [autoRefresh, refreshInterval, refreshResources]);

  return {
    resources,
    lastSync,
    refreshResources,
    fetchResources
  };
};

// Hook for AI recommendations
export const useAIRecommendations = () => {
  const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const aiService = useRef(new MockAIService()); // Use MockAIService for development

  const generateRecommendations = useCallback(async (resources: CloudResource[], metrics: CostMetric[]) => {
    setLoading(true);
    setError(null);
    
    try {
      const newRecommendations = await aiService.current.analyzeUsagePatterns(resources, metrics);
      setRecommendations(newRecommendations);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate recommendations';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  const applyRecommendation = useCallback(async (recommendationId: string) => {
    setLoading(true);
    
    try {
      const recommendation = recommendations.find(r => r.id === recommendationId);
      if (!recommendation) {
        throw new Error('Recommendation not found');
      }

      // Update recommendation status
      setRecommendations(prev => 
        prev.map(r => 
          r.id === recommendationId 
            ? { ...r, status: 'approved' }
            : r
        )
      );

      // In production, this would trigger actual optimization
      console.log(`Applied recommendation: ${recommendation.title}`);
      return true;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to apply recommendation';
      setError(errorMessage);
      return false;
    } finally {
      setLoading(false);
    }
  }, [recommendations]);

  return {
    recommendations,
    loading,
    error,
    generateRecommendations,
    applyRecommendation
  };
};

// Hook for playbook management
export const usePlaybooks = () => {
  const [playbooks, setPlaybooks] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const playbookService = useRef(new PlaybookService());

  const fetchPlaybooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      const fetchedPlaybooks = await playbookService.current.getPlaybooks();
      setPlaybooks(fetchedPlaybooks as any);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch playbooks';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  const executePlaybook = useCallback(async (playbookId: string, variables = {}) => {
    setLoading(true);
    setError(null);
    
    try {
      const executionId = await playbookService.current.executePlaybook(playbookId, variables);
      
      // Mock execution tracking
      const execution = {
        id: executionId,
        playbookId,
        status: 'running',
        startedAt: new Date(),
        variables
      };
      
      setExecutions(prev => [...prev, execution] as any);
      return executionId;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to execute playbook';
      setError(errorMessage);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const generatePlaybook = useCallback(async (recommendation: AIRecommendation, resources: CloudResource[]) => {
    setLoading(true);
    setError(null);
    
    try {
      const newPlaybook = await playbookService.current.generatePlaybookFromRecommendation(recommendation, resources);
      setPlaybooks(prev => [...prev, newPlaybook] as any);
      return newPlaybook;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate playbook';
      setError(errorMessage);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlaybooks();
  }, [fetchPlaybooks]);

  return {
    playbooks,
    executions,
    loading,
    error,
    fetchPlaybooks,
    executePlaybook,
    generatePlaybook
  };
};

// Hook for real-time monitoring
export const useMonitoring = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [metrics, setMetrics] = useState<CostMetric[]>([]);
  const monitoringService = useRef<MonitoringService | null>(null);

  const connect = useCallback(() => {
    if (!monitoringService.current) {
      monitoringService.current = new MonitoringService();
    }

    monitoringService.current.subscribeToAlerts((alert: Alert) => {
      setAlerts(prev => [alert, ...prev]);
    });

    monitoringService.current.subscribeToCostUpdates((newMetrics: CostMetric[]) => {
      setMetrics(newMetrics);
    });

    try {
      monitoringService.current.connect();
      setIsConnected(true);
    } catch (error) {
      console.error('Failed to connect to monitoring service:', error);
      setIsConnected(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    if (monitoringService.current) {
      monitoringService.current.disconnect();
      setIsConnected(false);
    }
  }, []);

  const acknowledgeAlert = useCallback((alertId: string) => {
    setAlerts(prev => 
      prev.map(alert => 
        alert.id === alertId 
          ? { ...alert, acknowledgedAt: new Date() }
          : alert
      )
    );
  }, []);

  useEffect(() => {
    connect();
    return disconnect;
  }, [connect, disconnect]);

  return {
    isConnected,
    alerts,
    metrics,
    connect,
    disconnect,
    acknowledgeAlert
  };
};

// Hook for cost analytics
export const useCostAnalytics = (timeRange: '7d' | '30d' | '90d' | '1y' = '30d') => {
  const [analytics, setAnalytics] = useState({
    totalCost: 0,
    costTrend: 'stable' as 'up' | 'down' | 'stable',
    projectedSavings: 0,
    optimizationScore: 0
  });
  const [loading, setLoading] = useState(false);

  const calculateAnalytics = useCallback(async (resources: CloudResource[], metrics: CostMetric[]) => {
    setLoading(true);
    
    try {
      const totalCost = resources.reduce((sum, resource) => sum + resource.cost, 0);
      
      // Calculate cost trend
      const recentMetrics = metrics.slice(0, 7);
      const olderMetrics = metrics.slice(-7);
      const recentAvg = recentMetrics.reduce((sum, m) => sum + m.cost, 0) / recentMetrics.length;
      const olderAvg = olderMetrics.reduce((sum, m) => sum + m.cost, 0) / olderMetrics.length;
      
      let costTrend: 'up' | 'down' | 'stable' = 'stable';
      if (recentAvg > olderAvg * 1.05) costTrend = 'up';
      else if (recentAvg < olderAvg * 0.95) costTrend = 'down';
      
      // Calculate optimization score (mock)
      const underutilizedCount = resources.filter(r => r.utilization < 30).length;
      const optimizationScore = Math.max(0, 100 - (underutilizedCount / resources.length) * 50);
      
      // Calculate projected savings
      const projectedSavings = resources
        .filter(r => r.utilization < 30)
        .reduce((sum, r) => sum + (r.cost * 0.4), 0);

      setAnalytics({
        totalCost,
        costTrend,
        projectedSavings,
        optimizationScore: Math.round(optimizationScore)
      });
    } catch (error) {
      console.error('Failed to calculate analytics:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    analytics,
    loading,
    calculateAnalytics
  };
};

// Hook for local storage with sync
export const useLocalStorage = <T>(key: string, initialValue: T) => {
  const [value, setValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  const setStoredValue = useCallback((newValue: T | ((val: T) => T)) => {
    try {
      const valueToStore = newValue instanceof Function ? newValue(value) : newValue;
      setValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.warn(`Error setting localStorage key "${key}":`, error);
    }
  }, [key, value]);

  return [value, setStoredValue] as const;
};

// Hook for debounced values
export const useDebounce = <T>(value: T, delay: number) => {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
};

// Hook for async operations
export const useAsync = <T, P extends any[]>(
  asyncFunction: (...args: P) => Promise<T>
) => {
  const [state, setState] = useState<{
    data: T | null;
    loading: boolean;
    error: Error | null;
  }>({
    data: null,
    loading: false,
    error: null
  });

  const execute = useCallback(async (...args: P) => {
    setState({ data: null, loading: true, error: null });
    
    try {
      const result = await asyncFunction(...args);
      setState({ data: result, loading: false, error: null });
      return result;
    } catch (error) {
      const err = error instanceof Error ? error : new Error('Unknown error');
      setState({ data: null, loading: false, error: err });
      throw error;
    }
  }, [asyncFunction]);

  return {
    ...state,
    execute
  };
};
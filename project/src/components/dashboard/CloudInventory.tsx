import React, { useState, useEffect } from 'react';
import { Search, Filter, Server, Database, HardDrive, Globe, Activity, RefreshCw, Loader2 } from 'lucide-react';
import { apiService } from '../../services/apiService';

export const CloudInventory: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleSyncResources = async () => {
    setIsSyncing(true);
    try {
      await apiService.syncResources(selectedProvider === 'all' ? undefined : selectedProvider.toLowerCase());
      // Show success message or refresh resources
      alert('Resources synced successfully!');
    } catch (error) {
      console.error('Failed to sync resources:', error);
      alert('Failed to sync resources. Please try again.');
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    // Load initial resources
    const loadResources = async () => {
      setIsLoading(true);
      try {
        // const resources = await apiService.getResources();
        // setResources(resources); // If you want to manage resources in state
      } catch (error) {
        console.error('Failed to load resources:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadResources();
  }, []);

  const resources = [
    {
      id: 'i-0x8f9a2b1c',
      name: 'web-server-prod-01',
      type: 'EC2 Instance',
      provider: 'AWS',
      region: 'us-east-1',
      size: 't3.large',
      cost: '$67.32/month',
      utilization: 23,
      status: 'running',
      tags: ['production', 'web-server']
    },
    {
      id: 'vm-azure-001',
      name: 'database-server',
      type: 'Virtual Machine',
      provider: 'Azure',
      region: 'eastus',
      size: 'Standard_D4s_v3',
      cost: '$142.80/month',
      utilization: 78,
      status: 'running',
      tags: ['production', 'database']
    },
    {
      id: 'vol-0abc123def',
      name: 'backup-storage',
      type: 'EBS Volume',
      provider: 'AWS',
      region: 'us-west-2',
      size: '500 GB',
      cost: '$50.00/month',
      utilization: 12,
      status: 'available',
      tags: ['backup', 'storage']
    },
    {
      id: 'gcp-instance-01',
      name: 'analytics-worker',
      type: 'Compute Engine',
      provider: 'GCP',
      region: 'us-central1',
      size: 'n2-standard-4',
      cost: '$125.44/month',
      utilization: 91,
      status: 'running',
      tags: ['analytics', 'worker']
    }
  ];

  const getProviderColor = (provider: string) => {
    switch (provider) {
      case 'AWS': return 'text-butter bg-raised';
      case 'Azure': return 'text-butter bg-raised';
      case 'GCP': return 'text-mint bg-mint/10';
      default: return 'text-muted bg-raised';
    }
  };

  const getUtilizationColor = (utilization: number) => {
    if (utilization >= 80) return 'text-mint';
    if (utilization >= 50) return 'text-warn';
    return 'text-risk';
  };

  const getTypeIcon = (type: string) => {
    if (type.includes('Instance') || type.includes('Machine') || type.includes('Engine')) return Server;
    if (type.includes('Database') || type.includes('DB')) return Database;
    if (type.includes('Volume') || type.includes('Storage')) return HardDrive;
    return Globe;
  };

  const filteredResources = resources.filter(resource => {
    const matchesSearch = resource.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         resource.type.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesProvider = selectedProvider === 'all' || resource.provider === selectedProvider;
    return matchesSearch && matchesProvider;
  });

  return (
    <div className="space-y-8">
      <div className="bg-surface rounded-2xl p-6 border border-line">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-semibold text-fg mb-3">
              Cloud Inventory
            </h1>
            <p className="text-lg text-muted">Comprehensive view of your multi-cloud resources</p>
          </div>
          <div className="hidden lg:block">
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-surface rounded-lg p-6 border border-line">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted w-5 h-5" />
            <input
              type="text"
              placeholder="Search resources..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-surface border border-line rounded-lg text-fg placeholder:text-muted focus:border-ember transition-all"
            />
          </div>
          <div className="flex items-center space-x-4">
            <div className="relative">
              <Filter className="absolute left-4 top-1/2 -translate-y-1/2 text-muted w-5 h-5" />
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="pl-12 pr-10 py-4 bg-surface border border-line rounded-lg text-fg focus:border-ember transition-all min-w-[160px]"
              >
                <option value="all">All Providers</option>
                <option value="AWS">AWS</option>
                <option value="Azure">Azure</option>
                <option value="GCP">GCP</option>
              </select>
            </div>
            <button
              onClick={handleSyncResources}
              disabled={isSyncing}
              className="flex items-center space-x-2 px-6 py-4 bg-ember text-void rounded-full font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSyncing ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <RefreshCw className="w-5 h-5" />
              )}
              <span className="font-semibold">
                {isSyncing ? 'Syncing...' : 'Sync Resources'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Resource Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-surface rounded-lg p-6 border border-line transition-all duration-150 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm font-medium mb-2">Total Resources</p>
              <p className="font-display text-3xl font-semibold text-fg">1,247</p>
            </div>
            <div className="w-10 h-10 bg-raised rounded-lg flex items-center justify-center text-ember">
              <Server className="w-5 h-5 text-ember" />
            </div>
          </div>
        </div>
        <div className="bg-surface rounded-lg p-6 border border-line transition-all duration-150 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm font-medium mb-2">Monthly Cost</p>
              <p className="font-display text-3xl font-semibold text-fg">$23,847</p>
            </div>
            <div className="w-10 h-10 bg-raised rounded-lg flex items-center justify-center text-ember">
              <div className="text-xl font-semibold text-ember">$</div>
            </div>
          </div>
        </div>
        <div className="bg-surface rounded-lg p-6 border border-line transition-all duration-150 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm font-medium mb-2">Avg. Utilization</p>
              <p className="font-display text-3xl font-semibold text-fg">67%</p>
            </div>
            <div className="w-10 h-10 bg-raised rounded-lg flex items-center justify-center text-ember">
              <Activity className="w-5 h-5 text-ember" />
            </div>
          </div>
        </div>
        <div className="bg-surface rounded-lg p-6 border border-line transition-all duration-150 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm font-medium mb-2">Underutilized</p>
              <p className="font-display text-3xl font-semibold text-fg">342</p>
            </div>
            <div className="w-10 h-10 bg-raised rounded-lg flex items-center justify-center text-ember">
              <div className="text-xl font-semibold text-ember">!</div>
            </div>
          </div>
        </div>
      </div>

      {/* Resource Table */}
      <div className="bg-surface rounded-lg border border-line overflow-hidden">
        <div className="p-6 border-b border-line">
          <h2 className="text-2xl font-semibold text-fg">Resource Details</h2>
          <p className="text-muted mt-1">Manage and monitor your cloud resources</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-line bg-raised">
                <th className="text-left p-6 text-fg font-semibold text-sm">Resource</th>
                <th className="text-left p-6 text-fg font-semibold text-sm">Provider</th>
                <th className="text-left p-6 text-fg font-semibold text-sm">Region</th>
                <th className="text-left p-6 text-fg font-semibold text-sm">Size/Type</th>
                <th className="text-left p-6 text-fg font-semibold text-sm">Cost</th>
                <th className="text-left p-6 text-fg font-semibold text-sm">Utilization</th>
                <th className="text-left p-6 text-fg font-semibold text-sm">Status</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center space-y-4">
                      <Loader2 className="w-8 h-8 animate-spin text-butter" />
                      <p className="text-muted">Loading resources...</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredResources.map((resource) => {
                  const TypeIcon = getTypeIcon(resource.type);
                  return (
                    <tr key={resource.id} className="border-b border-line hover:bg-raised">
                    <td className="p-6">
                      <div className="flex items-center space-x-3">
                        <TypeIcon className="w-5 h-5 text-muted" />
                        <div>
                          <p className="text-fg font-medium">{resource.name}</p>
                          <p className="text-muted text-sm">{resource.type}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-6">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${getProviderColor(resource.provider)}`}>
                        {resource.provider}
                      </span>
                    </td>
                    <td className="p-6 text-muted">{resource.region}</td>
                    <td className="p-6 text-muted">{resource.size}</td>
                    <td className="p-6 text-muted">{resource.cost}</td>
                    <td className="p-6">
                      <div className="flex items-center space-x-2">
                        <div className="w-16 bg-raised rounded-full h-2">
                          <div 
                            className="h-2 rounded-full bg-mint"
                            style={{ width: `${resource.utilization}%` }}
                          ></div>
                        </div>
                        <span className={`text-sm font-medium ${getUtilizationColor(resource.utilization)}`}>
                          {resource.utilization}%
                        </span>
                      </div>
                    </td>
                    <td className="p-6">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                        resource.status === 'running' ? 'text-mint bg-mint/10' : 'text-muted bg-raised'
                      }`}>
                        {resource.status}
                      </span>
                    </td>
                  </tr>
                );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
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
      await apiService.syncResources(selectedProvider === 'all' ? undefined : selectedProvider);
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
      case 'AWS': return 'text-orange-400 bg-orange-400/10';
      case 'Azure': return 'text-blue-400 bg-blue-400/10';
      case 'GCP': return 'text-green-400 bg-green-400/10';
      default: return 'text-slate-400 bg-slate-400/10';
    }
  };

  const getUtilizationColor = (utilization: number) => {
    if (utilization >= 80) return 'text-green-400';
    if (utilization >= 50) return 'text-yellow-400';
    return 'text-red-400';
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
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-blue-700 to-purple-600 dark:from-white dark:via-blue-300 dark:to-purple-300 bg-clip-text text-transparent mb-3">
              Cloud Inventory
            </h1>
            <p className="text-lg text-slate-600 dark:text-slate-300">Comprehensive view of your multi-cloud resources</p>
          </div>
          <div className="hidden lg:block">
            <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-purple-600 rounded-3xl flex items-center justify-center shadow-lg">
              <Server className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-500 dark:text-slate-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search resources..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-white/80 dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 rounded-2xl text-slate-800 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            />
          </div>
          <div className="flex items-center space-x-4">
            <div className="relative">
              <Filter className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-500 dark:text-slate-400 w-5 h-5" />
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="pl-12 pr-10 py-4 bg-white/80 dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 rounded-2xl text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all min-w-[160px]"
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
              className="flex items-center space-x-2 px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-300 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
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
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:shadow-xl transition-all duration-300 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 dark:text-slate-400 text-sm font-medium uppercase tracking-wide mb-2">Total Resources</p>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">1,247</p>
            </div>
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-2xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <Server className="w-6 h-6 text-white" />
            </div>
          </div>
        </div>
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:shadow-xl transition-all duration-300 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 dark:text-slate-400 text-sm font-medium uppercase tracking-wide mb-2">Monthly Cost</p>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">$23,847</p>
            </div>
            <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-green-500 rounded-2xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <div className="text-2xl font-bold text-white">$</div>
            </div>
          </div>
        </div>
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:shadow-xl transition-all duration-300 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 dark:text-slate-400 text-sm font-medium uppercase tracking-wide mb-2">Avg. Utilization</p>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">67%</p>
            </div>
            <div className="w-12 h-12 bg-gradient-to-br from-yellow-500 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <Activity className="w-6 h-6 text-white" />
            </div>
          </div>
        </div>
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-2xl p-6 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:shadow-xl transition-all duration-300 group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-600 dark:text-slate-400 text-sm font-medium uppercase tracking-wide mb-2">Underutilized</p>
              <p className="text-3xl font-bold text-slate-800 dark:text-white">342</p>
            </div>
            <div className="w-12 h-12 bg-gradient-to-br from-red-500 to-pink-500 rounded-2xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <div className="text-xl font-bold text-white">!</div>
            </div>
          </div>
        </div>
      </div>

      {/* Resource Table */}
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl border border-slate-200/50 dark:border-slate-700/50 shadow-xl overflow-hidden">
        <div className="p-6 bg-gradient-to-r from-slate-50 to-blue-50 dark:from-slate-800 dark:to-slate-700 border-b border-slate-200/50 dark:border-slate-700/50">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Resource Details</h2>
          <p className="text-slate-600 dark:text-slate-400 mt-1">Manage and monitor your cloud resources</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200/50 dark:border-slate-700/50 bg-slate-50/50 dark:bg-slate-900/50">
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Resource</th>
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Provider</th>
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Region</th>
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Size/Type</th>
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Cost</th>
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Utilization</th>
                <th className="text-left p-6 text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wide text-sm">Status</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center space-y-4">
                      <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                      <p className="text-slate-600 dark:text-slate-400">Loading resources...</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredResources.map((resource) => {
                  const TypeIcon = getTypeIcon(resource.type);
                  return (
                    <tr key={resource.id} className="border-b border-slate-700 hover:bg-slate-700/50">
                    <td className="p-6">
                      <div className="flex items-center space-x-3">
                        <TypeIcon className="w-5 h-5 text-slate-400" />
                        <div>
                          <p className="text-white font-medium">{resource.name}</p>
                          <p className="text-slate-400 text-sm">{resource.type}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-6">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${getProviderColor(resource.provider)}`}>
                        {resource.provider}
                      </span>
                    </td>
                    <td className="p-6 text-slate-300">{resource.region}</td>
                    <td className="p-6 text-slate-300">{resource.size}</td>
                    <td className="p-6 text-slate-300">{resource.cost}</td>
                    <td className="p-6">
                      <div className="flex items-center space-x-2">
                        <div className="w-16 bg-slate-700 rounded-full h-2">
                          <div 
                            className="h-2 rounded-full bg-gradient-to-r from-red-500 via-yellow-500 to-green-500"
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
                        resource.status === 'running' ? 'text-green-400 bg-green-400/10' : 'text-slate-400 bg-slate-400/10'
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
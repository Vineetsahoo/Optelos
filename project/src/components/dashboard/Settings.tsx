import React, { useState } from 'react';
import { Settings as SettingsIcon, Cloud, Shield, Bell, Database, Key, Loader2 } from 'lucide-react';
import { apiService } from '../../services/apiService';

export const Settings: React.FC = () => {
  const [activeTab, setActiveTab] = useState('providers');
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});

  const handleConnectProvider = async (providerName: string) => {
    const key = `connect-${providerName}`;
    setLoadingStates(prev => ({ ...prev, [key]: true }));
    try {
      await apiService.post(`/api/providers/${providerName}/connect`);
      console.log(`${providerName} connected successfully`);
    } catch (error) {
      console.error(`Failed to connect ${providerName}:`, error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleConfigureProvider = async (providerName: string) => {
    const key = `configure-${providerName}`;
    setLoadingStates(prev => ({ ...prev, [key]: true }));
    try {
      await apiService.put(`/api/providers/${providerName}/configure`);
      console.log(`${providerName} configured successfully`);
    } catch (error) {
      console.error(`Failed to configure ${providerName}:`, error);
    } finally {
      setLoadingStates(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleEnable2FA = async () => {
    setLoadingStates(prev => ({ ...prev, enable2fa: true }));
    try {
      await apiService.post('/api/auth/enable-2fa');
      console.log('2FA enabled successfully');
    } catch (error) {
      console.error('Failed to enable 2FA:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, enable2fa: false }));
    }
  };

  const handleRegenerateKey = async () => {
    setLoadingStates(prev => ({ ...prev, regenerateKey: true }));
    try {
      await apiService.post('/api/auth/regenerate-key');
      console.log('API key regenerated successfully');
    } catch (error) {
      console.error('Failed to regenerate API key:', error);
    } finally {
      setLoadingStates(prev => ({ ...prev, regenerateKey: false }));
    }
  };

  const handleRevokeKey = async () => {
    if (confirm('Are you sure you want to revoke this API key? This action cannot be undone.')) {
      setLoadingStates(prev => ({ ...prev, revokeKey: true }));
      try {
        await apiService.delete('/api/auth/revoke-key');
        console.log('API key revoked successfully');
      } catch (error) {
        console.error('Failed to revoke API key:', error);
      } finally {
        setLoadingStates(prev => ({ ...prev, revokeKey: false }));
      }
    }
  };

  const tabs = [
    { id: 'providers', name: 'Cloud Providers', icon: Cloud },
    { id: 'security', name: 'Security', icon: Shield },
    { id: 'notifications', name: 'Notifications', icon: Bell },
    { id: 'database', name: 'Database', icon: Database },
    { id: 'api', name: 'API Keys', icon: Key }
  ];

  const cloudProviders = [
    { name: 'AWS', connected: true, regions: 3, resources: 647, lastSync: '2 minutes ago' },
    { name: 'Azure', connected: true, regions: 2, resources: 389, lastSync: '5 minutes ago' },
    { name: 'GCP', connected: true, regions: 1, resources: 211, lastSync: '8 minutes ago' },
    { name: 'Digital Ocean', connected: false, regions: 0, resources: 0, lastSync: 'Never' }
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-16 h-16 bg-gradient-to-br from-slate-600 to-gray-700 rounded-3xl flex items-center justify-center shadow-lg">
                <SettingsIcon className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-gray-600 to-slate-700 dark:from-white dark:via-gray-300 dark:to-slate-300 bg-clip-text text-transparent">
                  Settings
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300 mt-2">
                  Configure your cloud optimization platform
                </p>
              </div>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="w-24 h-24 bg-gradient-to-br from-slate-600 to-gray-700 rounded-3xl flex items-center justify-center shadow-lg">
              <Shield className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white/60 dark:bg-slate-800/60 backdrop-blur-lg rounded-3xl p-2 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
        <div className="flex space-x-2 overflow-x-auto">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-3 px-6 py-4 rounded-2xl transition-all duration-300 whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg transform scale-105'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/50'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{tab.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cloud Providers Tab */}
      {activeTab === 'providers' && (
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center">
              <Cloud className="w-4 h-4 text-white" />
            </div>
            Cloud Provider Connections
          </h2>
          <div className="space-y-4">
            {cloudProviders.map((provider, index) => (
              <div key={index} className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-700/50 rounded-2xl border border-slate-200/50 dark:border-slate-600/50">
                <div className="flex items-center space-x-4">
                  <div className={`w-4 h-4 rounded-full ${
                    provider.connected ? 'bg-emerald-500 shadow-lg shadow-emerald-500/50' : 'bg-red-500 shadow-lg shadow-red-500/50'
                  }`}></div>
                  <div>
                    <h3 className="font-bold text-slate-800 dark:text-white text-lg">{provider.name}</h3>
                    <p className="text-slate-600 dark:text-slate-400">
                      {provider.connected 
                        ? `${provider.regions} regions • ${provider.resources} resources`
                        : 'Not connected'
                      }
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">Last sync: {provider.lastSync}</p>
                  <button 
                    onClick={() => provider.connected ? handleConfigureProvider(provider.name) : handleConnectProvider(provider.name)}
                    disabled={loadingStates[`${provider.connected ? 'configure' : 'connect'}-${provider.name}`]}
                    className={`flex items-center space-x-2 px-6 py-2 rounded-xl font-semibold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ${
                      provider.connected
                        ? 'bg-gradient-to-r from-emerald-600 to-green-600 text-white hover:from-emerald-700 hover:to-green-700 shadow-lg'
                        : 'bg-gradient-to-r from-blue-600 to-purple-600 text-white hover:from-blue-700 hover:to-purple-700 shadow-lg'
                    }`}
                  >
                    {loadingStates[`${provider.connected ? 'configure' : 'connect'}-${provider.name}`] && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>{provider.connected ? 'Configure' : 'Connect'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-red-500 to-pink-500 rounded-xl flex items-center justify-center">
              <Shield className="w-4 h-4 text-white" />
            </div>
            Security Settings
          </h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <div>
                <h3 className="font-semibold text-slate-800 dark:text-white">Two-Factor Authentication</h3>
                <p className="text-slate-600 dark:text-slate-400 text-sm">Add an extra layer of security to your account</p>
              </div>
              <button 
                onClick={handleEnable2FA}
                disabled={loadingStates.enable2fa}
                className="flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-2 rounded-xl font-medium shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loadingStates.enable2fa && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Enable</span>
              </button>
            </div>
            <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <div>
                <h3 className="font-semibold text-slate-800 dark:text-white">API Rate Limiting</h3>
                <p className="text-slate-600 dark:text-slate-400 text-sm">Control API access frequency</p>
              </div>
              <span className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-medium">
                Enabled
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Notifications Tab */}
      {activeTab === 'notifications' && (
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-yellow-500 to-orange-500 rounded-xl flex items-center justify-center">
              <Bell className="w-4 h-4 text-white" />
            </div>
            Notification Preferences
          </h2>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <span className="font-medium text-slate-800 dark:text-white">Cost Alerts</span>
              <input type="checkbox" className="w-5 h-5 text-blue-600 rounded" defaultChecked />
            </div>
            <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <span className="font-medium text-slate-800 dark:text-white">Optimization Recommendations</span>
              <input type="checkbox" className="w-5 h-5 text-blue-600 rounded" defaultChecked />
            </div>
            <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <span className="font-medium text-slate-800 dark:text-white">Security Alerts</span>
              <input type="checkbox" className="w-5 h-5 text-blue-600 rounded" defaultChecked />
            </div>
          </div>
        </div>
      )}

      {/* Database Tab */}
      {activeTab === 'database' && (
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-emerald-500 rounded-xl flex items-center justify-center">
              <Database className="w-4 h-4 text-white" />
            </div>
            Database Configuration
          </h2>
          <div className="space-y-4">
            <div className="p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <label className="block font-medium text-slate-800 dark:text-white mb-2">Connection String</label>
              <input
                type="text"
                className="w-full p-3 border border-slate-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                placeholder="postgresql://user:pass@host:port/db"
              />
            </div>
            <div className="p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl">
              <label className="block font-medium text-slate-800 dark:text-white mb-2">Backup Frequency</label>
              <select className="w-full p-3 border border-slate-200 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-800 dark:text-white">
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* API Keys Tab */}
      {activeTab === 'api' && (
        <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-lg">
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-purple-500 to-indigo-500 rounded-xl flex items-center justify-center">
              <Key className="w-4 h-4 text-white" />
            </div>
            API Keys Management
          </h2>
          <div className="space-y-4">
            <div className="p-6 bg-slate-50 dark:bg-slate-700/50 rounded-xl border border-slate-200/50 dark:border-slate-600/50">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800 dark:text-white">Production API Key</h3>
                <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-full text-sm font-medium">Active</span>
              </div>
              <p className="font-mono text-sm text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 p-3 rounded-lg mb-4">
                sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
              </p>
              <div className="flex space-x-2">
                <button 
                  onClick={handleRegenerateKey}
                  disabled={loadingStates.regenerateKey}
                  className="flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loadingStates.regenerateKey && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Regenerate</span>
                </button>
                <button 
                  onClick={handleRevokeKey}
                  disabled={loadingStates.revokeKey}
                  className="flex items-center space-x-2 bg-red-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loadingStates.revokeKey && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Revoke</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
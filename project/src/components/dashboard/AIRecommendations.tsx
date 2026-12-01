import React, { useState, useEffect } from 'react';
import { Brain, TrendingDown, Zap, AlertTriangle, CheckCircle, Server, Database, HardDrive, RefreshCw, Eye, PlayCircle, Loader2 } from 'lucide-react';
import { apiService, BackendRecommendation } from '../../services/apiService';

const CATEGORY_ICONS: Record<string, typeof Server> = { compute: Server, storage: HardDrive, database: Database };

// Backend AIRecommendation (snake_case) -> the shape this page renders
const toCard = (r: BackendRecommendation) => ({
  id: r.id,
  title: r.title,
  description: r.description,
  impact: r.impact.toLocaleString(),
  confidence: r.confidence,
  priority: r.priority,
  category: r.category,
  resources: r.resource_ids,
  icon: CATEGORY_ICONS[r.category] || Zap,
  playbook: r.playbook_template,
  reasoning: r.reasoning,
  risks: r.risks,
  timeline: `${r.estimated_time_hours} hours`,
  status: r.status,
});

export const AIRecommendations: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
  const [recommendations, setRecommendations] = useState<ReturnType<typeof toCard>[]>([]);

  const loadRecommendations = async () => {
    try {
      setRecommendations((await apiService.getRecommendations()).map(toCard));
    } catch (error) {
      console.error('Failed to load recommendations:', error);
    }
  };

  useEffect(() => { loadRecommendations(); }, []);

  const handleGenerateRecommendations = async () => {
    setIsGenerating(true);
    try {
      await apiService.generateRecommendations();
      await loadRecommendations();
    } catch (error) {
      console.error('Failed to generate recommendations:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleViewPlaybook = async (recommendationId: string) => {
    setLoadingStates(prev => ({ ...prev, [`playbook_${recommendationId}`]: true }));
    try {
      const response = await apiService.generatePlaybook(recommendationId);
      // Open playbook content in a modal or new window
      console.log('Generated playbook:', response);
      alert('Playbook generated successfully! Check console for details.');
    } catch (error) {
      console.error('Failed to generate playbook:', error);
      alert('Failed to generate playbook. Please try again.');
    } finally {
      setLoadingStates(prev => ({ ...prev, [`playbook_${recommendationId}`]: false }));
    }
  };

  const handleApplyOptimization = async (recommendationId: string) => {
    setLoadingStates(prev => ({ ...prev, [`apply_${recommendationId}`]: true }));
    try {
      await apiService.applyRecommendation(recommendationId);
      // Update the recommendation status
      setRecommendations(prev => 
        prev.map(rec => 
          rec.id === recommendationId 
            ? { ...rec, status: 'applied' }
            : rec
        )
      );
      alert('Optimization applied successfully!');
    } catch (error) {
      console.error('Failed to apply optimization:', error);
      alert('Failed to apply optimization. Please try again.');
    } finally {
      setLoadingStates(prev => ({ ...prev, [`apply_${recommendationId}`]: false }));
    }
  };


  const categories = [
    { id: 'all', name: 'All Categories', count: recommendations.length },
    { id: 'compute', name: 'Compute', count: recommendations.filter(r => r.category === 'compute').length },
    { id: 'storage', name: 'Storage', count: recommendations.filter(r => r.category === 'storage').length },
    { id: 'database', name: 'Database', count: recommendations.filter(r => r.category === 'database').length }
  ];

  const filteredRecommendations = selectedCategory === 'all' 
    ? recommendations 
    : recommendations.filter(r => r.category === selectedCategory);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-400 bg-red-400/10';
      case 'medium': return 'text-yellow-400 bg-yellow-400/10';
      case 'low': return 'text-green-400 bg-green-400/10';
      default: return 'text-slate-400 bg-slate-400/10';
    }
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 90) return 'text-green-400';
    if (confidence >= 70) return 'text-yellow-400';
    return 'text-red-400';
  };

  return (
    <div className="space-y-8">
      <div className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-lg rounded-3xl p-8 border border-slate-200/50 dark:border-slate-700/50 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-3xl flex items-center justify-center shadow-lg">
                <Brain className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-slate-800 via-purple-700 to-pink-600 dark:from-white dark:via-purple-300 dark:to-pink-300 bg-clip-text text-transparent">
                  AI Recommendations
                </h1>
                <p className="text-lg text-slate-600 dark:text-slate-300 mt-2">
                  Machine learning-powered cost optimization suggestions
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <button
              onClick={handleGenerateRecommendations}
              disabled={isGenerating}
              className="flex items-center space-x-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-2xl hover:from-purple-700 hover:to-pink-700 transition-all duration-300 font-semibold shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <RefreshCw className="w-5 h-5" />
              )}
              <span>{isGenerating ? 'Generating...' : 'Generate New'}</span>
            </button>
            <div className="hidden lg:block">
              <div className="w-24 h-24 bg-gradient-to-br from-purple-500 to-pink-600 rounded-3xl flex items-center justify-center shadow-lg">
                <Zap className="w-12 h-12 text-white" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Savings Potential</p>
              <p className="text-2xl font-bold text-green-400">$8,923/mo</p>
            </div>
            <TrendingDown className="w-8 h-8 text-green-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Active Recommendations</p>
              <p className="text-2xl font-bold text-white">{recommendations.length}</p>
            </div>
            <Brain className="w-8 h-8 text-purple-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">High Priority</p>
              <p className="text-2xl font-bold text-red-400">
                {recommendations.filter(r => r.priority === 'high').length}
              </p>
            </div>
            <AlertTriangle className="w-8 h-8 text-red-400" />
          </div>
        </div>
        <div className="bg-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Avg. Confidence</p>
              <p className="text-2xl font-bold text-blue-400">92%</p>
            </div>
            <CheckCircle className="w-8 h-8 text-blue-400" />
          </div>
        </div>
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2 mb-8">
        {categories.map(category => (
          <button
            key={category.id}
            onClick={() => setSelectedCategory(category.id)}
            className={`px-4 py-2 rounded-lg transition-colors ${
              selectedCategory === category.id
                ? 'bg-blue-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {category.name} ({category.count})
          </button>
        ))}
      </div>

      {/* Recommendations List */}
      <div className="space-y-6">
        {filteredRecommendations.map(recommendation => {
          const Icon = recommendation.icon;
          return (
            <div key={recommendation.id} className="bg-slate-800 rounded-xl p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center">
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-white">{recommendation.title}</h3>
                    <p className="text-slate-400">{recommendation.description}</p>
                  </div>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <p className="text-2xl font-bold text-green-400">${recommendation.impact}</p>
                    <p className="text-slate-400 text-sm">monthly savings</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="flex items-center space-x-2">
                  <span className="text-slate-400">Priority:</span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(recommendation.priority)}`}>
                    {recommendation.priority.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-slate-400">Confidence:</span>
                  <span className={`font-semibold ${getConfidenceColor(recommendation.confidence)}`}>
                    {recommendation.confidence}%
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-slate-400">Est. Time:</span>
                  <span className="text-white">{recommendation.timeline}</span>
                </div>
              </div>

              <div className="bg-slate-700 rounded-lg p-4 mb-4">
                <h4 className="font-medium text-white mb-2">AI Reasoning</h4>
                <p className="text-slate-300 text-sm">{recommendation.reasoning}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <h4 className="font-medium text-white mb-2">Affected Resources</h4>
                  <div className="space-y-1">
                    {recommendation.resources.map(resource => (
                      <div key={resource} className="text-sm text-slate-400 font-mono bg-slate-900 px-2 py-1 rounded">
                        {resource}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-medium text-white mb-2">Potential Risks</h4>
                  <ul className="space-y-1">
                    {recommendation.risks.map((risk, index) => (
                      <li key={index} className="text-sm text-slate-400 flex items-center space-x-2">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="text-slate-400 text-sm">Ansible Playbook:</span>
                  <code className="text-blue-400 bg-slate-900 px-2 py-1 rounded text-sm">
                    {recommendation.playbook}
                  </code>
                </div>
                <div className="flex items-center space-x-3">
                  <button 
                    onClick={() => handleViewPlaybook(recommendation.id.toString())}
                    disabled={loadingStates[`playbook_${recommendation.id}`]}
                    className="flex items-center space-x-2 px-4 py-2 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loadingStates[`playbook_${recommendation.id}`] ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                    <span>View Playbook</span>
                  </button>
                  <button 
                    onClick={() => handleApplyOptimization(recommendation.id.toString())}
                    disabled={loadingStates[`apply_${recommendation.id}`]}
                    className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loadingStates[`apply_${recommendation.id}`] ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <PlayCircle className="w-4 h-4" />
                    )}
                    <span>Apply Optimization</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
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
      case 'high': return 'text-risk bg-risk/15';
      case 'medium': return 'text-warn bg-warn/15';
      case 'low': return 'text-mint bg-mint/10';
      default: return 'text-muted bg-raised';
    }
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 90) return 'text-mint';
    if (confidence >= 70) return 'text-warn';
    return 'text-risk';
  };

  return (
    <div className="space-y-8">
      <div className="bg-surface rounded-2xl p-6 border border-line">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center space-x-4 mb-4">
              <div>
                <h1 className="text-4xl font-semibold text-risk">
                  AI Recommendations
                </h1>
                <p className="text-lg text-muted mt-2">
                  Machine learning-powered cost optimization suggestions
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <button
              onClick={handleGenerateRecommendations}
              disabled={isGenerating}
              className="flex items-center space-x-2 px-6 py-3 bg-ember text-void rounded-full font-medium transition-colors duration-150 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <RefreshCw className="w-5 h-5" />
              )}
              <span>{isGenerating ? 'Generating...' : 'Generate New'}</span>
            </button>
            <div className="hidden lg:block">
            </div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-surface rounded-md p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm">Total Savings Potential</p>
              <p className="text-2xl font-semibold text-mint">$8,923/mo</p>
            </div>
            <TrendingDown className="w-8 h-8 text-mint" />
          </div>
        </div>
        <div className="bg-surface rounded-md p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm">Active Recommendations</p>
              <p className="text-2xl font-semibold text-fg">{recommendations.length}</p>
            </div>
            <Brain className="w-8 h-8 text-butter" />
          </div>
        </div>
        <div className="bg-surface rounded-md p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm">High Priority</p>
              <p className="text-2xl font-semibold text-risk">
                {recommendations.filter(r => r.priority === 'high').length}
              </p>
            </div>
            <AlertTriangle className="w-8 h-8 text-risk" />
          </div>
        </div>
        <div className="bg-surface rounded-md p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-muted text-sm">Avg. Confidence</p>
              <p className="text-2xl font-semibold text-butter">92%</p>
            </div>
            <CheckCircle className="w-8 h-8 text-butter" />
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
                ? 'bg-ember text-void'
                : 'bg-surface text-muted hover:bg-raised'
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
            <div key={recommendation.id} className="bg-surface rounded-md p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center space-x-4">
                  <div className="w-10 h-10 bg-raised rounded-lg flex items-center justify-center text-ember">
                    <Icon className="w-5 h-5 text-ember" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-fg">{recommendation.title}</h3>
                    <p className="text-muted">{recommendation.description}</p>
                  </div>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="text-right">
                    <p className="text-2xl font-semibold text-mint">${recommendation.impact}</p>
                    <p className="text-muted text-sm">monthly savings</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="flex items-center space-x-2">
                  <span className="text-muted">Priority:</span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(recommendation.priority)}`}>
                    {recommendation.priority.toUpperCase()}
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-muted">Confidence:</span>
                  <span className={`font-semibold ${getConfidenceColor(recommendation.confidence)}`}>
                    {recommendation.confidence}%
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-muted">Est. Time:</span>
                  <span className="text-fg">{recommendation.timeline}</span>
                </div>
              </div>

              <div className="bg-raised rounded-lg p-4 mb-4">
                <h4 className="font-medium text-fg mb-2">AI Reasoning</h4>
                <p className="text-muted text-sm">{recommendation.reasoning}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <h4 className="font-medium text-fg mb-2">Affected Resources</h4>
                  <div className="space-y-1">
                    {recommendation.resources.map(resource => (
                      <div key={resource} className="text-sm text-muted font-mono bg-void px-2 py-1 rounded">
                        {resource}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="font-medium text-fg mb-2">Potential Risks</h4>
                  <ul className="space-y-1">
                    {recommendation.risks.map((risk, index) => (
                      <li key={index} className="text-sm text-muted flex items-center space-x-2">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="text-muted text-sm">Ansible Playbook:</span>
                  <code className="text-butter bg-void px-2 py-1 rounded text-sm">
                    {recommendation.playbook}
                  </code>
                </div>
                <div className="flex items-center space-x-3">
                  <button 
                    onClick={() => handleViewPlaybook(recommendation.id.toString())}
                    disabled={loadingStates[`playbook_${recommendation.id}`]}
                    className="flex items-center space-x-2 px-4 py-2 bg-raised text-fg rounded-full hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
                    className="flex items-center space-x-2 px-4 py-2 bg-ember text-void rounded-full font-medium hover:bg-ember-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
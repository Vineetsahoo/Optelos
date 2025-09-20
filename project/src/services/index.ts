// Main services export for the AI Cloud Cost Optimizer

// Individual service exports
export * from './cloudProviders';
export * from './aiService';
export * from './playbookService';
export * from './monitoringService';
export * from './analyticsService';
export * from './authService';
export * from './configService';

// Service initialization utility
export function initializeServices() {
  console.log('🚀 AI Cloud Cost Optimizer services ready for initialization');
  
  // Services will be initialized by individual components as needed
  // This avoids circular dependencies and allows for lazy loading
}

// Development mode helpers
if (typeof window !== 'undefined' && import.meta.env?.MODE === 'development') {
  console.log('🔧 Development mode: Services available for import');
}
import { defineConfig, devices } from '@playwright/test';

// The production build under the Content-Security-Policy Vercel sends. The dev server cannot be used: it needs inline scripts.
export default defineConfig({
  testDir: 'e2e-csp',
  timeout: 90_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3002', trace: 'retain-on-failure' },
  webServer: [
    {
      command: `${process.env.PYTHON ?? 'python'} -m app.seed --reset && ${process.env.PYTHON ?? 'python'} -m uvicorn main:app --port 8002`,
      cwd: 'backend',
      url: 'http://localhost:8002/health',
      reuseExistingServer: !process.env.CI,
      env: { OPTELOS_AWS_PRINCIPAL_ARN: '', DATABASE_URL: 'sqlite:///e2e-csp.db', EXECUTION_SECONDS: '1' },
    },
    {
      command: 'npx vite build --outDir dist-csp && npx vite preview --config vite.csp.config.ts --outDir dist-csp --port 3002 --strictPort',
      url: 'http://localhost:3002',
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: { VITE_API_BASE_URL: '/api' },
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

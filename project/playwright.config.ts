import { defineConfig, devices } from '@playwright/test';

// Starts the real backend and frontend. Set PYTHON to the interpreter that has the backend requirements installed.
export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  webServer: [
    {
      // a throwaway database, reset to the sample data on every run so tests start from the same state
      command: `${process.env.PYTHON ?? 'python'} -m app.seed --reset && ${process.env.PYTHON ?? 'python'} -m uvicorn main:app --port 8000`,
      cwd: 'backend',
      url: 'http://localhost:8000/health',
      reuseExistingServer: !process.env.CI,
      env: { OPTELOS_AWS_PRINCIPAL_ARN: '', DATABASE_URL: 'sqlite:///e2e.db', LOGIN_MAX_FAILURES: '1000', EXECUTION_SECONDS: '1' },
    },
    { command: 'npm run dev -- --port 3000', url: 'http://localhost:3000', reuseExistingServer: !process.env.CI },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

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
      command: `${process.env.PYTHON ?? 'python'} -m uvicorn main:app --port 8000`,
      cwd: 'backend',
      url: 'http://localhost:8000/health',
      reuseExistingServer: !process.env.CI,
      env: { DATA_FILE: '', LOGIN_MAX_FAILURES: '1000', EXECUTION_SECONDS: '1' },
    },
    { command: 'npm run dev -- --port 3000', url: 'http://localhost:3000', reuseExistingServer: !process.env.CI },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

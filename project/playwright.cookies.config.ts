import { defineConfig, devices } from '@playwright/test';

// The same app with cookie sessions switched on (AUTH_COOKIES=1 on the API, VITE_AUTH_COOKIES=1 in the build), on other ports.
export default defineConfig({
  testDir: 'e2e-cookies',
  timeout: 45_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3001', trace: 'retain-on-failure' },
  webServer: [
    {
      command: `${process.env.PYTHON ?? 'python'} -m app.seed --reset && ${process.env.PYTHON ?? 'python'} -m uvicorn main:app --port 8001`,
      cwd: 'backend',
      url: 'http://localhost:8001/health',
      reuseExistingServer: !process.env.CI,
      env: { OPTELOS_AWS_PRINCIPAL_ARN: '', DATABASE_URL: 'sqlite:///e2e-cookies.db', AUTH_COOKIES: '1', CORS_ORIGINS: 'http://localhost:3001', LOGIN_MAX_FAILURES: '1000', EXECUTION_SECONDS: '1' },
    },
    {
      command: 'npm run dev -- --port 3001',
      url: 'http://localhost:3001',
      reuseExistingServer: !process.env.CI,
      env: { VITE_AUTH_COOKIES: '1', VITE_API_BASE_URL: 'http://localhost:8001/api' },
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_WEBSOCKET_URL: string
  readonly VITE_AUTH_COOKIES?: string
  readonly VITE_API_TIMEOUT: string
  readonly VITE_API_RETRY_ATTEMPTS: string
  readonly VITE_SESSION_TIMEOUT: string
  readonly VITE_MFA_ENABLED: string
  readonly VITE_CSRF_ENABLED: string
  readonly VITE_HTTPS_ONLY: string
  readonly VITE_MAX_LOGIN_ATTEMPTS: string
  readonly VITE_PASSWORD_MIN_LENGTH: string
  readonly VITE_PASSWORD_REQUIRE_UPPERCASE: string
  readonly VITE_PASSWORD_REQUIRE_LOWERCASE: string
  readonly VITE_PASSWORD_REQUIRE_NUMBERS: string
  readonly VITE_PASSWORD_REQUIRE_SPECIAL: string
  readonly VITE_PASSWORD_MAX_AGE: string
  readonly VITE_PASSWORD_PREVENT_REUSE: string
  readonly VITE_METRICS_INTERVAL: string
  readonly VITE_ALERTING_ENABLED: string
  readonly VITE_AI_ENABLED: string
  readonly VITE_AUTO_OPTIMIZATION_ENABLED: string
  readonly VITE_MULTI_CLOUD_ENABLED: string
  readonly VITE_ANALYTICS_ENABLED: string
  readonly VITE_DEFAULT_THEME: string
  readonly VITE_UI_REFRESH_INTERVAL: string
  readonly VITE_MAX_DASHBOARD_CARDS: string
  readonly VITE_APP_VERSION: string
  readonly VITE_BUILD_DATE: string
  readonly VITE_COMMIT_HASH: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

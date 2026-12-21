/** What to tell a person when sign-in fails. The server's own message is kept where it is already clear. */
export function describeAuthError(error: unknown): string {
  const e = error as { response?: { status?: number; data?: { detail?: unknown }; headers?: Record<string, string> }; code?: string; message?: string };
  const status = e?.response?.status;
  if (status === 429) {
    const seconds = Number(e.response?.headers?.['retry-after']);
    return Number.isFinite(seconds) && seconds > 0
      ? `Too many attempts. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`
      : 'Too many attempts. Wait a minute and try again.';
  }
  if (status === 403) return 'This address is not allowed to sign in. Open Optelos from its usual address and try again.';
  if (!e?.response && e?.code === 'ERR_NETWORK') return 'Cannot reach the server. Check your connection and try again.';
  const detail = e?.response?.data?.detail;
  if (typeof detail === 'string' && detail) return detail;
  return error instanceof Error && error.message ? error.message : 'Sign-in failed. Try again.';
}

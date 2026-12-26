import { User } from '../types';

/** The part of localStorage / sessionStorage that the session needs, so tests can pass an in-memory one */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type EndReason = 'expired';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'current_user';
const REASON_KEY = 'session_end_reason';

/**
 * Where the signed-in state lives. In cookie mode the server's HttpOnly cookie is the credential, so no token is
 * stored here (a script cannot read it, which is the point); only the profile is kept so the UI can render.
 */
export function createSessionStore(local: KeyValueStore, session: KeyValueStore, cookieMode: boolean) {
  const clear = () => {
    local.removeItem(TOKEN_KEY);
    local.removeItem(USER_KEY);
  };
  return {
    cookieMode,
    save(token: string, user: User) {
      if (!cookieMode) local.setItem(TOKEN_KEY, token);
      local.setItem(USER_KEY, JSON.stringify(user));
    },
    token: () => (cookieMode ? null : local.getItem(TOKEN_KEY)),
    user(): User | null {
      try {
        if (!cookieMode && !local.getItem(TOKEN_KEY)) return null;
        return JSON.parse(local.getItem(USER_KEY) ?? 'null') as User | null;
      } catch {
        return null;
      }
    },
    /** Keeps the stored profile in step after a rename; returns it, or null when nobody is signed in */
    rename(name: string): User | null {
      const current = this.user();
      if (!current) return null;
      const next = { ...current, name };
      local.setItem(USER_KEY, JSON.stringify(next));
      return next;
    },
    clear,
    /** The server ended the session (idle or absolute timeout, or signed out elsewhere); remember why for the sign-in screen */
    end(reason: EndReason) {
      clear();
      session.setItem(REASON_KEY, reason);
    },
    /** Reads the reason without clearing it, for render code that React may run twice */
    peekEndReason: (): EndReason | null => session.getItem(REASON_KEY) as EndReason | null,
    takeEndReason(): EndReason | null {
      const reason = session.getItem(REASON_KEY) as EndReason | null;
      session.removeItem(REASON_KEY);
      return reason;
    },
  };
}

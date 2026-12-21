import { User } from '../types';
import { apiService } from './apiService';
import { retryWhileWaking } from '../utils/coldStart';
import { session } from './session';

// Shape returned by the backend (snake_case)
interface BackendUser extends Omit<User, 'createdAt' | 'lastLoginAt' | 'isActive'> {
  created_at: string;
  last_login_at?: string;
  is_active: boolean;
}

export async function login(email: string, password: string): Promise<User> {
  const res = (await retryWhileWaking(() => apiService.login(email, password))) as { access_token: string; user: BackendUser };
  const u = res.user;
  const user: User = {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    permissions: u.permissions,
    createdAt: new Date(u.created_at),
    lastLoginAt: u.last_login_at ? new Date(u.last_login_at) : undefined,
    isActive: u.is_active,
  };
  session.save(res.access_token, user);
  return user;
}

// The token is opaque; an expired one gets a 401 from the backend and apiService signs the user out
export const getStoredUser = (): User | null => session.user();

/** Ends this browser's session, or every session of the account. Signs out locally even if the server call fails. */
export async function signOut(everywhere = false): Promise<void> {
  try {
    await (everywhere ? apiService.logoutAll() : apiService.logout());
  } catch (error) {
    console.error('Logout error:', error);
  } finally {
    session.clear();
    window.location.reload();
  }
}

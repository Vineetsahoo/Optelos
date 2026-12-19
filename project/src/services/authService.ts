import { User } from '../types';
import { apiService } from './apiService';
import { retryWhileWaking } from '../utils/coldStart';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'current_user';

// Shape returned by the backend (snake_case)
interface BackendUser extends Omit<User, 'createdAt' | 'lastLoginAt' | 'isActive'> {
  created_at: string;
  last_login_at?: string;
  is_active: boolean;
}

export async function login(email: string, password: string): Promise<User> {
  try {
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
    localStorage.setItem(TOKEN_KEY, res.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    return user;
  } catch (error) {
    const detail = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
    throw new Error(detail || (error instanceof Error ? error.message : 'Unknown error'), { cause: error });
  }
}

// The token is opaque; an expired one gets a 401 from the backend and apiService signs the user out
export function getStoredUser(): User | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ? (JSON.parse(localStorage.getItem(USER_KEY) ?? 'null') as User | null) : null;
  } catch {
    return null;
  }
}

import { createSessionStore } from '../utils/sessionStore';

/** Build-time switch: VITE_AUTH_COOKIES=1 signs in with the server's HttpOnly cookie instead of a token kept in the browser. */
export const COOKIE_MODE = import.meta.env.VITE_AUTH_COOKIES === '1';

export const session = createSessionStore(window.localStorage, window.sessionStorage, COOKIE_MODE);

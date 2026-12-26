import { createSessionStore, KeyValueStore } from './sessionStore';

const memory = (): KeyValueStore & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = v; },
    removeItem: (k) => { delete data[k]; },
  };
};
const user = { id: 'u1', email: 'a@b.c', name: 'A', role: 'admin', permissions: [], createdAt: new Date(0), isActive: true };

describe('session store, bearer mode', () => {
  it('keeps the token and the user, and clears both', () => {
    const local = memory();
    const s = createSessionStore(local, memory(), false);
    s.save('tok', user as never);
    expect(s.token()).toBe('tok');
    expect(s.user()?.email).toBe('a@b.c');
    s.clear();
    expect(s.token()).toBeNull();
    expect(s.user()).toBeNull();
  });
  it('treats a stored user without a token as signed out', () => {
    const local = memory();
    local.setItem('current_user', JSON.stringify(user));
    expect(createSessionStore(local, memory(), false).user()).toBeNull();
  });
});

describe('session store, cookie mode', () => {
  it('never stores the token, since the HttpOnly cookie is the credential', () => {
    const local = memory();
    const s = createSessionStore(local, memory(), true);
    s.save('tok', user as never);
    expect(s.token()).toBeNull();
    expect(JSON.stringify(local.data)).not.toContain('tok');
    expect(s.user()?.email).toBe('a@b.c');
  });
});

describe('profile changes', () => {
  it('renames the stored user and keeps the token', () => {
    const s = createSessionStore(memory(), memory(), false);
    s.save('tok', user as never);
    expect(s.rename('New Name')?.name).toBe('New Name');
    expect(s.user()?.name).toBe('New Name');
    expect(s.token()).toBe('tok');
  });
  it('does nothing when nobody is signed in', () => {
    const local = memory();
    expect(createSessionStore(local, memory(), true).rename('X')).toBeNull();
    expect(local.data).toEqual({});
  });
});

describe('why a session ended', () => {
  it('is reported once after an expiry, and the stored user is gone', () => {
    const local = memory();
    const s = createSessionStore(local, memory(), false);
    s.save('tok', user as never);
    s.end('expired');
    expect(s.user()).toBeNull();
    expect(s.takeEndReason()).toBe('expired');
    expect(s.takeEndReason()).toBeNull();
  });
  it('is absent after a normal sign-out', () => {
    const s = createSessionStore(memory(), memory(), false);
    s.clear();
    expect(s.takeEndReason()).toBeNull();
  });
});

it('can be peeked without being consumed', () => {
  const s = createSessionStore(memory(), memory(), false);
  s.end('expired');
  expect(s.peekEndReason()).toBe('expired');
  expect(s.peekEndReason()).toBe('expired');
  expect(s.takeEndReason()).toBe('expired');
  expect(s.peekEndReason()).toBeNull();
});

it('survives corrupted user data', () => {
  const local = memory();
  local.setItem('auth_token', 't');
  local.setItem('current_user', '{not json');
  expect(createSessionStore(local, memory(), false).user()).toBeNull();
});

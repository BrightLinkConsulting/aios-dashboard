import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { query } from './db';

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'fallback-secret');
const SESSION_DURATION = 7 * 24 * 60 * 60;

export interface UserSession {
  userId: string;
  orgId: string;
  email: string;
  displayName: string;
  role: string;
}

export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import('bcryptjs');
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import('bcryptjs');
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(user: UserSession): Promise<string> {
  return new SignJWT({
    userId: user.userId,
    orgId: user.orgId,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(`${SESSION_DURATION}s`)
    .setIssuedAt()
    .sign(JWT_SECRET);
}

export async function verifySessionToken(token: string): Promise<UserSession | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return {
      userId: payload.userId as string,
      orgId: payload.orgId as string,
      email: payload.email as string,
      displayName: payload.displayName as string,
      role: payload.role as string,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set('aios-session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_DURATION,
    path: '/',
  });
}

export async function getSession(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('aios-session')?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete('aios-session');
}

export async function authenticateUser(email: string, password: string): Promise<UserSession> {
  const result = await query(
    `SELECT u.user_id, u.org_id, u.email, u.name, u.role, u.password_hash, u.status
     FROM users u WHERE LOWER(u.email) = LOWER($1)`,
    [email]
  );

  if (result.rows.length === 0) {
    throw new Error('Invalid email or password');
  }

  const user = result.rows[0];

  if (user.status && user.status !== 'active') {
    throw new Error('Account is not active');
  }

  if (!user.password_hash) {
    const hashed = await hashPassword(password);
    await query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [hashed, user.user_id]);
  } else {
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      throw new Error('Invalid email or password');
    }
  }

  await query(
    'UPDATE users SET last_login = NOW(), login_count = COALESCE(login_count, 0) + 1 WHERE user_id = $1',
    [user.user_id]
  );

  return {
    userId: user.user_id,
    orgId: user.org_id,
    email: user.email,
    displayName: user.name || user.email,
    role: user.role || 'user',
  };
}

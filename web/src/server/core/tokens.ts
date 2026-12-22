import { randomUUID } from 'node:crypto';
import { C, firestore, nowIso } from './db';
import { fileUrl } from './files';
import type { Principal } from './http';
import { fullName, ROLES, type RefreshTokenDoc, type Role, type UserDoc } from './models';
import { randomToken, sha256, signJwt, verifyJwt } from './security';
import { settings } from './settings';

// ---------- Clave de firma ----------

let jwtKey: Promise<string> | undefined;

/**
 * Clave para firmar las sesiones: JWT_KEY si está definida; si no, se genera una vez y se guarda en
 * Firestore (config/jwt), que solo el servidor puede leer. Así no hay que configurar secretos a mano.
 */
export function getJwtKey(): Promise<string> {
  if (settings.jwt.key) return Promise.resolve(settings.jwt.key);
  jwtKey ??= (async () => {
    const ref = firestore().collection(C.config).doc('jwt');
    const snap = await ref.get();
    const existing = snap.get('key') as string | undefined;
    if (existing) return existing;
    const key = randomToken(48);
    try {
      await ref.create({ key, createdAt: nowIso() });
      return key;
    } catch {
      // Otra instancia la creó al mismo tiempo: se usa la suya.
      return (await ref.get()).get('key') as string;
    }
  })().catch((err) => {
    jwtKey = undefined;
    throw err;
  });
  return jwtKey;
}

// ---------- DTO del usuario (igual que UserDto de la API .NET) ----------

export interface UserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: Role;
  phone: string | null;
  isActive: boolean;
  branchId: string | null;
  avatarUrl: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export function userDto(u: UserDoc): UserDto {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    fullName: fullName(u),
    role: u.role,
    phone: u.phone,
    isActive: u.isActive,
    branchId: u.branchId,
    avatarUrl: u.avatarKey ? fileUrl(u.avatarKey) : null,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  user: UserDto;
}

// ---------- Emisión, renovación y revocación ----------

export async function issueTokens(user: UserDoc): Promise<AuthResponse> {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + settings.jwt.accessTokenMinutes * 60;
  const accessToken = signJwt(
    {
      sub: user.id,
      email: user.email,
      name: fullName(user),
      role: user.role,
      jti: randomUUID().replace(/-/g, ''),
      iss: settings.jwt.issuer,
      aud: settings.jwt.audience,
      iat: now,
      nbf: now,
      exp,
    },
    await getJwtKey(),
  );

  const refreshToken = randomToken();
  const doc: RefreshTokenDoc = {
    userId: user.id,
    expiresAt: new Date(Date.now() + settings.jwt.refreshTokenDays * 86_400_000).toISOString(),
    revokedAt: null,
    createdAt: nowIso(),
  };
  await firestore().collection(C.refreshTokens).doc(sha256(refreshToken)).set(doc);

  return { accessToken, refreshToken, expiresAt: new Date(exp * 1000).toISOString(), user: userDto(user) };
}

/** Rota el refresh token. Si se reutiliza uno ya rotado (posible robo) se cierran todas las sesiones. */
export async function refreshTokens(refreshToken: string): Promise<AuthResponse | null> {
  const db = firestore();
  const ref = db.collection(C.refreshTokens).doc(sha256(refreshToken));
  type Outcome = { kind: 'ok'; user: UserDoc } | { kind: 'reuse'; userId: string } | null;
  const outcome = await db.runTransaction(async (tx): Promise<Outcome> => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const stored = snap.data() as RefreshTokenDoc;
    if (stored.revokedAt) return { kind: 'reuse', userId: stored.userId };
    if (stored.expiresAt < nowIso()) return null;
    const userSnap = await tx.get(db.collection(C.users).doc(stored.userId));
    const user = userSnap.exists ? ({ ...(userSnap.data() as UserDoc), id: userSnap.id }) : null;
    if (!user || !user.isActive || user.deletedAt) return null;
    tx.update(ref, { revokedAt: nowIso() });
    return { kind: 'ok', user };
  });
  if (!outcome) return null;
  if (outcome.kind === 'reuse') {
    await revokeAllTokens(outcome.userId);
    return null;
  }
  return issueTokens(outcome.user);
}

export async function revokeToken(refreshToken: string): Promise<void> {
  const ref = firestore().collection(C.refreshTokens).doc(sha256(refreshToken));
  const snap = await ref.get();
  if (snap.exists && !snap.get('revokedAt')) await ref.update({ revokedAt: nowIso() });
}

export async function revokeAllTokens(userId: string): Promise<void> {
  const db = firestore();
  const snaps = await db.collection(C.refreshTokens).where('userId', '==', userId).where('revokedAt', '==', null).get();
  const now = nowIso();
  for (let i = 0; i < snaps.docs.length; i += 400) {
    const batch = db.batch();
    snaps.docs.slice(i, i + 400).forEach((d) => batch.update(d.ref, { revokedAt: now }));
    await batch.commit();
  }
}

/** Lee el usuario del encabezado Authorization: Bearer <token>; undefined si no hay token válido. */
export async function authenticate(req: Request): Promise<Principal | undefined> {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return undefined;
  const claims = verifyJwt(header.slice(7).trim(), await getJwtKey(), settings.jwt.issuer, settings.jwt.audience);
  if (!claims || !(ROLES as readonly string[]).includes(claims.role)) return undefined;
  return { id: claims.sub, email: claims.email, name: claims.name, role: claims.role as Role };
}

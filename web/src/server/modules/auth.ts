import { C, firestore, getDoc, nowIso } from '../core/db';
import { AppError, badRequest, unauthorized } from '../core/errors';
import { allow, route, tooManyRequests, type Ctx, type Route } from '../core/http';
import { emailTemplates, sendEmail } from '../core/messaging';
import type { PasswordResetTokenDoc, UserDoc } from '../core/models';
import { DUMMY_HASH, hashPassword, randomToken, sha256, validatePassword, verifyPassword } from '../core/security';
import { settings } from '../core/settings';
import { issueTokens, refreshTokens, revokeAllTokens, revokeToken, userDto } from '../core/tokens';
import { normalizeEmail, rawStr, str } from '../core/validate';

/** Busca un usuario no eliminado por correo (índice userEmails). */
export async function findUserByEmail(email: string): Promise<UserDoc | null> {
  const idx = await getDoc<{ userId: string }>(C.userEmails, normalizeEmail(email));
  if (!idx) return null;
  const user = await getDoc<UserDoc>(C.users, idx.userId);
  return user && !user.deletedAt ? user : null;
}

async function login(ctx: Ctx) {
  const body = await ctx.json();
  const email = normalizeEmail(str(body, 'email', 'El correo', { email: true }));
  const password = rawStr(body, 'password', 'La contraseña');
  // Además del límite por IP, un límite por cuenta frena intentos repartidos entre muchas IPs.
  if (!allow(`login:${email}`, 10, 15 * 60_000)) throw tooManyRequests();

  const user = await findUserByEmail(email);
  if (!user) {
    await verifyPassword(password, DUMMY_HASH);
    throw unauthorized('Correo o contraseña incorrectos.');
  }
  if (!(await verifyPassword(password, user.passwordHash))) throw unauthorized('Correo o contraseña incorrectos.');
  if (!user.isActive) throw new AppError(403, 'Tu cuenta está desactivada. Contacta a la administración del box.');

  user.lastLoginAt = nowIso();
  await firestore().collection(C.users).doc(user.id).update({ lastLoginAt: user.lastLoginAt });
  return issueTokens(user);
}

async function refresh(ctx: Ctx) {
  const token = rawStr(await ctx.json(), 'refreshToken', 'El token');
  const result = await refreshTokens(token);
  if (!result) throw unauthorized('Tu sesión expiró. Inicia sesión de nuevo.');
  return result;
}

async function logout(ctx: Ctx) {
  const token = rawStr(await ctx.json(), 'refreshToken', 'El token');
  await revokeToken(token);
}

async function forgotPassword(ctx: Ctx) {
  const email = normalizeEmail(str(await ctx.json(), 'email', 'El correo', { email: true }));
  const user = await findUserByEmail(email);
  let devResetLink: string | null = null;
  if (user?.isActive) {
    const token = randomToken();
    const doc: PasswordResetTokenDoc = {
      userId: user.id,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      usedAt: null,
      createdAt: nowIso(),
    };
    await firestore().collection(C.passwordResetTokens).doc(sha256(token)).set(doc);
    const link = `${settings.webUrl ?? ctx.origin}/reset-password?token=${encodeURIComponent(token)}`;
    await sendEmail(user.email, `Restablece tu contraseña — ${settings.appName}`, emailTemplates.resetPassword(user.firstName, link));
    if (!settings.isProduction) devResetLink = link;
  }
  // Misma respuesta exista o no el correo (evita enumerar usuarios).
  return { message: 'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.', devResetLink };
}

async function resetPassword(ctx: Ctx) {
  const body = await ctx.json();
  const token = rawStr(body, 'token', 'El enlace');
  const newPassword = validatePassword(body.newPassword, 'newPassword');
  const db = firestore();
  const ref = db.collection(C.passwordResetTokens).doc(sha256(token));
  const passwordHash = await hashPassword(newPassword);

  const userId = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const reset = snap.exists ? (snap.data() as PasswordResetTokenDoc) : null;
    const userSnap = reset ? await tx.get(db.collection(C.users).doc(reset.userId)) : null;
    if (!reset || !userSnap?.exists || reset.usedAt || reset.expiresAt < nowIso())
      throw badRequest('El enlace no es válido o ya expiró. Solicita uno nuevo.');
    const now = nowIso();
    tx.update(ref, { usedAt: now });
    tx.update(userSnap.ref, { passwordHash, updatedAt: now });
    return reset.userId;
  });
  await revokeAllTokens(userId);
  return { message: 'Contraseña actualizada. Ya puedes iniciar sesión.', devResetLink: null };
}

async function changePassword(ctx: Ctx) {
  const body = await ctx.json();
  const current = rawStr(body, 'currentPassword', 'La contraseña actual');
  const next = rawStr(body, 'newPassword', 'La nueva contraseña');
  const user = await getDoc<UserDoc>(C.users, ctx.me.id);
  if (!user) throw new AppError(404, 'Usuario no encontrado.');
  if (!(await verifyPassword(current, user.passwordHash))) throw badRequest('La contraseña actual no es correcta.', 'currentPassword');
  if (current === next) throw badRequest('La nueva contraseña debe ser diferente a la actual.', 'newPassword');
  validatePassword(next, 'newPassword');

  user.passwordHash = await hashPassword(next);
  user.updatedAt = nowIso();
  await firestore().collection(C.users).doc(user.id).update({ passwordHash: user.passwordHash, updatedAt: user.updatedAt });
  // Cierra las demás sesiones y entrega tokens nuevos para esta.
  await revokeAllTokens(user.id);
  return issueTokens(user);
}

async function me(ctx: Ctx) {
  const user = await getDoc<UserDoc>(C.users, ctx.me.id);
  if (!user || user.deletedAt) throw unauthorized();
  return userDto(user);
}

export const authRoutes: Route[] = [
  route('POST', 'auth/login', 'anon', login, true),
  route('POST', 'auth/refresh', 'anon', refresh, true),
  route('POST', 'auth/logout', 'anon', logout),
  route('POST', 'auth/forgot-password', 'anon', forgotPassword, true),
  route('POST', 'auth/reset-password', 'anon', resetPassword, true),
  route('POST', 'auth/change-password', 'user', changePassword),
  route('GET', 'auth/me', 'user', me),
];

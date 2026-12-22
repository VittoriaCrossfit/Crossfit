import { randomInt } from 'node:crypto';
import { C, firestore, newId, nowIso } from '../core/db';
import { badRequest, conflict } from '../core/errors';
import { route, type Ctx, type Route } from '../core/http';
import type { UserDoc } from '../core/models';
import { hashPassword, safeEqual, validatePassword } from '../core/security';
import { normalizeEmail, rawStr, str } from '../core/validate';

/**
 * Primer uso: crear la cuenta del administrador cuando la base está vacía.
 * Mientras no exista un administrador, el servidor guarda un código de un solo uso en Firestore
 * (config/setup) y lo escribe en su registro. Solo quien entra a la consola de Firebase o a los
 * registros puede verlo, y con él se crea el administrador desde la web (/setup).
 */

// Sin caracteres que se confunden (0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function newCode(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

const normalizeCode = (v: string) => v.replace(/[\s-]/g, '').toUpperCase();

const adminsQuery = () => firestore().collection(C.users).where('role', '==', 'Admin').where('deletedAt', '==', null).limit(1);
const setupRef = () => firestore().collection(C.config).doc('setup');

async function anyAdmin(): Promise<boolean> {
  return !(await adminsQuery().get()).empty;
}

/** Si falta el administrador, asegura que exista el código y lo escribe en el registro. */
export async function announceSetup(): Promise<string | null> {
  if (await anyAdmin()) return null;
  const ref = setupRef();
  let code = (await ref.get()).get('code') as string | undefined;
  if (!code) {
    code = newCode();
    try {
      await ref.create({ code, createdAt: nowIso() });
    } catch {
      code = (await ref.get()).get('code') as string;
    }
  }
  console.warn(
    `PRIMER USO: no hay administrador. Abre la web en /setup y escribe este codigo: ${code} ` +
      '(también está en la consola de Firebase: Firestore → config → setup).',
  );
  return code;
}

async function status() {
  const needsAdmin = !(await anyAdmin());
  if (needsAdmin) await announceSetup();
  return { needsAdmin };
}

async function createAdmin(ctx: Ctx) {
  const body = await ctx.json();
  const code = str(body, 'code', 'El código');
  const firstName = str(body, 'firstName', 'El nombre', { max: 80 });
  const lastName = str(body, 'lastName', 'Los apellidos', { max: 80 });
  const email = normalizeEmail(str(body, 'email', 'El correo', { max: 150, email: true }));
  const password = rawStr(body, 'password', 'La contraseña');
  validatePassword(password);
  const passwordHash = await hashPassword(password);

  const db = firestore();
  await db.runTransaction(async (tx) => {
    const admins = await tx.get(adminsQuery());
    if (!admins.empty) throw conflict('El administrador ya fue creado. Inicia sesión con su correo.');
    const setup = await tx.get(setupRef());
    const expected = setup.get('code') as string | undefined;
    if (!expected || !safeEqual(normalizeCode(code), normalizeCode(expected)))
      throw badRequest('El código no es correcto. Usa el que aparece en la consola de Firebase (Firestore → config → setup).', 'code');
    const emailRef = db.collection(C.userEmails).doc(email);
    if ((await tx.get(emailRef)).exists) throw conflict('Ya existe una cuenta con ese correo.');

    const now = nowIso();
    const user: UserDoc = {
      id: newId(),
      email,
      passwordHash,
      firstName,
      lastName,
      phone: null,
      role: 'Admin',
      isActive: true,
      branchId: null,
      avatarKey: null,
      lastLoginAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    tx.create(db.collection(C.users).doc(user.id), user);
    tx.create(emailRef, { userId: user.id });
    tx.delete(setupRef());
  });
  console.info(`Administrador creado desde la configuración inicial: ${email}`);
}

export const setupRoutes: Route[] = [
  route('GET', 'setup/status', 'anon', status),
  route('POST', 'setup/admin', 'anon', createAdmin, true),
  route('GET', 'health', 'anon', () => ({ status: 'ok', time: nowIso() })),
];

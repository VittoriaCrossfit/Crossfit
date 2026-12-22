import nodemailer, { type Transporter } from 'nodemailer';
import { getMessaging } from 'firebase-admin/messaging';
import { C, firebaseApp, firestore, newId, nowIso } from './db';
import type { Ctx } from './http';
import type { Role } from './models';

// ---------- Correo ----------

const smtp = {
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT ?? 587),
  user: process.env.SMTP_USER,
  password: process.env.SMTP_PASSWORD,
  from: process.env.SMTP_FROM ?? 'no-reply@vittoria.test',
};

let transporter: Transporter | undefined;

export const emailConfigured = () => !!smtp.host;

/** Envía un correo por SMTP; sin SMTP configurado lo escribe en el registro. */
export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  if (!smtp.host) {
    console.info(`[EMAIL simulado] Para: ${to} | Asunto: ${subject}\n${html}`);
    return;
  }
  transporter ??= nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
  });
  await transporter.sendMail({ from: smtp.from, to, subject, html });
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const emailTemplates = {
  resetPassword: (firstName: string, link: string) => `
<div style="font-family:Arial,sans-serif;background:#0b0f19;color:#fff;padding:32px">
  <h2 style="color:#ffc21a;margin:0 0 16px">VITTORIA CROSSFIT</h2>
  <p>Hola ${esc(firstName)},</p>
  <p>Recibimos una solicitud para restablecer tu contraseña. El enlace es válido durante 1 hora.</p>
  <p><a href="${esc(link)}" style="display:inline-block;background:#ffc21a;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Restablecer contraseña</a></p>
  <p style="color:#9aa4b2;font-size:12px">Si no fuiste tú, ignora este correo.</p>
</div>`,
  welcome: (firstName: string, email: string, tempPassword: string, webUrl: string) => `
<div style="font-family:Arial,sans-serif;background:#0b0f19;color:#fff;padding:32px">
  <h2 style="color:#ffc21a;margin:0 0 16px">¡Bienvenido a Vittoria CrossFit!</h2>
  <p>Hola ${esc(firstName)}, ya tienes acceso a la plataforma.</p>
  <p>Usuario: <b>${esc(email)}</b><br/>Contraseña temporal: <b>${esc(tempPassword)}</b></p>
  <p><a href="${esc(webUrl)}" style="color:#ffc21a">Entrar a la plataforma</a> y cambia tu contraseña en "Mi perfil".</p>
</div>`,
};

// ---------- Push (Firebase Cloud Messaging) ----------

/** En los emuladores no hay FCM: el push se omite y la notificación queda solo dentro de la app. */
const pushAvailable = () => !process.env.FIRESTORE_EMULATOR_HOST && process.env.PUSH_DISABLED !== 'true';

async function sendPush(tokens: string[], title: string, body: string, data: Record<string, string>): Promise<string[]> {
  if (!pushAvailable() || tokens.length === 0) return [];
  const invalid: string[] = [];
  const messaging = getMessaging(firebaseApp());
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const res = await messaging.sendEachForMulticast({ tokens: chunk, notification: { title, body }, data });
    res.responses.forEach((r, idx) => {
      const code = r.error?.code ?? '';
      if (!r.success && (code.includes('registration-token-not-registered') || code.includes('invalid-argument') || code.includes('invalid-registration-token')))
        invalid.push(chunk[idx]);
    });
  }
  return invalid;
}

/** Notificación dentro de la app + push al celular. */
export async function notify(userIds: string[], title: string, body: string, type: string, link: string | null): Promise<void> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;
  const db = firestore();
  const now = nowIso();
  for (let i = 0; i < ids.length; i += 400) {
    const batch = db.batch();
    for (const userId of ids.slice(i, i + 400)) {
      const id = newId();
      batch.set(db.collection(C.notifications).doc(id), { id, userId, title, body, type, link, readAt: null, createdAt: now });
    }
    await batch.commit();
  }

  try {
    const tokenDocs: { id: string; token: string }[] = [];
    for (let i = 0; i < ids.length; i += 30) {
      const snap = await db.collection(C.deviceTokens).where('userId', 'in', ids.slice(i, i + 30)).get();
      snap.docs.forEach((d) => tokenDocs.push({ id: d.id, token: d.get('token') as string }));
    }
    const invalid = await sendPush(tokenDocs.map((t) => t.token), title, body, { type, link: link ?? '' });
    if (invalid.length) {
      const batch = db.batch();
      tokenDocs.filter((t) => invalid.includes(t.token)).forEach((t) => batch.delete(db.collection(C.deviceTokens).doc(t.id)));
      await batch.commit();
    }
  } catch (err) {
    console.warn('No se pudo enviar la notificación push', err);
  }
}

/** Ids de usuarios activos con cierto rol (para avisos al personal). */
export async function usersInRole(role: Role): Promise<string[]> {
  const snap = await firestore().collection(C.users).where('role', '==', role).where('isActive', '==', true).where('deletedAt', '==', null).get();
  return snap.docs.map((d) => d.id);
}

// ---------- Bitácora ----------

/** Bitácora de acciones administrativas. */
export async function audit(ctx: Ctx, action: string, entity: string, entityId?: string | number | null, details?: string | null): Promise<void> {
  const id = newId();
  await firestore()
    .collection(C.auditLogs)
    .doc(id)
    .set({
      id,
      userId: ctx.user?.id ?? null,
      action,
      entity,
      entityId: entityId === undefined || entityId === null ? null : String(entityId),
      details: details ?? null,
      ip: ctx.ip,
      createdAt: nowIso(),
    });
}

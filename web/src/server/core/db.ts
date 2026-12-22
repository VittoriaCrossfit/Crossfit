import { randomUUID } from 'node:crypto';
import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/**
 * Conexión a Firebase con el SDK de administrador. Solo el servidor toca la base: las reglas de Firestore
 * y de Storage niegan todo acceso directo desde navegadores o celulares (ver firebase/*.rules).
 * - En Firebase App Hosting las credenciales y el proyecto llegan solos (FIREBASE_CONFIG).
 * - En la computadora se usan los emuladores (FIRESTORE_EMULATOR_HOST y GCLOUD_PROJECT=demo-...).
 */
let app: App | undefined;
let db: Firestore | undefined;

export function firebaseApp(): App {
  if (!app) {
    const projectId = process.env.GCLOUD_PROJECT ?? process.env.FIREBASE_PROJECT_ID;
    app = getApps()[0] ?? (projectId ? initializeApp({ projectId }) : initializeApp());
  }
  return app;
}

export function firestore(): Firestore {
  if (!db) {
    db = getFirestore(firebaseApp());
    db.settings({ ignoreUndefinedProperties: true });
  }
  return db;
}

/** Nombres de las colecciones (una por tabla del esquema anterior). */
export const C = {
  config: 'config',
  users: 'users',
  /** Índice de correo → userId para garantizar correos únicos. Id del documento = correo en minúsculas. */
  userEmails: 'userEmails',
  /** Id del documento = SHA-256 del token. */
  refreshTokens: 'refreshTokens',
  /** Id del documento = SHA-256 del token. */
  passwordResetTokens: 'passwordResetTokens',
  branches: 'branches',
  athletes: 'athletes',
  athleteMedical: 'athleteMedical',
  membershipPlans: 'membershipPlans',
  memberships: 'memberships',
  payments: 'payments',
  classSchedules: 'classSchedules',
  classSessions: 'classSessions',
  reservations: 'reservations',
  attendance: 'attendance',
  exercises: 'exercises',
  wods: 'wods',
  wodResults: 'wodResults',
  exerciseLogs: 'exerciseLogs',
  personalRecords: 'personalRecords',
  harvardTests: 'harvardTests',
  maxRepTests: 'maxRepTests',
  bodyEvaluations: 'bodyEvaluations',
  dietPlans: 'dietPlans',
  nutritionNotes: 'nutritionNotes',
  progressPhotos: 'progressPhotos',
  aiAlerts: 'aiAlerts',
  aiInsights: 'aiInsights',
  notifications: 'notifications',
  deviceTokens: 'deviceTokens',
  promotions: 'promotions',
  auditLogs: 'auditLogs',
} as const;

export const newId = () => randomUUID();
export const nowIso = () => new Date().toISOString();

/** Lee un documento y lo devuelve con su id, o null. */
export async function getDoc<T>(collection: string, id: string): Promise<(T & { id: string }) | null> {
  if (!id) return null;
  const snap = await firestore().collection(collection).doc(id).get();
  return snap.exists ? ({ ...(snap.data() as T), id: snap.id }) : null;
}

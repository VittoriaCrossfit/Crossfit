/**
 * Documentos de Firestore. Mismos campos que las entidades de la API .NET (Domain/Entities.cs), en camelCase.
 * Convenciones: id = UUID (también es el id del documento); fechas con hora = texto ISO UTC;
 * fechas sin hora = "yyyy-MM-dd"; horas = "HH:mm:ss"; enums = su nombre en texto; null explícito para vacíos.
 */

export const ROLES = ['Admin', 'Coach', 'Nutritionist', 'Athlete'] as const;
export type Role = (typeof ROLES)[number];

export interface UserDoc {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  branchId: string | null;
  avatarKey: string | null;
  lastLoginAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RefreshTokenDoc {
  userId: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface PasswordResetTokenDoc {
  userId: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export const fullName = (u: Pick<UserDoc, 'firstName' | 'lastName'>) => `${u.firstName} ${u.lastName}`.trim();

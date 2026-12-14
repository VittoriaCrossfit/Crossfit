/** Mismas reglas que PasswordPolicy en la API. Devuelve el problema o null si es válida. */
export function passwordProblem(pw: string, confirm?: string): string | null {
  if (pw.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (pw.length > 128) return 'La contraseña es demasiado larga.';
  if (!/\p{L}/u.test(pw) || !/\d/.test(pw)) return 'La contraseña debe incluir letras y números.';
  if (confirm !== undefined && pw !== confirm) return 'Las contraseñas no coinciden.';
  return null;
}

/** Convierte el texto de un input numérico a número o null. */
export function numOrNull(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

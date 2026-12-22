/** Error de negocio con código HTTP y mensaje en español para el usuario (equivale a AppException de la API .NET). */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, field?: string) =>
  new AppError(400, message, field ? { [field]: [message] } : undefined);
export const unauthorized = (message = 'Sesión inválida.') => new AppError(401, message);
export const forbidden = (message = 'No tienes permiso para realizar esta acción.') => new AppError(403, message);
export const notFound = (message = 'No encontrado.') => new AppError(404, message);
export const conflict = (message: string) => new AppError(409, message);

/** Respuesta con el mismo formato ProblemDetails que daba ASP.NET (title, detail, errors). */
export function problem(status: number, message: string, errors?: Record<string, string[]>): Response {
  return Response.json(
    { status, title: message, detail: message, ...(errors ? { errors } : {}) },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/**
 * Se ejecuta una vez al arrancar el servidor. Si todavía no hay administrador, escribe en el registro
 * el código de primer uso (igual que hacía la API .NET al iniciar).
 * Solo en Firebase (App Hosting define FIREBASE_CONFIG) o con los emuladores; en el VPS la API es la .NET.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (!process.env.FIREBASE_CONFIG && !process.env.FIRESTORE_EMULATOR_HOST) return;
  try {
    const { announceSetup } = await import('./server/modules/setup');
    await announceSetup();
  } catch (err) {
    console.warn('No se pudo revisar el primer uso en Firestore:', err instanceof Error ? err.message : err);
  }
}

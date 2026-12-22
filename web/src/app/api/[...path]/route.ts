import { dispatch } from '@/server/router';

// API del sistema (Firebase). Todas las rutas /api/* pasan por el despachador de src/server/router.ts.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };

const handle = async (req: Request, { params }: Context) => dispatch(req, (await params).path);

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;

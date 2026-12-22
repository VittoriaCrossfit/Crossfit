import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { initFilesKey, fileUrl, isValidFileSignature } from './files';
import { generatePassword, hashPassword, signJwt, validatePassword, verifyJwt, verifyPassword, type JwtClaims } from './security';

describe('contraseñas', () => {
  it('verifica un hash creado por la API .NET (mismo formato PBKDF2)', async () => {
    // Generado con Rfc2898DeriveBytes(…, 100000, SHA256) en .NET.
    const dotnet = 'PBKDF2-SHA256$100000$AQIDBAUGBwgJCgsMDQ4PEA==$LfoRLsSMfcZ5T1nzT7ZQzyEDWoHq0cMJYrjhLZ3M+F8=';
    assert.equal(await verifyPassword('Vittoria2026x', dotnet), true);
    assert.equal(await verifyPassword('otra-cosa-1', dotnet), false);
  });

  it('hashea y verifica; rechaza formatos raros', async () => {
    const h = await hashPassword('Secreta123');
    assert.match(h, /^PBKDF2-SHA256\$100000\$/);
    assert.equal(await verifyPassword('Secreta123', h), true);
    assert.equal(await verifyPassword('Secreta124', h), false);
    assert.equal(await verifyPassword('x', 'basura'), false);
    assert.equal(await verifyPassword('x', 'PBKDF2-SHA256$0$AA==$AA=='), false);
  });

  it('aplica la política y genera temporales válidas', () => {
    assert.throws(() => validatePassword('corta1'), /al menos 8/);
    assert.throws(() => validatePassword('soloLetrasAqui'), /letras y números/);
    assert.equal(validatePassword('Buena1234'), 'Buena1234');
    for (let i = 0; i < 20; i++) assert.doesNotThrow(() => validatePassword(generatePassword()));
  });
});

describe('JWT', () => {
  const key = 'k'.repeat(64);
  const now = 1_800_000_000;
  const claims: JwtClaims = {
    sub: 'u1', email: 'a@b.c', name: 'Ana', role: 'Admin', jti: 'x',
    iss: 'vittoria-api', aud: 'vittoria-clients', iat: now, nbf: now, exp: now + 3600,
  };

  it('firma y verifica', () => {
    const t = signJwt(claims, key);
    assert.deepEqual(verifyJwt(t, key, 'vittoria-api', 'vittoria-clients', now + 10), claims);
  });

  it('rechaza firma alterada, otra clave, vencido, emisor distinto y alg none', () => {
    const t = signJwt(claims, key);
    const [h, b] = t.split('.');
    assert.equal(verifyJwt(`${h}.${b}.AAAA`, key, 'vittoria-api', 'vittoria-clients', now), null);
    assert.equal(verifyJwt(t, 'otra', 'vittoria-api', 'vittoria-clients', now), null);
    assert.equal(verifyJwt(t, key, 'vittoria-api', 'vittoria-clients', now + 3700), null);
    assert.equal(verifyJwt(t, key, 'otro', 'vittoria-clients', now), null);
    const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${b}.`;
    assert.equal(verifyJwt(none, key, 'vittoria-api', 'vittoria-clients', now), null);
    const forged = JSON.stringify({ ...claims, role: 'Admin', sub: 'otro' });
    assert.equal(verifyJwt(`${h}.${Buffer.from(forged).toString('base64url')}.${t.split('.')[2]}`, key, 'vittoria-api', 'vittoria-clients', now), null);
  });
});

describe('URLs firmadas de archivos', () => {
  it('valida la firma y la vigencia', () => {
    initFilesKey('clave-de-prueba');
    const now = Date.now();
    const url = new URL(fileUrl('promotions/abc.jpg', now), 'http://x');
    const key = decodeURIComponent(url.pathname.replace('/api/files/', ''));
    assert.equal(key, 'promotions/abc.jpg');
    const exp = url.searchParams.get('exp');
    const sig = url.searchParams.get('sig');
    assert.equal(isValidFileSignature(key, exp, sig, now), true);
    assert.equal(isValidFileSignature('promotions/otro.jpg', exp, sig, now), false);
    assert.equal(isValidFileSignature(key, exp, sig, now + 2 * 3600_000), false);
  });
});

#!/usr/bin/env node
/**
 * Prueba de humo del API: recorre los flujos principales y escribe las respuestas
 * normalizadas (ids, fechas y tokens sustituidos) para poder comparar dos versiones del backend.
 *
 * Úsala SOLO contra una base de datos de pruebas: crea usuarios, perros y reportes.
 *
 *   BASE_URL=http://127.0.0.1:3101 node scripts/smoke.mjs > salida.json
 *
 * El backend debe arrancar con IMAGE_ALLOWED_HOSTS=127.0.0.1 para aceptar la imagen local.
 */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3101';
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(BASE) && !process.env.SMOKE_ALLOW_REMOTE) {
  console.error('BASE_URL no es local; no se ejecuta contra un API remoto.');
  process.exit(2);
}
const WITH_NOSE = process.env.SMOKE_NOSE !== '0';
const IMG_PORT = Number(process.env.SMOKE_IMG_PORT || 54330);
const here = path.dirname(fileURLToPath(import.meta.url));
const image = readFileSync(path.join(here, '../../mobile/assets/icon.png'));
const suffix = process.env.SMOKE_SUFFIX || Date.now().toString(36);

const steps = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(name, method, url, { token, body, lang = 'es' } = {}) {
  const res = await fetch(BASE + url, {
    method,
    headers: {
      'content-type': 'application/json',
      'accept-language': lang,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  steps.push({ step: name, status: res.status, body: json });
  return json;
}

/** Espera a que una lectura cumpla una condición (los avisos se generan en segundo plano). */
async function waitFor(name, method, url, opts, predicate, tries = 40) {
  let json;
  for (let i = 0; i < tries; i++) {
    const res = await fetch(BASE + url, {
      method,
      headers: { authorization: `Bearer ${opts.token}`, 'accept-language': 'es' },
    });
    json = await res.json();
    if (predicate(json)) break;
    await sleep(250);
  }
  steps.push({ step: name, status: 200, body: json });
  return json;
}

// --- normalización ---
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const JWT = /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/;
const ids = new Map();
const normId = (id) => {
  if (!ids.has(id)) ids.set(id, `<id${ids.size + 1}>`);
  return ids.get(id);
};
function normalize(value, key) {
  if (Array.isArray(value)) return value.map((v) => normalize(v));
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value).sort()) out[k] = normalize(value[k], k);
    return out;
  }
  if (typeof value === 'string') {
    if (JWT.test(value)) return '<jwt>';
    if (ISO.test(value)) {
      // Las fechas que envía el cliente se conservan; las que genera el servidor no son comparables.
      return ['birthDate', 'lastSeenAt', 'lostSince'].includes(key) ? value : '<ts>';
    }
    return value.replace(UUID, normId).replaceAll(suffix, '<run>');
  }
  if (typeof value === 'number' && key === 'score') return Math.round(value * 1e4) / 1e4;
  if (typeof value === 'number' && key === 'matchScore') return Math.round(value * 1e4) / 1e4;
  return value;
}

async function main() {
  const imgServer = http
    .createServer((_, res) => {
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(image);
    })
    .listen(IMG_PORT, '127.0.0.1');
  const imageUrl = `http://127.0.0.1:${IMG_PORT}/nose.png`;

  const mk = (n) => ({
    name: `Smoke ${n}`,
    email: `smoke-${n}-${suffix}@example.test`,
    password: `smoke-${suffix}-pass`,
    phone: '+56900000000',
  });
  const users = {};
  for (const n of ['a', 'b', 'c']) {
    const u = mk(n);
    const created = await call(`signup ${n}`, 'POST', '/users/signup', { body: u });
    const login = await call(`login ${n}`, 'POST', '/users/login', {
      body: { email: u.email, password: u.password },
    });
    users[n] = { id: created.id, token: login.token, refreshToken: login.refreshToken };
  }
  const A = users.a;
  const B = users.b;
  const C = users.c;
  await call('signup duplicado', 'POST', '/users/signup', { body: mk('a') });
  await call('login incorrecto', 'POST', '/users/login', {
    body: { email: mk('a').email, password: 'incorrecta-123' },
  });
  await call('refresh', 'POST', '/users/refresh', { body: { refreshToken: A.refreshToken } });
  await call('sin token', 'GET', '/dogs');

  const breeds = await call('razas', 'GET', '/breeds?q=bich');
  const breedsEn = await call('razas en', 'GET', '/breeds?q=shep', { lang: 'en' });
  const colors = await call('colores', 'GET', '/colors');
  const breedId = breeds[0].id;
  const colorId = colors[0].id;

  // Santiago centro; B a ~1 km, C a ~40 km con radio de 5 km.
  const here0 = { latitude: -33.4372, longitude: -70.6506 };
  await call('ajustes a', 'PATCH', '/notifications/settings', { token: A.token, body: here0 });
  await call('ajustes b', 'PATCH', '/notifications/settings', {
    token: B.token,
    body: { latitude: -33.445, longitude: -70.655, lostAlertsRadiusKm: 5 },
  });
  await call('ajustes c', 'PATCH', '/notifications/settings', {
    token: C.token,
    body: { latitude: -33.75, longitude: -70.9, lostAlertsRadiusKm: 5 },
  });
  await call('ajustes b leer', 'GET', '/notifications/settings', { token: B.token });
  await call('ajustes inválidos', 'PATCH', '/notifications/settings', {
    token: B.token,
    body: { lostAlertsRadiusKm: 500 },
  });

  const dog = await call('crear perro', 'POST', '/dogs', {
    token: A.token,
    body: {
      name: 'Smoke Dog',
      breedId,
      colorId,
      mixedBreed: true,
      birthDate: '2024-02-02',
      sex: 'MALE',
      size: 'MEDIUM',
      microchip: '123',
      notes: 'nota',
    },
  });
  const dog2 = await call('crear perro 2', 'POST', '/dogs', {
    token: A.token,
    body: { name: 'Segundo', sex: 'FEMALE', size: 'SMALL' },
  });
  await call('crear perro raza inexistente', 'POST', '/dogs', {
    token: A.token,
    body: { name: 'X', sex: 'MALE', size: 'SMALL', breedId: '00000000-0000-4000-8000-000000000000' },
  });
  await call('perro', 'GET', `/dogs/${dog.id}`, { token: A.token });
  await call('perro inexistente', 'GET', '/dogs/00000000-0000-4000-8000-000000000000', { token: A.token });
  await call('mis perros', 'GET', '/dogs', { token: A.token });
  await call('perros de usuario', 'GET', `/users/${A.id}/dogs`, { token: B.token });
  await call('editar perro', 'PATCH', `/dogs/${dog.id}`, {
    token: A.token,
    body: { name: 'Smoke Dog 2', notes: 'editado', birthDate: '2023-01-15' },
  });
  await call('editar perro ajeno', 'PATCH', `/dogs/${dog.id}`, { token: B.token, body: { name: 'no' } });
  await call('usuario', 'GET', `/users/${A.id}`, { token: A.token });

  // --- reportes de pérdida ---
  const report = await call('reportar perdido', 'POST', '/lost-reports', {
    token: A.token,
    body: {
      dogId: dog.id,
      description: 'Se perdió en el parque',
      lastSeenLatitude: -33.44,
      lastSeenLongitude: -70.65,
      lastSeenAddress: 'Parque Forestal',
      lastSeenAt: '2026-06-01T10:00:00.000Z',
      rewardOffered: 50000,
    },
  });
  await call('reporte duplicado', 'POST', '/lost-reports', { token: A.token, body: { dogId: dog.id } });
  await call('reporte perro ajeno', 'POST', '/lost-reports', { token: B.token, body: { dogId: dog.id } });
  const report2 = await call('reportar perdido sin ubicación', 'POST', '/lost-reports', {
    token: A.token,
    body: { dogId: dog2.id, lastSeenAt: '2026-06-02T08:30:00.000Z' },
  });

  await waitFor('avisos b (cercano)', 'GET', '/notifications/mine', { token: B.token }, (r) => r.items?.length >= 1);
  await sleep(600);
  await call('avisos c (lejos)', 'GET', '/notifications/mine', { token: C.token });
  await call('avisos a (dueño)', 'GET', '/notifications/mine', { token: A.token });

  await call('activos', 'GET', '/lost-reports/active', { token: B.token });
  await call('públicos', 'GET', '/lost-reports/public', { token: B.token });
  await call('públicos activos', 'GET', '/lost-reports/public?status=active&take=1', { token: B.token });
  await call('públicos por caja', 'GET', '/lost-reports/public?minLat=-33.5&maxLat=-33.4&minLng=-70.7&maxLng=-70.6', { token: B.token });
  await call('públicos caja vacía', 'GET', '/lost-reports/public?minLat=10&maxLat=11&minLng=10&maxLng=11', { token: B.token });
  await call('públicos por radio 2km', 'GET', '/lost-reports/public?maxKm=2&lat=-33.4372&lng=-70.6506', { token: B.token });
  await call('públicos por radio lejos', 'GET', '/lost-reports/public?maxKm=2&lat=-33.75&lng=-70.9', { token: B.token });
  // A 1,9 km al norte y 1,9 km al este: dentro de un cuadrado de 2 km, pero a 2,7 km reales.
  await call('públicos por radio: esquina fuera del círculo', 'GET', '/lost-reports/public?maxKm=2&lat=-33.4571&lng=-70.6705', { token: B.token });
  await call('públicos por radio: mismo punto con 3 km', 'GET', '/lost-reports/public?maxKm=3&lat=-33.4571&lng=-70.6705', { token: B.token });
  await call('públicos búsqueda', 'GET', '/lost-reports/public?search=parque', { token: B.token });
  await call('públicos por raza', 'GET', `/lost-reports/public?breedIds=${breedId}`, { token: B.token });
  await call('públicos por color otro', 'GET', `/lost-reports/public?colorId=${colors[1].id}`, { token: B.token });
  await call('públicos resueltos', 'GET', '/lost-reports/public?status=resolved', { token: B.token });
  await call('mis reportes', 'GET', '/lost-reports/mine', { token: A.token });
  await call('mis reportes paginados', 'GET', '/lost-reports/mine?skip=1&take=1', { token: A.token });
  await call('reporte', 'GET', `/lost-reports/${report.id}`, { token: B.token });
  await call('reporte inexistente', 'GET', '/lost-reports/00000000-0000-4000-8000-000000000000', { token: B.token });

  // --- avistamientos ---
  const sighting = await call('avistamiento ligado', 'POST', '/sightings', {
    token: B.token,
    body: {
      lostReportId: report.id,
      dogId: dog.id,
      latitude: -33.441,
      longitude: -70.651,
      addressText: 'Esquina',
      imageUrl,
      notes: 'Lo vi',
    },
  });
  const loose = await call('avistamiento suelto', 'POST', '/sightings', {
    token: B.token,
    body: { latitude: -33.45, longitude: -70.66, notes: 'Perro sin dueño' },
  });
  const loose2 = await call('avistamiento suelto 2', 'POST', '/sightings', {
    token: C.token,
    body: { latitude: -33.75, longitude: -70.9 },
  });
  await call('avistamiento inválido', 'POST', '/sightings', { token: B.token, body: { latitude: 999, longitude: 0 } });
  await waitFor('avisos a (avistamiento)', 'GET', '/notifications/mine', { token: A.token }, (r) => r.items?.length >= 1);
  await call('no leídos a', 'GET', '/notifications/unread-count', { token: A.token });
  await call('avistamientos públicos', 'GET', '/sightings/public', { token: A.token });
  await call('avistamientos por caja', 'GET', '/sightings/public?minLat=-33.5&maxLat=-33.4&minLng=-70.7&maxLng=-70.6', { token: A.token });
  await call('avistamientos por radio', 'GET', '/sightings/public?maxKm=3&lat=-33.4372&lng=-70.6506', { token: A.token });
  await call('avistamientos activos', 'GET', '/sightings/public?status=active', { token: A.token });
  await call('mis avistamientos', 'GET', '/sightings/mine', { token: B.token });
  await call('avistamientos del reporte', 'GET', `/lost-reports/${report.id}/sightings`, { token: A.token });
  await call('reporte con avistamientos', 'GET', `/lost-reports/${report.id}`, { token: A.token });
  await call('marcar encontrado ajeno', 'POST', `/sightings/${loose.id}/found`, { token: A.token });
  await call('marcar encontrado', 'POST', `/sightings/${loose.id}/found`, { token: B.token });
  await call('marcar encontrado otra vez', 'POST', `/sightings/${loose.id}/found`, { token: B.token });
  await call('cerrar avistamiento', 'POST', `/sightings/${loose2.id}/close`, { token: C.token });
  await call('avistamientos encontrados', 'GET', '/sightings/public?status=found', { token: A.token });

  // --- avisos y tokens push ---
  const mine = await call('avisos a', 'GET', '/notifications/mine?take=5', { token: A.token });
  await call('marcar leídos', 'POST', '/notifications/mark-read', {
    token: A.token,
    body: { notificationIds: mine.items.map((n) => n.id) },
  });
  await call('no leídos a tras marcar', 'GET', '/notifications/unread-count', { token: A.token });
  await call('marcar todos b', 'POST', '/notifications/mark-all-read', { token: B.token });
  await call('avisos de usuario', 'GET', `/users/${B.id}/notifications`, { token: B.token });
  const pushToken = `smoke-token-${suffix}`;
  await call('registrar token', 'POST', '/notifications/push-token', {
    token: B.token,
    body: { token: pushToken, platform: 'ios', locale: 'en', latitude: 1, longitude: 2 },
  });
  await call('registrar token otra vez', 'POST', '/notifications/push-token', {
    token: B.token,
    body: { token: pushToken, platform: 'android' },
  });
  await call('quitar token ajeno', 'DELETE', '/notifications/push-token', { token: A.token, body: { token: pushToken } });
  await call('quitar token', 'DELETE', '/notifications/push-token', { token: B.token, body: { token: pushToken } });

  // --- escaneos y huellas ---
  const scanA = await call('escaneo por apariencia', 'POST', '/scan-events', {
    token: B.token,
    body: { imageUrl, mode: 'APPEARANCE', latitude: -33.44, longitude: -70.65 },
  });
  await call('escaneo', 'GET', `/scan-events/${scanA.id}`, { token: B.token });
  if (WITH_NOSE) {
    const print = await call('registrar huella', 'POST', `/dogs/${dog.id}/nose-prints`, {
      token: A.token,
      body: { imageUrl },
    });
    await call('registrar huella ajena', 'POST', `/dogs/${dog.id}/nose-prints`, { token: B.token, body: { imageUrl } });
    await call('registrar huella host no permitido', 'POST', `/dogs/${dog.id}/nose-prints`, {
      token: A.token,
      body: { imageUrl: 'https://example.com/x.jpg' },
    });
    await call('huellas', 'GET', `/dogs/${dog.id}/nose-prints`, { token: A.token });
    const scanN = await call('escaneo de trufa', 'POST', '/scan-events', {
      token: B.token,
      body: { imageUrl, mode: 'NOSE' },
    });
    await call('escaneo de trufa leer', 'GET', `/scan-events/${scanN.id}`, { token: B.token });
    await call('borrar huella', 'DELETE', `/dogs/${dog.id}/nose-prints/${print.id}`, { token: A.token });
    await call('huellas tras borrar', 'GET', `/dogs/${dog.id}/nose-prints`, { token: A.token });
  }

  // --- cierre de reportes ---
  await call('resolver ajeno', 'POST', `/lost-reports/${report.id}/resolve`, { token: B.token });
  await call('resolver', 'POST', `/lost-reports/${report.id}/resolve`, { token: A.token });
  await call('resolver otra vez', 'POST', `/lost-reports/${report.id}/resolve`, { token: A.token });
  await call('cancelar', 'POST', `/lost-reports/${report2.id}/cancel`, { token: A.token });
  await waitFor(
    'avisos b (reporte resuelto)',
    'GET',
    '/notifications/mine',
    { token: B.token },
    (r) => r.items?.some((n) => n.type === 'LOST_REPORT_UPDATED'),
  );
  await call('perro tras resolver', 'GET', `/dogs/${dog.id}`, { token: A.token });
  await call('públicos tras resolver', 'GET', '/lost-reports/public', { token: B.token });
  await call('activos tras resolver', 'GET', '/lost-reports/active', { token: B.token });

  await call('borrar perro ajeno', 'DELETE', `/dogs/${dog.id}`, { token: B.token });
  await call('borrar perro', 'DELETE', `/dogs/${dog.id}`, { token: A.token });
  await call('mis perros tras borrar', 'GET', '/dogs', { token: A.token });
  await call('mis reportes tras borrar', 'GET', '/lost-reports/mine', { token: A.token });

  imgServer.close();
  process.stdout.write(JSON.stringify(normalize(steps), null, 2) + '\n');
  const bad = steps.filter((s) => s.status >= 500);
  if (bad.length) {
    console.error(`${bad.length} respuestas 5xx: ${bad.map((s) => s.step).join(', ')}`);
    process.exit(1);
  }
  console.error(`${steps.length} pasos, sin errores 5xx`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

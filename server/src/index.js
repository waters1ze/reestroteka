import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import { z } from 'zod';
import { config } from './config.js';
import { initSchema, query } from './db.js';
import { redis, connectRedis, CACHE_PUBLIC_PREFIX, invalidatePublicCache, enqueueJob } from './redis.js';
import { ensureBucket, presignPut, presignGet, deleteObjects } from './s3.js';
import {
  hashPassword,
  verifyPassword,
  randomToken,
  randomId,
  validateUploadMeta,
  sanitizeExternalUrl,
  csvCell,
  verifyCsrf,
  checkRateLimit,
  setSessionCookie,
  clearSessionCookie
} from './security.js';

const app = Fastify({ logger: !config.isProd, trustProxy: true, bodyLimit: 1024 * 1024 });

await app.register(cookie);
await app.register(cors, {
  origin: (origin, cb) => {
    if (!origin || origin === config.appOrigin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      cb(null, true);
    } else {
      cb(new Error('CORS blocked'), false);
    }
  },
  credentials: true
});

// Strict security headers on every response
app.addHook('onSend', async (_req, reply, payload) => {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('X-Frame-Options', 'DENY');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  return payload;
});

// Session resolver from HttpOnly cookie -> Redis -> PostgreSQL user
const SESSION_PREFIX = 'reestroteka:sess:';
async function resolveUser(req) {
  const sid = req.cookies?.[config.sessionCookieName];
  if (!sid || sid.length < 16) return null;
  const userId = await redis.get(`${SESSION_PREFIX}${sid}`);
  if (!userId) return null;
  const res = await query(
    'SELECT id, login, email, name, unit, role, approved, created_at FROM users WHERE id = $1',
    [userId]
  );
  return res.rows[0] || null;
}

app.addHook('preHandler', async (req, reply) => {
  if (!req.url.startsWith('/api/')) return;
  if (!verifyCsrf(req)) {
    return reply.code(403).send({ error: 'CSRF validation failed' });
  }
  req.user = await resolveUser(req);
});

function requireAuth(req, reply) {
  if (!req.user) {
    reply.code(401).send({ error: 'Требуется авторизация' });
    return false;
  }
  return true;
}

function requireModerator(req, reply) {
  if (!requireAuth(req, reply)) return false;
  if (req.user.role !== 'moderator' && req.user.role !== 'admin') {
    reply.code(403).send({ error: 'Доступ запрещён' });
    return false;
  }
  return true;
}

function requireAdmin(req, reply) {
  if (!requireAuth(req, reply)) return false;
  if (req.user.role !== 'admin') {
    reply.code(403).send({ error: 'Доступ разрешён только администратору' });
    return false;
  }
  return true;
}

async function audit(req, text) {
  await query(
    'INSERT INTO audit_log (actor_id, actor_name, action_text, ip_address) VALUES ($1, $2, $3, $4)',
    [req.user?.id || null, req.user?.name || 'Гость', text, req.ip || '']
  );
}

async function pushNotification(type, title, body, itemId = null, userId = null) {
  await query(
    'INSERT INTO notifications (id, type, title, body, item_id, user_id) VALUES ($1, $2, $3, $4, $5, $6)',
    [randomId('n'), type, title, body, itemId, userId]
  );
}

function mapSettingsRow(row) {
  return {
    siteTitle: row.site_title,
    eyebrow: row.eyebrow,
    heroTitle: row.hero_title,
    heroLead: row.hero_lead,
    allowSubmissions: row.allow_submissions,
    allowRegistration: row.allow_registration,
    heroImageKey: row.hero_image_key,
    logoImageKey: row.logo_image_key,
    contactEmail: row.contact_email,
    contactNote: row.contact_note,
    rulesFormats: row.rules_formats,
    rulesVideo: row.rules_video,
    rulesReview: row.rules_review,
    pdConsentText: row.pd_consent_text,
    pdConsentVersion: row.pd_consent_version,
    deadlineDate: row.deadline_date ? String(row.deadline_date).slice(0, 10) : '',
    resultsPublished: Boolean(row.results_published),
    bestItemId: row.best_item_id || null,
    topItemIds: Array.isArray(row.top_item_ids) ? row.top_item_ids : []
  };
}

function mapItemRow(r) {
  return {
    id: r.id,
    code: r.code,
    title: r.title,
    group: r.group_id,
    subgroup: r.subgroup_id,
    nomination: r.nomination,
    year: r.year,
    stage: r.stage,
    author: r.author,
    unit: r.unit,
    mentor: r.mentor,
    summary: r.summary,
    description: r.description,
    tags: Array.isArray(r.tags) ? r.tags : [],
    videoUrl: r.video_url,
    videoLabel: r.video_label,
    coverObjectKey: r.cover_object_key,
    score: r.score,
    reviewNote: r.review_note,
    ownerId: r.owner_id,
    pdConsentAt: r.pd_consent_at ? new Date(r.pd_consent_at).toISOString().slice(0, 16).replace('T', ' ') : null,
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString().slice(0, 10) : ''
  };
}

async function fetchGroupsTree() {
  const gRes = await query('SELECT id, num, name, short, icon, sort_order FROM groups ORDER BY sort_order, id');
  const sRes = await query('SELECT id, group_id, name, sort_order FROM subgroups ORDER BY sort_order, id');
  const subsByGroup = new Map();
  for (const s of sRes.rows) {
    if (!subsByGroup.has(s.group_id)) subsByGroup.set(s.group_id, []);
    subsByGroup.get(s.group_id).push({ id: s.id, name: s.name });
  }
  return gRes.rows.map((g) => ({
    id: g.id,
    num: g.num,
    name: g.name,
    short: g.short,
    icon: g.icon,
    subgroups: subsByGroup.get(g.id) || []
  }));
}

async function verifyCaptcha(token, ip) {
  if (!config.smartCaptchaKey) return true;
  if (!token) return false;
  try {
    const resp = await fetch('https://smartcaptcha.yandexcloud.net/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: config.smartCaptchaKey, token, ip })
    });
    const data = await resp.json();
    return data.status === 'ok';
  } catch {
    return false;
  }
}

/* ================= HEALTH ================= */
app.get('/api/health', async () => {
  await query('SELECT 1');
  return { ok: true, mode: 'api', time: new Date().toISOString() };
});

/* ================= AUTH ================= */
const loginSchema = z.object({
  login: z.string().min(1).max(120),
  password: z.string().min(1).max(200),
  captchaToken: z.string().optional()
});

app.post('/api/auth/login', async (req, reply) => {
  const okRate = await checkRateLimit(redis, `login:${req.ip}`, 8, 60);
  if (!okRate) return reply.code(429).send({ error: 'Слишком много попыток входа. Подождите минуту.' });

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Введите логин и пароль' });
  const { login, password, captchaToken } = parsed.data;

  if (!(await verifyCaptcha(captchaToken, req.ip))) {
    return reply.code(400).send({ error: 'Не пройдена проверка капчи' });
  }

  const res = await query(
    'SELECT id, login, email, password_hash, name, unit, role, approved FROM users WHERE LOWER(login) = LOWER($1) OR LOWER(email) = LOWER($1) LIMIT 1',
    [login.trim()]
  );
  const user = res.rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    return reply.code(401).send({ error: 'Неверный логин или пароль' });
  }

  const sid = randomToken(32);
  await redis.set(`${SESSION_PREFIX}${sid}`, user.id, 'EX', config.sessionTtlSec);
  setSessionCookie(reply, sid);
  req.user = user;
  await audit(req, `Вход в аккаунт: ${user.name}`);

  return {
    user: { id: user.id, login: user.login, email: user.email, name: user.name, unit: user.unit, role: user.role, approved: user.approved }
  };
});

const registerSchema = z.object({
  name: z.string().min(2).max(140),
  login: z.string().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(6).max(200),
  email: z.string().email().max(160).optional().or(z.literal('')),
  unit: z.string().max(140).optional().default(''),
  captchaToken: z.string().optional()
});

app.post('/api/auth/register', async (req, reply) => {
  const okRate = await checkRateLimit(redis, `reg:${req.ip}`, 5, 300);
  if (!okRate) return reply.code(429).send({ error: 'Слишком много попыток регистрации. Попробуйте позже.' });

  const sRow = (await query('SELECT allow_registration FROM site_settings WHERE id = 1')).rows[0];
  if (sRow && !sRow.allow_registration) {
    return reply.code(403).send({ error: 'Регистрация временно закрыта' });
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Проверьте заполнение полей регистрации' });
  const { name, login, password, email, unit, captchaToken } = parsed.data;

  if (!(await verifyCaptcha(captchaToken, req.ip))) {
    return reply.code(400).send({ error: 'Не пройдена проверка капчи' });
  }

  const exists = await query('SELECT id FROM users WHERE LOWER(login) = LOWER($1) OR (email IS NOT NULL AND LOWER(email) = LOWER($2))', [login, email || '']);
  if (exists.rows.length) return reply.code(409).send({ error: 'Такой логин или email уже занят' });

  const userId = randomId('u');
  await query(
    `INSERT INTO users (id, login, email, password_hash, name, unit, role, approved)
     VALUES ($1, $2, $3, $4, $5, $6, 'participant', FALSE)`,
    [userId, login.trim(), email ? email.trim() : null, hashPassword(password), name.trim(), unit.trim()]
  );

  const sid = randomToken(32);
  await redis.set(`${SESSION_PREFIX}${sid}`, userId, 'EX', config.sessionTtlSec);
  setSessionCookie(reply, sid);
  await pushNotification('account', 'Новая заявка участника', `${name.trim()} (${unit.trim() || 'без подразделения'}) ожидает подтверждения`, null, userId);

  return reply.code(201).send({
    user: { id: userId, login: login.trim(), email: email || null, name: name.trim(), unit: unit.trim(), role: 'participant', approved: false }
  });
});

app.post('/api/auth/logout', async (req, reply) => {
  const sid = req.cookies?.[config.sessionCookieName];
  if (sid) await redis.del(`${SESSION_PREFIX}${sid}`);
  clearSessionCookie(reply);
  return { ok: true };
});

app.get('/api/auth/me', async (req) => {
  return { user: req.user || null };
});

/* ================= PUBLIC BOOTSTRAP (CACHED) ================= */
app.get('/api/public/bootstrap', async () => {
  const cacheKey = `${CACHE_PUBLIC_PREFIX}bootstrap`;
  try {
    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch {}

  const [sRes, groups, itemsRes, statsRes] = await Promise.all([
    query('SELECT * FROM site_settings WHERE id = 1'),
    fetchGroupsTree(),
    query(`SELECT * FROM items WHERE stage IN ('published', 'featured', 'laureate') ORDER BY updated_at DESC, code DESC`),
    query(`SELECT COUNT(*)::int AS participants FROM users WHERE role = 'participant' AND approved = TRUE`)
  ]);

  const settings = sRes.rows[0] ? mapSettingsRow(sRes.rows[0]) : {};
  const payload = {
    settings,
    groups,
    items: itemsRes.rows.map(mapItemRow),
    stats: {
      publishedCount: itemsRes.rows.length,
      groupsCount: groups.length,
      participantsCount: statsRes.rows[0]?.participants || 0
    }
  };

  try {
    await redis.set(cacheKey, JSON.stringify(payload), 'EX', 30);
  } catch {}
  return payload;
});

/* ================= ITEMS (AUTH + RBAC) ================= */
app.get('/api/items/mine', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const res = await query('SELECT * FROM items WHERE owner_id = $1 ORDER BY updated_at DESC, code DESC', [req.user.id]);
  return { items: res.rows.map(mapItemRow) };
});

app.get('/api/items/:id', async (req, reply) => {
  const res = await query('SELECT * FROM items WHERE id = $1 OR code = $1 LIMIT 1', [req.params.id]);
  const item = res.rows[0];
  if (!item) return reply.code(404).send({ error: 'Запись не найдена' });
  const isPublic = ['published', 'featured', 'laureate'].includes(item.stage);
  const canSee = isPublic || (req.user && (req.user.id === item.owner_id || req.user.role === 'moderator' || req.user.role === 'admin'));
  if (!canSee) return reply.code(403).send({ error: 'Доступ запрещён' });

  const filesRes = await query('SELECT id, purpose, file_name, mime_type, ext, size_bytes, status FROM stored_files WHERE item_id = $1 AND status = $2 ORDER BY created_at', [item.id, 'ready']);
  const slidesRes = await query('SELECT source_file_id, page_num, object_key FROM item_slide_pages WHERE item_id = $1 ORDER BY page_num', [item.id]);

  return {
    item: mapItemRow(item),
    files: filesRes.rows,
    slidePages: slidesRes.rows
  };
});

const itemSchema = z.object({
  title: z.string().min(2).max(240),
  group: z.string().min(1).max(80),
  subgroup: z.string().min(1).max(80),
  nomination: z.string().max(120).default(''),
  year: z.string().regex(/^\d{4}$/).default('2027'),
  author: z.string().min(2).max(200),
  unit: z.string().max(160).default(''),
  mentor: z.string().max(160).default(''),
  summary: z.string().min(2).max(500),
  description: z.string().max(8000).default(''),
  tags: z.array(z.string().max(40)).max(20).default([]),
  videoUrl: z.string().max(500).default(''),
  stage: z.enum(['draft', 'review', 'published']).default('draft'),
  pdConsentAccepted: z.boolean().optional()
});

app.post('/api/items', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const sRow = (await query('SELECT allow_submissions, pd_consent_version FROM site_settings WHERE id = 1')).rows[0];
  if (sRow && !sRow.allow_submissions && req.user.role === 'participant') {
    return reply.code(403).send({ error: 'Приём заявок закрыт' });
  }

  const parsed = itemSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Проверьте поля формы' });
  const data = parsed.data;
  if (!data.pdConsentAccepted && req.user.role === 'participant') {
    return reply.code(400).send({ error: 'Требуется согласие на обработку персональных данных' });
  }

  const id = randomId('a');
  const countRes = await query('SELECT COUNT(*)::int AS cnt FROM items');
  const code = `${data.year}-${String(countRes.rows[0].cnt + 1).padStart(3, '0')}`;
  const safeStage = (req.user.role === 'moderator' || req.user.role === 'admin') ? data.stage : (data.stage === 'review' ? 'review' : 'draft');
  const safeVideo = sanitizeExternalUrl(data.videoUrl);

  await query(
    `INSERT INTO items (id, code, title, group_id, subgroup_id, nomination, year, stage, author, unit, mentor, summary, description, tags, video_url, owner_id, pd_consent_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, $17)`,
    [
      id, code, data.title, data.group, data.subgroup, data.nomination, data.year, safeStage,
      data.author, data.unit, data.mentor, data.summary, data.description || data.summary,
      JSON.stringify(data.tags), safeVideo, req.user.id, data.pdConsentAccepted ? new Date() : null
    ]
  );

  if (data.pdConsentAccepted) {
    await query(
      'INSERT INTO pd_consents (user_id, item_id, consent_version, ip_address, user_agent) VALUES ($1,$2,$3,$4,$5)',
      [req.user.id, id, sRow?.pd_consent_version || 'v1', req.ip || '', String(req.headers['user-agent'] || '').slice(0, 240)]
    );
  }
  if (safeStage === 'review') {
    await pushNotification('submission', 'Новая работа на проверке', `«${data.title}» — ${data.author}`, id, null);
  }
  await invalidatePublicCache();
  await audit(req, `Создана запись № ${code}`);
  return reply.code(201).send({ id, code, stage: safeStage });
});

app.patch('/api/items/:id', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const curRes = await query('SELECT * FROM items WHERE id = $1', [req.params.id]);
  const cur = curRes.rows[0];
  if (!cur) return reply.code(404).send({ error: 'Запись не найдена' });
  const allowed = req.user.role === 'admin' || req.user.role === 'moderator' || req.user.id === cur.owner_id;
  if (!allowed) return reply.code(403).send({ error: 'Недостаточно прав' });

  const patchSchema = itemSchema.partial();
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Проверьте поля формы' });
  const d = parsed.data;
  const isStaff = req.user.role === 'moderator' || req.user.role === 'admin';
  const nextStage = d.stage
    ? (isStaff ? d.stage : (d.stage === 'review' ? 'review' : (['published', 'featured', 'laureate'].includes(cur.stage) ? cur.stage : 'draft')))
    : cur.stage;
  const nextVideo = d.videoUrl !== undefined ? sanitizeExternalUrl(d.videoUrl) : cur.video_url;
  const consentAt = d.pdConsentAccepted && !cur.pd_consent_at ? new Date() : cur.pd_consent_at;

  await query(
    `UPDATE items
     SET title=$1, group_id=$2, subgroup_id=$3, nomination=$4, year=$5, stage=$6,
         author=$7, unit=$8, mentor=$9, summary=$10, description=$11, tags=$12,
         video_url=$13, pd_consent_at=$14, updated_at=NOW()
     WHERE id=$15`,
    [
      d.title ?? cur.title,
      d.group ?? cur.group_id,
      d.subgroup ?? cur.subgroup_id,
      d.nomination ?? cur.nomination,
      d.year ?? cur.year,
      nextStage,
      d.author ?? cur.author,
      d.unit ?? cur.unit,
      d.mentor ?? cur.mentor,
      d.summary ?? cur.summary,
      d.description ?? cur.description,
      d.tags ? JSON.stringify(d.tags) : JSON.stringify(Array.isArray(cur.tags) ? cur.tags : []),
      nextVideo,
      consentAt,
      cur.id
    ]
  );

  if (d.pdConsentAccepted && !cur.pd_consent_at) {
    const sRow = (await query('SELECT pd_consent_version FROM site_settings WHERE id = 1')).rows[0];
    await query(
      'INSERT INTO pd_consents (user_id, item_id, consent_version, ip_address, user_agent) VALUES ($1,$2,$3,$4,$5)',
      [req.user.id, cur.id, sRow?.pd_consent_version || 'v1', req.ip || '', String(req.headers['user-agent'] || '').slice(0, 240)]
    );
  }
  if (nextStage === 'review' && cur.stage !== 'review') {
    await pushNotification('revision', 'Обновлённая работа на проверке', `«${d.title ?? cur.title}» — ${d.author ?? cur.author}`, cur.id, null);
  }
  await invalidatePublicCache();
  await audit(req, `Обновлена запись № ${cur.code}`);
  return { ok: true, id: cur.id, stage: nextStage };
});

app.delete('/api/items/:id', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const res = await query('SELECT * FROM items WHERE id = $1', [req.params.id]);
  const item = res.rows[0];
  if (!item) return reply.code(404).send({ error: 'Запись не найдена' });
  const allowed = req.user.role === 'admin' || req.user.id === item.owner_id;
  if (!allowed) return reply.code(403).send({ error: 'Недостаточно прав' });

  const filesRes = await query('SELECT object_key FROM stored_files WHERE item_id = $1', [item.id]);
  const keys = filesRes.rows.map((r) => r.object_key);
  if (item.cover_object_key) keys.push(item.cover_object_key);

  await query('DELETE FROM items WHERE id = $1', [item.id]);
  await deleteObjects(keys);
  await invalidatePublicCache();
  await audit(req, `Удалена запись № ${item.code}`);
  return { ok: true };
});

/* ================= PRESIGNED DIRECT S3 UPLOADS ================= */
const presignSchema = z.object({
  itemId: z.string().optional(),
  purpose: z.enum(['attachment', 'media', 'cover', 'hero', 'logo']),
  fileName: z.string().min(1).max(200),
  mimeType: z.string().max(120).optional().default(''),
  sizeBytes: z.number().int().positive()
});

app.post('/api/uploads/presign', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const okRate = await checkRateLimit(redis, `upload:${req.user.id}`, 30, 60);
  if (!okRate) return reply.code(429).send({ error: 'Превышен лимит загрузок' });

  const parsed = presignSchema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Некорректные параметры файла' });
  const { itemId, purpose, fileName, mimeType, sizeBytes } = parsed.data;

  if ((purpose === 'hero' || purpose === 'logo') && req.user.role !== 'admin') {
    return reply.code(403).send({ error: 'Только администратор может менять оформление' });
  }

  if (itemId) {
    const itRes = await query('SELECT owner_id FROM items WHERE id = $1', [itemId]);
    const it = itRes.rows[0];
    if (!it) return reply.code(404).send({ error: 'Запись не найдена' });
    if (it.owner_id !== req.user.id && req.user.role !== 'moderator' && req.user.role !== 'admin') {
      return reply.code(403).send({ error: 'Нет прав на загрузку в эту запись' });
    }
  }

  const check = validateUploadMeta({ fileName, mimeType, sizeBytes, purpose });
  if (!check.ok) return reply.code(400).send({ error: check.error });

  const fileId = randomId('f');
  await query(
    `INSERT INTO stored_files (id, object_key, owner_id, item_id, purpose, file_name, mime_type, ext, size_bytes, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending')`,
    [fileId, check.objectKey, req.user.id, itemId || null, purpose, check.cleanName, check.mimeType, check.ext, sizeBytes]
  );

  const uploadUrl = await presignPut({ key: check.objectKey, mimeType: check.mimeType, sizeBytes });
  return { fileId, objectKey: check.objectKey, uploadUrl, mimeType: check.mimeType };
});

app.post('/api/uploads/:fileId/confirm', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const fRes = await query('SELECT * FROM stored_files WHERE id = $1', [req.params.fileId]);
  const f = fRes.rows[0];
  if (!f) return reply.code(404).send({ error: 'Файл не найден' });
  if (f.owner_id !== req.user.id && req.user.role !== 'admin') {
    return reply.code(403).send({ error: 'Нет прав' });
  }

  await query("UPDATE stored_files SET status = 'ready' WHERE id = $1", [f.id]);
  if (f.item_id && ['pdf', 'docx', 'pptx'].includes(f.ext)) {
    const jobId = randomId('job');
    await query('INSERT INTO conversion_jobs (id, file_id, item_id, status) VALUES ($1,$2,$3,\'queued\')', [jobId, f.id, f.item_id]);
    await enqueueJob({ type: 'convert_doc', jobId, fileId: f.id, itemId: f.item_id, objectKey: f.object_key, ext: f.ext });
  }
  return { ok: true, fileId: f.id };
});

app.get('/api/files/:fileId/url', async (req, reply) => {
  const fRes = await query('SELECT * FROM stored_files WHERE id = $1 AND status = $2', [req.params.fileId, 'ready']);
  const f = fRes.rows[0];
  if (!f) return reply.code(404).send({ error: 'Файл не найден' });

  if (f.item_id) {
    const itRes = await query('SELECT stage, owner_id FROM items WHERE id = $1', [f.item_id]);
    const it = itRes.rows[0];
    const isPublic = it && ['published', 'featured', 'laureate'].includes(it.stage);
    const allowed = isPublic || (req.user && (req.user.id === it?.owner_id || req.user.role === 'moderator' || req.user.role === 'admin'));
    if (!allowed) return reply.code(403).send({ error: 'Доступ запрещён' });
  }

  const download = req.query?.download === '1';
  const url = await presignGet({ key: f.object_key, downloadName: download ? f.file_name : undefined });
  return { url, fileName: f.file_name, mimeType: f.mime_type };
});

app.delete('/api/files/:fileId', async (req, reply) => {
  if (!requireAuth(req, reply)) return;
  const fRes = await query('SELECT * FROM stored_files WHERE id = $1', [req.params.fileId]);
  const f = fRes.rows[0];
  if (!f) return reply.code(404).send({ error: 'Файл не найден' });
  if (f.owner_id !== req.user.id && req.user.role !== 'moderator' && req.user.role !== 'admin') {
    return reply.code(403).send({ error: 'Доступ запрещён' });
  }

  const slideRes = await query('SELECT object_key FROM item_slide_pages WHERE source_file_id = $1', [f.id]);
  await query('DELETE FROM stored_files WHERE id = $1', [f.id]);
  await deleteObjects([f.object_key, ...slideRes.rows.map((s) => s.object_key)]);
  await audit(req, `Удалён файл: ${f.file_name}`);
  return { ok: true };
});

/* ================= MODERATOR ROUTES (STRICT RBAC) ================= */
app.get('/api/moderator/overview', async (req, reply) => {
  if (!requireModerator(req, reply)) return;
  const [notifs, queue, pendingUsers] = await Promise.all([
    query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 60'),
    query("SELECT * FROM items WHERE stage IN ('review', 'revision') ORDER BY updated_at DESC"),
    query('SELECT id, login, email, name, unit, role, approved, created_at FROM users WHERE approved = FALSE ORDER BY created_at DESC')
  ]);
  return {
    notifications: notifs.rows,
    queue: queue.rows.map(mapItemRow),
    pendingUsers: pendingUsers.rows
  };
});

app.post('/api/moderator/notifications/read-all', async (req, reply) => {
  if (!requireModerator(req, reply)) return;
  await query('UPDATE notifications SET is_read = TRUE WHERE is_read = FALSE');
  return { ok: true };
});

app.patch('/api/moderator/items/:id', async (req, reply) => {
  if (!requireModerator(req, reply)) return;
  const schema = z.object({
    stage: z.enum(['draft', 'review', 'revision', 'published', 'featured', 'laureate']),
    score: z.number().int().min(0).max(100).nullable().optional(),
    reviewNote: z.string().max(2000).optional().default('')
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Некорректные данные модерации' });
  const { stage, score, reviewNote } = parsed.data;
  const res = await query(
    'UPDATE items SET stage = $1, score = $2, review_note = $3, updated_at = NOW() WHERE id = $4 RETURNING code',
    [stage, score ?? null, reviewNote, req.params.id]
  );
  if (!res.rows.length) return reply.code(404).send({ error: 'Запись не найдена' });
  await invalidatePublicCache();
  await audit(req, `Модерация № ${res.rows[0].code} -> ${stage}`);
  return { ok: true };
});

app.put('/api/moderator/results', async (req, reply) => {
  if (!requireModerator(req, reply)) return;
  const schema = z.object({
    resultsPublished: z.boolean(),
    bestItemId: z.string().nullable(),
    topItemIds: z.array(z.string()).max(10)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Некорректные параметры итогов' });
  const { resultsPublished, bestItemId, topItemIds } = parsed.data;
  await query(
    'UPDATE site_settings SET results_published = $1, best_item_id = $2, top_item_ids = $3, updated_at = NOW() WHERE id = 1',
    [resultsPublished, bestItemId, JSON.stringify(topItemIds)]
  );
  await invalidatePublicCache();
  await audit(req, resultsPublished ? 'Опубликованы итоги конкурса на главной' : 'Итоги конкурса скрыты с главной');
  return { ok: true };
});

app.get('/api/moderator/export.csv', async (req, reply) => {
  if (!requireModerator(req, reply)) return;
  const res = await query(
    `SELECT i.*, g.name AS group_name, s.name AS subgroup_name
     FROM items i
     LEFT JOIN groups g ON g.id = i.group_id
     LEFT JOIN subgroups s ON s.id = i.subgroup_id
     ORDER BY i.updated_at DESC`
  );
  const header = ['Индекс', 'Название', 'Раздел', 'Подгруппа', 'Формат', 'Год', 'Автор', 'Статус', 'Оценка', 'Обновлено'];
  const lines = res.rows.map((r) =>
    [r.code, r.title, r.group_name || '', r.subgroup_name || '', r.nomination, r.year, r.author, r.stage, r.score ?? '', String(r.updated_at).slice(0, 10)]
      .map(csvCell)
      .join(';')
  );
  reply.header('Content-Type', 'text/csv; charset=utf-8');
  reply.header('Content-Disposition', 'attachment; filename="reestroteka-export.csv"');
  return '\uFEFF' + [header.map(csvCell).join(';'), ...lines].join('\r\n');
});

/* ================= ADMIN ROUTES (STRICT RBAC) ================= */
app.get('/api/admin/overview', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const [groups, items, users, auditRes, settingsRes] = await Promise.all([
    fetchGroupsTree(),
    query('SELECT * FROM items ORDER BY updated_at DESC, code DESC'),
    query('SELECT id, login, email, name, unit, role, approved, created_at FROM users ORDER BY created_at DESC'),
    query('SELECT id, actor_name, action_text, ip_address, created_at FROM audit_log ORDER BY created_at DESC LIMIT 80'),
    query('SELECT * FROM site_settings WHERE id = 1')
  ]);
  return {
    groups,
    items: items.rows.map(mapItemRow),
    users: users.rows,
    audit: auditRes.rows,
    settings: settingsRes.rows[0] ? mapSettingsRow(settingsRes.rows[0]) : {}
  };
});

app.put('/api/admin/settings', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({
    siteTitle: z.string().min(1).max(80),
    eyebrow: z.string().max(120),
    heroTitle: z.string().min(1).max(160),
    heroLead: z.string().max(600),
    contactEmail: z.string().max(160),
    contactNote: z.string().max(400),
    pdConsentText: z.string().max(8000).optional().default(''),
    deadlineDate: z.string().max(20).optional().default(''),
    allowSubmissions: z.boolean(),
    allowRegistration: z.boolean()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Проверьте параметры настроек' });
  const d = parsed.data;
  await query(
    `UPDATE site_settings
     SET site_title=$1, eyebrow=$2, hero_title=$3, hero_lead=$4, contact_email=$5, contact_note=$6,
         pd_consent_text=$7, deadline_date=NULLIF($8,'')::date, allow_submissions=$9, allow_registration=$10, updated_at=NOW()
     WHERE id = 1`,
    [d.siteTitle, d.eyebrow, d.heroTitle, d.heroLead, d.contactEmail, d.contactNote, d.pdConsentText, d.deadlineDate, d.allowSubmissions, d.allowRegistration]
  );
  await invalidatePublicCache();
  await audit(req, 'Обновлены настройки сайта');
  return { ok: true };
});

app.post('/api/admin/groups', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({ name: z.string().min(2).max(120), short: z.string().max(40).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Введите название группы' });
  const cnt = (await query('SELECT COUNT(*)::int AS cnt FROM groups')).rows[0].cnt;
  const id = randomId('g');
  const num = String(cnt + 1).padStart(2, '0');
  await query('INSERT INTO groups (id, sort_order, num, name, short, icon) VALUES ($1,$2,$3,$4,$5,$6)', [id, cnt, num, parsed.data.name, parsed.data.short || parsed.data.name.slice(0, 18), 'folder']);
  await query('INSERT INTO subgroups (id, group_id, sort_order, name) VALUES ($1,$2,0,$3)', [randomId('sg'), id, 'Общий раздел']);
  await invalidatePublicCache();
  await audit(req, `Добавлена группа: ${parsed.data.name}`);
  return reply.code(201).send({ id });
});

app.patch('/api/admin/groups/:id', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({ name: z.string().min(2).max(120), short: z.string().max(40).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Введите название группы' });
  const res = await query('UPDATE groups SET name=$1, short=$2 WHERE id=$3 RETURNING id', [parsed.data.name, parsed.data.short || parsed.data.name.slice(0, 18), req.params.id]);
  if (!res.rows.length) return reply.code(404).send({ error: 'Группа не найдена' });
  await invalidatePublicCache();
  await audit(req, `Переименована группа: ${parsed.data.name}`);
  return { ok: true };
});

app.put('/api/admin/groups/reorder', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({ ids: z.array(z.string().min(1)).min(1).max(50) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Некорректный порядок групп' });
  for (let i = 0; i < parsed.data.ids.length; i++) {
    await query('UPDATE groups SET sort_order=$1, num=$2 WHERE id=$3', [i, String(i + 1).padStart(2, '0'), parsed.data.ids[i]]);
  }
  await invalidatePublicCache();
  return { ok: true };
});

app.delete('/api/admin/groups/:id', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const all = (await query('SELECT id FROM groups ORDER BY sort_order, id')).rows;
  if (all.length <= 1) return reply.code(400).send({ error: 'Нельзя удалить последнюю группу' });
  const fallback = all.find((g) => g.id !== req.params.id);
  if (!fallback) return reply.code(404).send({ error: 'Группа не найдена' });
  const fbSub = (await query('SELECT id FROM subgroups WHERE group_id=$1 ORDER BY sort_order LIMIT 1', [fallback.id])).rows[0];
  await query('UPDATE items SET group_id=$1, subgroup_id=$2 WHERE group_id=$3', [fallback.id, fbSub ? fbSub.id : '', req.params.id]);
  await query('DELETE FROM groups WHERE id=$1', [req.params.id]);
  const remain = (await query('SELECT id FROM groups ORDER BY sort_order, id')).rows;
  for (let i = 0; i < remain.length; i++) {
    await query('UPDATE groups SET sort_order=$1, num=$2 WHERE id=$3', [i, String(i + 1).padStart(2, '0'), remain[i].id]);
  }
  await invalidatePublicCache();
  await audit(req, `Удалена группа: ${req.params.id}`);
  return { ok: true };
});

app.post('/api/admin/groups/:id/subgroups', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({ name: z.string().min(2).max(120) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Введите название подгруппы' });
  const cnt = (await query('SELECT COUNT(*)::int AS cnt FROM subgroups WHERE group_id=$1', [req.params.id])).rows[0].cnt;
  const id = randomId('sg');
  await query('INSERT INTO subgroups (id, group_id, sort_order, name) VALUES ($1,$2,$3,$4)', [id, req.params.id, cnt, parsed.data.name]);
  await invalidatePublicCache();
  await audit(req, `Добавлена подгруппа: ${parsed.data.name}`);
  return reply.code(201).send({ id });
});

app.delete('/api/admin/subgroups/:id', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const sg = (await query('SELECT id, group_id, name FROM subgroups WHERE id=$1', [req.params.id])).rows[0];
  if (!sg) return reply.code(404).send({ error: 'Подгруппа не найдена' });
  const siblings = (await query('SELECT id FROM subgroups WHERE group_id=$1 ORDER BY sort_order', [sg.group_id])).rows;
  if (siblings.length <= 1) return reply.code(400).send({ error: 'В группе должна оставаться минимум одна подгруппа' });
  const fb = siblings.find((x) => x.id !== sg.id);
  await query('UPDATE items SET subgroup_id=$1 WHERE subgroup_id=$2', [fb.id, sg.id]);
  await query('DELETE FROM subgroups WHERE id=$1', [sg.id]);
  await invalidatePublicCache();
  await audit(req, `Удалена подгруппа: ${sg.name}`);
  return { ok: true };
});

app.post('/api/admin/users', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({
    name: z.string().min(2).max(140),
    login: z.string().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/),
    password: z.string().min(6).max(200),
    email: z.string().email().max(160).optional().or(z.literal('')),
    unit: z.string().max(140).optional().default(''),
    role: z.enum(['participant', 'moderator', 'admin']).default('participant')
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Проверьте данные нового аккаунта' });
  const d = parsed.data;
  const exists = await query('SELECT id FROM users WHERE LOWER(login)=LOWER($1)', [d.login]);
  if (exists.rows.length) return reply.code(409).send({ error: 'Логин уже используется' });
  const id = randomId('u');
  await query(
    `INSERT INTO users (id, login, email, password_hash, name, unit, role, approved)
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)`,
    [id, d.login.trim(), d.email ? d.email.trim() : null, hashPassword(d.password), d.name.trim(), d.unit.trim(), d.role]
  );
  await audit(req, `Создан пользователь: ${d.name.trim()} (${d.role})`);
  return reply.code(201).send({ id });
});

app.patch('/api/admin/users/:id', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  const schema = z.object({
    role: z.enum(['participant', 'moderator', 'admin']).optional(),
    approved: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return reply.code(400).send({ error: 'Некорректные данные пользователя' });
  const cur = (await query('SELECT role, approved, name FROM users WHERE id = $1', [req.params.id])).rows[0];
  if (!cur) return reply.code(404).send({ error: 'Пользователь не найден' });
  await query('UPDATE users SET role = $1, approved = $2 WHERE id = $3', [parsed.data.role ?? cur.role, parsed.data.approved ?? cur.approved, req.params.id]);
  await audit(req, `Обновлён пользователь: ${cur.name}`);
  return { ok: true };
});

app.delete('/api/admin/users/:id', async (req, reply) => {
  if (!requireAdmin(req, reply)) return;
  if (req.params.id === req.user.id) return reply.code(400).send({ error: 'Нельзя удалить текущий активный аккаунт' });
  const cur = (await query('SELECT name FROM users WHERE id=$1', [req.params.id])).rows[0];
  if (!cur) return reply.code(404).send({ error: 'Пользователь не найден' });
  await query('DELETE FROM users WHERE id=$1', [req.params.id]);
  await audit(req, `Удалён пользователь: ${cur.name}`);
  return { ok: true };
});

/* ================= STARTUP ================= */
async function start() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required to start the API server');
  }
  await initSchema();
  await connectRedis();
  try { await ensureBucket(); } catch (err) { console.warn('[s3] ensureBucket skipped:', err.message); }
  await app.listen({ port: config.port, host: config.host });
}

start().catch((err) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});

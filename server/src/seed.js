import { config } from './config.js';
import { initSchema, query, closeDb } from './db.js';
import { hashPassword } from './security.js';

const DEFAULT_GROUPS = [
  { id: 'engineering', num: '01', name: 'Инженерия и техника', short: 'Инженерия', icon: 'compass', subs: [['energy', 'Энергетика и сети'], ['automation', 'Автоматизация и стенды'], ['modeling', 'Конструирование и 3D']] },
  { id: 'it', num: '02', name: 'Информационные технологии', short: 'ИТ и системы', icon: 'terminal', subs: [['web', 'Веб и приложения'], ['networks', 'Сети и инфраструктура'], ['security', 'Информационная безопасность']] },
  { id: 'research', num: '03', name: 'Исследования и наука', short: 'Исследования', icon: 'book', subs: [['analysis', 'Прикладные расчёты'], ['ecology', 'Экология и ресурсы'], ['history', 'История и архивное дело']] },
  { id: 'media', num: '04', name: 'Медиа и дизайн', short: 'Медиа и дизайн', icon: 'film', subs: [['video', 'Короткий метр и видео'], ['design', 'Графика и интерфейсы'], ['photo', 'Фотодокументация']] },
  { id: 'practice', num: '05', name: 'Практика и сервис', short: 'Практика', icon: 'layers', subs: [['craft', 'Технологии и ремёсла'], ['social', 'Социальные инициативы']] }
];

async function runSeed() {
  await initSchema();

  await query(
    `INSERT INTO site_settings (id, site_title, eyebrow, hero_title, hero_lead, contact_email, contact_note, rules_formats, rules_video, rules_review, deadline_date)
     VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO NOTHING`,
    [
      'Реестротека',
      'Сводный каталог материалов',
      'Единый архив проектов и исследований',
      'Структурированное собрание с группами и подгруппами, встроенным просмотром PDF, DOCX и видео прямо на странице, а также раздельными кабинетами модератора и администратора.',
      'hello@reestroteka.local',
      'По вопросам публикации, доступа и исправления записей пишите на электронную почту редакции.',
      'PDF (рекомендуется для презентаций и схем), DOCX (пояснительные записки и тексты), PPTX (слайды), XLSX/ZIP (приложения). Рекомендуемый объём одного файла — до 25 МБ.',
      'Видеозаписи рекомендуется добавлять ссылкой на VK Видео, RuTube или YouTube, чтобы плеер открывался прямо на странице без нагрузки на сервер.',
      'После отправки работа получает статус «На проверке» и попадает в уведомления модератору. После проверки публикуется в архиве или возвращается на доработку.',
      '2027-05-30'
    ]
  );

  const gCount = await query('SELECT COUNT(*)::int AS cnt FROM groups');
  if (gCount.rows[0].cnt === 0) {
    for (let i = 0; i < DEFAULT_GROUPS.length; i++) {
      const g = DEFAULT_GROUPS[i];
      await query(
        'INSERT INTO groups (id, sort_order, num, name, short, icon) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
        [g.id, i, g.num, g.name, g.short, g.icon]
      );
      for (let j = 0; j < g.subs.length; j++) {
        const [sid, sname] = g.subs[j];
        await query(
          'INSERT INTO subgroups (id, group_id, sort_order, name) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING',
          [sid, g.id, j, sname]
        );
      }
    }
  }

  // Bootstrap initial admin ONLY from environment variable, never hardcoded secret
  const uCount = await query('SELECT COUNT(*)::int AS cnt FROM users');
  if (uCount.rows[0].cnt === 0) {
    if (!config.bootstrapAdmin.password) {
      console.warn('[seed] BOOTSTRAP_ADMIN_PASSWORD is empty; skipping initial admin creation.');
    } else {
      await query(
        `INSERT INTO users (id, login, email, password_hash, name, unit, role, approved)
         VALUES ($1, $2, $3, $4, $5, $6, 'admin', TRUE)`,
        [
          'u-admin',
          config.bootstrapAdmin.login,
          config.bootstrapAdmin.email,
          hashPassword(config.bootstrapAdmin.password),
          config.bootstrapAdmin.name,
          'Управление'
        ]
      );
      console.log(`[seed] Created bootstrap admin account "${config.bootstrapAdmin.login}".`);
    }
  }

  console.log('[seed] Completed.');
  await closeDb();
}

runSeed().catch((err) => {
  console.error('[seed] Failed:', err);
  process.exit(1);
});

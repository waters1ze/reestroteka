(function () {
  const STATE_KEY = 'reestroteka_state_v1';

  const DEFAULT_SETTINGS = {
    siteTitle: 'Реестротека',
    eyebrow: 'Сводный каталог материалов',
    heroTitle: 'Единый архив проектов и исследований',
    heroLead: 'Структурированное собрание с группами и подгруппами, встроенным просмотром PDF, DOCX и видео прямо на странице, а также раздельными кабинетами модератора и администратора.',
    allowSubmissions: true,
    allowRegistration: true,
    heroImageId: '',
    logoImageId: '',
    contactEmail: 'hello@reestroteka.local',
    contactNote: 'По вопросам публикации, доступа и исправления записей пишите на электронную почту редакции.',
    deadlineDate: '2027-05-30',
    resultsPublished: false,
    bestItemId: null,
    topItemIds: [],
    rulesFormats: 'PDF (рекомендуется для презентаций и схем), DOCX (пояснительные записки и тексты), PPTX (слайды), XLSX/ZIP (приложения). Рекомендуемый объём одного файла — до 25 МБ.',
    rulesVideo: 'Видеозаписи не загружаются тяжёлым файлом — добавляется ссылка на VK Видео, RuTube или YouTube, после чего плеер встраивается прямо в карточку работы.',
    rulesReview: 'После отправки работа получает статус «На проверке» и попадает в уведомления модератору. После проверки она публикуется в архиве либо возвращается с комментарием на доработку.'
  };

  const DEFAULT_GROUPS = [
    {
      id: 'engineering',
      num: '01',
      name: 'Инженерия и техника',
      short: 'Инженерия',
      icon: 'compass',
      subgroups: [
        { id: 'energy', name: 'Энергетика и сети' },
        { id: 'automation', name: 'Автоматизация и стенды' },
        { id: 'modeling', name: 'Конструирование и 3D' }
      ]
    },
    {
      id: 'it',
      num: '02',
      name: 'Информационные технологии',
      short: 'ИТ и системы',
      icon: 'terminal',
      subgroups: [
        { id: 'web', name: 'Веб и приложения' },
        { id: 'networks', name: 'Сети и инфраструктура' },
        { id: 'security', name: 'Информационная безопасность' }
      ]
    },
    {
      id: 'research',
      num: '03',
      name: 'Исследования и наука',
      short: 'Исследования',
      icon: 'book',
      subgroups: [
        { id: 'analysis', name: 'Прикладные расчёты' },
        { id: 'ecology', name: 'Экология и ресурсы' },
        { id: 'history', name: 'История и архивное дело' }
      ]
    },
    {
      id: 'media',
      num: '04',
      name: 'Медиа и дизайн',
      short: 'Медиа и дизайн',
      icon: 'film',
      subgroups: [
        { id: 'video', name: 'Короткий метр и видео' },
        { id: 'design', name: 'Графика и интерфейсы' },
        { id: 'photo', name: 'Фотодокументация' }
      ]
    },
    {
      id: 'practice',
      num: '05',
      name: 'Практика и сервис',
      short: 'Практика',
      icon: 'layers',
      subgroups: [
        { id: 'craft', name: 'Технологии и ремёсла' },
        { id: 'social', name: 'Социальные инициативы' }
      ]
    }
  ];

  // Demo accounts ONLY for local frontend prototype evaluation (real auth belongs on backend server)
  const DEFAULT_USERS = [
    {
      id: 'u-admin',
      login: 'admin',
      pass: 'admin123',
      name: 'Главный администратор',
      email: 'admin@archive.local',
      unit: 'Управление',
      role: 'admin',
      approved: true,
      createdAt: '2026-09-01'
    },
    {
      id: 'u-mod',
      login: 'moderator',
      pass: 'mod123',
      name: 'Елена Волкова',
      email: 'mod@archive.local',
      unit: 'Модерация',
      role: 'moderator',
      approved: true,
      createdAt: '2026-09-05'
    },
    {
      id: 'u-ivan',
      login: 'ivan',
      pass: 'user123',
      name: 'Иван Морозов',
      email: 'ivan@archive.local',
      unit: 'Группа проектирования',
      role: 'participant',
      approved: true,
      createdAt: '2026-10-12'
    },
    {
      id: 'u-maria',
      login: 'maria',
      pass: 'user123',
      name: 'Мария Соколова',
      email: 'maria@archive.local',
      unit: 'Секция исследований',
      role: 'participant',
      approved: false,
      createdAt: '2026-12-28'
    }
  ];

  const NOMINATIONS = [
    'Действующий макет / прототип',
    'Программный продукт',
    'Исследовательская работа',
    'Цифровая модель / 3D',
    'Видеоматериал / краткий метр',
    'Итоговый проект'
  ];

  const STAGES = [
    { id: 'draft', label: 'Черновик', tone: 'muted' },
    { id: 'review', label: 'На проверке', tone: 'warn' },
    { id: 'revision', label: 'На доработке', tone: 'danger' },
    { id: 'published', label: 'В архиве', tone: 'ink' },
    { id: 'featured', label: 'Отмечен', tone: 'bronze' },
    { id: 'laureate', label: 'Лауреат', tone: 'forest' }
  ];

  const ROLE_LABELS = {
    admin: 'Администратор',
    moderator: 'Модератор',
    participant: 'Участник'
  };

  const DEFAULT_ITEMS = [
    {
      id: 'a-001',
      code: '2026-014',
      title: 'Цифровой двойник теплового контура паросилового узла',
      group: 'engineering',
      subgroup: 'modeling',
      nomination: 'Цифровая модель / 3D',
      year: '2026',
      stage: 'laureate',
      author: 'Артём Ковалёв, Дмитрий Орлов',
      unit: 'Отделение моделирования',
      mentor: 'С. В. Соколов',
      summary: 'Интерактивная мнемосхема теплового цикла с наглядным отображением потерь и режимов пуска.',
      description: 'Учебная 3D-сцена и веб-интерфейс, воспроизводящие логику пароводяного тракта. Позволяет безопасно отрабатывать последовательность переключений и анализировать влияние температуры и давления на эффективность установки.',
      tags: ['3D', 'Теплотехника', 'Симулятор'],
      videoUrl: 'https://vk.com/video-22822305_456241864',
      videoLabel: 'VK Видео · Защита проекта (06:18)',
      attachments: [
        { id: 'demo-pdf-1', name: 'Презентация_макета.pdf', size: '0.4 МБ', ext: 'pdf', stored: 'demo-pdf' },
        {
          id: 'demo-docx-1',
          name: 'Пояснительная_записка_014.docx',
          size: '124 КБ',
          ext: 'docx',
          stored: 'demo-docx',
          demoParagraphs: [
            { type: 'heading', text: '1. Цель и актуальность работы' },
            { type: 'p', text: 'Работа посвящена созданию наглядной цифровой модели теплового контура для отработки базовых режимов пуска и останова без риска для оборудования.' },
            { type: 'heading', text: '2. Состав прототипа' },
            { type: 'p', text: 'Модель объединяет схему трубопроводов, расчётное ядро потерь давления и веб-панель контроля температурных режимов. Документ можно просматривать прямо на странице без скачивания.' },
            { type: 'heading', text: '3. Практический результат' },
            { type: 'p', text: 'Применение интерактивной схемы ускоряет разбор типовых сценариев и повышает качество подготовки к практическим занятиям.' }
          ]
        }
      ],
      score: 96,
      reviewNote: 'Отмечен за точность расчётной части и аккуратность оформления документации.',
      featured: true,
      ownerId: 'u-admin',
      updatedAt: '2026-05-14'
    },
    {
      id: 'a-002',
      code: '2026-011',
      title: 'Компактный стенд проверки защитных реле и цепей сигнализации',
      group: 'engineering',
      subgroup: 'automation',
      nomination: 'Действующий макет / прототип',
      year: '2026',
      stage: 'featured',
      author: 'Иван Морозов',
      unit: 'Лаборатория № 3',
      mentor: 'А. И. Петров',
      summary: 'Переносной учебный модуль с безопасным питанием для отработки уставок и журналом срабатываний.',
      description: 'Стенд собран в компактном корпусе и предназначен для демонстрационных занятий. Предусмотрены режимы имитации неисправности, измерительная панель и простая методика проверки без высокого напряжения.',
      tags: ['Стенд', 'Автоматика', 'Безопасность'],
      videoUrl: '',
      videoLabel: '',
      attachments: [
        { id: 'demo-pdf-2', name: 'Обзор_стенда_и_схема.pdf', size: '0.3 МБ', ext: 'pdf', stored: 'demo-pdf' }
      ],
      score: 91,
      reviewNote: 'Рекомендован к включению в постоянную экспозицию.',
      featured: false,
      ownerId: 'u-ivan',
      updatedAt: '2026-05-10'
    },
    {
      id: 'a-003',
      code: '2026-009',
      title: 'Интерактивный справочник кабельных трасс и узлов распределения',
      group: 'engineering',
      subgroup: 'energy',
      nomination: 'Программный продукт',
      year: '2026',
      stage: 'published',
      author: 'Максим Лебедев',
      unit: 'Группа проектирования',
      mentor: 'В. Г. Титов',
      summary: 'Каталог схем с QR-маркировкой на щитах: быстрый доступ к актуальной схеме и памятке допуска.',
      description: 'Решение сокращает время поиска нужной однолинейной схемы. Для каждой линии ведётся карточка номиналов, сечений и истории плановых осмотров.',
      tags: ['Сети', 'QR', 'Документация'],
      videoUrl: '',
      videoLabel: '',
      attachments: [
        { id: 'demo-pdf-3', name: 'Альбом_схем.pdf', size: '0.4 МБ', ext: 'pdf', stored: 'demo-pdf' }
      ],
      score: 86,
      reviewNote: 'Чёткая структура каталога, удобно расширять новыми объектами.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2026-04-28'
    },
    {
      id: 'a-004',
      code: '2026-018',
      title: 'Регламент сегментации локальной сети и тренажёр защиты от фишинга',
      group: 'it',
      subgroup: 'security',
      nomination: 'Исследовательская работа',
      year: '2026',
      stage: 'laureate',
      author: 'Дарья Смирнова, Никита Громов',
      unit: 'Секция ИБ',
      mentor: 'О. С. Фёдоров',
      summary: 'Архитектура разделения гостевого, рабочего и учебного контуров VLAN с наглядной памяткой.',
      description: 'Работа описывает типовую модель безопасности для небольшой организации: изоляцию подсетей, базовый аудит учётных записей и политику резервного копирования.',
      tags: ['VLAN', 'ИБ', 'Аудит'],
      videoUrl: '',
      videoLabel: '',
      attachments: [
        {
          id: 'demo-docx-4',
          name: 'Методичка_VLAN.docx',
          size: '98 КБ',
          ext: 'docx',
          stored: 'demo-docx',
          demoParagraphs: [
            { type: 'heading', text: 'Схема сегментации сети' },
            { type: 'p', text: 'Рекомендуется разделять инфраструктуру на три изолированных сегмента: административный, рабочий и гостевой.' },
            { type: 'p', text: 'Доступ между сегментами ограничивается списками контроля на маршрутизаторе; резервные копии хранятся в отдельном контуре.' }
          ]
        }
      ],
      score: 95,
      reviewNote: 'Образцовое изложение без перегрузки терминами.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2026-05-19'
    },
    {
      id: 'a-005',
      code: '2027-003',
      title: 'Мониторинг микроклимата помещений на открытом протоколе',
      group: 'it',
      subgroup: 'networks',
      nomination: 'Действующий макет / прототип',
      year: '2027',
      stage: 'review',
      author: 'Иван Морозов, Полина Егорова',
      unit: 'Проектная группа',
      mentor: 'М. Н. Кузнецова',
      summary: 'Распределённая сеть датчиков температуры и CO2 с лёгким веб-журналом и оповещениями.',
      description: 'Прототип собирает телеметрию с трёх узлов по локальной сети и сохраняет архив показаний для анализа пиковых нагрузок вентиляции. Ожидает проверки модератора.',
      tags: ['IoT', 'Телеметрия', 'Сети'],
      videoUrl: '',
      videoLabel: '',
      attachments: [
        { id: 'demo-pdf-5', name: 'Техническая_презентация.pdf', size: '0.3 МБ', ext: 'pdf', stored: 'demo-pdf' }
      ],
      score: null,
      reviewNote: '',
      featured: false,
      ownerId: 'u-ivan',
      updatedAt: '2026-12-22'
    },
    {
      id: 'a-006',
      code: '2025-024',
      title: 'Веб-тренажёр последовательности запуска насосной станции',
      group: 'it',
      subgroup: 'web',
      nomination: 'Программный продукт',
      year: '2025',
      stage: 'published',
      author: 'Кирилл Новиков',
      unit: 'Секция разработки',
      mentor: 'М. Н. Кузнецова',
      summary: 'Браузерный симулятор блокировок и аварийного останова с формированием протокола ошибок.',
      description: 'Помогает пройти сценарии пуска до допуска на физический стенд. Приложение не требует установки и сохраняет историю попыток локально.',
      tags: ['Web', 'Симулятор'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 88,
      reviewNote: 'Устойчивая работа и лаконичный интерфейс.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2025-12-03'
    },
    {
      id: 'a-007',
      code: '2025-019',
      title: 'Расчёт экономии при переходе на адаптивное уличное освещение',
      group: 'research',
      subgroup: 'analysis',
      nomination: 'Исследовательская работа',
      year: '2025',
      stage: 'published',
      author: 'Егор Власов',
      unit: 'Аналитическая секция',
      mentor: 'А. И. Петров',
      summary: 'Сравнительный анализ графиков освещённости, потребления и срока окупаемости модернизации.',
      description: 'Построены суточные профили нагрузки по сезонам, оценены затраты на замену светильников и внедрение датчиков движения.',
      tags: ['Расчёт', 'LED'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 84,
      reviewNote: 'Аккуратные допущения и расчётная модель.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2025-11-18'
    },
    {
      id: 'a-008',
      code: '2026-021',
      title: 'Оценка раздельного сбора отходов и снижение потерь ресурсов',
      group: 'research',
      subgroup: 'ecology',
      nomination: 'Исследовательская работа',
      year: '2026',
      stage: 'published',
      author: 'Софья Молчанова',
      unit: 'Экологическое бюро',
      mentor: 'И. П. Громова',
      summary: 'Полевые замеры потоков упаковки и практический план маркировки точек сбора.',
      description: 'Исследование фиксирует структуру отходов за четыре недели и предлагает понятную систему навигации.',
      tags: ['Экология', 'Мониторинг'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 85,
      reviewNote: 'Сильная эмпирическая база.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2026-03-17'
    },
    {
      id: 'a-009',
      code: '2024-032',
      title: 'Опись исторических чертежей и паспортов оборудования 1960–1985 гг.',
      group: 'research',
      subgroup: 'history',
      nomination: 'Итоговый проект',
      year: '2024',
      stage: 'featured',
      author: 'Мария Волкова',
      unit: 'Фонд хранения',
      mentor: 'Л. Д. Савина',
      summary: 'Систематизированный каталог оцифрованных технических альбомов с индексацией по годам.',
      description: 'Выполнена унификация названий дел и составлен аннотированный указатель.',
      tags: ['Архив', 'История'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 92,
      reviewNote: 'Ценный вклад в сохранность фонда.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2024-10-29'
    },
    {
      id: 'a-010',
      code: '2026-016',
      title: 'Короткий метр «Один день на объекте: репортаж о профессии»',
      group: 'media',
      subgroup: 'video',
      nomination: 'Видеоматериал / краткий метр',
      year: '2026',
      stage: 'published',
      author: 'Медиагруппа «Ракурс»',
      unit: 'Видеомастерская',
      mentor: 'Н. Е. Романова',
      summary: 'Документальная зарисовка о повседневной работе специалистов и команде.',
      description: 'Короткометражный фильм в естественном свете с живым звуком площадки.',
      tags: ['Видео', 'Репортаж'],
      videoUrl: 'https://vk.com/video-22822305_456241864',
      videoLabel: 'VK Видео · Полная версия (07:12)',
      attachments: [],
      score: 89,
      reviewNote: 'Цельный монтаж и чистая речь.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2026-04-09'
    },
    {
      id: 'a-011',
      code: '2026-022',
      title: 'Типографическая навигация и серия плакатов для выставочного зала',
      group: 'media',
      subgroup: 'design',
      nomination: 'Итоговый проект',
      year: '2026',
      stage: 'featured',
      author: 'Екатерина Павлова',
      unit: 'Дизайн-отделение',
      mentor: 'К. А. Мельник',
      summary: 'Модульная сетка указателей, табличек и афиш в строгой чёрно-белой типографике.',
      description: 'Комплект визуальной навигации с учётом расстояния чтения и контраста.',
      tags: ['Навигация', 'Дизайн'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 93,
      reviewNote: 'Сдержанная и зрелая система.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2026-05-02'
    },
    {
      id: 'a-012',
      code: '2025-008',
      title: 'Фотоэссе «Утренняя смена»: архитектура в тумане',
      group: 'media',
      subgroup: 'photo',
      nomination: 'Итоговый проект',
      year: '2025',
      stage: 'published',
      author: 'Глеб Терентьев',
      unit: 'Фотолаборатория',
      mentor: 'Н. Е. Романова',
      summary: 'Серия из 16 документальных снимков о геометрии конструкций и спокойствии рассвета.',
      description: 'Печатная и цифровая серия в приглушённой тональности.',
      tags: ['Фото', 'Архитектура'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 87,
      reviewNote: 'Выдержана единая серия.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2025-09-21'
    },
    {
      id: 'a-013',
      code: '2026-012',
      title: 'Сезонное меню локальных продуктов: технологические карты',
      group: 'practice',
      subgroup: 'craft',
      nomination: 'Итоговый проект',
      year: '2026',
      stage: 'published',
      author: 'Анна Белова',
      unit: 'Технология сервиса',
      mentor: 'Т. П. Зайцева',
      summary: 'Четыре авторские позиции с расчётом себестоимости и пищевой ценности.',
      description: 'Технологические карты, порядок заготовок и стандарты подачи.',
      tags: ['Техкарты', 'Сервис'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: 90,
      reviewNote: 'Аккуратно оформленная документация.',
      featured: false,
      ownerId: 'u-admin',
      updatedAt: '2026-05-11'
    },
    {
      id: 'a-014',
      code: '2027-001',
      title: 'Справочник цифровых привычек и цифровой гигиены',
      group: 'practice',
      subgroup: 'social',
      nomination: 'Исследовательская работа',
      year: '2027',
      stage: 'draft',
      author: 'Иван Морозов',
      unit: 'Инициативная группа',
      mentor: 'Л. Д. Савина',
      summary: 'Черновик компактного пособия по паролям, резервным копиям и обмену файлами.',
      description: 'Черновой вариант структуры из шести разделов.',
      tags: ['Памятка', 'Черновик'],
      videoUrl: '',
      videoLabel: '',
      attachments: [],
      score: null,
      reviewNote: '',
      featured: false,
      ownerId: 'u-ivan',
      updatedAt: '2026-12-28'
    }
  ];

  const DEFAULT_NOTIFICATIONS = [
    {
      id: 'n-1',
      type: 'submission',
      title: 'Новая работа на проверке',
      body: '«Мониторинг микроклимата помещений на открытом протоколе» — Иван Морозов',
      itemId: 'a-005',
      read: false,
      createdAt: '2026-12-22 14:20'
    },
    {
      id: 'n-2',
      type: 'account',
      title: 'Новая заявка участника',
      body: 'Мария Соколова (Секция исследований) ожидает подтверждения аккаунта',
      userId: 'u-maria',
      read: false,
      createdAt: '2026-12-28 09:45'
    }
  ];

  const DEFAULT_AUDIT = [
    { id: 'l-1', time: '2026-12-28 09:45', actor: 'Система', text: 'Зарегистрирована заявка участника: Мария Соколова' },
    { id: 'l-2', time: '2026-12-22 14:20', actor: 'Иван Морозов', text: 'Отправлена на проверку работа № 2027-003' },
    { id: 'l-3', time: '2026-05-19 16:05', actor: 'Елена Волкова', text: 'Присвоен статус «Лауреат» работе № 2026-018' }
  ];

  function freshState() {
    return {
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      groups: JSON.parse(JSON.stringify(DEFAULT_GROUPS)),
      users: JSON.parse(JSON.stringify(DEFAULT_USERS)),
      items: JSON.parse(JSON.stringify(DEFAULT_ITEMS)),
      notifications: JSON.parse(JSON.stringify(DEFAULT_NOTIFICATIONS)),
      audit: JSON.parse(JSON.stringify(DEFAULT_AUDIT)),
      sessionUserId: null,
      prefs: {
        theme: 'light',
        view: 'table',
        density: 'standard',
        sidebarCollapsed: false,
        pageSize: 10,
        reducedMotion: false
      }
    };
  }

  let state = (function () {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.groups) && Array.isArray(parsed.items)) {
          const base = freshState();
          return Object.assign({}, base, parsed, {
            settings: Object.assign({}, base.settings, parsed.settings || {}),
            prefs: Object.assign({}, base.prefs, parsed.prefs || {})
          });
        }
      }
    } catch (e) {}
    return freshState();
  })();

  const listeners = [];
  let loading = false;
  let apiMode = false;
  function save() {
    if (apiMode) return;
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function emit() {
    save();
    listeners.forEach(function (fn) { fn(); });
  }

  function nowStamp() {
    const d = new Date();
    return d.toISOString().slice(0, 10) + ' ' + d.toTimeString().slice(0, 5);
  }

  function logAction(text) {
    const user = getCurrentUser();
    state.audit.unshift({
      id: 'l-' + Date.now() + Math.random().toString(36).slice(2, 5),
      time: nowStamp(),
      actor: user ? user.name : 'Гость',
      text: text
    });
    if (state.audit.length > 80) state.audit = state.audit.slice(0, 80);
  }

  function notify(type, title, body, extra) {
    state.notifications.unshift(Object.assign({
      id: 'n-' + Date.now() + Math.random().toString(36).slice(2, 5),
      type: type,
      title: title,
      body: body,
      read: false,
      createdAt: nowStamp()
    }, extra || {}));
    if (state.notifications.length > 60) state.notifications = state.notifications.slice(0, 60);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function plural(n, one, few, many) {
    const a = Math.abs(n) % 100;
    const m = a % 10;
    if (a >= 11 && a <= 19) return n + ' ' + many;
    if (m === 1) return n + ' ' + one;
    if (m >= 2 && m <= 4) return n + ' ' + few;
    return n + ' ' + many;
  }

  function getCurrentUser() {
    if (!state.sessionUserId) return null;
    return state.users.find(function (u) { return u.id === state.sessionUserId; }) || null;
  }

  function isAdmin() {
    const u = getCurrentUser();
    return Boolean(u && u.role === 'admin');
  }

  function isModerator() {
    const u = getCurrentUser();
    return Boolean(u && (u.role === 'moderator' || u.role === 'admin'));
  }

  function getGroup(id) {
    return state.groups.find(function (g) { return g.id === id; }) || state.groups[0] || { id: '', num: '00', name: 'Без раздела', short: 'Раздел', icon: 'folder', subgroups: [] };
  }

  function getSubgroup(groupId, subId) {
    const g = getGroup(groupId);
    return (g.subgroups || []).find(function (s) { return s.id === subId; }) || { id: '', name: 'Общее' };
  }

  function getStage(id) {
    return STAGES.find(function (s) { return s.id === id; }) || STAGES[0];
  }

  function visibleItems() {
    const u = getCurrentUser();
    if (isModerator()) return state.items.slice();
    return state.items.filter(function (it) {
      if (it.stage === 'published' || it.stage === 'featured' || it.stage === 'laureate') return true;
      if (u && it.ownerId === u.id) return true;
      return false;
    });
  }

  function countGroup(groupId) {
    const list = visibleItems();
    if (groupId === 'all') return list.length;
    return list.filter(function (it) { return it.group === groupId; }).length;
  }

  function countSubgroup(groupId, subId) {
    return visibleItems().filter(function (it) {
      return it.group === groupId && it.subgroup === subId;
    }).length;
  }

  function filterItems(f) {
    const q = (f.text || '').trim().toLowerCase();
    const list = visibleItems().filter(function (it) {
      if (f.group && f.group !== 'all' && it.group !== f.group) return false;
      if (f.subgroup && f.subgroup !== 'all' && it.subgroup !== f.subgroup) return false;
      if (f.nomination && f.nomination !== 'all' && it.nomination !== f.nomination) return false;
      if (f.year && f.year !== 'all' && it.year !== f.year) return false;
      if (f.stages && f.stages.length) {
        if (f.stages.indexOf(it.stage) === -1) return false;
      } else if (f.stage && f.stage !== 'all' && it.stage !== f.stage) return false;
      if (q) {
        const g = getGroup(it.group);
        const sg = getSubgroup(it.group, it.subgroup);
        const hay = [
          it.code, it.title, it.author, it.unit, it.mentor, it.summary,
          it.description, it.nomination, g.name, sg.name, (it.tags || []).join(' ')
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const sort = f.sort || 'newest';
    list.sort(function (a, b) {
      if (sort === 'title') return a.title.localeCompare(b.title, 'ru');
      if (sort === 'code') return (b.code || '').localeCompare(a.code || '');
      // newest / oldest by update date; works changed on the same day are ordered by index
      const byDate = (a.updatedAt || '').localeCompare(b.updatedAt || '');
      const byCode = (a.code || '').localeCompare(b.code || '');
      const dir = sort === 'oldest' ? 1 : -1;
      return byDate !== 0 ? byDate * dir : byCode * dir;
    });
    return list;
  }

  function canEditItem(it) {
    const u = getCurrentUser();
    if (!u || !it) return false;
    if (u.role === 'admin' || u.role === 'moderator') return true;
    return it.ownerId === u.id;
  }

  function renumberGroups() {
    state.groups.forEach(function (g, idx) {
      g.num = String(idx + 1).padStart(2, '0');
    });
  }

  window.ArchiveData = {
    NOMINATIONS: NOMINATIONS,
    STAGES: STAGES,
    ROLE_LABELS: ROLE_LABELS,
    escapeHtml: escapeHtml,
    plural: plural,
    onChange: function (fn) { listeners.push(fn); },
    getSettings: function () { return Object.assign({}, state.settings); },
    updateSettings: function (patch) {
      Object.assign(state.settings, patch);
      logAction('Обновлены настройки сайта');
      emit();
    },
    getPrefs: function () { return Object.assign({}, state.prefs); },
    setPref: function (key, val) {
      state.prefs[key] = val;
      emit();
    },
    getGroups: function () { return state.groups.slice(); },
    getGroup: getGroup,
    getSubgroup: getSubgroup,
    addGroup: function (name, shortName, iconName) {
      const id = 'g-' + Date.now();
      state.groups.push({
        id: id,
        num: String(state.groups.length + 1).padStart(2, '0'),
        name: name.trim(),
        short: (shortName || name).trim(),
        icon: iconName || 'folder',
        subgroups: [{ id: 'sg-' + Date.now(), name: 'Общий раздел' }]
      });
      logAction('Добавлена группа: ' + name.trim());
      emit();
      return id;
    },
    renameGroup: function (id, name, shortName) {
      const g = state.groups.find(function (x) { return x.id === id; });
      if (!g) return;
      g.name = name.trim();
      g.short = (shortName || name).trim();
      logAction('Переименована группа: ' + g.name);
      emit();
    },
    moveGroup: function (id, dir) {
      const idx = state.groups.findIndex(function (x) { return x.id === id; });
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= state.groups.length) return;
      const tmp = state.groups[idx];
      state.groups[idx] = state.groups[target];
      state.groups[target] = tmp;
      renumberGroups();
      emit();
    },
    reorderGroups: function (ids) {
      if (!Array.isArray(ids) || !ids.length) return;
      const byId = {};
      state.groups.forEach(function (g) { byId[g.id] = g; });
      const next = ids.map(function (id) { return byId[id]; }).filter(Boolean);
      state.groups.forEach(function (g) {
        if (next.indexOf(g) === -1) next.push(g);
      });
      state.groups = next;
      renumberGroups();
      emit();
    },
    deleteGroup: function (id) {
      if (state.groups.length <= 1) return false;
      const g = state.groups.find(function (x) { return x.id === id; });
      state.groups = state.groups.filter(function (x) { return x.id !== id; });
      renumberGroups();
      const fallback = state.groups[0];
      state.items.forEach(function (it) {
        if (it.group === id) {
          it.group = fallback.id;
          it.subgroup = fallback.subgroups[0] ? fallback.subgroups[0].id : '';
        }
      });
      logAction('Удалена группа: ' + (g ? g.name : id));
      emit();
      return true;
    },
    addSubgroup: function (groupId, name) {
      const g = state.groups.find(function (x) { return x.id === groupId; });
      if (!g || !name.trim()) return;
      g.subgroups.push({ id: 'sg-' + Date.now() + Math.random().toString(36).slice(2, 4), name: name.trim() });
      logAction('Добавлена подгруппа «' + name.trim() + '» в «' + g.short + '»');
      emit();
    },
    deleteSubgroup: function (groupId, subId) {
      const g = state.groups.find(function (x) { return x.id === groupId; });
      if (!g || g.subgroups.length <= 1) return false;
      const sg = g.subgroups.find(function (s) { return s.id === subId; });
      g.subgroups = g.subgroups.filter(function (s) { return s.id !== subId; });
      const fallbackSub = g.subgroups[0].id;
      state.items.forEach(function (it) {
        if (it.group === groupId && it.subgroup === subId) it.subgroup = fallbackSub;
      });
      logAction('Удалена подгруппа «' + (sg ? sg.name : subId) + '»');
      emit();
      return true;
    },
    getUsers: function () { return state.users.slice(); },
    getCurrentUser: getCurrentUser,
    isAdmin: isAdmin,
    isModerator: isModerator,
    login: function (login, pass) {
      const l = String(login || '').trim().toLowerCase();
      const user = state.users.find(function (u) {
        return (u.login.toLowerCase() === l || (u.email && u.email.toLowerCase() === l)) && u.pass === pass;
      });
      if (!user) return { ok: false, error: 'Неверный логин или пароль' };
      state.sessionUserId = user.id;
      logAction('Вход в аккаунт: ' + user.name);
      emit();
      return { ok: true, user: user };
    },
    logout: function () {
      const u = getCurrentUser();
      if (u) logAction('Выход из аккаунта: ' + u.name);
      state.sessionUserId = null;
      emit();
    },
    registerParticipant: function (data) {
      const l = data.login.trim().toLowerCase();
      if (state.users.some(function (u) { return u.login.toLowerCase() === l; })) {
        return { ok: false, error: 'Такой логин уже занят' };
      }
      const user = {
        id: 'u-' + Date.now(),
        login: data.login.trim(),
        pass: data.pass,
        name: data.name.trim(),
        email: (data.email || '').trim(),
        unit: (data.unit || '').trim(),
        role: 'participant',
        approved: false,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      state.users.push(user);
      state.sessionUserId = user.id;
      notify('account', 'Новая заявка участника', user.name + (user.unit ? ' (' + user.unit + ')' : '') + ' ожидает подтверждения', { userId: user.id });
      logAction('Регистрация участника: ' + user.name);
      emit();
      return { ok: true, user: user };
    },
    createUserByAdmin: function (data) {
      const l = data.login.trim().toLowerCase();
      if (state.users.some(function (u) { return u.login.toLowerCase() === l; })) {
        return { ok: false, error: 'Логин уже используется' };
      }
      const user = {
        id: 'u-' + Date.now(),
        login: data.login.trim(),
        pass: data.pass || '123456',
        name: data.name.trim(),
        email: (data.email || '').trim(),
        unit: (data.unit || '').trim(),
        role: data.role || 'participant',
        approved: true,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      state.users.push(user);
      logAction('Создан аккаунт: ' + user.name + ' (' + (ROLE_LABELS[user.role] || user.role) + ')');
      emit();
      return { ok: true, user: user };
    },
    updateUser: function (id, patch) {
      const u = state.users.find(function (x) { return x.id === id; });
      if (!u) return;
      Object.assign(u, patch);
      logAction('Обновлён аккаунт: ' + u.name);
      emit();
    },
    deleteUser: function (id) {
      if (id === 'u-admin') return false;
      const u = state.users.find(function (x) { return x.id === id; });
      state.users = state.users.filter(function (x) { return x.id !== id; });
      if (state.sessionUserId === id) state.sessionUserId = null;
      logAction('Удалён аккаунт: ' + (u ? u.name : id));
      emit();
      return true;
    },
    getItems: function () { return state.items.slice(); },
    getItem: function (id) { return state.items.find(function (x) { return x.id === id; }) || null; },
    getStage: getStage,
    visibleItems: visibleItems,
    countGroup: countGroup,
    countSubgroup: countSubgroup,
    filterItems: filterItems,
    canEditItem: canEditItem,
    saveItem: function (payload) {
      const today = new Date().toISOString().slice(0, 10);
      const u = getCurrentUser();
      if (payload.id) {
        const idx = state.items.findIndex(function (x) { return x.id === payload.id; });
        if (idx !== -1) {
          state.items[idx] = Object.assign({}, state.items[idx], payload, { updatedAt: today });
          if (payload.stage === 'review') {
            notify('revision', 'Обновлённая работа на проверке', '«' + state.items[idx].title + '» — ' + state.items[idx].author, { itemId: state.items[idx].id });
          }
          logAction('Изменена запись № ' + state.items[idx].code);
          emit();
          return state.items[idx];
        }
      }
      const seq = String(state.items.length + 1).padStart(3, '0');
      const created = Object.assign({}, payload, {
        id: 'a-' + Date.now(),
        code: (payload.year || '2027') + '-' + seq,
        ownerId: u ? u.id : 'guest',
        score: null,
        reviewNote: '',
        featured: false,
        updatedAt: today
      });
      state.items.unshift(created);
      if (created.stage === 'review') {
        notify('submission', 'Новая работа на проверке', '«' + created.title + '» — ' + created.author, { itemId: created.id });
      }
      logAction('Добавлена запись № ' + created.code + ' (' + created.title + ')');
      emit();
      return created;
    },
    deleteItem: function (id) {
      const it = state.items.find(function (x) { return x.id === id; });
      const orphanIds = [];
      if (it) {
        if (it.coverImageId) orphanIds.push(it.coverImageId);
        (it.media || []).forEach(function (m) { if (m && m.id) orphanIds.push(m.id); });
        (it.photoIds || []).forEach(function (pid) { if (pid) orphanIds.push(pid); });
        (it.attachments || []).forEach(function (a) { if (a && a.stored === 'idb' && a.id) orphanIds.push(a.id); });
      }
      state.items = state.items.filter(function (x) { return x.id !== id; });
      logAction('Удалена запись ' + (it ? '№ ' + it.code : id));
      emit();
      return Array.from(new Set(orphanIds));
    },
    moderateItem: function (id, stage, score, reviewNote, featured) {
      const it = state.items.find(function (x) { return x.id === id; });
      if (!it) return null;
      it.stage = stage;
      it.score = score === '' || score == null ? null : Math.max(0, Math.min(100, Number(score)));
      it.reviewNote = reviewNote || '';
      if (typeof featured === 'boolean') {
        if (featured) {
          state.settings.bestItemId = it.id;
        } else if (state.settings.bestItemId === it.id) {
          state.settings.bestItemId = null;
        }
      }
      it.updatedAt = new Date().toISOString().slice(0, 10);
      logAction('Модерация № ' + it.code + ' → ' + getStage(stage).label);
      emit();
      return it;
    },
    setBestItem: function (id) {
      state.settings.bestItemId = id || null;
      if (id && state.settings.topItemIds.indexOf(id) !== -1) {
        state.settings.topItemIds = state.settings.topItemIds.filter(function (x) { return x !== id; });
      }
      const it = id ? state.items.find(function (x) { return x.id === id; }) : null;
      logAction(it ? ('Выбрана лучшая работа: № ' + it.code) : 'Снят выбор лучшей работы');
      emit();
    },
    toggleTopItem: function (id) {
      const list = Array.isArray(state.settings.topItemIds) ? state.settings.topItemIds.slice() : [];
      const idx = list.indexOf(id);
      if (idx !== -1) {
        list.splice(idx, 1);
      } else if (id !== state.settings.bestItemId) {
        if (list.length >= 6) return false;
        list.push(id);
      }
      state.settings.topItemIds = list;
      emit();
      return true;
    },
    moveTopItem: function (id, dir) {
      const list = Array.isArray(state.settings.topItemIds) ? state.settings.topItemIds.slice() : [];
      const idx = list.indexOf(id);
      const next = idx + dir;
      if (idx === -1 || next < 0 || next >= list.length) return;
      const tmp = list[idx];
      list[idx] = list[next];
      list[next] = tmp;
      state.settings.topItemIds = list;
      emit();
    },
    setTopOrder: function (ids) {
      if (!Array.isArray(ids)) return;
      const valid = ids.filter(function (id) { return id && id !== state.settings.bestItemId; }).slice(0, 6);
      state.settings.topItemIds = valid;
      emit();
    },
    isLoading: function () { return loading; },
    setLoading: function (flag) {
      loading = Boolean(flag);
      listeners.forEach(function (fn) { fn(); });
    },
    setApiMode: function (flag) { apiMode = Boolean(flag); },
    hydrateFromApi: function (payload) {
      apiMode = true;
      if (!payload) return;
      if (payload.settings) state.settings = Object.assign({}, state.settings, payload.settings);
      if (Array.isArray(payload.groups)) state.groups = payload.groups;
      if (Array.isArray(payload.items)) state.items = payload.items;
      if (Array.isArray(payload.users)) state.users = payload.users;
      if (Array.isArray(payload.notifications)) {
        state.notifications = payload.notifications.map(function (n) {
          return {
            id: n.id,
            type: n.type,
            title: n.title,
            body: n.body,
            itemId: n.item_id || n.itemId || null,
            userId: n.user_id || n.userId || null,
            read: Boolean(n.is_read != null ? n.is_read : n.read),
            createdAt: n.created_at ? String(n.created_at).slice(0, 16).replace('T', ' ') : (n.createdAt || '')
          };
        });
      }
      if (Array.isArray(payload.audit)) {
        state.audit = payload.audit.map(function (a) {
          return {
            id: a.id,
            time: a.created_at ? String(a.created_at).slice(0, 16).replace('T', ' ') : (a.time || ''),
            actor: a.actor_name || a.actor || '',
            text: a.action_text || a.text || ''
          };
        });
      }
      if (payload.user !== undefined) {
        if (payload.user) {
          const idx = state.users.findIndex(function (u) { return u.id === payload.user.id; });
          if (idx === -1) state.users.push(payload.user);
          else state.users[idx] = Object.assign({}, state.users[idx], payload.user);
          state.sessionUserId = payload.user.id;
        } else {
          state.sessionUserId = null;
        }
      }
      listeners.forEach(function (fn) { fn(); });
    },
    setResultsPublished: function (flag) {
      state.settings.resultsPublished = Boolean(flag);
      logAction(flag ? 'Опубликованы итоги и топ на главной' : 'Итоги скрыты с главной страницы');
      emit();
    },
    getBestItem: function () {
      if (!state.settings.bestItemId) return null;
      return state.items.find(function (x) { return x.id === state.settings.bestItemId; }) || null;
    },
    getTopItems: function () {
      const ids = Array.isArray(state.settings.topItemIds) ? state.settings.topItemIds : [];
      return ids.map(function (id) { return state.items.find(function (x) { return x.id === id; }); }).filter(Boolean);
    },
    getContestStats: function () {
      const pub = state.items.filter(function (x) { return ['published', 'featured', 'laureate'].indexOf(x.stage) !== -1; }).length;
      const parts = state.users.filter(function (u) { return u.role === 'participant' && u.approved; }).length;
      return {
        publishedCount: pub,
        groupsCount: state.groups.length,
        subgroupsCount: state.groups.reduce(function (acc, g) { return acc + (g.subgroups || []).length; }, 0),
        participantsCount: parts
      };
    },
    getNotifications: function () { return state.notifications.slice(); },
    unreadCount: function () { return state.notifications.filter(function (n) { return !n.read; }).length; },
    markNotifRead: function (id) {
      const n = state.notifications.find(function (x) { return x.id === id; });
      if (n) { n.read = true; emit(); }
    },
    markAllNotifsRead: function () {
      state.notifications.forEach(function (n) { n.read = true; });
      emit();
    },
    getAudit: function () { return state.audit.slice(); },
    pendingItemsCount: function () { return state.items.filter(function (x) { return x.stage === 'review'; }).length; },
    pendingUsersCount: function () { return state.users.filter(function (u) { return !u.approved; }).length; },
    getYears: function () {
      const s = new Set(['2027', '2026', '2025', '2024']);
      state.items.forEach(function (i) { if (i.year) s.add(i.year); });
      return Array.from(s).sort().reverse();
    },
    resetDemo: function () {
      const theme = state.prefs.theme;
      state = freshState();
      state.prefs.theme = theme;
      emit();
    },
    exportCsvBlob: function (itemList) {
      function csvCell(val) {
        let s = String(val == null ? '' : val).replace(/\r?\n/g, ' ');
        if (/^[=+\-@\t]/.test(s)) s = "'" + s;
        return '"' + s.replace(/"/g, '""') + '"';
      }
      const header = ['Индекс', 'Название', 'Раздел', 'Подгруппа', 'Формат', 'Год', 'Автор', 'Подразделение', 'Руководитель', 'Статус', 'Оценка', 'Файлы', 'Видео', 'Обновлено'];
      const rows = (itemList || state.items).map(function (it) {
        const g = getGroup(it.group);
        const sg = getSubgroup(it.group, it.subgroup);
        const filesCount = (it.attachments || []).length;
        return [
          it.code, it.title, g.name, sg.name, it.nomination, it.year,
          it.author, it.unit || '', it.mentor || '', getStage(it.stage).label,
          it.score == null ? '' : it.score, filesCount, it.videoUrl || '', it.updatedAt
        ].map(csvCell).join(';');
      });
      const content = '\uFEFF' + [header.map(csvCell).join(';')].concat(rows).join('\r\n');
      return new Blob([content], { type: 'text/csv;charset=utf-8;' });
    }
  };
})();

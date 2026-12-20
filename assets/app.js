/* =========================================================
   教综备考 · 应用逻辑
   纯原生 JS，无构建、无外部依赖，数据保存在浏览器本地
   ========================================================= */
(function () {
  'use strict';

  const STORE_KEY = 'xsjz-jiaozong-v1';
  const SYNC_CONFIG_KEY = 'xsjz-jiaozong-sync-v1';
  const SYNC_GIST_DESC = 'jiaozong-review-sync';
  const SYNC_FILE_NAME = 'jiaozong-sync.json';
  const SYNC_API = 'https://api.github.com';
  const SYNC_TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=jiaozong-review-sync';
  const OBJECTIVE_TYPES = new Set(['judge', 'single', 'multi']);
  const SUBJECTIVE_TYPES = new Set(['short', 'essay', 'case']);
  const TYPE_LABEL = { judge: '判断', single: '单选', multi: '多选', short: '简答', essay: '论述', case: '案例' };
  const MODULE_TONES = { '2': 'blue', '3': 'purple', '4': 'green', '5': 'teal', '6': 'gold', '7': 'red' };
  const MODULE_ICONS = { '2': 'book', '3': 'brain', '4': 'scale', '5': 'compass', '6': 'pen', '7': 'edit' };
  const DAILY_GOAL = 10;

  const RAW_KNOWLEDGE = window.STUDY_KNOWLEDGE || {};
  const RAW_PAPERS = Array.isArray(window.STUDY_PAPERS) ? window.STUDY_PAPERS : [];
  const RAW_BANK = Array.isArray(window.STUDY_BANK) ? window.STUDY_BANK : [];

  const EXAM = Object.assign({
    title: '杭州萧山技师学院《教育综合》笔试',
    examDate: '2027-01-09T09:00:00+08:00',
    examDateLabel: '2027年1月9日',
    duration: '以准考证为准',
    totalScore: 100,
    passScore: 60,
    scope: '教育学基础、心理学基础、教育法学、教育科研方法、教材教法',
    registration: '12月14日—12月21日',
    confirmation: '12月23日—12月25日',
    notice: '本工具为个人自编复习资料，非官方真题；考试信息以正式公告和准考证为准。'
  }, RAW_KNOWLEDGE.exam || {});

  const MODULES = Array.isArray(RAW_KNOWLEDGE.modules) ? RAW_KNOWLEDGE.modules : [];
  const MODULE_MAP = {};
  MODULES.forEach(function (m) {
    if (m && m.id != null) MODULE_MAP[String(m.id)] = m;
  });

  /* ---------------------------------------------------------
     基础工具
     --------------------------------------------------------- */

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function nl2br(value) {
    return esc(value).replace(/\n/g, '<br>');
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function dateKey(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function todayKey() {
    return dateKey(new Date());
  }

  function shiftDate(date, days) {
    const d = new Date(date.getTime());
    d.setDate(d.getDate() + days);
    return d;
  }

  function formatDate(ts) {
    const d = new Date(ts);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatDayLabel(date) {
    const d = new Date(date.getTime());
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function formatClock(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(sec);
    return pad2(m) + ':' + pad2(sec);
  }

  function formatScore(value) {
    const n = Number(value);
    if (!isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toString();
  }

  function shuffle(items) {
    const list = items.slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function hashString(text) {
    let h = 2166136261;
    const s = String(text);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function seededShuffle(items, seed) {
    const list = items.slice();
    let t = seed >>> 0;
    function rand() {
      t += 0x6D2B79F5;
      let r = t;
      r = Math.imul(r ^ (r >>> 15), r | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function uniqueBy(list, key) {
    const seen = new Set();
    const out = [];
    list.forEach(function (item) {
      const k = key(item);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(item);
      }
    });
    return out;
  }

  /* ---------------------------------------------------------
     图标
     --------------------------------------------------------- */

  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5Z"/><path d="M4 5.5v16"/><path d="M8 7h8M8 11h8"/>',
    brain: '<path d="M9.5 3.5A3 3 0 0 0 6.5 6.5v1A2.5 2.5 0 0 0 5 10v1.5a2.5 2.5 0 0 0 1.5 2.3 2.5 2.5 0 0 0 3 2.2V3.5Z"/><path d="M14.5 3.5A3 3 0 0 1 17.5 6.5v1A2.5 2.5 0 0 1 19 10v1.5a2.5 2.5 0 0 1-1.5 2.3 2.5 2.5 0 0 1-3 2.2V3.5Z"/><path d="M9.5 8h1M14 8h1M9.5 13h1M14 13h1"/>',
    scale: '<path d="M12 3v18M5 7h14M7 7l-3 7a3 3 0 0 0 6 0L7 7ZM17 7l-3 7a3 3 0 0 0 6 0l-3-7ZM8 21h8"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    practice: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/><path d="M14 20h6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    refresh: '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8.5A7 7 0 0 1 19.5 10M17.9 15.5A7 7 0 0 1 4.5 14"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6"/>',
    cloud: '<path d="M7 18a4 4 0 0 1-.6-7.9 6 6 0 0 1 11.5 1.4A3.5 3.5 0 0 1 17.5 18Z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    'eye-off': '<path d="m3 3 18 18"/><path d="M10.6 6.1A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a16.4 16.4 0 0 1-3.2 4.1M6.2 7.4A16.8 16.8 0 0 0 2.5 12S6 18 12 18a10.6 10.6 0 0 0 4.4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    star: '<path d="m12 3 2.7 5.5 6 .9-4.4 4.3 1 6-5.3-2.8L6.7 19.7l1-6L3.3 9.4l6-.9L12 3Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    'chevron-down': '<path d="m6 9 6 6 6-6"/>',
    'arrow-left': '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    'arrow-right': '<path d="M5 12h14M12 5l7 7-7 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.6 2.6L16 9"/>',
    'x-circle': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/>',
    flame: '<path d="M12 22c4.2 0 7-2.8 7-7 0-3.2-1.8-5.6-4.2-7.2.4 2.1-.6 3.7-2.1 4.2C11.8 8.2 10 5.2 7.2 4c.3 2.4-.8 4.4-1.6 6.1C4.7 12 5 14 5 15c0 4.2 2.8 7 7 7Z"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 21h16"/>',
    upload: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 21h16"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 14h10l1-14"/><path d="M10 11v6M14 11v6"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.2M3 12h.2M3 18h.2"/>',
    play: '<path d="m8 5 11 7-11 7V5Z"/>',
    lightbulb: '<path d="M9 18h6M10 22h4"/><path d="M8.5 15.5A6.5 6.5 0 1 1 15.5 15.5c-.8.8-1.3 1.6-1.5 2.5h-4c-.2-.9-.7-1.7-1.5-2.5Z"/>',
    'refresh-cw': '<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M6.1 8.5A7 7 0 0 1 19.5 10M17.9 15.5A7 7 0 0 1 4.5 14"/>',
    'sliders': '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    'shield': '<path d="m12 3 8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/>',
    'flag': '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    'clipboard': '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 10h8M8 14h6"/>',
    'bar-chart': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
  };

  function icon(name, cls) {
    return '<svg class="icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  /* ---------------------------------------------------------
     题库归一化
     --------------------------------------------------------- */

  function isObjectiveType(type) {
    return OBJECTIVE_TYPES.has(type);
  }

  function moduleIdForTag(tag) {
    const text = String(tag == null ? '' : tag);
    const m = text.match(/^([2-7])(?:\.|$)/);
    return m ? m[1] : '7';
  }

  function moduleNameForTag(tag) {
    const mod = MODULE_MAP[moduleIdForTag(tag)];
    return mod ? (mod.shortName || mod.name) : '综合';
  }

  function normalizeOptionList(raw, type) {
    const letterKeys = ['A', 'B', 'C', 'D', 'E', 'F'];
    if (!raw) {
      if (type === 'judge') {
        return [{ key: '√', text: '正确' }, { key: '×', text: '错误' }];
      }
      return [];
    }

    if (Array.isArray(raw)) {
      return raw.map(function (item, idx) {
        if (item && typeof item === 'object') {
          let key = item.key != null ? String(item.key) : (type === 'judge' ? (idx === 0 ? '√' : '×') : letterKeys[idx]);
          let text = item.text != null ? String(item.text) : '';
          if (type !== 'judge') {
            const m = text.match(/^\s*([A-Fa-f])\s*[．.、:：]\s*(.*)$/);
            if (m) {
              key = m[1].toUpperCase();
              text = m[2];
            }
          }
          return { key: key, text: text };
        }

        const s = String(item == null ? '' : item);
        if (type === 'judge') {
          const mj = s.match(/^\s*([√×])\s*[．.、:：]?\s*(.*)$/);
          if (mj) return { key: mj[1], text: mj[2] || mj[1] };
          if (/正确|对/.test(s)) return { key: '√', text: s.replace(/^[√×]\s*/, '') || '正确' };
          if (/错误|错/.test(s)) return { key: '×', text: s.replace(/^[√×]\s*/, '') || '错误' };
          return { key: idx === 0 ? '√' : '×', text: s };
        }
        const m = s.match(/^\s*([A-Fa-f])\s*[．.、:：]\s*(.*)$/);
        if (m) return { key: m[1].toUpperCase(), text: m[2] };
        return { key: letterKeys[idx] || String(idx + 1), text: s };
      });
    }

    if (typeof raw === 'object') {
      return Object.keys(raw).map(function (k) {
        return { key: String(k), text: String(raw[k]) };
      });
    }
    return [];
  }

  function normalizeAnswer(answer, type) {
    if (type === 'multi') {
      if (Array.isArray(answer)) {
        return answer.map(function (x) { return String(x).toUpperCase(); }).sort().join('');
      }
      return String(answer == null ? '' : answer).toUpperCase().replace(/[^A-F]/g, '').split('').sort().join('');
    }
    if (type === 'judge') {
      const raw = String(answer == null ? '' : answer).trim();
      const upper = raw.toUpperCase();
      if (['√', '正确', '对', 'A', 'T', 'TRUE', '是'].indexOf(raw) >= 0 || ['√', '正确', '对', 'A', 'T', 'TRUE', '是'].indexOf(upper) >= 0) return '√';
      if (['×', '错误', '错', 'B', 'F', 'FALSE', '否'].indexOf(raw) >= 0 || ['×', '错误', '错', 'B', 'F', 'FALSE', '否'].indexOf(upper) >= 0) return '×';
      return raw;
    }
    if (type === 'single') return String(answer == null ? '' : answer).trim().toUpperCase();
    if (Array.isArray(answer)) return answer.join('\n');
    return String(answer == null ? '' : answer).trim();
  }

  function normalizeQuestion(raw, paper, section, index) {
    const q = raw && typeof raw === 'object' ? raw : {};
    const type = q.type || section.type || 'single';
    const options = normalizeOptionList(q.options, type);
    const rawPrompts = Array.isArray(q.prompts) ? q.prompts : [];
    const prompts = rawPrompts.map(function (p) { return String(p); });
    const qid = q.id || (String(paper.id) + '-' + String(section.id) + '-' + (index + 1));

    return {
      id: String(qid),
      type: type,
      typeLabel: TYPE_LABEL[type] || type,
      stem: q.stem != null ? String(q.stem) : (type === 'case' ? '请阅读材料并回答问题。' : ''),
      options: options,
      answer: normalizeAnswer(q.answer, type),
      explanation: q.explanation != null ? String(q.explanation) : '',
      tag: q.tag != null ? String(q.tag) : '综合',
      material: q.material != null ? String(q.material) : '',
      prompts: prompts,
      covers: Array.isArray(q.covers) ? q.covers.slice() : [],
      source: q.source != null ? String(q.source) : '',
      sourceUrl: q.sourceUrl != null ? String(q.sourceUrl) : '',
      score: Number(q.score != null ? q.score : (section.perScore != null ? section.perScore : 1)) || 1,
      paperId: String(paper.id),
      paperTitle: paper.title,
      paperShortTitle: paper.shortTitle,
      paperKind: paper.kind,
      sectionName: section.name || '',
      sectionType: String(type)
    };
  }

  function safeSourceUrl(url) {
    const text = String(url || '').trim();
    return /^https?:\/\//i.test(text) ? text : '';
  }

  function renderSourceLink(question) {
    if (!question || !question.source) return '';
    const label = esc(String(question.source));
    const url = safeSourceUrl(question.sourceUrl);
    if (!url) return label;
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
  }

  function renderSourceBlock(question) {
    if (!question || !question.source) return '';
    return '<div class="question-source"><span class="badge gold">真题</span><span>来源：' + renderSourceLink(question) + '</span></div>';
  }

  const PAPERS = RAW_PAPERS.map(function (raw, pidx) {
    const paperRaw = raw && typeof raw === 'object' ? raw : {};
    const paper = {
      id: String(paperRaw.id || ('paper-' + (pidx + 1))),
      title: String(paperRaw.title || ('试卷 ' + (pidx + 1))),
      shortTitle: String(paperRaw.shortTitle || paperRaw.title || ('试卷 ' + (pidx + 1))),
      kind: String(paperRaw.kind || '专项练习'),
      subtitle: String(paperRaw.subtitle || ''),
      description: String(paperRaw.description || ''),
      minutes: Number(paperRaw.minutes) || 40,
      totalScore: Number(paperRaw.totalScore) || 100,
      sections: []
    };

    let rawSections = Array.isArray(paperRaw.sections) ? paperRaw.sections : [];
    if (!rawSections.length && Array.isArray(paperRaw.questions)) {
      rawSections = [{
        id: 'all',
        name: '',
        type: paperRaw.questions[0] && paperRaw.questions[0].type ? paperRaw.questions[0].type : 'single',
        perScore: 1,
        questions: paperRaw.questions
      }];
    }

    rawSections.forEach(function (secRaw, sidx) {
      const sec = secRaw && typeof secRaw === 'object' ? secRaw : {};
      const section = {
        id: String(sec.id || ('section-' + (sidx + 1))),
        name: String(sec.name || ''),
        type: String(sec.type || 'single'),
        perScore: Number(sec.perScore) || 1,
        questions: []
      };
      const rawQuestions = Array.isArray(sec.questions) ? sec.questions : [];
      rawQuestions.forEach(function (qraw, qidx) {
        section.questions.push(normalizeQuestion(qraw, paper, section, qidx));
      });
      paper.sections.push(section);
    });

    paper.questions = [];
    paper.sections.forEach(function (section) {
      paper.questions = paper.questions.concat(section.questions);
    });
    paper.objectiveQuestions = paper.questions.filter(function (q) { return isObjectiveType(q.type); });
    paper.subjectiveQuestions = paper.questions.filter(function (q) { return SUBJECTIVE_TYPES.has(q.type); });
    paper.questionCount = paper.questions.length;
    paper.objectiveCount = paper.objectiveQuestions.length;
    paper.subjectiveCount = paper.subjectiveQuestions.length;
    const computedTotal = paper.questions.reduce(function (sum, q) { return sum + q.score; }, 0);
    if (!Number(paperRaw.totalScore) && computedTotal > 0) paper.totalScore = computedTotal;

    return paper;
  });

  const PAPER_MAP = {};
  PAPERS.forEach(function (p) { PAPER_MAP[p.id] = p; });

  const BANK_PAPER = {
    id: 'bank',
    title: '五模块章节题库',
    shortTitle: '章节',
    kind: '章节题库'
  };
  const BANK_SECTION = {
    id: 'bank',
    name: '五模块章节',
    type: 'single',
    perScore: 1
  };
  const BANK_QUESTIONS = RAW_BANK.map(function (raw, index) {
    return normalizeQuestion(raw, BANK_PAPER, BANK_SECTION, index);
  }).filter(function (q) {
    return isObjectiveType(q.type);
  });

  const ALL_QUESTIONS = PAPERS.reduce(function (list, p) { return list.concat(p.questions); }, []).concat(BANK_QUESTIONS);
  const ALL_OBJECTIVE = ALL_QUESTIONS.filter(function (q) { return isObjectiveType(q.type); });
  const SUBJECTIVE_QUESTIONS = PAPERS.reduce(function (list, p) { return list.concat(p.subjectiveQuestions || []); }, []);
  const QUESTION_MAP = {};
  ALL_QUESTIONS.forEach(function (q) { QUESTION_MAP[q.id] = q; });

  /* ---------------------------------------------------------
     本地存储
     --------------------------------------------------------- */

  function createDefaultStore() {
    return {
      version: 1,
      firstOpen: todayKey(),
      days: {},
      questionStats: {},
      wrong: {},
      favorites: {},
      chapters: {},
      history: [],
      settings: { theme: 'light', cloze: false }
    };
  }

  function normalizeStore(raw) {
    const base = createDefaultStore();
    if (!raw || typeof raw !== 'object') return base;

    return {
      version: 1,
      firstOpen: typeof raw.firstOpen === 'string' ? raw.firstOpen : base.firstOpen,
      days: raw.days && typeof raw.days === 'object' ? raw.days : {},
      questionStats: raw.questionStats && typeof raw.questionStats === 'object' ? raw.questionStats : {},
      wrong: raw.wrong && typeof raw.wrong === 'object' ? raw.wrong : {},
      favorites: raw.favorites && typeof raw.favorites === 'object' ? raw.favorites : {},
      chapters: raw.chapters && typeof raw.chapters === 'object' ? raw.chapters : {},
      history: Array.isArray(raw.history) ? raw.history.slice(0, 40) : [],
      settings: {
        theme: raw.settings && raw.settings.theme === 'dark' ? 'dark' : 'light',
        cloze: !!(raw.settings && raw.settings.cloze)
      }
    };
  }

  function loadStore() {
    try {
      const text = window.localStorage.getItem(STORE_KEY);
      return normalizeStore(text ? JSON.parse(text) : null);
    } catch (err) {
      return createDefaultStore();
    }
  }

  let store = loadStore();

  function createDefaultSyncConfig() {
    return {
      enabled: false,
      token: '',
      login: '',
      gistId: '',
      lastSyncAt: 0,
      lastError: ''
    };
  }

  function normalizeSyncConfig(raw) {
    const base = createDefaultSyncConfig();
    if (!raw || typeof raw !== 'object') return base;
    const token = typeof raw.token === 'string' ? raw.token : '';
    return {
      enabled: !!raw.enabled && !!token,
      token: token,
      login: typeof raw.login === 'string' ? raw.login : '',
      gistId: typeof raw.gistId === 'string' ? raw.gistId : '',
      lastSyncAt: Number(raw.lastSyncAt) || 0,
      lastError: typeof raw.lastError === 'string' ? raw.lastError : ''
    };
  }

  function loadSyncConfig() {
    try {
      const text = window.localStorage.getItem(SYNC_CONFIG_KEY);
      return normalizeSyncConfig(text ? JSON.parse(text) : null);
    } catch (err) {
      return createDefaultSyncConfig();
    }
  }

  let syncConfig = loadSyncConfig();
  let applyingRemote = false;
  let syncTimer = null;
  let syncBusy = false;
  let syncQueued = false;
  let syncConnecting = false;

  function saveSyncConfig() {
    try {
      window.localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(syncConfig));
    } catch (err) {
      /* localStorage 不可用时仅影响本机记住同步配置 */
    }
  }

  function saveStore() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (err) {
      /* localStorage 可能被禁用或已满；复习工具仍然可用，只是不保存进度 */
    }
    if (!applyingRemote) scheduleSync();
  }

  /* ---------------------------------------------------------
     GitHub Gist 云同步
     --------------------------------------------------------- */

  function syncableStoreData(source) {
    const s = normalizeStore(source);
    return {
      firstOpen: s.firstOpen,
      days: s.days,
      questionStats: s.questionStats,
      wrong: s.wrong,
      favorites: s.favorites,
      chapters: s.chapters,
      history: s.history
    };
  }

  function makeSyncPayload(source) {
    return {
      app: 'jiaozong-review',
      version: 1,
      updatedAt: Date.now(),
      data: syncableStoreData(source)
    };
  }

  function extractSyncData(payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.data && typeof payload.data === 'object') return payload.data;
    if (payload.days || payload.questionStats || payload.history) return payload;
    return null;
  }

  function mergeSyncStores(localStore, remotePayload) {
    const local = normalizeStore(localStore);
    const remote = normalizeStore(extractSyncData(remotePayload));
    const merged = {
      version: 1,
      firstOpen: local.firstOpen,
      days: {},
      questionStats: {},
      wrong: {},
      favorites: {},
      chapters: {},
      history: [],
      settings: { theme: local.settings.theme, cloze: local.settings.cloze }
    };

    const firstOpenDates = [local.firstOpen, remote.firstOpen]
      .filter(function (v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v); })
      .sort();
    if (firstOpenDates.length) merged.firstOpen = firstOpenDates[0];

    Object.keys(local.days).concat(Object.keys(remote.days)).forEach(function (key) {
      if (merged.days[key]) return;
      const a = local.days[key] || {};
      const b = remote.days[key] || {};
      merged.days[key] = {
        answered: Math.max(Number(a.answered) || 0, Number(b.answered) || 0),
        correct: Math.max(Number(a.correct) || 0, Number(b.correct) || 0)
      };
    });

    Object.keys(local.questionStats).concat(Object.keys(remote.questionStats)).forEach(function (id) {
      if (merged.questionStats[id]) return;
      const a = local.questionStats[id] || {};
      const b = remote.questionStats[id] || {};
      merged.questionStats[id] = {
        attempts: Math.max(Number(a.attempts) || 0, Number(b.attempts) || 0),
        correct: Math.max(Number(a.correct) || 0, Number(b.correct) || 0),
        lastAt: Math.max(Number(a.lastAt) || 0, Number(b.lastAt) || 0)
      };
    });

    Object.keys(local.wrong).concat(Object.keys(remote.wrong)).forEach(function (id) {
      if (merged.wrong[id]) return;
      const a = local.wrong[id] || {};
      const b = remote.wrong[id] || {};
      const aAt = Number(a.lastAt) || 0;
      const bAt = Number(b.lastAt) || 0;
      const later = bAt > aAt ? b : a;
      const fallback = a.lastAnswer != null ? a.lastAnswer : b.lastAnswer;
      const chosenAnswer = later.lastAnswer != null ? later.lastAnswer : fallback;
      const question = QUESTION_MAP[id];
      if (question && chosenAnswer != null && isCorrectAnswer(question, chosenAnswer)) {
        return;
      }
      merged.wrong[id] = {
        count: Math.max(Number(a.count) || 0, Number(b.count) || 0),
        lastAt: Math.max(aAt, bAt),
        lastAnswer: cloneAnswerValue(chosenAnswer)
      };
    });

    Object.keys(local.favorites).concat(Object.keys(remote.favorites)).forEach(function (id) {
      if (merged.favorites[id]) return;
      const a = local.favorites[id] || {};
      const b = remote.favorites[id] || {};
      const aAt = Number(a.addedAt) || 0;
      const bAt = Number(b.addedAt) || 0;
      merged.favorites[id] = {
        addedAt: Math.min(aAt || bAt || Date.now(), bAt || aAt || Date.now())
      };
    });

    Object.keys(local.chapters).concat(Object.keys(remote.chapters)).forEach(function (id) {
      if (local.chapters[id] || remote.chapters[id]) merged.chapters[id] = true;
    });

    const historyMap = {};
    function addHistoryList(list) {
      (list || []).forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        const key = String(item.attemptId || (String(item.date || '') + '|' + String(item.title || '') + '|' + String(item.total || '')));
        const prev = historyMap[key];
        const prevAt = prev ? Number(prev.updatedAt || prev.date || 0) : -1;
        const curAt = Number(item.updatedAt || item.date || 0);
        if (!prev || curAt > prevAt || (curAt === prevAt && Number(item.totalScore || 0) >= Number(prev.totalScore || 0))) {
          historyMap[key] = item;
        }
      });
    }
    addHistoryList(local.history);
    addHistoryList(remote.history);
    merged.history = Object.keys(historyMap).map(function (key) { return historyMap[key]; })
      .sort(function (a, b) { return Number(b.date || 0) - Number(a.date || 0); })
      .slice(0, 30);

    return merged;
  }

  async function githubApi(path, options, tokenOverride) {
    const opts = options || {};
    const token = tokenOverride || syncConfig.token;
    const useBearer = /^github_pat_/i.test(token);
    const headers = Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': (useBearer ? 'Bearer ' : 'token ') + token
    }, opts.headers || {});
    let body = opts.body;
    if (body && typeof body !== 'string') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(function () { controller.abort(); }, 20000);
    let response;
    try {
      response = await window.fetch(SYNC_API + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: body,
        signal: controller.signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const timeoutError = new Error('请求超时');
        timeoutError.status = 0;
        throw timeoutError;
      }
      throw err;
    } finally {
      window.clearTimeout(timeout);
    }
    const text = await response.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (err) { data = null; }
    }
    if (!response.ok) {
      const error = new Error((data && data.message) || ('GitHub API ' + response.status));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function syncErrorMessage(err) {
    if (!err) return '未知错误';
    if (err.status === 401) return 'GitHub 令牌无效或已过期，请重新连接';
    if (err.status === 403) return 'GitHub 拒绝访问：请确认令牌有 gist 权限，或稍后重试';
    if (err.status === 404) return '同步 Gist 不存在或无权访问';
    if (!err.status) return '网络不可用，稍后会自动重试';
    return err.message || '同步失败';
  }

  async function findSyncGist(token) {
    for (let page = 1; page <= 5; page++) {
      const list = await githubApi('/gists?per_page=100&page=' + page, {}, token);
      if (!Array.isArray(list) || !list.length) break;
      const matches = list.filter(function (g) {
        return g && g.description === SYNC_GIST_DESC && g.files && g.files[SYNC_FILE_NAME];
      }).sort(function (a, b) {
        return new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
      });
      if (matches.length) return matches[0];
      if (list.length < 100) break;
    }
    return null;
  }

  async function readSyncGist(token, gistId) {
    const gist = await githubApi('/gists/' + encodeURIComponent(gistId), {}, token);
    const file = gist && gist.files && gist.files[SYNC_FILE_NAME];
    if (!file) return null;
    let content = file.content || '';
    if (file.truncated && file.raw_url) {
      const rawScheme = /^github_pat_/i.test(token) ? 'Bearer' : 'token';
      const rawResponse = await window.fetch(file.raw_url, {
        headers: { 'Authorization': rawScheme + ' ' + token }
      });
      if (!rawResponse.ok) {
        const error = new Error('读取同步文件失败');
        error.status = rawResponse.status;
        throw error;
      }
      content = await rawResponse.text();
    }
    if (!content) return null;
    try { return JSON.parse(content); } catch (err) { return null; }
  }

  async function createSyncGist(token, payload) {
    const files = {};
    files[SYNC_FILE_NAME] = { content: JSON.stringify(payload) };
    return githubApi('/gists', {
      method: 'POST',
      body: {
        description: SYNC_GIST_DESC,
        public: false,
        files: files
      }
    }, token);
  }

  async function updateSyncGist(token, gistId, payload) {
    const files = {};
    files[SYNC_FILE_NAME] = { content: JSON.stringify(payload) };
    return githubApi('/gists/' + encodeURIComponent(gistId), {
      method: 'PATCH',
      body: { files: files }
    }, token);
  }

  function scheduleSync(delay) {
    if (!syncConfig.enabled || !syncConfig.token || applyingRemote) return;
    if (syncTimer) return;
    const wait = delay || 2500;
    syncTimer = window.setTimeout(function () {
      syncTimer = null;
      if (!syncConfig.enabled || !syncConfig.token) return;
      if (navigator.onLine === false) return;
      syncNow({ auto: true });
    }, wait);
  }

  async function syncNow(options) {
    const opts = options || {};
    if (!syncConfig.enabled || !syncConfig.token) {
      if (opts.manual) toast('还没有连接云同步', 'info');
      return;
    }
    if (syncBusy || syncConnecting) {
      syncQueued = true;
      if (opts.manual) toast('正在同步，请稍候', 'info');
      return;
    }
    if (navigator.onLine === false) {
      if (opts.manual) toast('当前没有网络，稍后再试', 'info');
      return;
    }
    if (syncTimer) {
      window.clearTimeout(syncTimer);
      syncTimer = null;
    }
    syncBusy = true;
    let changed = false;
    try {
      const token = syncConfig.token;
      let gistId = syncConfig.gistId;
      let remotePayload = null;
      if (gistId) {
        try {
          remotePayload = await readSyncGist(token, gistId);
        } catch (err) {
          if (err && err.status === 404) {
            gistId = '';
            syncConfig.gistId = '';
            remotePayload = null;
          } else {
            throw err;
          }
        }
      }
      if (!gistId) {
        const found = await findSyncGist(token);
        if (found) {
          gistId = found.id;
          remotePayload = await readSyncGist(token, gistId);
        }
      }
      if (gistId) {
        const merged = mergeSyncStores(store, remotePayload);
        const before = JSON.stringify(syncableStoreData(store));
        const after = JSON.stringify(syncableStoreData(merged));
        changed = before !== after;
        if (changed) {
          applyingRemote = true;
          store = merged;
          saveStore();
          applyingRemote = false;
        }
        await updateSyncGist(token, gistId, makeSyncPayload(store));
      } else {
        const created = await createSyncGist(token, makeSyncPayload(store));
        gistId = created.id;
      }

      syncConfig.gistId = gistId;
      syncConfig.lastSyncAt = Date.now();
      syncConfig.lastError = '';
      saveSyncConfig();
      if (opts.manual) toast('同步完成', 'success');

      if (!state.quiz && !document.querySelector('.modal')) {
        if (state.view === 'me') {
          rerenderKeepScroll();
        } else if (changed && !document.querySelector('input:focus, textarea:focus')) {
          rerenderKeepScroll();
        }
      }
    } catch (err) {
      syncConfig.lastError = syncErrorMessage(err);
      if (err && err.status === 401) syncConfig.enabled = false;
      saveSyncConfig();
      if (opts.manual) toast(syncConfig.lastError, 'error');
      if (state.view === 'me' && !state.quiz && !document.querySelector('.modal')) {
        rerenderKeepScroll();
      }
      if (!opts.manual && (!err || !err.status || err.status >= 500)) {
        scheduleSync(10000);
      }
    } finally {
      syncBusy = false;
      if (syncQueued) {
        syncQueued = false;
        scheduleSync(1200);
      }
    }
  }

  function setSyncSetupStatus(message, isError) {
    const el = document.getElementById('sync-setup-status');
    if (!el) return;
    el.textContent = message || '';
    el.classList.toggle('is-error', !!isError);
  }

  function renderSyncCard() {
    const connected = !!(syncConfig.enabled && syncConfig.token);
    const error = syncConfig.lastError || '';
    if (connected) {
      return '' +
        '<div class="sync-card" id="sync-card">' +
          '<div class="sync-head">' +
            '<span class="sync-icon">' + icon('cloud') + '</span>' +
            '<div class="sync-title-wrap">' +
              '<strong>GitHub 云同步</strong>' +
              '<span class="sync-account">@' + esc(syncConfig.login || 'github') + (syncConfig.gistId ? ' · secret gist' : '') + '</span>' +
            '</div>' +
            '<span class="badge ' + (error ? 'red' : 'green') + '">' + (error ? '同步异常' : '已连接') + '</span>' +
          '</div>' +
          '<p class="sync-desc">' + (error ? '上次同步失败：' + esc(error) : '刷题进度、错题、收藏和掌握标记会自动合并到电脑和手机。') + '</p>' +
          '<div class="sync-meta">上次同步：' + (syncConfig.lastSyncAt ? formatDate(syncConfig.lastSyncAt) : '尚未同步') + '</div>' +
          '<div class="sync-actions">' +
            '<button type="button" class="btn btn-soft btn-sm" data-action="sync-now">' + icon('refresh', 'icon-sm') + '立即同步</button>' +
            (error ? '<button type="button" class="btn btn-outline btn-sm" data-action="sync-setup">重新连接</button>' : '') +
            '<button type="button" class="btn btn-danger-soft btn-sm" data-action="sync-disconnect">断开同步</button>' +
          '</div>' +
        '</div>';
    }

    return '' +
      '<div class="sync-card" id="sync-card">' +
        '<div class="sync-head">' +
          '<span class="sync-icon">' + icon('cloud') + '</span>' +
          '<div class="sync-title-wrap">' +
            '<strong>GitHub 云同步</strong>' +
            '<span class="sync-account">自动合并电脑与手机进度</span>' +
          '</div>' +
          '<span class="badge gray">未连接</span>' +
        '</div>' +
        '<p class="sync-desc">' + (error ? '上次连接失败：' + esc(error) : '在电脑和手机之间自动同步学习进度，不需要再手动导出、导入数据。') + '</p>' +
        '<div class="sync-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="sync-setup">' + icon('cloud', 'icon-sm') + '连接 GitHub 同步</button>' +
        '</div>' +
        '<div class="sync-note">需要一次性生成并粘贴 GitHub 令牌（只授予 gist 权限）；电脑和手机用同一个 GitHub 账号各连接一次，之后自动同步。</div>' +
      '</div>';
  }

  function openSyncSetup() {
    const link = '<a class="sync-link" href="' + SYNC_TOKEN_URL + '" target="_blank" rel="noopener noreferrer">打开 GitHub 令牌生成页</a>';
    openModal({
      title: '连接 GitHub 云同步',
      desc: '连接后，电脑和手机的刷题进度、错题、收藏和掌握标记会自动合并。',
      body:
        '<ol class="sync-steps">' +
          '<li>' + link + '，登录后选择 <strong>Classic token</strong>。</li>' +
          '<li>只需要勾选 <code>gist</code> 权限，然后点击生成并复制令牌。</li>' +
          '<li>把令牌粘贴到下面。电脑和手机使用同一个 GitHub 账号各操作一次（可以各自生成令牌），之后就会自动同步。</li>' +
        '</ol>' +
        '<label class="sync-field" for="sync-token-input">GitHub 令牌</label>' +
        '<input id="sync-token-input" class="sync-token-input" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="粘贴以 ghp_ 开头的令牌">' +
        '<div id="sync-setup-status" class="sync-setup-status" aria-live="polite"></div>' +
        '<div class="sync-note">令牌只保存在当前设备的浏览器里，不会写进同步文件。建议用专用令牌、设置过期时间，并在公共电脑上用完即撤销。</div>',
      foot:
        '<button type="button" class="btn btn-outline" data-modal-close>取消</button>' +
        '<button type="button" class="btn btn-primary" data-action="sync-connect">连接并同步</button>'
    });
    window.setTimeout(function () {
      const input = document.getElementById('sync-token-input');
      if (input) input.focus();
    }, 60);
  }

  async function connectGitHubSync(rawToken) {
    const token = String(rawToken || '').trim();
    if (!token) {
      setSyncSetupStatus('请先粘贴 GitHub 令牌', true);
      return;
    }
    if (syncConnecting || syncBusy) {
      setSyncSetupStatus('正在同步，请稍后再试', true);
      return;
    }
    if (syncTimer) {
      window.clearTimeout(syncTimer);
      syncTimer = null;
    }
    syncQueued = false;
    syncConnecting = true;
    syncBusy = true;
    const button = document.querySelector('[data-action="sync-connect"]');
    if (button) {
      button.disabled = true;
      button.textContent = '正在连接…';
    }
    try {
      setSyncSetupStatus('正在验证 GitHub 令牌…');
      const user = await githubApi('/user', {}, token);
      if (!user || !user.login) throw new Error('令牌验证失败');

      setSyncSetupStatus('正在查找云端同步记录…');
      const found = await findSyncGist(token);
      let gistId = found ? found.id : '';
      let remotePayload = null;
      if (gistId) {
        setSyncSetupStatus('正在合并云端进度…');
        remotePayload = await readSyncGist(token, gistId);
      }

      if (gistId) {
        const merged = mergeSyncStores(store, remotePayload);
        const before = JSON.stringify(syncableStoreData(store));
        const after = JSON.stringify(syncableStoreData(merged));
        if (before !== after) {
          applyingRemote = true;
          store = merged;
          saveStore();
          applyingRemote = false;
        }
        await updateSyncGist(token, gistId, makeSyncPayload(store));
      } else {
        setSyncSetupStatus('正在创建云端同步记录…');
        const created = await createSyncGist(token, makeSyncPayload(store));
        gistId = created.id;
      }

      syncConfig = {
        enabled: true,
        token: token,
        login: user.login,
        gistId: gistId,
        lastSyncAt: Date.now(),
        lastError: ''
      };
      saveSyncConfig();
      syncConnecting = false;
      syncBusy = false;
      closeModal(true);
      render();
      toast('云同步已开启', 'success');
    } catch (err) {
      syncConnecting = false;
      syncBusy = false;
      if (button) {
        button.disabled = false;
        button.textContent = '连接并同步';
      }
      setSyncSetupStatus(syncErrorMessage(err), true);
    }
  }

  function disconnectSync() {
    if (!syncConfig.token && !syncConfig.enabled && !syncConfig.gistId) return;
    confirmDialog({
      title: '断开云同步？',
      message: '只会断开当前设备的云同步，不会删除本机和 GitHub Gist 上的数据；以后用该 GitHub 账号的令牌可以重新连接。',
      confirmText: '断开同步',
      cancelText: '取消'
    }).then(function (ok) {
      if (!ok) return;
      syncConfig = createDefaultSyncConfig();
      saveSyncConfig();
      if (syncTimer) {
        window.clearTimeout(syncTimer);
        syncTimer = null;
      }
      syncQueued = false;
      rerenderKeepScroll();
      toast('已断开云同步', 'info');
    });
  }

  function initSync() {
    if (syncConfig.enabled && syncConfig.token) {
      window.setTimeout(function () { syncNow({ auto: true }); }, 400);
    }
    window.addEventListener('online', function () {
      if (syncConfig.enabled && syncConfig.token) scheduleSync(300);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (syncConfig.enabled && syncConfig.token && syncTimer) {
          window.clearTimeout(syncTimer);
          syncTimer = null;
          syncNow({ auto: true });
        }
        return;
      }
      if (syncConfig.enabled && syncConfig.token && syncConfig.lastSyncAt) {
        if (Date.now() - syncConfig.lastSyncAt > 20000) scheduleSync(300);
      }
    });
    window.addEventListener('focus', function () {
      if (syncConfig.enabled && syncConfig.token && syncConfig.lastSyncAt) {
        if (Date.now() - syncConfig.lastSyncAt > 20000) scheduleSync(300);
      }
    });
  }

  /* ---------------------------------------------------------
     页面状态
     --------------------------------------------------------- */

  const state = {
    view: 'home',
    knowledgeModule: 'all',
    knowledgeQuery: '',
    openChapters: new Set(),
    cloze: !!store.settings.cloze,
    wrongTab: 'wrong',
    subjectiveMode: 'list',
    subjectiveFilter: 'all',
    subjectiveIndex: 0,
    subjectiveRevealed: false,
    quiz: null,
    checking: null
  };

  /* ---------------------------------------------------------
     统计
     --------------------------------------------------------- */

  function getValidQuestionStats() {
    const out = {};
    Object.keys(store.questionStats || {}).forEach(function (id) {
      if (QUESTION_MAP[id]) out[id] = store.questionStats[id];
    });
    return out;
  }

  function getStreak() {
    const days = store.days || {};
    let cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!days[dateKey(cursor)] || !(days[dateKey(cursor)].answered > 0)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    let count = 0;
    while (days[dateKey(cursor)] && days[dateKey(cursor)].answered > 0) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }

  function getStudyDayCount() {
    const start = new Date(store.firstOpen);
    if (isNaN(start.getTime())) return 1;
    start.setHours(0, 0, 0, 0);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.max(1, Math.floor((now - start) / 86400000) + 1);
  }

  function getDayRecord(key) {
    return (store.days && store.days[key]) || { answered: 0, correct: 0 };
  }

  function getChapterMap() {
    const map = {};
    MODULES.forEach(function (mod) {
      (mod.chapters || []).forEach(function (ch) {
        map[ch.id] = { module: mod, chapter: ch };
      });
    });
    return map;
  }

  const CHAPTER_MAP = getChapterMap();

  function getTotalChapters() {
    return Object.keys(CHAPTER_MAP).length;
  }

  function getMasteredChapters() {
    return Object.keys(CHAPTER_MAP).filter(function (id) { return !!store.chapters[id]; }).length;
  }

  function getModuleMastered(moduleId) {
    const mod = MODULE_MAP[String(moduleId)];
    if (!mod) return { mastered: 0, total: 0, percent: 0 };
    const chapters = mod.chapters || [];
    const mastered = chapters.filter(function (ch) { return !!store.chapters[ch.id]; }).length;
    return {
      mastered: mastered,
      total: chapters.length,
      percent: chapters.length ? Math.round((mastered / chapters.length) * 100) : 0
    };
  }

  function getModuleObjectiveQuestions(moduleId) {
    return ALL_OBJECTIVE.filter(function (q) { return moduleIdForTag(q.tag) === String(moduleId); });
  }

  function getBankCoverage() {
    const coverage = {};
    BANK_QUESTIONS.forEach(function (q) {
      const tag = String(q.tag);
      if (!coverage[tag]) coverage[tag] = new Set();
      (q.covers || []).forEach(function (idx) {
        if (Number.isInteger(idx)) coverage[tag].add(idx);
      });
    });
    let covered = 0;
    let total = 0;
    let chaptersCovered = 0;
    let chaptersTotal = 0;
    Object.keys(CHAPTER_MAP).forEach(function (id) {
      const entry = CHAPTER_MAP[id];
      if (String(entry.module.id) === '7') return;
      const chapter = entry.chapter;
      const set = coverage[id] || new Set();
      let any = false;
      chaptersTotal += 1;
      (chapter.points || []).forEach(function (_, idx) {
        total += 1;
        if (set.has(idx)) {
          covered += 1;
          any = true;
        }
      });
      if (any) chaptersCovered += 1;
    });
    return {
      covered: covered,
      total: total,
      chaptersCovered: chaptersCovered,
      chaptersTotal: chaptersTotal
    };
  }

  function getModuleQuestionStats(moduleId) {
    const valid = getValidQuestionStats();
    const questions = getModuleObjectiveQuestions(moduleId);
    let attempts = 0;
    let correct = 0;
    let answeredUnique = 0;
    questions.forEach(function (q) {
      const s = valid[q.id];
      if (s && s.attempts > 0) {
        attempts += Number(s.attempts) || 0;
        correct += Number(s.correct) || 0;
        answeredUnique += 1;
      }
    });
    return {
      questions: questions.length,
      answeredUnique: answeredUnique,
      attempts: attempts,
      correct: correct,
      accuracy: attempts ? Math.round((correct / attempts) * 100) : null
    };
  }

  function getOverallStats() {
    const valid = getValidQuestionStats();
    let attempts = 0;
    let correct = 0;
    let answeredUnique = 0;
    Object.keys(valid).forEach(function (id) {
      const s = valid[id];
      attempts += Number(s.attempts) || 0;
      correct += Number(s.correct) || 0;
      if (s.attempts > 0) answeredUnique += 1;
    });
    const today = getDayRecord(todayKey());
    return {
      totalQuestions: ALL_QUESTIONS.length,
      totalObjective: ALL_OBJECTIVE.length,
      attempts: attempts,
      correct: correct,
      answeredUnique: answeredUnique,
      accuracy: attempts ? Math.round((correct / attempts) * 100) : null,
      todayAnswered: Number(today.answered) || 0,
      todayCorrect: Number(today.correct) || 0,
      streak: getStreak(),
      masteredChapters: getMasteredChapters(),
      totalChapters: getTotalChapters(),
      studyDays: getStudyDayCount()
    };
  }

  function getPaperHistory(paperId) {
    return (store.history || []).filter(function (h) { return h && h.paperId === paperId; });
  }

  function getPaperBest(paperId) {
    const list = getPaperHistory(paperId).filter(function (h) {
      return h.mode === 'exam' && typeof h.totalScore === 'number';
    });
    if (!list.length) return null;
    return list.reduce(function (best, h) {
      return !best || h.totalScore > best.totalScore ? h : best;
    }, null);
  }

  function getWrongQuestions() {
    const valid = getValidQuestionStats();
    void valid;
    return Object.keys(store.wrong || {})
      .map(function (id) {
        const q = QUESTION_MAP[id];
        if (!q) return null;
        return { question: q, meta: store.wrong[id] };
      })
      .filter(Boolean)
      .sort(function (a, b) { return (Number(b.meta.lastAt) || 0) - (Number(a.meta.lastAt) || 0); });
  }

  function getFavoriteQuestions() {
    return Object.keys(store.favorites || {})
      .map(function (id) {
        const q = QUESTION_MAP[id];
        if (!q) return null;
        return { question: q, meta: store.favorites[id] };
      })
      .filter(Boolean)
      .sort(function (a, b) { return (Number(b.meta.addedAt) || 0) - (Number(a.meta.addedAt) || 0); });
  }

  /* ---------------------------------------------------------
     答题记录
     --------------------------------------------------------- */

  function isCorrectAnswer(question, value) {
    if (!isObjectiveType(question.type)) return false;
    if (question.type === 'multi') {
      const user = Array.isArray(value)
        ? value.map(function (x) { return String(x).toUpperCase(); }).sort().join('')
        : String(value == null ? '' : value).toUpperCase().replace(/[^A-F]/g, '').split('').sort().join('');
      return user !== '' && user === question.answer;
    }
    return String(value == null ? '' : value) === String(question.answer);
  }

  function pruneStaleWrongEntries() {
    let changed = false;
    Object.keys(store.wrong || {}).forEach(function (id) {
      const question = QUESTION_MAP[id];
      const entry = store.wrong[id];
      if (!question || !entry || entry.lastAnswer == null) return;
      if (isCorrectAnswer(question, entry.lastAnswer)) {
        delete store.wrong[id];
        changed = true;
      }
    });
    if (changed) saveStore();
    return changed;
  }

  function answerDisplay(question, value) {
    if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return '未作答';
    if (question.type === 'judge') {
      return value === '√' ? '正确（√）' : (value === '×' ? '错误（×）' : String(value));
    }
    if (question.type === 'multi') {
      return Array.isArray(value) ? value.slice().sort().join('') : String(value);
    }
    return String(value);
  }

  function correctAnswerDisplay(question) {
    if (question.type === 'judge') return question.answer === '√' ? '正确（√）' : (question.answer === '×' ? '错误（×）' : question.answer);
    if (question.type === 'multi') return String(question.answer || '').split('').join('');
    if (question.type === 'single') return String(question.answer || '');
    return '参考评分要点';
  }

  function recordObjective(question, correct, userValue, batch) {
    if (!isObjectiveType(question.type)) return;

    const qid = question.id;
    const prev = store.questionStats[qid] || { attempts: 0, correct: 0 };
    prev.attempts = (Number(prev.attempts) || 0) + 1;
    prev.correct = (Number(prev.correct) || 0) + (correct ? 1 : 0);
    prev.lastAt = Date.now();
    store.questionStats[qid] = prev;

    const key = todayKey();
    const day = store.days[key] || { answered: 0, correct: 0 };
    day.answered = (Number(day.answered) || 0) + 1;
    day.correct = (Number(day.correct) || 0) + (correct ? 1 : 0);
    store.days[key] = day;

    if (!correct) {
      const w = store.wrong[qid] || { count: 0 };
      w.count = (Number(w.count) || 0) + 1;
      w.lastAt = Date.now();
      w.lastAnswer = Array.isArray(userValue) ? userValue.slice() : (userValue == null ? '' : userValue);
      store.wrong[qid] = w;
    }

    if (!batch) saveStore();
  }

  function addHistory(record) {
    store.history = store.history || [];
    record.updatedAt = Date.now();
    store.history.unshift(record);
    if (store.history.length > 30) store.history.length = 30;
    saveStore();
  }

  function updateHistoryRecord(record) {
    if (!record || !record.attemptId) return;
    const item = (store.history || []).find(function (h) { return h.attemptId === record.attemptId; });
    if (!item) return;
    item.totalScore = record.totalScore;
    item.selfScore = record.selfScore;
    item.selfScores = record.selfScores;
    item.updatedAt = Date.now();
    saveStore();
  }

  /* ---------------------------------------------------------
     主题、提示、弹窗
     --------------------------------------------------------- */

  function applyTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = value;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', value === 'dark' ? '#0d141a' : '#17344f');
  }

  function syncThemeControls() {
    document.querySelectorAll('[data-theme-choice]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.themeChoice === store.settings.theme);
    });
  }

  function setTheme(theme) {
    store.settings.theme = theme === 'dark' ? 'dark' : 'light';
    saveStore();
    applyTheme(store.settings.theme);
    syncThemeControls();
  }

  let toastTimer = null;

  function toast(message, tone) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const old = root.querySelector('.toast');
    if (old) old.remove();
    if (toastTimer) window.clearTimeout(toastTimer);

    const node = document.createElement('div');
    node.className = 'toast';
    node.innerHTML = icon(tone === 'error' ? 'x-circle' : (tone === 'info' ? 'info' : 'check-circle'), 'icon-sm') +
      '<span>' + esc(message) + '</span>';
    root.appendChild(node);

    toastTimer = window.setTimeout(function () {
      node.classList.add('is-leaving');
      window.setTimeout(function () { node.remove(); }, 220);
    }, 2200);
  }

  let modalLastFocus = null;
  let confirmResolver = null;

  function closeModal(silent) {
    const root = document.getElementById('modal-root');
    if (!root || !root.firstChild) return;
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (modalLastFocus && typeof modalLastFocus.focus === 'function') {
      try { modalLastFocus.focus(); } catch (err) { /* ignore */ }
    }
    modalLastFocus = null;
    if (!silent && confirmResolver) {
      const resolve = confirmResolver;
      confirmResolver = null;
      resolve(false);
    }
  }

  function openModal(opts) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    confirmResolver = null;
    root.innerHTML = '';
    modalLastFocus = document.activeElement;

    root.innerHTML =
      '<div class="modal-backdrop" data-modal-backdrop>' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
          '<div class="modal-head">' +
            '<div>' +
              '<div class="modal-title" id="modal-title">' + esc(opts.title || '') + '</div>' +
              (opts.desc ? '<div class="modal-desc">' + esc(opts.desc) + '</div>' : '') +
            '</div>' +
            '<button type="button" class="icon-btn-plain" data-modal-close aria-label="关闭">' + icon('x') + '</button>' +
          '</div>' +
          '<div class="modal-body">' + (opts.body || '') + '</div>' +
          (opts.foot ? '<div class="modal-actions">' + opts.foot + '</div>' : '') +
        '</div>' +
      '</div>';

    document.body.classList.add('modal-open');
    window.requestAnimationFrame(function () {
      const focusable = root.querySelector('button:not([data-modal-close]), input, textarea, select, a[href]');
      if (focusable) {
        try { focusable.focus(); } catch (err) { /* ignore */ }
      }
    });

    if (typeof opts.onMount === 'function') opts.onMount(root);
  }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      confirmResolver = resolve;
      const cancelText = opts.cancelText || '取消';
      const confirmText = opts.confirmText || '确定';
      const danger = !!opts.danger;

      openModal({
        title: opts.title || '请确认',
        desc: opts.message || '',
        body: '',
        foot:
          '<button type="button" class="btn btn-outline" data-confirm="0">' + esc(cancelText) + '</button>' +
          '<button type="button" class="btn ' + (danger ? 'btn-danger-soft' : 'btn-primary') + '" data-confirm="1">' + esc(confirmText) + '</button>'
      });
      confirmResolver = resolve;
    });
  }

  function resolveConfirm(accepted) {
    const resolve = confirmResolver;
    confirmResolver = null;
    closeModal(true);
    if (resolve) resolve(accepted);
  }

  function dismissModal() {
    if (confirmResolver) {
      resolveConfirm(false);
    } else {
      closeModal(true);
    }
  }

  /* ---------------------------------------------------------
     导航
     --------------------------------------------------------- */

  function setActiveNav(view) {
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      const active = btn.dataset.nav === view;
      btn.classList.toggle('is-active', active);
      if (btn.classList.contains('desktop-nav-item')) btn.setAttribute('aria-current', active ? 'page' : 'false');
      if (btn.classList.contains('tab-item')) btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function navigate(view) {
    closeModal(true);
    state.quiz = null;
    if (view === 'knowledge') {
      state.knowledgeModule = 'all';
      state.knowledgeQuery = '';
    }
    state.view = view;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  /* ---------------------------------------------------------
     生成“题目集合”的工具
     --------------------------------------------------------- */

  function dailyQuestions() {
    const seed = hashString(todayKey() + '|daily|' + ALL_OBJECTIVE.length);
    return seededShuffle(ALL_OBJECTIVE, seed).slice(0, DAILY_GOAL);
  }

  function pickQuestions(questions, count) {
    return shuffle(questions).slice(0, count || questions.length);
  }

  function questionsForTag(tag) {
    return ALL_OBJECTIVE.filter(function (q) { return String(q.tag) === String(tag); });
  }

  function getRealExamQuestions() {
    return BANK_QUESTIONS.filter(function (q) { return !!q.source; });
  }

  function getQuestionSourceLabel(question) {
    if (!question) return '';
    return moduleNameForTag(question.tag);
  }

  /* ---------------------------------------------------------
     渲染入口（定义在下方）
     --------------------------------------------------------- */

  /* ---------------------------------------------------------
     主渲染与首页
     --------------------------------------------------------- */

  function render() {
    const main = document.getElementById('main');
    if (!main) return;

    const quizActive = !!state.quiz;
    document.body.classList.toggle('quiz-active', quizActive);
    setActiveNav(quizActive ? '' : (state.view === 'subjective' ? 'practice' : state.view));

    if (quizActive) {
      renderQuiz(main);
      return;
    }

    let html = '';
    if (state.view === 'knowledge') html = renderKnowledge();
    else if (state.view === 'practice') html = renderPracticeHub();
    else if (state.view === 'subjective') html = renderSubjective();
    else if (state.view === 'wrong') html = renderWrong();
    else if (state.view === 'me') html = renderMe();
    else html = renderHome();

    main.innerHTML = html;
    afterRender();
  }

  function afterRender() {
    syncThemeControls();
  }

  function getExamCountdown() {
    const target = new Date(EXAM.examDate);
    if (isNaN(target.getTime())) return { days: null, label: '' };
    const targetDay = new Date(target.getTime());
    targetDay.setHours(0, 0, 0, 0);
    const now = new Date();
    const nowDay = new Date(now.getTime());
    nowDay.setHours(0, 0, 0, 0);
    const days = Math.round((targetDay - nowDay) / 86400000);
    return { days: days, label: EXAM.examDateLabel || '' };
  }

  function renderHome() {
    const stats = getOverallStats();
    const countdown = getExamCountdown();
    const todayCount = stats.todayAnswered;
    const dailyPct = Math.min(100, Math.round((todayCount / DAILY_GOAL) * 100));
    const dailyText = todayCount >= DAILY_GOAL
      ? '今日目标已达成'
      : '再练 <b>' + Math.max(0, DAILY_GOAL - todayCount) + '</b> 题完成目标';
    const heroDays = countdown.days == null
      ? '<span class="hero-days">—</span>'
      : (countdown.days > 0
        ? '<span class="hero-days">' + countdown.days + '</span><span class="hero-unit">天</span>'
        : (countdown.days === 0 ? '<span class="hero-days">今天</span>' : '<span class="hero-days">已考</span>'));
    const heroKicker = countdown.days != null && countdown.days > 0
      ? '距离笔试'
      : (countdown.days === 0 ? '笔试日' : '笔试已结束');

    const wrongCount = Object.keys(store.wrong || {}).filter(function (id) { return !!QUESTION_MAP[id]; }).length;
    const moduleCards = MODULES.filter(function (mod) { return String(mod.id) !== '7'; })
      .map(renderModuleCard).join('');

    return '' +
      '<div class="view home-view">' +
        '<section class="hero">' +
          '<div class="hero-content">' +
            '<div class="hero-kicker">' + esc(heroKicker) + '</div>' +
            '<div class="hero-count">' + heroDays + '</div>' +
            '<div class="hero-date">' + esc(EXAM.examDateLabel || '') + ' · 具体时间地点见准考证</div>' +
            '<p class="hero-desc">教育学基础、心理学基础、教育法学、教育科研方法、教材教法五个模块。<br>满分 ' + esc(EXAM.totalScore) + ' 分，合格 ' + esc(EXAM.passScore) + ' 分，建议目标 76 分（客观 48 + 主观 28）。</p>' +
            '<div class="hero-tags">' +
              '<span class="hero-tag">报名 <strong>' + esc(EXAM.registration || '以公告为准') + '</strong></span>' +
              '<span class="hero-tag">考试确认 <strong>' + esc(EXAM.confirmation || '以公告为准') + '</strong></span>' +
            '</div>' +
            '<div class="hero-actions">' +
              '<button type="button" class="btn btn-accent" data-action="daily-practice">' + icon('play', 'icon-sm') + '今日一练</button>' +
              '<button type="button" class="btn btn-ghost-light" data-action="random-review">' + icon('eye-off', 'icon-sm') + '随机背诵</button>' +
            '</div>' +
          '</div>' +
          '<div class="hero-daily">' +
            '<div class="daily-ring" style="--p:' + dailyPct + '"><strong>' + Math.min(todayCount, DAILY_GOAL) + '/' + DAILY_GOAL + '</strong></div>' +
            '<div class="hero-daily-copy">' +
              '<div class="hero-daily-label">今日目标</div>' +
              '<p class="hero-daily-text">' + dailyText + '<br>连续刷题 <b>' + stats.streak + '</b> 天</p>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<div class="stat-grid">' +
          '<div class="stat-card">' +
            '<div class="stat-label">已刷客观题</div>' +
            '<div class="stat-value">' + stats.answeredUnique + '<small>/ ' + stats.totalObjective + '</small></div>' +
            '<div class="stat-hint">累计作答 ' + stats.attempts + ' 次</div>' +
          '</div>' +
          '<div class="stat-card">' +
            '<div class="stat-label">累计正确率</div>' +
            '<div class="stat-value">' + (stats.accuracy == null ? '—' : stats.accuracy + '<small>%</small>') + '</div>' +
            '<div class="stat-hint">' + (stats.attempts ? '答对 ' + stats.correct + ' 题' : '还没有作答记录') + '</div>' +
          '</div>' +
          '<div class="stat-card">' +
            '<div class="stat-label">已掌握知识点</div>' +
            '<div class="stat-value">' + stats.masteredChapters + '<small>/ ' + stats.totalChapters + '</small></div>' +
            '<div class="stat-hint">在知识清单里标记掌握</div>' +
          '</div>' +
        '</div>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">快速开始</h2><p class="section-sub">先做题找感觉，再用知识清单补漏洞</p></div>' +
          '</div>' +
          '<div class="quick-grid">' +
            '<button type="button" class="quick-card tone-blue" data-action="random-practice">' +
              '<span class="quick-icon">' + icon('play') + '</span>' +
              '<span class="quick-title">随机 20 题</span>' +
              '<span class="quick-desc">全题库抽取（含章节题与各地真题），立即判题</span>' +
            '</button>' +
            '<button type="button" class="quick-card tone-gold" data-action="mock-exam">' +
              '<span class="quick-icon">' + icon('timer') + '</span>' +
              '<span class="quick-title">整卷模拟</span>' +
              '<span class="quick-desc">限时作答，交卷后统一评分</span>' +
            '</button>' +
            '<button type="button" class="quick-card tone-red" data-action="wrong-practice">' +
              '<span class="quick-icon">' + icon('refresh') + '</span>' +
              '<span class="quick-title">错题重练</span>' +
              '<span class="quick-desc">' + (wrongCount ? '当前错题本有 ' + wrongCount + ' 道' : '还没有错题，先练几题') + '</span>' +
            '</button>' +
            '<button type="button" class="quick-card tone-green" data-action="random-review">' +
              '<span class="quick-icon">' + icon('eye-off') + '</span>' +
              '<span class="quick-title">挖空背诵</span>' +
              '<span class="quick-desc">随机抽一个考点，遮住关键词自测</span>' +
            '</button>' +
          '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">五模块复习地图</h2><p class="section-sub">按分值分配时间，先抓住教育学与心理学</p></div>' +
            '<button type="button" class="section-link" data-nav="knowledge">全部考点 →</button>' +
          '</div>' +
          '<div class="module-grid">' + moduleCards + '</div>' +
          '<button type="button" class="subjective-banner" data-action="open-module" data-module="7">' +
            '<span class="subjective-banner-text">' +
              '<strong>主观题模板 · 约 40 分</strong>' +
              '<span>简答 / 论述 / 案例的答题框架、万能句与考前清单</span>' +
            '</span>' +
            '<span class="btn btn-soft btn-sm">去背模板 ' + icon('arrow-right', 'icon-sm') + '</span>' +
          '</button>' +
          '<button type="button" class="subjective-banner" data-action="subjective-list">' +
            '<span class="subjective-banner-text">' +
              '<strong>主观题逐题背诵 · ' + SUBJECTIVE_QUESTIONS.length + ' 题</strong>' +
              '<span>简答 / 案例 / 论述一题一题背，先回忆再看参考答案与评分要点</span>' +
            '</span>' +
            '<span class="btn btn-soft btn-sm">开始逐题背 ' + icon('arrow-right', 'icon-sm') + '</span>' +
          '</button>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">套卷训练</h2><p class="section-sub">专项巩固与整卷模拟，建议闭卷限时完成</p></div>' +
          '</div>' +
          '<div class="paper-grid">' + PAPERS.map(renderPaperCard).join('') + '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">考试关键信息</h2><p class="section-sub">报考节点与目标拆解</p></div>' +
          '</div>' +
          '<div class="info-card">' +
            '<div class="info-card-head">' +
              '<span class="info-seal">' + icon('clipboard') + '</span>' +
              '<div><strong>杭州萧山技师学院 · 02 岗</strong><span>数字媒体技术教师</span></div>' +
            '</div>' +
            '<div class="info-list">' +
              '<div class="info-row"><dt>笔试时间</dt><dd>' + esc(EXAM.examDateLabel || '以公告为准') + '</dd></div>' +
              '<div class="info-row"><dt>满分 / 合格</dt><dd>' + esc(EXAM.totalScore) + ' 分 / ' + esc(EXAM.passScore) + ' 分</dd></div>' +
              '<div class="info-row"><dt>考试范围</dt><dd>' + esc(EXAM.scope || '') + '</dd></div>' +
              '<div class="info-row"><dt>入围规则</dt><dd>按笔试成绩 1:3 进入资格复审</dd></div>' +
              '<div class="info-row"><dt>报名时间</dt><dd>' + esc(EXAM.registration || '以公告为准') + '</dd></div>' +
              '<div class="info-row"><dt>考试确认</dt><dd>' + esc(EXAM.confirmation || '以公告为准') + '</dd></div>' +
              '<div class="info-row"><dt>成绩构成</dt><dd>笔试 30% + 面试 30% + 试讲 40%</dd></div>' +
              '<div class="info-row"><dt>建议时长</dt><dd>' + esc(EXAM.duration || '以准考证为准') + '</dd></div>' +
            '</div>' +
            '<div class="info-note">' + icon('info', 'icon-sm') + ' ' + esc(EXAM.notice || '') + '</div>' +
            '<div class="info-actions">' +
              '<button type="button" class="btn btn-soft btn-sm" data-action="mock-exam">' + icon('timer', 'icon-sm') + '做一套模拟卷</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-nav="knowledge">' + icon('book', 'icon-sm') + '看知识清单</button>' +
            '</div>' +
          '</div>' +
        '</section>' +

        '<div class="footnote">知识清单与题目整理自本地备考资料及公开的各地教师招聘/特岗考试考题整理，含 ' + PAPERS.length + ' 套卷与 ' + BANK_QUESTIONS.length + ' 道章节题（其中 ' + getRealExamQuestions().length + ' 道各地真题），共 ' + ALL_OBJECTIVE.length + ' 道客观题；真题均标注出处。' +
        '<br>本工具不是官方发布，题目与信息请以正式公告、准考证和试卷为准。</div>' +
      '</div>';
  }

  function renderModuleCard(mod) {
    const id = String(mod.id);
    const mastered = getModuleMastered(id);
    const tone = MODULE_TONES[id] || 'blue';
    return '' +
      '<button type="button" class="module-card tone-' + tone + '" data-action="open-module" data-module="' + esc(id) + '">' +
        '<span class="module-top">' +
          '<span class="module-icon">' + icon(MODULE_ICONS[id] || 'book') + '</span>' +
          '<span class="module-weight">' + esc(mod.weight || '') + '</span>' +
        '</span>' +
        '<span class="module-name">' + esc(mod.name || '') + '</span>' +
        '<span class="module-progress-meta"><span>掌握 ' + mastered.mastered + ' / ' + mastered.total + ' 章</span><span>' + mastered.percent + '%</span></span>' +
        '<span class="bar"><span style="width:' + mastered.percent + '%"></span></span>' +
      '</button>';
  }

  function renderPaperCard(paper) {
    const isMock = paper.kind === '模拟考试' || /模拟/.test(paper.title);
    const best = getPaperBest(paper.id);
    const bestText = best
      ? '最佳 <b>' + formatScore(best.totalScore) + '</b> 分'
      : '尚未整卷作答';
    const shortTitle = String(paper.shortTitle || '');
    const number = shortTitle === '模拟卷'
      ? '模'
      : (/^模拟/.test(shortTitle)
        ? '模' + shortTitle.replace(/^模拟/, '').replace(/[^一二三四五六七八九十1234567890]/g, '')
        : (/^主观/.test(shortTitle) ? '主' : (shortTitle.replace(/[^一二三四五六七八九十1234567890]/g, '') || '卷')));
    return '' +
      '<article class="paper-card' + (isMock ? ' is-mock' : '') + '">' +
        '<div class="paper-head">' +
          '<span class="paper-number">' + esc(number) + '</span>' +
          '<div class="paper-title-wrap">' +
            '<span class="paper-kind">' + esc(paper.kind || '') + '</span>' +
            '<span class="paper-title">' + esc(paper.title) + '</span>' +
          '</div>' +
        '</div>' +
        '<p class="paper-desc">' + esc(paper.description || paper.subtitle || '') + '</p>' +
        '<div class="paper-meta">' +
          '<span class="badge">' + paper.questionCount + ' 题</span>' +
          '<span class="badge">' + formatScore(paper.totalScore) + ' 分</span>' +
          '<span class="badge">' + paper.minutes + ' 分钟</span>' +
        '</div>' +
        '<div class="paper-foot">' +
          '<span class="paper-best">' + bestText + '</span>' +
          '<button type="button" class="btn btn-primary btn-sm" data-paper="' + esc(paper.id) + '">开始 ' + icon('arrow-right', 'icon-sm') + '</button>' +
        '</div>' +
      '</article>';
  }

  /* ---------------------------------------------------------
     知识清单
     --------------------------------------------------------- */

  function renderRich(text, clozeMode) {
    const parts = String(text == null ? '' : text).split('**');
    return parts.map(function (part, idx) {
      if (!part) return '';
      if (idx % 2 === 1) {
        const content = esc(part);
        if (clozeMode) {
          return '<button type="button" class="cloze" data-cloze aria-label="点击揭晓关键词">' + content + '</button>';
        }
        return '<strong>' + content + '</strong>';
      }
      return esc(part).replace(/\n/g, '<br>');
    }).join('');
  }

  function knowledgeMatches(chapter, query) {
    if (!query) return true;
    const fields = [chapter.no, chapter.title, chapter.summary, chapter.tip].concat(chapter.points || []);
    return fields.join(' ').toLowerCase().indexOf(query) >= 0;
  }

  function getFilteredChapters() {
    const query = String(state.knowledgeQuery || '').trim().toLowerCase();
    const out = [];
    MODULES.forEach(function (mod) {
      if (state.knowledgeModule !== 'all' && String(mod.id) !== String(state.knowledgeModule)) return;
      (mod.chapters || []).forEach(function (ch) {
        if (knowledgeMatches(ch, query)) out.push({ module: mod, chapter: ch });
      });
    });
    return out;
  }

  function countKnowledgePoints(items) {
    return items.reduce(function (sum, item) { return sum + ((item.chapter.points || []).length); }, 0);
  }

  function renderKnowledge() {
    const totalChapters = getTotalChapters();
    const totalPoints = MODULES.reduce(function (sum, mod) {
      return sum + (mod.chapters || []).reduce(function (n, ch) { return n + (ch.points || []).length; }, 0);
    }, 0);
    const items = getFilteredChapters();
    const query = String(state.knowledgeQuery || '').trim();

    const chips = '<button type="button" class="chip' + (state.knowledgeModule === 'all' ? ' is-active' : '') + '" data-action="knowledge-module" data-module="all">全部 <span class="chip-count">' + totalChapters + '</span></button>' +
      MODULES.map(function (mod) {
        const count = (mod.chapters || []).length;
        return '<button type="button" class="chip' + (String(state.knowledgeModule) === String(mod.id) ? ' is-active' : '') + '" data-action="knowledge-module" data-module="' + esc(mod.id) + '">' +
          esc(mod.name) + ' <span class="chip-count">' + count + '</span></button>';
      }).join('');

    return '' +
      '<div class="view knowledge-view">' +
        '<div class="page-head">' +
          '<div>' +
            '<div class="eyebrow">Knowledge</div>' +
            '<h1>知识清单</h1>' +
            '<p>' + totalChapters + ' 个考点 · ' + totalPoints + ' 条背诵要点 · 挖空自测 / 章节练习</p>' +
          '</div>' +
        '</div>' +
        '<div class="knowledge-toolbar">' +
          '<div class="toolbar-row">' +
            '<div class="search-box">' +
              icon('search') +
              '<input id="knowledge-search" type="search" value="' + esc(query) + '" placeholder="搜索考点、人物、口诀…" autocomplete="off" aria-label="搜索知识点">' +
              '<button type="button" class="search-clear" data-action="clear-search" aria-label="清空搜索"' + (query ? '' : ' hidden') + '>' + icon('x', 'icon-sm') + '</button>' +
            '</div>' +
            '<div class="cloze-control">' +
              '<span>挖空</span>' +
              '<button type="button" class="switch" role="switch" aria-checked="' + (state.cloze ? 'true' : 'false') + '" aria-label="切换挖空背诵模式" data-action="toggle-cloze"></button>' +
            '</div>' +
          '</div>' +
          '<div class="chip-row">' + chips + '</div>' +
        '</div>' +
        '<div id="knowledge-summary">' + renderKnowledgeSummary(items, query) + '</div>' +
        '<div id="knowledge-list" class="chapter-list">' + renderKnowledgeList(items, query) + '</div>' +
        '<div class="footnote">挖空模式会遮住加粗关键词，点击即可揭晓；每章下方可点“练本章”做配套题，先回忆再看答案解析。</div>' +
      '</div>';
  }

  function renderKnowledgeSummary(items, query) {
    const pointCount = countKnowledgePoints(items);
    return '<div class="knowledge-summary-row">' +
      '<span>共 <b>' + items.length + '</b> 个考点，<b>' + pointCount + '</b> 条要点' +
        (query ? '，搜索 “' + esc(query) + '”' : '') +
      '</span>' +
      '<span class="knowledge-tools">' +
        (state.cloze ? '<button type="button" class="link-button" data-action="reveal-all">全部显示</button>' : '') +
        '<button type="button" class="link-button" data-action="random-review">随机抽背</button>' +
      '</span>' +
    '</div>';
  }

  function renderKnowledgeList(items, query) {
    if (!items.length) {
      return '<div class="empty-state">' +
        '<span class="empty-icon">' + icon('search', 'icon-lg') + '</span>' +
        '<strong>没有找到相关考点</strong>' +
        '<p>换一个关键词，或者把模块筛选切回“全部”。</p>' +
      '</div>';
    }
    return items.map(function (item) {
      return renderChapterCard(item.module, item.chapter, query);
    }).join('');
  }

  function renderChapterCard(mod, ch, query) {
    const id = String(ch.id);
    const points = ch.points || [];
    const mastered = !!store.chapters[id];
    const isOpen = state.openChapters.has(id);
    const chapterQuestions = questionsForTag(id);
    const cloze = !!state.cloze;

    return '' +
      '<details class="chapter-card" data-chapter-id="' + esc(id) + '"' + (isOpen ? ' open' : '') + '>' +
        '<summary>' +
          '<span class="chapter-no">' + esc(ch.no || id) + '</span>' +
          '<span class="chapter-main">' +
            '<span class="chapter-title">' + esc(ch.title || '') + '</span>' +
            '<span class="chapter-desc">' + esc(ch.summary || '') + '</span>' +
          '</span>' +
          icon('chevron-down', 'chapter-chevron icon-sm') +
        '</summary>' +
        '<div class="chapter-body">' +
          '<div class="chapter-points">' +
            points.map(function (point) {
              return '<div class="chapter-point"><span>' + renderRich(point, cloze) + '</span></div>';
            }).join('') +
          '</div>' +
          (ch.tip ? '<div class="chapter-tip">' + icon('lightbulb', 'icon-sm') + '<div>' + renderRich(ch.tip, cloze) + '</div></div>' : '') +
          '<div class="chapter-actions">' +
            '<button type="button" class="btn btn-sm ' + (mastered ? 'btn-success' : 'btn-soft') + '" data-action="toggle-mastered" data-chapter="' + esc(id) + '">' +
              icon(mastered ? 'check' : 'target', 'icon-sm') + (mastered ? '已掌握' : '标记已掌握') +
            '</button>' +
            (chapterQuestions.length
              ? '<button type="button" class="btn btn-outline btn-sm" data-action="practice-chapter" data-chapter="' + esc(id) + '">' + icon('practice', 'icon-sm') + '练本章 · ' + chapterQuestions.length + ' 题</button>'
              : '') +
            '<button type="button" class="btn btn-outline btn-sm" data-action="open-module" data-module="' + esc(mod.id) + '">' + icon('layers', 'icon-sm') + '同模块</button>' +
          '</div>' +
        '</div>' +
      '</details>';
  }

  function updateKnowledgeList(input) {
    const query = String(state.knowledgeQuery || '').trim();
    const items = getFilteredChapters();
    const summary = document.getElementById('knowledge-summary');
    const list = document.getElementById('knowledge-list');
    if (summary) summary.innerHTML = renderKnowledgeSummary(items, query);
    if (list) list.innerHTML = renderKnowledgeList(items, query);
    const clear = document.querySelector('.search-clear');
    if (clear) clear.hidden = !query;
    if (input) {
      const caret = input.selectionStart;
      if (document.activeElement === input) {
        try { input.setSelectionRange(caret, caret); } catch (err) { /* ignore */ }
      }
    }
  }

  function rerenderKeepScroll() {
    const y = window.scrollY;
    render();
    window.scrollTo({ top: y, behavior: 'auto' });
  }

  /* ---------------------------------------------------------
     主观题逐题背诵
     --------------------------------------------------------- */

  function getFilteredSubjective() {
    return SUBJECTIVE_QUESTIONS.filter(function (q) {
      return state.subjectiveFilter === 'all' || q.type === state.subjectiveFilter;
    });
  }

  function subjectiveListTitle(question) {
    if (question.type === 'case' && question.material) {
      const text = String(question.material);
      return text.length > 90 ? text.slice(0, 90) + '…' : text;
    }
    return question.stem || '';
  }

  function openSubjectiveList() {
    state.view = 'subjective';
    state.subjectiveMode = 'list';
    state.subjectiveRevealed = false;
    state.quiz = null;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  function setSubjectiveFilter(filter) {
    state.subjectiveFilter = ['all', 'short', 'case', 'essay'].indexOf(filter) >= 0 ? filter : 'all';
    state.subjectiveMode = 'list';
    state.subjectiveIndex = 0;
    state.subjectiveRevealed = false;
    render();
  }

  function openSubjectiveQuestion(id) {
    const list = getFilteredSubjective();
    const index = list.findIndex(function (q) { return q.id === String(id); });
    if (index < 0) {
      state.subjectiveFilter = 'all';
      state.subjectiveIndex = 0;
    } else {
      state.subjectiveIndex = index;
    }
    state.view = 'subjective';
    state.subjectiveMode = 'card';
    state.subjectiveRevealed = false;
    state.quiz = null;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  function moveSubjective(delta) {
    const list = getFilteredSubjective();
    if (!list.length) return;
    state.subjectiveIndex = Math.max(0, Math.min(list.length - 1, state.subjectiveIndex + delta));
    state.subjectiveRevealed = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  function renderFilterChip(filter, label, count) {
    return '<button type="button" class="chip' + (state.subjectiveFilter === filter ? ' is-active' : '') +
      '" data-action="subjective-filter" data-filter="' + esc(filter) + '">' + esc(label) +
      ' <span class="chip-count">' + count + '</span></button>';
  }

  function renderSubjectiveCard(question, index, list) {
    const isCase = question.type === 'case';
    const answerVisible = !!state.subjectiveRevealed;
    return '' +
      '<div class="view subjective-view">' +
        '<div class="page-head">' +
          '<div>' +
            '<div class="eyebrow">Subjective</div>' +
            '<h1>主观题逐题背诵</h1>' +
            '<p>先在心里或纸上作答，再显示参考答案与评分要点。</p>' +
          '</div>' +
          '<div class="subjective-head-actions">' +
            '<button type="button" class="btn btn-soft btn-sm" data-action="open-module" data-module="7">看 7.11 模板</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-action="subjective-list">返回列表</button>' +
          '</div>' +
        '</div>' +
        '<section class="section">' +
          '<div class="subjective-study">' +
            '<div class="subjective-study-head">' +
              '<span class="badge">' + esc(question.typeLabel || TYPE_LABEL[question.type] || '主观题') + '</span>' +
              '<span class="badge gray">' + esc(question.paperShortTitle || question.paperTitle || '') + '</span>' +
              '<span class="badge gold">' + formatScore(question.score) + ' 分</span>' +
              '<span class="quiz-index">第 ' + (index + 1) + ' / ' + list.length + ' 题</span>' +
            '</div>' +
            '<div class="question-card">' +
              (question.material ? '<div class="question-material"><strong>材料</strong><br>' + nl2br(question.material) + '</div>' : '') +
              (!isCase && question.stem ? '<div class="question-stem">' + nl2br(question.stem) + '</div>' : '') +
              (question.prompts && question.prompts.length
                ? '<div class="question-prompts">' + question.prompts.map(function (p) { return '<div class="question-prompt">' + nl2br(p) + '</div>'; }).join('') + '</div>'
                : '') +
            '</div>' +
            '<div class="subjective-study-actions">' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="subjective-prev"' + (index === 0 ? ' disabled' : '') + '>' + icon('arrow-left', 'icon-sm') + '上一题</button>' +
              '<button type="button" class="btn btn-primary btn-sm" data-action="subjective-toggle">' + (answerVisible ? '隐藏参考答案' : '显示参考答案') + '</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="subjective-next"' + (index === list.length - 1 ? ' disabled' : '') + '>下一题' + icon('arrow-right', 'icon-sm') + '</button>' +
            '</div>' +
            '<div class="subjective-hint">先自己说一遍或写要点，再点“显示参考答案”对照；不要一上来就看答案。</div>' +
            (answerVisible
              ? '<div class="subjective-answer"><div class="subjective-answer-title">参考答案与评分要点</div>' + nl2br(question.answer) + '</div>'
              : '') +
          '</div>' +
        '</section>' +
      '</div>';
  }

  function renderSubjectiveList() {
    const list = getFilteredSubjective();
    const counts = {
      all: SUBJECTIVE_QUESTIONS.length,
      short: SUBJECTIVE_QUESTIONS.filter(function (q) { return q.type === 'short'; }).length,
      case: SUBJECTIVE_QUESTIONS.filter(function (q) { return q.type === 'case'; }).length,
      essay: SUBJECTIVE_QUESTIONS.filter(function (q) { return q.type === 'essay'; }).length
    };
    return '' +
      '<div class="view subjective-view">' +
        '<div class="page-head">' +
          '<div>' +
            '<div class="eyebrow">Subjective</div>' +
            '<h1>主观题逐题背诵</h1>' +
            '<p>共 ' + SUBJECTIVE_QUESTIONS.length + ' 道主观题，按题型筛选，一题一题背；答案默认隐藏。</p>' +
          '</div>' +
          '<div class="subjective-head-actions">' +
            '<button type="button" class="btn btn-soft btn-sm" data-action="open-module" data-module="7">看 7.11 模板</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-nav="practice">返回刷题</button>' +
          '</div>' +
        '</div>' +
        '<section class="section">' +
          '<div class="chip-row">' +
            renderFilterChip('all', '全部', counts.all) +
            renderFilterChip('short', '简答题', counts.short) +
            renderFilterChip('case', '案例分析题', counts.case) +
            renderFilterChip('essay', '论述题', counts.essay) +
          '</div>' +
          (list.length
            ? '<div class="subjective-list">' + list.map(function (q, idx) {
                return '<article class="subjective-item">' +
                  '<div class="subjective-item-head">' +
                    '<span class="badge">' + esc(q.typeLabel || TYPE_LABEL[q.type] || '主观题') + '</span>' +
                    '<span class="badge gray">' + esc(q.paperShortTitle || q.paperTitle || '') + '</span>' +
                    '<span class="badge gold">' + formatScore(q.score) + ' 分</span>' +
                  '</div>' +
                  '<div class="subjective-item-stem">' + nl2br(subjectiveListTitle(q)) + '</div>' +
                  '<div class="subjective-item-foot">' +
                    '<span class="subjective-item-meta">第 ' + (idx + 1) + ' 题</span>' +
                    '<button type="button" class="btn btn-soft btn-sm" data-action="subjective-open" data-id="' + esc(q.id) + '">开始背诵 ' + icon('arrow-right', 'icon-sm') + '</button>' +
                  '</div>' +
                '</article>';
              }).join('') + '</div>'
            : '<div class="empty">当前筛选没有题目</div>') +
        '</section>' +
      '</div>';
  }

  function renderSubjective() {
    const list = getFilteredSubjective();
    if (!list.length) return renderSubjectiveList();
    if (state.subjectiveMode === 'card') {
      const index = Math.max(0, Math.min(state.subjectiveIndex || 0, list.length - 1));
      return renderSubjectiveCard(list[index], index, list);
    }
    return renderSubjectiveList();
  }

  /* ---------------------------------------------------------
     刷题首页
     --------------------------------------------------------- */

  function renderPracticeHub() {
    const stats = getOverallStats();
    const wrongList = getWrongQuestions();
    const wrongObjective = wrongList.filter(function (item) { return isObjectiveType(item.question.type); });
    const bankCoverage = getBankCoverage();
    const realQuestions = getRealExamQuestions();
    const subjectiveCounts = {
      short: SUBJECTIVE_QUESTIONS.filter(function (q) { return q.type === 'short'; }).length,
      case: SUBJECTIVE_QUESTIONS.filter(function (q) { return q.type === 'case'; }).length,
      essay: SUBJECTIVE_QUESTIONS.filter(function (q) { return q.type === 'essay'; }).length
    };
    const typeCounts = {
      judge: ALL_OBJECTIVE.filter(function (q) { return q.type === 'judge'; }).length,
      single: ALL_OBJECTIVE.filter(function (q) { return q.type === 'single'; }).length,
      multi: ALL_OBJECTIVE.filter(function (q) { return q.type === 'multi'; }).length
    };

    return '' +
      '<div class="view practice-view">' +
        '<div class="page-head">' +
          '<div>' +
            '<div class="eyebrow">Practice</div>' +
            '<h1>刷题演练</h1>' +
            '<p>共 ' + ALL_OBJECTIVE.length + ' 道客观题，来自 ' + PAPERS.length + ' 套卷、' + BANK_QUESTIONS.length + ' 道章节题与 ' + realQuestions.length + ' 道标注出处的各地真题；另含 ' + SUBJECTIVE_QUESTIONS.length + ' 道主观题可逐题背诵</p>' +
          '</div>' +
        '</div>' +
        '<section class="practice-banner">' +
          '<div class="eyebrow">今日建议</div>' +
          '<h2>把会做的题，变成稳拿的分</h2>' +
          '<p>先按模块补短板，再整卷限时找节奏。每道题都有答案解析，做错的会自动进入错题本。</p>' +
          '<div class="practice-mini-stats">' +
            '<span class="practice-mini-stat"><b>' + stats.answeredUnique + '</b>/ ' + stats.totalObjective + ' 已刷</span>' +
            '<span class="practice-mini-stat"><b>' + (stats.accuracy == null ? '—' : stats.accuracy + '%') + '</b>正确率</span>' +
            '<span class="practice-mini-stat"><b>' + wrongObjective.length + '</b>道错题</span>' +
            '<span class="practice-mini-stat"><b>' + stats.streak + '</b>天连续</span>' +
          '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">快速开始</h2><p class="section-sub">选一个方式，马上进入状态</p></div>' +
          '</div>' +
          '<div class="start-grid">' +
            '<button type="button" class="start-card tone-purple" data-action="bank-practice">' +
              '<span class="start-icon">' + icon('layers') + '</span>' +
              '<span class="start-title">五模块章节题</span>' +
              '<span class="start-desc">共 ' + BANK_QUESTIONS.length + ' 道，覆盖客观题五模块 ' + bankCoverage.chaptersCovered + ' / ' + bankCoverage.chaptersTotal + ' 章、' + bankCoverage.covered + ' / ' + bankCoverage.total + ' 个知识点，含 ' + realQuestions.length + ' 道标注出处的各地真题；随机 30 题检验掌握度。</span>' +
              '<span class="start-foot">开始覆盖练习 ' + icon('arrow-right', 'icon-sm') + '</span>' +
            '</button>' +
            '<button type="button" class="start-card tone-gold" data-action="real-practice">' +
              '<span class="start-icon">' + icon('flag') + '</span>' +
              '<span class="start-title">各地真题</span>' +
              '<span class="start-desc">共 ' + realQuestions.length + ' 道，来自河南、江西、安徽、吉林、广东等地教师招聘/特岗考试公开考题整理；每题标注原文出处，随机 20 题。</span>' +
              '<span class="start-foot">开始真题练习 ' + icon('arrow-right', 'icon-sm') + '</span>' +
            '</button>' +
            '<button type="button" class="start-card tone-teal" data-action="subjective-list">' +
              '<span class="start-icon">' + icon('edit') + '</span>' +
              '<span class="start-title">主观题背诵</span>' +
              '<span class="start-desc">共 ' + SUBJECTIVE_QUESTIONS.length + ' 道（简答 ' + subjectiveCounts.short + '、案例 ' + subjectiveCounts.case + '、论述 ' + subjectiveCounts.essay + '），一题一题背，先回忆再看评分要点。</span>' +
              '<span class="start-foot">开始逐题背 ' + icon('arrow-right', 'icon-sm') + '</span>' +
            '</button>' +
            '<button type="button" class="start-card tone-blue" data-action="random-practice">' +
              '<span class="start-icon">' + icon('play') + '</span>' +
              '<span class="start-title">随机 20 题</span>' +
              '<span class="start-desc">从全部客观题中随机抽取，做完立即看解析。</span>' +
              '<span class="start-foot">开始刷题 ' + icon('arrow-right', 'icon-sm') + '</span>' +
            '</button>' +
            '<button type="button" class="start-card tone-green" data-action="daily-practice">' +
              '<span class="start-icon">' + icon('target') + '</span>' +
              '<span class="start-title">今日一练</span>' +
              '<span class="start-desc">每天 10 道固定题目，保持手感，适合碎片时间。</span>' +
              '<span class="start-foot">开始今日练习 ' + icon('arrow-right', 'icon-sm') + '</span>' +
            '</button>' +
            '<button type="button" class="start-card tone-red" data-action="wrong-practice">' +
              '<span class="start-icon">' + icon('refresh') + '</span>' +
              '<span class="start-title">错题重练</span>' +
              '<span class="start-desc">' + (wrongObjective.length ? '当前有 ' + wrongObjective.length + ' 道错题，集中消灭。' : '错题本还是空的，先去练几题。') + '</span>' +
              '<span class="start-foot">重练错题 ' + icon('arrow-right', 'icon-sm') + '</span>' +
            '</button>' +
          '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">按题型练习</h2><p class="section-sub">针对薄弱题型做短时训练</p></div>' +
          '</div>' +
          '<div class="type-grid">' +
            '<button type="button" class="type-card" data-action="type-practice" data-type="judge"><b>' + typeCounts.judge + '</b><span>判断题</span><small>随机抽取 · 快速判断</small></button>' +
            '<button type="button" class="type-card" data-action="type-practice" data-type="single"><b>' + typeCounts.single + '</b><span>单选题</span><small>抓关键词 · 排除干扰</small></button>' +
            '<button type="button" class="type-card" data-action="type-practice" data-type="multi"><b>' + typeCounts.multi + '</b><span>多选题</span><small>宁缺毋滥 · 逐项核对</small></button>' +
          '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">按模块练习</h2><p class="section-sub">五个客观题模块各随机 15 题，补最短的那块板</p></div>' +
          '</div>' +
          '<div class="topic-list">' +
            MODULES.filter(function (mod) { return String(mod.id) !== '7'; }).map(function (mod) {
              const id = String(mod.id);
              const ms = getModuleQuestionStats(id);
              const tone = MODULE_TONES[id] || 'blue';
              const meta = ms.questions + ' 道题 · ' + (ms.accuracy == null ? '尚未作答' : '正确率 ' + ms.accuracy + '%');
              return '<button type="button" class="topic-row tone-' + tone + '" data-action="module-practice" data-module="' + esc(id) + '">' +
                '<span class="topic-icon">' + icon(MODULE_ICONS[id] || 'book') + '</span>' +
                '<span class="topic-main"><span class="topic-name">' + esc(mod.name) + '</span><span class="topic-meta">' + meta + '</span></span>' +
                '<span class="topic-arrow">' + icon('arrow-right', 'icon-sm') + '</span>' +
              '</button>';
            }).join('') +
          '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head">' +
            '<div><h2 class="section-title">套卷训练</h2><p class="section-sub">专项卷练知识点，模拟卷练时间分配</p></div>' +
          '</div>' +
          '<div class="paper-grid">' + PAPERS.map(renderPaperCard).join('') + '</div>' +
        '</section>' +

        '<div class="footnote">题目来自本地题库，每题均附答案与解析。做错的题会自动加入错题本。</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------
     错题本 / 收藏
     --------------------------------------------------------- */

  function renderReviewCard(question, mode, meta, userValue) {
    const isSubjective = SUBJECTIVE_TYPES.has(question.type);
    const isObjective = OBJECTIVE_TYPES.has(question.type);
    const value = mode === 'result' ? userValue : (meta ? meta.lastAnswer : null);
    const tagText = question.tag === '综合' ? '综合' : question.tag;
    let answerLine = '';

    if (isObjective) {
      if (mode === 'favorite' && !value) {
        answerLine = '<span>正确答案：<b class="ok">' + esc(correctAnswerDisplay(question)) + '</b></span>';
      } else {
        answerLine = '<span>你的答案：<b>' + esc(answerDisplay(question, value)) + '</b></span>' +
          '<span>正确答案：<b class="ok">' + esc(correctAnswerDisplay(question)) + '</b></span>';
      }
    } else {
      answerLine = '<span>主观题 · 展开查看材料与参考答案</span>';
    }

    const countBadge = mode === 'wrong' && meta && Number(meta.count) > 1
      ? '<span class="badge red">错 ' + Number(meta.count) + ' 次</span>'
      : '';

    const bodyParts = [];
    if (question.source) {
      bodyParts.push('<div class="review-explanation"><strong>来源：</strong>' + renderSourceLink(question) + '</div>');
    }
    if (question.material) {
      bodyParts.push('<div class="review-explanation"><strong>材料：</strong>' + nl2br(question.material) + '</div>');
    }
    if (question.prompts && question.prompts.length) {
      bodyParts.push('<div class="review-explanation"><strong>问题：</strong><br>' + question.prompts.map(function (p) { return nl2br(p); }).join('<br>') + '</div>');
    }
    if (question.explanation) {
      bodyParts.push('<div class="review-explanation"><strong>解析：</strong>' + nl2br(question.explanation) + '</div>');
    }
    if (isSubjective && question.answer) {
      bodyParts.push('<div class="review-explanation"><strong>参考答案与评分要点：</strong><br>' + nl2br(question.answer) + '</div>');
    }

    const actions = [];
    if (isObjective) {
      actions.push('<button type="button" class="btn btn-outline btn-sm" data-action="practice-one" data-question="' + esc(question.id) + '">' + icon('play', 'icon-sm') + '重做此题</button>');
    }
    if (mode === 'wrong') {
      actions.push('<button type="button" class="btn btn-danger-soft btn-sm" data-action="remove-wrong" data-question="' + esc(question.id) + '">' + icon('trash', 'icon-sm') + '移出错题</button>');
    }
    if (mode === 'favorite') {
      actions.push('<button type="button" class="btn btn-danger-soft btn-sm" data-action="remove-favorite" data-question="' + esc(question.id) + '">' + icon('star', 'icon-sm') + '取消收藏</button>');
    }

    return '' +
      '<details class="review-card">' +
        '<summary>' +
          '<div class="review-head">' +
            '<span class="badge">' + esc(question.typeLabel || TYPE_LABEL[question.type] || '') + '</span>' +
            '<span class="badge gray">' + esc(moduleNameForTag(question.tag)) + ' · ' + esc(tagText) + '</span>' +
            (question.source ? '<span class="badge gold">真题</span>' : '') +
            (question.paperShortTitle ? '<span class="badge gold">' + esc(question.paperShortTitle) + '</span>' : '') +
            countBadge +
          '</div>' +
          '<div class="review-stem">' + nl2br(question.stem || '请阅读材料并回答问题。') + '</div>' +
          '<div class="review-answer-line">' + answerLine + '</div>' +
        '</summary>' +
        '<div class="review-body">' +
          bodyParts.join('') +
          (actions.length ? '<div class="review-actions">' + actions.join('') + '</div>' : '') +
        '</div>' +
      '</details>';
  }

  function renderWrong() {
    const wrongList = getWrongQuestions();
    const favoriteList = getFavoriteQuestions();
    const wrongObjective = wrongList.filter(function (item) { return isObjectiveType(item.question.type); });
    const favoriteObjective = favoriteList.filter(function (item) { return isObjectiveType(item.question.type); });
    const tab = state.wrongTab || 'wrong';

    const tabs = '<div class="segmented" role="tablist" aria-label="错题与收藏">' +
      '<button type="button" role="tab" class="' + (tab === 'wrong' ? 'is-active' : '') + '" data-action="wrong-tab" data-tab="wrong">错题本<span class="seg-count">' + wrongList.length + '</span></button>' +
      '<button type="button" role="tab" class="' + (tab === 'favorite' ? 'is-active' : '') + '" data-action="wrong-tab" data-tab="favorite">我的收藏<span class="seg-count">' + favoriteList.length + '</span></button>' +
    '</div>';

    let toolbar = '';
    let content = '';

    if (tab === 'wrong') {
      toolbar = '<div class="list-toolbar">' +
        '<span>共 <strong>' + wrongList.length + '</strong> 道错题' + (wrongObjective.length ? ' · 可重练 ' + wrongObjective.length + ' 道客观题' : '') + '</span>' +
        (wrongObjective.length ? '<button type="button" class="btn btn-soft btn-sm" data-action="wrong-practice">' + icon('refresh', 'icon-sm') + '全部重练</button>' : '') +
      '</div>';
      content = wrongList.length
        ? '<div class="review-list">' + wrongList.map(function (item) { return renderReviewCard(item.question, 'wrong', item.meta); }).join('') + '</div>'
        : '<div class="empty-state">' +
            '<span class="empty-icon">' + icon('check-circle', 'icon-lg') + '</span>' +
            '<strong>错题本还是空的</strong>' +
            '<p>去刷几道题，做错或不会的题会自动收进来。错题按最近做错时间排序。</p>' +
            '<button type="button" class="btn btn-primary btn-sm" data-nav="practice">去刷题</button>' +
          '</div>';
    } else {
      toolbar = '<div class="list-toolbar">' +
        '<span>共 <strong>' + favoriteList.length + '</strong> 道收藏' + (favoriteObjective.length ? ' · 可重练 ' + favoriteObjective.length + ' 道客观题' : '') + '</span>' +
        (favoriteObjective.length ? '<button type="button" class="btn btn-soft btn-sm" data-action="favorite-practice">' + icon('refresh', 'icon-sm') + '重练收藏</button>' : '') +
      '</div>';
      content = favoriteList.length
        ? '<div class="review-list">' + favoriteList.map(function (item) { return renderReviewCard(item.question, 'favorite', item.meta); }).join('') + '</div>'
        : '<div class="empty-state">' +
            '<span class="empty-icon">' + icon('star', 'icon-lg') + '</span>' +
            '<strong>还没有收藏题目</strong>' +
            '<p>做题时点击右上角的星标，把不熟、易混、想反复看的题收进来。</p>' +
            '<button type="button" class="btn btn-primary btn-sm" data-nav="practice">去刷题</button>' +
          '</div>';
    }

    return '' +
      '<div class="view wrong-view">' +
        '<div class="page-head">' +
          '<div>' +
            '<div class="eyebrow">Review</div>' +
            '<h1>错题与收藏</h1>' +
            '<p>把错题弄懂，比盲目多刷十道新题更划算</p>' +
          '</div>' +
          tabs +
        '</div>' +
        toolbar +
        content +
        '<div class="footnote">错题不会自动消失，确认已经掌握后再点“移出错题”。</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------
     我的 / 学习数据
     --------------------------------------------------------- */

  function renderHistoryRow(item) {
    if (!item) return '';
    const isExam = item.mode === 'exam';
    const title = item.title || (isExam ? '模拟考试' : '刷题练习');
    const scoreText = isExam
      ? formatScore(item.totalScore) + ' / ' + formatScore(item.maxScore) + ' 分'
      : (Number(item.correct) || 0) + ' / ' + (Number(item.total) || 0) + ' 题';
    const meta = (item.date ? formatDate(item.date) : '') +
      (item.durationSec ? ' · 用时 ' + formatClock(item.durationSec) : '') +
      (isExam && item.subjectiveMax ? ' · 主观题已自评 ' + formatScore(item.selfScore) + ' 分' : '');
    return '<div class="history-row">' +
      '<div class="history-main">' +
        '<strong>' + esc(title) + '</strong>' +
        '<span>' + esc(meta) + '</span>' +
      '</div>' +
      '<span class="history-score">' + esc(scoreText) + '</span>' +
    '</div>';
  }

  function renderMe() {
    const stats = getOverallStats();
    const wrongCount = getWrongQuestions().length;
    const favoriteCount = getFavoriteQuestions().length;
    const history = store.history || [];

    const weekDays = [];
    for (let i = 6; i >= 0; i--) {
      const d = shiftDate(new Date(), -i);
      d.setHours(0, 0, 0, 0);
      const key = dateKey(d);
      const rec = getDayRecord(key);
      weekDays.push({
        date: d,
        key: key,
        answered: Number(rec.answered) || 0,
        correct: Number(rec.correct) || 0,
        isToday: i === 0
      });
    }
    const weekMax = Math.max(1, weekDays.reduce(function (m, d) { return Math.max(m, d.answered); }, 0));
    const weekBars = weekDays.map(function (day, idx) {
      const height = day.answered ? Math.max(6, Math.round((day.answered / weekMax) * 100)) : 0;
      const label = day.isToday ? '今' : ['日', '一', '二', '三', '四', '五', '六'][day.date.getDay()];
      return '<div class="week-col' + (day.isToday ? ' is-today' : '') + (day.answered ? '' : ' is-zero') + '" title="' + esc(day.key) + '：' + day.answered + ' 题">' +
        '<div class="week-bar-wrap"><div class="week-bar" style="height:' + height + '%"><b>' + day.answered + '</b></div></div>' +
        '<span class="week-day">' + label + '</span>' +
      '</div>';
    }).join('');

    const moduleStats = MODULES.filter(function (mod) { return String(mod.id) !== '7'; }).map(function (mod) {
      const id = String(mod.id);
      const ms = getModuleQuestionStats(id);
      const accuracy = ms.accuracy == null ? 0 : ms.accuracy;
      return '<div class="module-stat">' +
        '<span class="module-stat-name">' + esc(mod.shortName || mod.name) + '</span>' +
        '<span class="bar" style="--qc:var(--primary)"><span style="width:' + accuracy + '%"></span></span>' +
        '<span class="module-stat-value">' + (ms.accuracy == null ? '未作答' : ms.accuracy + '%') + '</span>' +
      '</div>';
    }).join('');

    const historyRows = history.slice(0, 6).map(renderHistoryRow).join('');

    return '' +
      '<div class="view me-view">' +
        '<div class="page-head">' +
          '<div>' +
            '<div class="eyebrow">My Study</div>' +
            '<h1>我的学习</h1>' +
            '<p>进度保存在当前浏览器；开启云同步后可跨设备自动合并</p>' +
          '</div>' +
        '</div>' +

        '<section class="profile-card">' +
          '<span class="profile-avatar">教</span>' +
          '<div class="profile-main">' +
            '<strong>备考第 ' + stats.studyDays + ' 天</strong>' +
            '<span>连续刷题 ' + stats.streak + ' 天 · 02 岗 数字媒体技术教师</span>' +
          '</div>' +
        '</section>' +

        '<div class="stat-grid four">' +
          '<div class="stat-card"><div class="stat-label">累计作答</div><div class="stat-value">' + stats.attempts + '<small>次</small></div><div class="stat-hint">覆盖 ' + stats.answeredUnique + ' 道题</div></div>' +
          '<div class="stat-card"><div class="stat-label">正确率</div><div class="stat-value">' + (stats.accuracy == null ? '—' : stats.accuracy + '<small>%</small>') + '</div><div class="stat-hint">答对 ' + stats.correct + ' 次</div></div>' +
          '<div class="stat-card"><div class="stat-label">已掌握</div><div class="stat-value">' + stats.masteredChapters + '<small>/ ' + stats.totalChapters + '</small></div><div class="stat-hint">知识清单章节</div></div>' +
          '<div class="stat-card"><div class="stat-label">错题 / 收藏</div><div class="stat-value">' + wrongCount + '<small>/ ' + favoriteCount + '</small></div><div class="stat-hint">道题</div></div>' +
        '</div>' +

        '<section class="section">' +
          '<div class="section-head"><div><h2 class="section-title">最近 7 天</h2><p class="section-sub">柱高表示当天作答的客观题数</p></div></div>' +
          '<div class="chart-card">' +
            '<div class="chart-head"><strong>刷题节奏</strong><span>目标：每天 ' + DAILY_GOAL + ' 题</span></div>' +
            '<div class="week-chart">' + weekBars + '</div>' +
          '</div>' +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head"><div><h2 class="section-title">五模块正确率</h2><p class="section-sub">正确率低且题量大的模块，优先补</p></div></div>' +
          '<div class="module-stats">' + moduleStats + '</div>' +
        '</section>' +

        (history.length
          ? '<section class="section">' +
              '<div class="section-head"><div><h2 class="section-title">最近记录</h2><p class="section-sub">保留最近 30 次练习与模考</p></div></div>' +
              '<div class="history-list">' + historyRows + '</div>' +
            '</section>'
          : '') +

        '<section class="section">' +
          '<div class="section-head"><div><h2 class="section-title">云同步</h2><p class="section-sub">电脑和手机自动同步，不需要手动导入导出</p></div></div>' +
          renderSyncCard() +
        '</section>' +

        '<section class="section">' +
          '<div class="section-head"><div><h2 class="section-title">设置</h2><p class="section-sub">主题与学习数据</p></div></div>' +
          '<div class="settings-card">' +
            '<div class="setting-row">' +
              '<div class="setting-main"><span class="setting-title">外观</span><span class="setting-desc">夜间复习可以切换到深色主题</span></div>' +
              '<div class="theme-options">' +
                '<button type="button" class="' + (store.settings.theme === 'light' ? 'is-active' : '') + '" data-action="theme-choice" data-theme-choice="light">浅色</button>' +
                '<button type="button" class="' + (store.settings.theme === 'dark' ? 'is-active' : '') + '" data-action="theme-choice" data-theme-choice="dark">深色</button>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="setting-row" data-action="export-data">' +
              '<span class="setting-main"><span class="setting-title">导出学习数据</span><span class="setting-desc">下载一个 JSON 备份文件，可在其他设备导入</span></span>' +
              icon('download', 'icon-sm') +
            '</button>' +
            '<button type="button" class="setting-row" data-action="import-data">' +
              '<span class="setting-main"><span class="setting-title">导入备份</span><span class="setting-desc">导入到当前设备；会覆盖本机当前进度，操作前会二次确认</span></span>' +
              icon('upload', 'icon-sm') +
            '</button>' +
            '<button type="button" class="setting-row" data-action="reset-data">' +
              '<span class="setting-main"><span class="setting-title" style="color:var(--danger)">重置学习数据</span><span class="setting-desc">清空进度、错题、收藏和记录，不影响题库</span></span>' +
              icon('trash', 'icon-sm') +
            '</button>' +
          '</div>' +
        '</section>' +

        '<div class="about-card">' +
          '<strong>关于题目</strong>' +
          '共 ' + PAPERS.length + ' 套卷与 ' + BANK_QUESTIONS.length + ' 道章节题（其中 ' + getRealExamQuestions().length + ' 道各地真题），合计 ' + ALL_QUESTIONS.length + ' 道题（其中客观题 ' + ALL_OBJECTIVE.length + ' 道）；题目与解析来自本地《教育综合》自编资料及公开的各地教师招聘/特岗考试考题整理，真题均标注出处。' +
          '本工具不是官方发布，考试信息与题型以正式公告、准考证和试卷为准。' +
        '</div>' +
        '<div class="about-card">' +
          '<strong>数据说明</strong>' +
          '未开启云同步时，所有学习数据只保存在当前浏览器的本地存储中，不会上传。开启 GitHub 云同步后，进度会保存到你 GitHub 账号下的一个 secret Gist 中，方便电脑和手机自动合并；令牌只保存在当前设备。浏览器清理站点数据或更换设备后，本地数据会丢失，建议保留同步或定期“导出学习数据”。' +
        '</div>' +

        '<div class="footnote">教综备考 · 萧山技师学院 02 岗 · 复习工具</div>' +
      '</div>';
  }

  /* ---------------------------------------------------------
     开始一场练习 / 考试
     --------------------------------------------------------- */

  function attemptId() {
    return 'attempt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  }

  function cloneAnswerValue(value) {
    return Array.isArray(value) ? value.slice() : value;
  }

  function enterQuiz(quiz) {
    closeModal(true);
    state.view = 'practice';
    state.quiz = quiz;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  function createBaseQuiz(opts) {
    return {
      id: attemptId(),
      mode: opts.mode,
      title: opts.title,
      shortTitle: opts.shortTitle || opts.title,
      subtitle: opts.subtitle || '',
      paperId: opts.paperId || null,
      minutes: opts.minutes || null,
      source: opts.source || null,
      questions: opts.questions.slice(),
      index: 0,
      answers: {},
      checked: new Set(),
      recorded: new Set(),
      startedAt: Date.now(),
      deadline: opts.mode === 'exam' && opts.minutes ? Date.now() + opts.minutes * 60 * 1000 : null,
      selfScores: {},
      finished: false,
      result: null
    };
  }

  function startPracticeSet(questions, title, subtitle, source) {
    if (!questions || !questions.length) {
      toast('当前没有可用的题目', 'error');
      return;
    }
    const uniqueQuestions = uniqueBy(questions, function (q) { return q.id; });
    const ids = uniqueQuestions.map(function (q) { return q.id; });
    enterQuiz(createBaseQuiz({
      mode: 'practice',
      title: title || '专项练习',
      subtitle: subtitle || '立即判题看解析',
      questions: uniqueQuestions,
      source: source || { kind: 'set', ids: ids, title: title || '专项练习', subtitle: subtitle || '' }
    }));
  }

  function startRandomPractice() {
    const questions = pickQuestions(ALL_OBJECTIVE, Math.min(20, ALL_OBJECTIVE.length));
    startPracticeSet(questions, '随机 20 题', '从全题库抽取，立即判题', null);
  }

  function startDailyPractice() {
    const questions = dailyQuestions();
    startPracticeSet(questions, '今日一练', '每天 10 题，保持手感', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: '今日一练',
      subtitle: '每天 10 题，保持手感'
    });
  }

  function startTypePractice(type) {
    const label = TYPE_LABEL[type] || '题型';
    const pool = ALL_OBJECTIVE.filter(function (q) { return q.type === type; });
    const questions = pickQuestions(pool, Math.min(20, pool.length));
    startPracticeSet(questions, label + '专项', '共 ' + questions.length + ' 题 · 立即判题', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: label + '专项',
      subtitle: '共 ' + questions.length + ' 题 · 立即判题'
    });
  }

  function startModulePractice(moduleId) {
    const mod = MODULE_MAP[String(moduleId)];
    const pool = getModuleObjectiveQuestions(moduleId);
    if (!mod || !pool.length) {
      toast('这个模块暂时没有客观题', 'error');
      return;
    }
    const questions = pickQuestions(pool, Math.min(15, pool.length));
    startPracticeSet(questions, (mod.name || '模块') + ' · 专项练习', '共 ' + questions.length + ' 题 · 立即判题', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: (mod.name || '模块') + ' · 专项练习',
      subtitle: '共 ' + questions.length + ' 题 · 立即判题'
    });
  }

  function startBankPractice() {
    if (!BANK_QUESTIONS.length) {
      toast('章节题库还没有加载', 'error');
      return;
    }
    const questions = pickQuestions(BANK_QUESTIONS, Math.min(30, BANK_QUESTIONS.length));
    startPracticeSet(questions, '五模块章节练习', '共 ' + questions.length + ' 题 · 覆盖五模块考点', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: '五模块章节练习',
      subtitle: '共 ' + questions.length + ' 题 · 覆盖五模块考点'
    });
  }

  function startRealPractice() {
    const pool = getRealExamQuestions();
    if (!pool.length) {
      toast('真题还没有加载', 'error');
      return;
    }
    const questions = pickQuestions(pool, Math.min(20, pool.length));
    startPracticeSet(questions, '各地真题', '共 ' + pool.length + ' 道公开真题 · 随机 20 题 · 每题标注出处', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: '各地真题',
      subtitle: '共 ' + pool.length + ' 道公开真题 · 每题标注出处'
    });
  }

  function startWrongPractice() {
    const list = getWrongQuestions().filter(function (item) { return isObjectiveType(item.question.type); });
    if (!list.length) {
      toast('错题本还是空的，先去刷几题吧', 'info');
      return;
    }
    const questions = list.map(function (item) { return item.question; });
    startPracticeSet(questions, '错题重练', '共 ' + questions.length + ' 道错题', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: '错题重练',
      subtitle: '共 ' + questions.length + ' 道错题'
    });
  }

  function startFavoritePractice() {
    const list = getFavoriteQuestions().filter(function (item) { return isObjectiveType(item.question.type); });
    if (!list.length) {
      toast('收藏里还没有客观题', 'info');
      return;
    }
    const questions = list.map(function (item) { return item.question; });
    startPracticeSet(questions, '收藏重练', '共 ' + questions.length + ' 道收藏题', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: '收藏重练',
      subtitle: '共 ' + questions.length + ' 道收藏题'
    });
  }

  function startOneQuestion(qid) {
    const q = QUESTION_MAP[qid];
    if (!q || !isObjectiveType(q.type)) {
      toast('这道题暂不支持单独重练', 'info');
      return;
    }
    startPracticeSet([q], '单题重练', q.typeLabel, {
      kind: 'set',
      ids: [q.id],
      title: '单题重练',
      subtitle: q.typeLabel
    });
  }

  function buildPaperQuiz(paper, mode) {
    const questions = mode === 'exam' ? paper.questions.slice() : paper.objectiveQuestions.slice();
    if (!questions.length) {
      toast('这套卷没有可作答的题目', 'error');
      return;
    }
    return createBaseQuiz({
      mode: mode,
      title: paper.title,
      shortTitle: paper.shortTitle || paper.title,
      subtitle: mode === 'exam'
        ? '限时 ' + paper.minutes + ' 分钟 · ' + paper.questionCount + ' 题'
        : '客观题 ' + questions.length + ' 题 · 立即判题',
      paperId: paper.id,
      minutes: mode === 'exam' ? paper.minutes : null,
      questions: questions,
      source: { kind: 'paper', paperId: paper.id, mode: mode }
    });
  }

  function startPaperQuiz(paperId, mode) {
    const paper = PAPER_MAP[String(paperId)];
    if (!paper) {
      toast('没有找到这套试卷', 'error');
      return;
    }
    const quiz = buildPaperQuiz(paper, mode === 'exam' ? 'exam' : 'practice');
    if (quiz) enterQuiz(quiz);
  }

  function openPaperStart(paperId) {
    const paper = PAPER_MAP[String(paperId)];
    if (!paper) return;
    const subjective = paper.subjectiveCount > 0;
    const body =
      '<div class="modal-mode-list">' +
        '<button type="button" class="modal-mode" data-start-paper-mode="exam" data-paper-id="' + esc(paper.id) + '">' +
          '<span class="modal-mode-icon">' + icon('timer') + '</span>' +
          '<span><strong>模拟考试</strong><small>' + paper.questionCount + ' 题' + (subjective ? '，含主观题自评' : '') + ' · 限时 ' + paper.minutes + ' 分钟 · 交卷后统一评分</small></span>' +
        '</button>' +
        (paper.objectiveCount
          ? '<button type="button" class="modal-mode" data-start-paper-mode="practice" data-paper-id="' + esc(paper.id) + '">' +
              '<span class="modal-mode-icon">' + icon('play') + '</span>' +
              '<span><strong>只练客观题</strong><small>' + paper.objectiveCount + ' 题 · 立即判题看解析 · 不限时</small></span>' +
            '</button>'
          : '') +
      '</div>';
    const descText = paper.description || paper.subtitle || '';
    openModal({
      title: paper.title,
      desc: descText + (/满分/.test(descText) ? '' : ' · 满分 ' + formatScore(paper.totalScore) + ' 分'),
      body: body
    });
  }

  function openMockExam() {
    const paper = PAPERS.find(function (p) { return p.kind === '模拟考试' || /模拟/.test(p.title); }) || PAPERS[0];
    if (!paper) {
      toast('还没有可用试卷', 'error');
      return;
    }
    openPaperStart(paper.id);
  }

  /* ---------------------------------------------------------
     计时器
     --------------------------------------------------------- */

  function getQuizRemainingSeconds(quiz) {
    if (!quiz) return 0;
    if (quiz.mode === 'exam') {
      return Math.max(0, Math.floor(((quiz.deadline || 0) - Date.now()) / 1000));
    }
    return Math.max(0, Math.floor((Date.now() - quiz.startedAt) / 1000));
  }

  function formatQuizTimer(quiz) {
    if (!quiz) return '00:00';
    if (quiz.mode === 'exam') return formatClock(getQuizRemainingSeconds(quiz));
    return formatClock(getQuizRemainingSeconds(quiz));
  }

  function updateQuizTimerDisplay() {
    const quiz = state.quiz;
    if (!quiz || quiz.finished) return;
    const text = document.getElementById('quiz-timer-text');
    const timer = document.getElementById('quiz-timer');
    if (!text) return;
    const seconds = getQuizRemainingSeconds(quiz);
    text.textContent = formatClock(seconds);
    if (timer && quiz.mode === 'exam') {
      timer.classList.toggle('is-danger', seconds <= 300);
    }
    if (quiz.mode === 'exam' && seconds <= 0) {
      closeModal(true);
      finishQuiz({ auto: true });
    }
  }

  /* ---------------------------------------------------------
     做题页
     --------------------------------------------------------- */

  function renderQuiz(main) {
    if (state.quiz && state.quiz.result) {
      main.innerHTML = renderResult();
      return;
    }
    main.innerHTML = renderQuestionPage();
  }

  function currentQuestion() {
    if (!state.quiz) return null;
    return state.quiz.questions[state.quiz.index] || null;
  }

  function hasAnswer(question, quiz) {
    const value = quiz.answers[question.id];
    if (Array.isArray(value)) return value.length > 0;
    return value != null && String(value).trim() !== '';
  }

  function countAnswered(quiz) {
    return quiz.questions.filter(function (q) { return hasAnswer(q, quiz); }).length;
  }

  function renderQuestionPage() {
    const quiz = state.quiz;
    const q = currentQuestion();
    if (!q) return '<div class="quiz-page"><div class="empty-state">题目加载失败</div></div>';

    const total = quiz.questions.length;
    const progress = total ? Math.round(((quiz.index + 1) / total) * 100) : 0;
    const checked = quiz.mode === 'practice' && quiz.checked.has(q.id);
    const favorite = !!store.favorites[q.id];
    const timerSeconds = getQuizRemainingSeconds(quiz);

    return '' +
      '<div class="quiz-top">' +
        '<div class="quiz-top-inner">' +
          '<button type="button" class="icon-button" data-action="quiz-exit" aria-label="退出本次练习" title="退出">' + icon('arrow-left') + '</button>' +
          '<div class="quiz-top-title">' +
            '<strong>' + esc(quiz.shortTitle || quiz.title) + '</strong>' +
            '<small>' + (quiz.mode === 'exam' ? '模拟考试 · 交卷后评分' : '练习模式 · 立即看解析') + (quiz.subtitle ? ' · ' + esc(quiz.subtitle) : '') + '</small>' +
          '</div>' +
          '<span class="quiz-timer' + (quiz.mode === 'exam' && timerSeconds <= 300 ? ' is-danger' : '') + '" id="quiz-timer">' +
            icon('clock', 'icon-sm') + '<span id="quiz-timer-text">' + formatClock(timerSeconds) + '</span>' +
          '</span>' +
          (quiz.mode === 'exam'
            ? '<button type="button" class="btn btn-soft btn-xs" data-action="quiz-palette">答题卡</button>' +
              '<button type="button" class="btn btn-primary btn-xs" data-action="quiz-submit">交卷</button>'
            : '') +
        '</div>' +
        '<div class="quiz-progress-rail"><span class="quiz-progress-fill" style="width:' + progress + '%"></span></div>' +
      '</div>' +
      '<div class="quiz-page">' +
        '<div class="quiz-context">' +
          '<div class="quiz-context-left">' +
            '<span class="badge">' + esc(q.typeLabel || TYPE_LABEL[q.type] || '') + '</span>' +
            '<span class="badge gray">' + esc(moduleNameForTag(q.tag)) + (q.tag && q.tag !== '综合' ? ' · ' + esc(q.tag) : '') + '</span>' +
            (q.source ? '<span class="badge gold">真题</span>' : '') +
            '<span class="quiz-index">第 ' + (quiz.index + 1) + ' / ' + total + ' 题</span>' +
            (q.paperShortTitle ? '<span class="quiz-index">· ' + esc(q.paperShortTitle) + '</span>' : '') +
          '</div>' +
          '<div class="quiz-context-right">' +
            (quiz.mode === 'exam' ? '<span class="quiz-index">' + (hasAnswer(q, quiz) ? '已作答' : '未作答') + '</span>' : '') +
            '<button type="button" class="icon-btn-plain star-button' + (favorite ? ' is-on' : '') + '" data-action="toggle-favorite" data-question="' + esc(q.id) + '" aria-label="' + (favorite ? '取消收藏' : '收藏本题') + '" title="' + (favorite ? '取消收藏' : '收藏本题') + '">' + icon('star') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="question-card">' +
          (q.material ? '<div class="question-material"><strong>材料</strong><br>' + nl2br(q.material) + '</div>' : '') +
          '<div class="question-stem">' + nl2br(q.stem || (q.material ? '请阅读材料并回答问题。' : '')) + '</div>' +
          (q.prompts && q.prompts.length
            ? '<div class="question-prompts">' + q.prompts.map(function (p) { return '<div class="question-prompt">' + nl2br(p) + '</div>'; }).join('') + '</div>'
            : '') +
          renderSourceBlock(q) +
          (isObjectiveType(q.type)
            ? renderOptions(q, quiz, checked)
            : renderSubjectiveArea(q, quiz)) +
          (quiz.mode === 'practice' && isObjectiveType(q.type) && checked ? renderFeedback(q, quiz) : '') +
        '</div>' +
        renderQuizActions(q, quiz, checked) +
        '<div class="quiz-note">' +
          (quiz.mode === 'exam'
            ? '交卷后统一评分；主观题可对照参考答案自评。答题卡可随时查看作答进度。'
            : '选择后立即判题，做错的题会自动收进错题本。答完所有题目后生成本轮报告。') +
        '</div>' +
      '</div>';
  }

  function renderOptions(q, quiz, checked) {
    const selected = quiz.answers[q.id];
    const selectedKeys = Array.isArray(selected) ? selected.slice() : (selected ? [selected] : []);
    const correctKeys = q.type === 'multi'
      ? String(q.answer || '').split('')
      : [String(q.answer || '')];
    const classes = ['options'];
    if (q.type === 'multi') classes.push('is-multi');
    if (q.type === 'judge') classes.push('is-judge');

    return '<div class="' + classes.join(' ') + '">' +
      q.options.map(function (opt) {
        const isSelected = selectedKeys.indexOf(String(opt.key)) >= 0;
        const isCorrectKey = correctKeys.indexOf(String(opt.key)) >= 0;
        let cls = 'option';
        if (isSelected) cls += ' is-selected';
        if (checked) {
          if (isCorrectKey) cls += ' is-correct';
          else if (isSelected) cls += ' is-wrong';
          else cls += ' is-dim';
        }
        const disabled = checked ? ' disabled' : '';
        return '<button type="button" class="' + cls + '" data-option-key="' + esc(opt.key) + '"' + disabled + '>' +
          '<span class="option-key">' + esc(opt.key) + '</span>' +
          '<span class="option-text">' + nl2br(opt.text) + '</span>' +
        '</button>';
      }).join('') +
    '</div>' +
    (q.type === 'multi' && !checked ? '<div class="answer-hint">多选题：选出所有正确答案，再点“提交答案”。</div>' : '') +
    (q.type === 'judge' && !checked && quiz.mode === 'practice' ? '<div class="answer-hint">点击后立即判题。</div>' : '');
  }

  function renderFeedback(q, quiz) {
    const value = quiz.answers[q.id];
    const correct = isCorrectAnswer(q, value);
    return '<div class="feedback ' + (correct ? 'is-correct' : 'is-wrong') + '">' +
      '<div class="feedback-title">' + icon(correct ? 'check-circle' : 'x-circle', 'icon-sm') + (correct ? '回答正确' : '回答错误，已收进错题本') + '</div>' +
      '<div class="feedback-answer">正确答案：<strong>' + esc(correctAnswerDisplay(q)) + '</strong></div>' +
      (q.explanation ? '<div class="feedback-exp">' + nl2br(q.explanation) + '</div>' : '') +
    '</div>';
  }

  function renderSubjectiveArea(q, quiz) {
    const value = quiz.answers[q.id] || '';
    return '<div class="subjective-area">' +
      '<div class="subjective-label"><span>我的作答（选填，交卷后对照参考答案自评）</span><span data-answer-count="' + esc(q.id) + '">' + String(value).length + ' 字</span></div>' +
      '<textarea class="answer-input" data-answer-input="' + esc(q.id) + '" placeholder="在这里写下答题要点，也可以先在纸上作答…" spellcheck="false">' + esc(value) + '</textarea>' +
    '</div>';
  }

  function renderQuizActions(q, quiz, checked) {
    if (quiz.mode === 'exam') {
      return '<div class="quiz-actions">' +
        '<button type="button" class="btn btn-outline" data-action="quiz-prev"' + (quiz.index === 0 ? ' disabled' : '') + '>' + icon('arrow-left', 'icon-sm') + '上一题</button>' +
        '<div class="quiz-actions-right">' +
          (quiz.index === quiz.questions.length - 1
            ? '<button type="button" class="btn btn-primary" data-action="quiz-submit">交卷并评分' + icon('check', 'icon-sm') + '</button>'
            : '<button type="button" class="btn btn-primary" data-action="quiz-next">下一题' + icon('arrow-right', 'icon-sm') + '</button>') +
        '</div>' +
      '</div>';
    }

    if (checked) {
      return '<div class="quiz-actions">' +
        '<div class="quiz-actions-right">' +
          (quiz.index === quiz.questions.length - 1
            ? '<button type="button" class="btn btn-accent" data-action="quiz-next">查看本轮结果' + icon('check', 'icon-sm') + '</button>'
            : '<button type="button" class="btn btn-primary" data-action="quiz-next">下一题' + icon('arrow-right', 'icon-sm') + '</button>') +
        '</div>' +
      '</div>';
    }

    if (q.type === 'multi') {
      const selected = quiz.answers[q.id];
      const hasSelection = Array.isArray(selected) && selected.length > 0;
      return '<div class="quiz-actions">' +
        '<div class="quiz-actions-right">' +
          '<button type="button" class="btn btn-primary" data-action="quiz-submit-answer"' + (hasSelection ? '' : ' disabled') + '>提交答案' + icon('check', 'icon-sm') + '</button>' +
        '</div>' +
      '</div>';
    }

    return '';
  }

  /* ---------------------------------------------------------
     答题交互
     --------------------------------------------------------- */

  function handleOptionClick(key) {
    const quiz = state.quiz;
    const q = currentQuestion();
    if (!quiz || !q || !isObjectiveType(q.type)) return;
    if (quiz.mode === 'practice' && quiz.checked.has(q.id)) return;

    if (q.type === 'multi') {
      let values = Array.isArray(quiz.answers[q.id]) ? quiz.answers[q.id].slice() : [];
      const idx = values.indexOf(key);
      if (idx >= 0) values.splice(idx, 1);
      else values.push(key);
      values.sort();
      quiz.answers[q.id] = values;
      renderKeepScroll();
      return;
    }

    quiz.answers[q.id] = key;
    if (quiz.mode === 'practice') {
      submitPracticeCurrent();
      return;
    }
    renderKeepScroll();
  }

  function submitPracticeCurrent() {
    const quiz = state.quiz;
    const q = currentQuestion();
    if (!quiz || !q || quiz.mode !== 'practice') return;
    if (q.type !== 'multi' && q.type !== 'single' && q.type !== 'judge') return;
    if (quiz.checked.has(q.id)) return;

    const value = q.type === 'multi'
      ? (Array.isArray(quiz.answers[q.id]) ? quiz.answers[q.id].slice() : [])
      : quiz.answers[q.id];

    if (q.type === 'multi' && (!Array.isArray(value) || !value.length)) {
      toast('请先选择选项', 'info');
      return;
    }
    if (!value || (Array.isArray(value) && !value.length)) {
      toast('请先选择答案', 'info');
      return;
    }

    const correct = isCorrectAnswer(q, value);
    quiz.checked.add(q.id);
    if (!quiz.recorded.has(q.id)) {
      recordObjective(q, correct, value);
      quiz.recorded.add(q.id);
    }
    renderKeepScroll();
  }

  function renderKeepScroll() {
    const y = window.scrollY;
    render();
    window.scrollTo({ top: y, behavior: 'auto' });
  }

  function advanceQuiz() {
    const quiz = state.quiz;
    if (!quiz) return;
    const q = currentQuestion();
    if (!q) return;

    if (quiz.mode === 'practice') {
      if (!quiz.checked.has(q.id)) {
        if (q.type === 'multi') {
          toast('请先提交答案', 'info');
        }
        return;
      }
      if (quiz.index >= quiz.questions.length - 1) {
        finishQuiz();
        return;
      }
    } else if (quiz.index >= quiz.questions.length - 1) {
      confirmSubmitExam();
      return;
    }

    quiz.index += 1;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
    updateQuizTimerDisplay();
  }

  function goPrevQuestion() {
    const quiz = state.quiz;
    if (!quiz || quiz.index <= 0) return;
    quiz.index -= 1;
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
    updateQuizTimerDisplay();
  }

  function confirmSubmitExam() {
    const quiz = state.quiz;
    if (!quiz) return;
    const unanswered = quiz.questions.filter(function (q) { return !hasAnswer(q, quiz); }).length;
    const message = unanswered > 0
      ? '还有 ' + unanswered + ' 题没有作答。交卷后将统一评分，且不能修改答案。'
      : '所有题目均已作答。交卷后将统一评分，且不能修改答案。';
    confirmDialog({
      title: '确认交卷？',
      message: message,
      confirmText: '交卷',
      cancelText: '继续检查'
    }).then(function (ok) {
      if (ok) finishQuiz();
    });
  }

  function finishQuiz(opts) {
    const quiz = state.quiz;
    if (!quiz || quiz.finished) return;
    quiz.finished = true;
    quiz.checked = quiz.checked || new Set();
    quiz.recorded = quiz.recorded || new Set();

    const objective = quiz.questions.filter(function (q) { return isObjectiveType(q.type); });
    const subjective = quiz.questions.filter(function (q) { return SUBJECTIVE_TYPES.has(q.type); });
    const answers = {};
    quiz.questions.forEach(function (q) {
      answers[q.id] = cloneAnswerValue(quiz.answers[q.id]);
    });

    const wrongQuestions = [];
    let objectiveScore = 0;
    let objectiveMax = 0;
    let objectiveCorrect = 0;

    objective.forEach(function (q) {
      const value = answers[q.id];
      const correct = isCorrectAnswer(q, value);
      objectiveMax += q.score;
      if (correct) {
        objectiveScore += q.score;
        objectiveCorrect += 1;
      } else {
        wrongQuestions.push({ question: q, userValue: value });
      }
      if (quiz.mode === 'exam') {
        recordObjective(q, correct, value, true);
      }
    });

    const subjectiveMax = subjective.reduce(function (sum, q) { return sum + q.score; }, 0);
    const selfScores = {};
    subjective.forEach(function (q) { selfScores[q.id] = 0; });
    const accuracy = objective.length ? Math.round((objectiveCorrect / objective.length) * 100) : 0;
    const wrongCount = objective.length - objectiveCorrect;
    const durationSec = Math.max(1, Math.round((Date.now() - quiz.startedAt) / 1000));
    const totalScore = objectiveScore;
    const maxScore = objectiveMax + (quiz.mode === 'exam' ? subjectiveMax : 0);

    const result = {
      attemptId: quiz.id,
      mode: quiz.mode,
      title: quiz.title,
      subtitle: quiz.subtitle,
      paperId: quiz.paperId,
      minutes: quiz.minutes,
      questions: quiz.questions,
      answers: answers,
      wrongQuestions: wrongQuestions,
      subjective: subjective,
      objectiveScore: objectiveScore,
      objectiveMax: objectiveMax,
      subjectiveMax: subjectiveMax,
      selfScore: 0,
      selfScores: selfScores,
      totalScore: totalScore,
      maxScore: maxScore,
      correctCount: objectiveCorrect,
      wrongCount: wrongCount,
      total: objective.length,
      objectiveCount: objective.length,
      subjectiveCount: subjective.length,
      accuracy: accuracy,
      durationSec: durationSec,
      source: quiz.source,
      startedAt: quiz.startedAt,
      finishedAt: Date.now(),
      autoSubmitted: !!(opts && opts.auto)
    };

    quiz.selfScores = selfScores;
    quiz.result = result;

    addHistory({
      attemptId: quiz.id,
      mode: quiz.mode,
      title: quiz.title,
      paperId: quiz.paperId,
      date: Date.now(),
      totalScore: totalScore,
      maxScore: maxScore,
      objectiveScore: objectiveScore,
      objectiveMax: objectiveMax,
      subjectiveMax: subjectiveMax,
      selfScore: 0,
      selfScores: selfScores,
      correct: objectiveCorrect,
      wrong: wrongCount,
      total: objective.length,
      accuracy: accuracy,
      durationSec: durationSec,
      source: quiz.source
    });

    saveStore();
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();

    if (opts && opts.auto) toast('时间到，已自动交卷', 'info');
  }

  /* ---------------------------------------------------------
     结果页
     --------------------------------------------------------- */

  function getResultModuleBreakdown(result) {
    const map = {};
    result.questions.filter(function (q) { return isObjectiveType(q.type); }).forEach(function (q) {
      const id = moduleIdForTag(q.tag);
      if (!map[id]) map[id] = { total: 0, correct: 0 };
      map[id].total += 1;
      if (isCorrectAnswer(q, result.answers[q.id])) map[id].correct += 1;
    });
    return MODULES.filter(function (mod) { return map[String(mod.id)]; }).map(function (mod) {
      const id = String(mod.id);
      const item = map[id];
      return {
        name: mod.name || mod.shortName,
        total: item.total,
        correct: item.correct,
        accuracy: item.total ? Math.round((item.correct / item.total) * 100) : 0
      };
    });
  }

  function renderSelfEvalCard(q, result) {
    const score = Number(result.selfScores[q.id]) || 0;
    const answer = result.answers[q.id];
    const answerText = Array.isArray(answer) ? answer.join('\n') : (answer || '');
    return '' +
      '<div class="self-eval-card" data-self-eval-card="' + esc(q.id) + '">' +
        '<div class="self-eval-head">' +
          '<div class="self-eval-stem"><span class="self-eval-stem-text">' + esc(q.stem || '请阅读材料并回答问题。') + '</span></div>' +
          '<span class="badge gold">' + esc(q.typeLabel || TYPE_LABEL[q.type] || '') + ' · ' + formatScore(q.score) + ' 分</span>' +
        '</div>' +
        (q.material
          ? '<details class="answer-details"><summary>查看材料</summary><div class="answer-content">' + esc(q.material) + '</div></details>'
          : '') +
        (q.prompts && q.prompts.length
          ? '<details class="answer-details"><summary>查看问题</summary><div class="answer-content">' + q.prompts.map(function (p) { return esc(p); }).join('\n') + '</div></details>'
          : '') +
        (String(answerText).trim()
          ? '<details class="answer-details"><summary>我的作答</summary><div class="answer-content">' + esc(answerText) + '</div></details>'
          : '') +
        '<details class="answer-details"><summary>查看参考答案与评分要点</summary><div class="answer-content">' + esc(q.answer || '') + '</div></details>' +
        '<div class="self-eval-score">' +
          '<span>自评得分</span>' +
          '<input type="range" min="0" max="' + q.score + '" step="0.5" value="' + score + '" data-self-eval="' + esc(q.id) + '" aria-label="给第 ' + esc(q.id) + ' 题自评得分">' +
          '<output data-self-eval-output="' + esc(q.id) + '">' + formatScore(score) + ' / ' + formatScore(q.score) + ' 分</output>' +
        '</div>' +
      '</div>';
  }

  function renderResult() {
    const quiz = state.quiz;
    const r = quiz.result;
    const isExam = r.mode === 'exam';
    const ringValue = isExam ? formatScore(r.totalScore) : r.accuracy + '%';
    const unit = isExam ? '/ ' + formatScore(r.maxScore) + ' 分' : '本轮正确率';
    const ringPct = isExam
      ? (r.maxScore ? Math.max(0, Math.min(100, (r.totalScore / r.maxScore) * 100)) : 0)
      : r.accuracy;

    return '' +
      '<div class="result-page">' +
        '<div class="quiz-top">' +
          '<div class="quiz-top-inner">' +
            '<button type="button" class="icon-button" data-action="result-home" aria-label="返回首页" title="返回首页">' + icon('arrow-left') + '</button>' +
            '<div class="quiz-top-title"><strong>' + esc(r.title) + '</strong><small>练习报告</small></div>' +
            '<span class="badge green">已完成</span>' +
          '</div>' +
        '</div>' +
        '<div class="quiz-page">' +
          '<section class="result-hero">' +
            '<div class="result-copy">' +
              '<div class="result-kicker">' + (isExam ? 'MOCK EXAM COMPLETE' : 'PRACTICE COMPLETE') + '</div>' +
              '<h2 class="result-title">' + (isExam ? '模拟考试完成' : '本轮练习完成') + '</h2>' +
              '<p class="result-sub">' +
                (isExam ? '共 ' + r.questions.length + ' 题，限时 ' + (r.minutes || 0) + ' 分钟，用时 ' + formatClock(r.durationSec) + '。' : '共 ' + r.total + ' 题，用时 ' + formatClock(r.durationSec) + '。') +
                (isExam && r.subjectiveCount ? ' 请在下方为主观题自评，总分将实时更新。' : '') +
              '</p>' +
              '<div class="result-chips">' +
                '<span class="badge green">答对 ' + r.correctCount + ' 题</span>' +
                '<span class="badge red">答错 ' + r.wrongCount + ' 题</span>' +
                '<span class="badge">' + (isExam ? '客观正确率 ' : '正确率 ') + r.accuracy + '%</span>' +
                (r.autoSubmitted ? '<span class="badge gray">时间到自动交卷</span>' : '') +
              '</div>' +
              (isExam
                ? '<div class="result-score-lines" id="result-breakdown">' +
                    '<span>客观题：<b>' + formatScore(r.objectiveScore) + '</b> / ' + formatScore(r.objectiveMax) + ' 分</span>' +
                    '<span>主观题自评：<b id="result-self-line">' + formatScore(r.selfScore) + '</b> / ' + formatScore(r.subjectiveMax) + ' 分</span>' +
                    '<span>自评总分：<b id="result-total-line">' + formatScore(r.totalScore) + '</b> / ' + formatScore(r.maxScore) + ' 分</span>' +
                  '</div>'
                : '') +
              '<div class="result-actions">' +
                '<button type="button" class="btn btn-primary" data-action="retry-quiz">' + icon('refresh', 'icon-sm') + '再做一遍</button>' +
                (r.wrongCount ? '<button type="button" class="btn btn-soft" data-action="wrong-practice">' + icon('refresh-cw', 'icon-sm') + '错题重练</button>' : '') +
                '<button type="button" class="btn btn-outline" data-action="result-home">返回首页</button>' +
              '</div>' +
            '</div>' +
            '<div class="score-ring" id="result-ring" style="--pct:' + ringPct + '">' +
              '<div class="score-ring-inner">' +
                '<span class="score-value" id="result-score">' + esc(ringValue) + '</span>' +
                '<span class="score-unit" id="result-unit">' + esc(unit) + '</span>' +
              '</div>' +
            '</div>' +
          '</section>' +

          (r.subjectiveCount
            ? '<section class="section">' +
                '<div class="section-head">' +
                  '<div><h2 class="section-title">主观题自评</h2><p class="section-sub">对照参考答案，按点给自己打分，总分实时更新</p></div>' +
                '</div>' +
                '<div class="review-list">' + r.subjective.map(function (q) { return renderSelfEvalCard(q, r); }).join('') + '</div>' +
              '</section>'
            : '') +

          (r.objectiveCount
            ? '<section class="section">' +
                '<div class="section-head"><div><h2 class="section-title">模块表现</h2><p class="section-sub">本次作答的各模块正确率</p></div></div>' +
                '<div class="module-breakdown">' +
                  getResultModuleBreakdown(r).map(function (item) {
                    return '<div class="breakdown-row">' +
                      '<span class="breakdown-label">' + esc(item.name) + '</span>' +
                      '<span class="bar"><span style="width:' + item.accuracy + '%"></span></span>' +
                      '<span class="breakdown-value">' + item.correct + '/' + item.total + '</span>' +
                    '</div>';
                  }).join('') +
                '</div>' +
              '</section>'
            : '') +

          (r.wrongQuestions.length
            ? '<section class="section">' +
                '<div class="section-head"><div><h2 class="section-title">本轮错题</h2><p class="section-sub">' + r.wrongQuestions.length + ' 道，点击展开解析</p></div></div>' +
                '<div class="review-list">' + r.wrongQuestions.map(function (item) {
                  return renderReviewCard(item.question, 'result', null, item.userValue);
                }).join('') + '</div>' +
              '</section>'
            : '<section class="section"><div class="empty-state">' +
                '<span class="empty-icon">' + icon('check-circle', 'icon-lg') + '</span>' +
                '<strong>客观题全部答对</strong>' +
                '<p>本轮没有错题，状态不错。可以再来一套，或者去背一背主观题模板。</p>' +
              '</div></section>') +

          '<div class="footnote">' + (isExam ? '主观题自评分数会与客观题得分合并，仅作为个人复习参考。' : '练习结果仅用于个人复习，错题本会持续保留做错的题目。') + '</div>' +
        '</div>' +
      '</div>';
  }

  function updateResultScoreDisplay() {
    const quiz = state.quiz;
    if (!quiz || !quiz.result) return;
    const r = quiz.result;
    if (r.mode !== 'exam') return;

    let self = 0;
    r.subjective.forEach(function (q) { self += Number(r.selfScores[q.id]) || 0; });
    r.selfScore = Math.round(self * 10) / 10;
    r.totalScore = Math.round((r.objectiveScore + r.selfScore) * 10) / 10;

    const pct = r.maxScore ? Math.max(0, Math.min(100, (r.totalScore / r.maxScore) * 100)) : 0;
    const ring = document.getElementById('result-ring');
    const scoreEl = document.getElementById('result-score');
    const selfLine = document.getElementById('result-self-line');
    const totalLine = document.getElementById('result-total-line');
    if (ring) ring.style.setProperty('--pct', pct);
    if (scoreEl) scoreEl.textContent = formatScore(r.totalScore);
    if (selfLine) selfLine.textContent = formatScore(r.selfScore);
    if (totalLine) totalLine.textContent = formatScore(r.totalScore);
    updateHistoryRecord(r);
  }

  function retryCurrentQuiz() {
    const quiz = state.quiz;
    if (!quiz || !quiz.result) return;
    const source = quiz.result.source;
    if (source && source.kind === 'paper' && PAPER_MAP[source.paperId]) {
      startPaperQuiz(source.paperId, source.mode || 'practice');
      return;
    }
    if (source && source.kind === 'set' && Array.isArray(source.ids)) {
      const questions = source.ids.map(function (id) { return QUESTION_MAP[id]; }).filter(Boolean);
      startPracticeSet(questions, source.title || quiz.result.title, source.subtitle || quiz.result.subtitle, source);
      return;
    }
    startPracticeSet(quiz.result.questions.filter(function (q) { return isObjectiveType(q.type); }), quiz.result.title, quiz.result.subtitle, null);
  }

  function toggleFavorite(qid) {
    const q = QUESTION_MAP[qid];
    if (!q) return;
    if (store.favorites[qid]) {
      delete store.favorites[qid];
      toast('已取消收藏', 'info');
    } else {
      store.favorites[qid] = { addedAt: Date.now() };
      toast('已加入收藏', 'success');
    }
    saveStore();
    const starBtn = document.querySelector('.star-button[data-question="' + qid + '"]');
    if (starBtn) {
      const on = !!store.favorites[qid];
      starBtn.classList.toggle('is-on', on);
      starBtn.setAttribute('aria-label', on ? '取消收藏' : '收藏本题');
      starBtn.setAttribute('title', on ? '取消收藏' : '收藏本题');
    } else {
      rerenderKeepScroll();
    }
  }

  function openPalette() {
    const quiz = state.quiz;
    if (!quiz) return;
    const cells = quiz.questions.map(function (q, idx) {
      const answered = hasAnswer(q, quiz);
      return '<button type="button" class="palette-cell' + (answered ? ' is-answered' : '') + (idx === quiz.index ? ' is-current' : '') + '" data-question-jump="' + idx + '">' + (idx + 1) + '</button>';
    }).join('');
    openModal({
      title: '答题卡',
      desc: '已作答 ' + countAnswered(quiz) + ' / ' + quiz.questions.length + ' 题',
      body: '<div class="palette-grid">' + cells + '</div>' +
        '<div class="palette-legend">' +
          '<span><i class="legend-dot answered"></i>已作答</span>' +
          '<span><i class="legend-dot current"></i>当前题</span>' +
          '<span><i class="legend-dot"></i>未作答</span>' +
        '</div>',
      foot: '<button type="button" class="btn btn-soft" data-modal-close>继续作答</button>'
    });
  }

  /* ---------------------------------------------------------
     入口动作
     --------------------------------------------------------- */

  function startRandomReview() {
    const pool = [];
    MODULES.forEach(function (mod) {
      (mod.chapters || []).forEach(function (ch) {
        pool.push({ module: mod, chapter: ch });
      });
    });
    if (!pool.length) {
      toast('还没有可背诵的考点', 'error');
      return;
    }
    const unmastered = pool.filter(function (item) { return !store.chapters[item.chapter.id]; });
    const source = unmastered.length ? unmastered : pool;
    const pick = source[Math.floor(Math.random() * source.length)];
    const id = String(pick.chapter.id);

    state.quiz = null;
    state.view = 'knowledge';
    state.knowledgeModule = 'all';
    state.knowledgeQuery = '';
    state.cloze = true;
    store.settings.cloze = true;
    state.openChapters.clear();
    state.openChapters.add(id);
    saveStore();
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();

    toast('已抽到：' + (pick.chapter.no || '') + ' ' + (pick.chapter.title || ''), 'info');
    window.setTimeout(function () {
      const selector = '[data-chapter-id="' + String(id).replace(/"/g, '\\"') + '"]';
      const el = document.querySelector(selector);
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 90);
  }

  function startChapterPractice(chapterId) {
    const item = CHAPTER_MAP[String(chapterId)];
    const questions = questionsForTag(chapterId);
    if (!item || !questions.length) {
      toast('本章暂时没有客观题，可以直接背诵要点', 'info');
      return;
    }
    startPracticeSet(questions, (item.chapter.title || chapterId) + ' · 章节练习', '共 ' + questions.length + ' 题 · 立即判题', {
      kind: 'set',
      ids: questions.map(function (q) { return q.id; }),
      title: (item.chapter.title || chapterId) + ' · 章节练习',
      subtitle: '共 ' + questions.length + ' 题 · 立即判题'
    });
  }

  function toggleMastered(chapterId) {
    const id = String(chapterId);
    if (!CHAPTER_MAP[id]) return;
    if (store.chapters[id]) {
      delete store.chapters[id];
      toast('已取消“已掌握”标记', 'info');
    } else {
      store.chapters[id] = true;
      toast('已标记为掌握', 'success');
    }
    saveStore();
    rerenderKeepScroll();
  }

  function revealAllCloze(button) {
    const blanks = Array.prototype.slice.call(document.querySelectorAll('#knowledge-list .cloze'));
    if (!blanks.length) return;
    const allRevealed = blanks.every(function (b) { return b.classList.contains('is-revealed'); });
    blanks.forEach(function (b) { b.classList.toggle('is-revealed', !allRevealed); });
    if (button) button.textContent = allRevealed ? '全部显示' : '重新隐藏';
  }

  function exitQuiz() {
    const quiz = state.quiz;
    if (!quiz) return;
    if (quiz.finished) {
      navigate('home');
      return;
    }
    const isExam = quiz.mode === 'exam';
    const message = isExam
      ? '本次模拟考试尚未交卷，退出后作答不会保存。'
      : '本轮已作答 ' + countAnswered(quiz) + ' 题，退出后不会生成本轮报告；已提交题目的练习记录仍会保留。';
    confirmDialog({
      title: isExam ? '退出模拟考试？' : '退出本轮练习？',
      message: message,
      confirmText: '退出',
      cancelText: '继续作答',
      danger: isExam
    }).then(function (ok) {
      if (!ok) return;
      state.quiz = null;
      state.view = 'practice';
      window.scrollTo({ top: 0, behavior: 'auto' });
      render();
    });
  }

  function removeWrong(qid) {
    if (!store.wrong[qid]) return;
    delete store.wrong[qid];
    saveStore();
    rerenderKeepScroll();
    toast('已移出错题本', 'info');
  }

  function removeFavorite(qid) {
    if (!store.favorites[qid]) return;
    delete store.favorites[qid];
    saveStore();
    rerenderKeepScroll();
    toast('已取消收藏', 'info');
  }

  function exportData() {
    const exportStore = JSON.parse(JSON.stringify(store));
    exportStore.exportedAt = new Date().toISOString();
    exportStore.app = 'xsjz-jiaozong';
    const blob = new Blob([JSON.stringify(exportStore, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '教综备考数据-' + todayKey() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('学习数据已导出', 'success');
  }

  function importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);

    input.addEventListener('change', function () {
      const file = input.files && input.files[0];
      if (!file) {
        input.remove();
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        let parsed = null;
        try {
          parsed = JSON.parse(String(reader.result || ''));
        } catch (err) {
          toast('文件格式不正确，无法导入', 'error');
          input.remove();
          return;
        }
        if (!parsed || typeof parsed !== 'object' || (!parsed.days && !parsed.questionStats && !parsed.history && !parsed.chapters)) {
          toast('这不是有效的学习数据备份', 'error');
          input.remove();
          return;
        }
        confirmDialog({
          title: '导入备份？',
          message: '导入后将覆盖当前浏览器中的学习进度、错题、收藏和记录。' + (syncConfig.enabled ? ' 你已开启云同步，导入后本机数据还会与云端进度合并。' : ''),
          confirmText: '导入并覆盖',
          cancelText: '取消'
        }).then(function (ok) {
          input.remove();
          if (!ok) return;
          store = normalizeStore(parsed);
          pruneStaleWrongEntries();
          state.cloze = !!store.settings.cloze;
          state.openChapters.clear();
          state.quiz = null;
          state.wrongTab = 'wrong';
          state.view = 'me';
          saveStore();
          applyTheme(store.settings.theme);
          syncThemeControls();
          window.scrollTo({ top: 0, behavior: 'auto' });
          render();
          toast('备份已导入', 'success');
        });
      };
      reader.onerror = function () {
        toast('读取文件失败', 'error');
        input.remove();
      };
      reader.readAsText(file);
    });

    input.click();
  }

  function resetData() {
    confirmDialog({
      title: '重置全部学习数据？',
      message: '将清空刷题进度、错题本、收藏、已掌握标记、学习记录和今日统计，题库与外观主题不受影响。此操作不可撤销。' + (syncConfig.enabled ? ' 注意：云同步记录仍然保留，下一次同步可能把旧进度合并回来；要彻底清空请先断开同步并删除 GitHub 上的同步 Gist。' : ''),
      confirmText: '确认重置',
      cancelText: '取消',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      const theme = store.settings.theme;
      store = createDefaultStore();
      store.settings.theme = theme;
      state.cloze = false;
      state.openChapters.clear();
      state.quiz = null;
      state.knowledgeQuery = '';
      state.knowledgeModule = 'all';
      state.wrongTab = 'wrong';
      state.view = 'me';
      saveStore();
      applyTheme(theme);
      syncThemeControls();
      window.scrollTo({ top: 0, behavior: 'auto' });
      render();
      toast('学习数据已重置', 'info');
    });
  }

  /* ---------------------------------------------------------
     事件处理
     --------------------------------------------------------- */

  function handleAction(action, el) {
    switch (action) {
      case 'theme':
        setTheme(store.settings.theme === 'dark' ? 'light' : 'dark');
        break;
      case 'theme-choice':
        setTheme(el.dataset.themeChoice || 'light');
        break;
      case 'toggle-cloze':
        state.cloze = !state.cloze;
        store.settings.cloze = state.cloze;
        saveStore();
        rerenderKeepScroll();
        break;
      case 'clear-search':
        state.knowledgeQuery = '';
        {
          const input = document.getElementById('knowledge-search');
          if (input) {
            input.value = '';
            input.focus();
          }
          updateKnowledgeList(input);
        }
        break;
      case 'reveal-all':
        revealAllCloze(el);
        break;
      case 'knowledge-module':
        state.knowledgeModule = String(el.dataset.module || 'all');
        rerenderKeepScroll();
        break;
      case 'open-module':
        state.view = 'knowledge';
        state.knowledgeModule = String(el.dataset.module || 'all');
        state.knowledgeQuery = '';
        state.quiz = null;
        window.scrollTo({ top: 0, behavior: 'auto' });
        render();
        break;
      case 'toggle-mastered':
        toggleMastered(el.dataset.chapter);
        break;
      case 'practice-chapter':
        startChapterPractice(el.dataset.chapter);
        break;
      case 'random-practice':
        startRandomPractice();
        break;
      case 'daily-practice':
        startDailyPractice();
        break;
      case 'mock-exam':
        openMockExam();
        break;
      case 'wrong-practice':
        startWrongPractice();
        break;
      case 'bank-practice':
        startBankPractice();
        break;
      case 'real-practice':
        startRealPractice();
        break;
      case 'subjective-list':
        openSubjectiveList();
        break;
      case 'subjective-filter':
        setSubjectiveFilter(el.dataset.filter);
        break;
      case 'subjective-open':
        openSubjectiveQuestion(el.dataset.id);
        break;
      case 'subjective-toggle':
        state.subjectiveRevealed = !state.subjectiveRevealed;
        render();
        break;
      case 'subjective-prev':
        moveSubjective(-1);
        break;
      case 'subjective-next':
        moveSubjective(1);
        break;
      case 'random-review':
        startRandomReview();
        break;
      case 'type-practice':
        startTypePractice(el.dataset.type);
        break;
      case 'module-practice':
        startModulePractice(el.dataset.module);
        break;
      case 'practice-one':
        startOneQuestion(el.dataset.question);
        break;
      case 'wrong-tab':
        state.wrongTab = el.dataset.tab === 'favorite' ? 'favorite' : 'wrong';
        rerenderKeepScroll();
        break;
      case 'favorite-practice':
        startFavoritePractice();
        break;
      case 'remove-wrong':
        removeWrong(el.dataset.question);
        break;
      case 'remove-favorite':
        removeFavorite(el.dataset.question);
        break;
      case 'quiz-exit':
        exitQuiz();
        break;
      case 'quiz-next':
        advanceQuiz();
        break;
      case 'quiz-prev':
        goPrevQuestion();
        break;
      case 'quiz-submit-answer':
        submitPracticeCurrent();
        break;
      case 'quiz-submit':
        confirmSubmitExam();
        break;
      case 'quiz-palette':
        openPalette();
        break;
      case 'toggle-favorite':
        toggleFavorite(el.dataset.question);
        break;
      case 'result-home':
        navigate('home');
        break;
      case 'retry-quiz':
        retryCurrentQuiz();
        break;
      case 'export-data':
        exportData();
        break;
      case 'import-data':
        importData();
        break;
      case 'reset-data':
        resetData();
        break;
      case 'sync-setup':
        openSyncSetup();
        break;
      case 'sync-now':
        syncNow({ manual: true });
        break;
      case 'sync-disconnect':
        disconnectSync();
        break;
      case 'sync-connect':
        connectGitHubSync(document.getElementById('sync-token-input') ? document.getElementById('sync-token-input').value : '');
        break;
      default:
        break;
    }
  }

  function handleClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const backdrop = target.closest('[data-modal-backdrop]');
    if (backdrop && !target.closest('.modal')) {
      dismissModal();
      return;
    }

    const modalClose = target.closest('[data-modal-close]');
    if (modalClose) {
      dismissModal();
      return;
    }

    const confirmBtn = target.closest('[data-confirm]');
    if (confirmBtn) {
      resolveConfirm(confirmBtn.dataset.confirm === '1');
      return;
    }

    const nav = target.closest('[data-nav]');
    if (nav) {
      navigate(nav.dataset.nav || 'home');
      return;
    }

    const startMode = target.closest('[data-start-paper-mode]');
    if (startMode) {
      closeModal(true);
      startPaperQuiz(startMode.dataset.paperId, startMode.dataset.startPaperMode === 'exam' ? 'exam' : 'practice');
      return;
    }

    const jump = target.closest('[data-question-jump]');
    if (jump && state.quiz) {
      closeModal(true);
      state.quiz.index = Number(jump.dataset.questionJump) || 0;
      window.scrollTo({ top: 0, behavior: 'auto' });
      render();
      updateQuizTimerDisplay();
      return;
    }

    const cloze = target.closest('.cloze');
    if (cloze) {
      cloze.classList.toggle('is-revealed');
      return;
    }

    const optionBtn = target.closest('[data-option-key]');
    if (optionBtn) {
      handleOptionClick(optionBtn.dataset.optionKey);
      return;
    }

    const paperBtn = target.closest('[data-paper]');
    if (paperBtn) {
      openPaperStart(paperBtn.dataset.paper);
      return;
    }

    const actionEl = target.closest('[data-action]');
    if (actionEl) {
      handleAction(actionEl.dataset.action, actionEl);
    }
  }

  function handleInput(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (target.id === 'knowledge-search') {
      state.knowledgeQuery = target.value;
      updateKnowledgeList(target);
      return;
    }

    if (target.matches('[data-answer-input]') && state.quiz) {
      const qid = target.dataset.answerInput;
      state.quiz.answers[qid] = target.value;
      const count = document.querySelector('[data-answer-count="' + qid + '"]');
      if (count) count.textContent = target.value.length + ' 字';
      return;
    }

    if (target.matches('[data-self-eval]') && state.quiz && state.quiz.result) {
      const qid = target.dataset.selfEval;
      const q = state.quiz.questions.find(function (item) { return item.id === qid; });
      if (!q) return;
      const value = Math.max(0, Math.min(q.score, Number(target.value) || 0));
      state.quiz.result.selfScores[qid] = value;
      const output = document.querySelector('[data-self-eval-output="' + qid + '"]');
      if (output) output.textContent = formatScore(value) + ' / ' + formatScore(q.score) + ' 分';
      updateResultScoreDisplay();
    }
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      if (document.querySelector('.modal-backdrop')) {
        dismissModal();
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'Enter' && event.target && event.target.id === 'sync-token-input') {
      connectGitHubSync(event.target.value || '');
      event.preventDefault();
      return;
    }
    if (document.querySelector('.modal-backdrop')) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;

    const quiz = state.quiz;
    if (!quiz || quiz.finished) return;
    const q = currentQuestion();
    if (!q) return;

    if (q.options && q.options.length) {
      let idx = -1;
      const key = event.key.toLowerCase();
      if (/^[1-9]$/.test(key)) idx = Number(key) - 1;
      else if (/^[a-d]$/.test(key)) idx = key.charCodeAt(0) - 97;
      if (idx >= 0 && idx < q.options.length) {
        event.preventDefault();
        handleOptionClick(String(q.options[idx].key));
        return;
      }
    }

    if (event.key === 'Enter' && !(event.target instanceof Element && event.target.closest('button'))) {
      if (quiz.mode === 'practice') {
        if (quiz.checked.has(q.id)) {
          event.preventDefault();
          advanceQuiz();
        } else if (q.type === 'multi' && Array.isArray(quiz.answers[q.id]) && quiz.answers[q.id].length) {
          event.preventDefault();
          submitPracticeCurrent();
        }
      } else {
        event.preventDefault();
        advanceQuiz();
      }
    }
  }

  function handleToggle(event) {
    const details = event.target;
    if (!(details instanceof Element)) return;
    const card = details.closest('details.chapter-card');
    if (!card) return;
    const id = card.dataset.chapterId;
    if (!id) return;
    if (details.open) state.openChapters.add(id);
    else state.openChapters.delete(id);
  }

  function handleScroll() {
    const topbar = document.getElementById('topbar');
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 6);
  }

  function init() {
    applyTheme(store.settings.theme);
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    const main = document.getElementById('main');
    if (main) main.addEventListener('toggle', handleToggle, true);

    if (PAPERS.length === 0 && MODULES.length === 0) {
      if (main) {
        main.innerHTML = '<div class="empty-state" style="margin-top:40px">' +
          '<span class="empty-icon">' + icon('info', 'icon-lg') + '</span>' +
          '<strong>题库数据没有加载成功</strong>' +
          '<p>请确认 data/knowledge.js 与 data/papers.js 和 index.html 在同一个文件夹中。</p>' +
        '</div>';
      }
      return;
    }

    pruneStaleWrongEntries();
    render();
    handleScroll();
    initSync();

    try {
      const probe = '__jz_storage_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
    } catch (err) {
      window.setTimeout(function () {
        toast('当前浏览器禁止本地存储，学习进度可能无法保存', 'info');
      }, 700);
    }

    window.setInterval(updateQuizTimerDisplay, 500);

    window.addEventListener('beforeunload', function (event) {
      if (state.quiz && state.quiz.mode === 'exam' && !state.quiz.finished) {
        event.preventDefault();
        event.returnValue = '';
      }
    });

    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol) && !window.__JZ_SINGLE_FILE__) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* 本地静态打开时无需 PWA */ });
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

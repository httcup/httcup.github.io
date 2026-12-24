/* ==========================================================================
   xhxh.vip 书签后台 · 管理脚本
   --------------------------------------------------------------------------
   纯静态后台：不需要服务器，用 GitHub 令牌通过 Contents API 直接读写仓库里的
   json/pintree.json。所有改动先保存在浏览器内存（并自动存一份本地草稿），
   点「发布」才提交到 gh-pages 分支，GitHub Pages 随后自动重新部署。

   数据格式与前台 js/xh-home.js 完全一致：
     [{ "type":"folder", "title":"书签栏", "children":[
         { "type":"folder", "title":"…", "children":[…], "lock":"IA==" },   // lock = btoa(密码)
         { "type":"link", "title":"…", "url":"https://…" }
     ]}]
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 主题：脚本在 head 里同步执行，先定好深浅色避免闪烁 ---------- */
  var THEME_KEY = 'xh-theme';
  function applyTheme(dark) {
    document.documentElement.classList.toggle('dark', !!dark);
  }
  try {
    var savedTheme = localStorage.getItem(THEME_KEY);
    applyTheme(savedTheme ? savedTheme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) {}

  /* ---------- 常量 ---------- */
  var API_BASE = window.__ADMIN_API_BASE__ || 'https://api.github.com';
  var DEFAULTS = { owner: 'httcup', repo: 'httcup.github.io', branch: 'gh-pages', path: 'json/pintree.json', enginesPath: 'json/engines.json' };
  var CFG_KEY = 'xh-admin-config';
  var TOKEN_KEY = 'xh-admin-token';
  var IS_MAC = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

  var ICONS = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.09a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.09a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4.2l1.8 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>',
    folderFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 7a2 2 0 0 1 2-2h4.2l1.8 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>',
    folderPlus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4.2l1.8 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M12 11.5v5M9.5 14h5"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 6.6-1.6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    grip: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    listPlus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 6h10M4 12h10M4 18h6"/><path d="M18 11v8M14 15h8"/></svg>',
    external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-1.9h4"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4.2l1.8 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M9 13h6M12.5 10.5 15 13l-2.5 2.5"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.5 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a10.4 10.4 0 0 0 4.3-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.3L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.3L20 16"/><path d="M20 20v-4h-4"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l3 3"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></svg>',
    compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1 5.1-2.1Z"/></svg>',
    arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
    arrowDown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>'
  };

  /* ---------- 小工具 ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(name, cls) {
    var s = document.createElement('span');
    s.className = 'ico' + (cls ? ' ' + cls : '');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  }
  function show(node) { if (node) node.hidden = false; }
  function hide(node) { if (node) node.hidden = true; }
  function fmt(n) { return Number(n).toLocaleString('zh-CN'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDateTime(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function stamp() {
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function timeAgo(ts) {
    var diff = Date.now() - (ts || 0);
    if (diff < 0) diff = 0;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
    return Math.floor(diff / 86400000) + ' 天前';
  }

  /* ==========================================================================
     状态
     ========================================================================== */
  var state = {
    cfg: null,
    token: '',
    user: null,
    section: 'bookmarks', // 当前视图：bookmarks（书签分类）| engines（搜索引擎）
    data: null,          // 完整书签数组（与 pintree.json 同构）
    engines: [],         // 搜索引擎数组（与 engines.json 同构）
    sha: null,           // 书签数据远端 blob sha（发布时用于校验远端未变化）
    enginesSha: null,    // 搜索引擎配置远端 blob sha（文件不存在时为 null）
    baseDataJson: '',    // 最近一次与远端同步时的书签 JSON 字符串
    baseEnginesJson: '', // 最近一次与远端同步时的搜索引擎 JSON 字符串
    path: [],            // 当前所在分类的节点链（从根开始）
    expanded: new Set(), // 侧栏展开的分类节点
    selected: new Set(), // 当前分类里勾选的 link 节点
    undo: [],
    redo: [],
    query: '',           // 全局搜索关键词
    sidebarFilter: '',
    highlight: null,     // 需要闪烁定位的 link 节点
    dataDirty: false,
    enginesDirty: false,
    dirty: false,
    draftInfo: null
  };
  var dom = {};
  var draftTimer = null;
  var searchTimer = null;
  var treeTimer = null;

  /* ==========================================================================
     GitHub API
     ========================================================================== */
  function apiMsg(status, data) {
    var detail = data && data.message ? String(data.message) : '';
    if (status === 401) return 'GitHub 令牌无效或已过期（401），请重新填写令牌。';
    if (status === 403) {
      if (/rate limit/i.test(detail)) return 'GitHub API 请求过于频繁，请稍等几分钟再试。';
      return '没有操作权限（403）：请确认令牌对该仓库的 Contents 有 Read and write 权限。';
    }
    if (status === 404) return '找不到仓库或数据文件（404）：请检查仓库名、分支、文件路径，以及令牌是否有该仓库的访问权限。';
    if (status === 409) return '远端文件已被更新（409 冲突）。';
    if (status === 422) return 'GitHub 拒绝了这次提交（422）' + (detail ? '：' + detail : '。');
    return '请求失败（HTTP ' + status + '）' + (detail ? '：' + detail : '。');
  }

  function api(path, opts) {
    opts = opts || {};
    var headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Authorization': 'Bearer ' + state.token
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch(API_BASE + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!res.ok) {
          var err = new Error(apiMsg(res.status, data));
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    }, function () {
      throw new Error('网络请求失败，请检查网络连接后重试。');
    });
  }

  function repoPath() {
    return '/repos/' + encodeURIComponent(state.cfg.owner) + '/' + encodeURIComponent(state.cfg.repo);
  }
  function encodeRepoPath(path) {
    return String(path || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }
  function contentsUrl(path) {
    return repoPath() + '/contents/' + encodeRepoPath(path);
  }
  function fetchRawContents(url) {
    return fetch(url, {
      headers: {
        'Accept': 'application/vnd.github.raw+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Authorization': 'Bearer ' + state.token
      },
      cache: 'no-store'
    }).then(function (r) {
      if (!r.ok) {
        var err = new Error(apiMsg(r.status, null));
        err.status = r.status;
        throw err;
      }
      return r.text();
    }, function () {
      throw new Error('网络请求失败，请检查网络连接后重试。');
    });
  }

  /* 读取单个文本文件：先用 contents 元数据拿 sha 与 base64 内容；
     文件超过 1MB 时 contents 不再返回 content，退回 raw 接口。
     optional=true 时 404 视为「文件还不存在」（sha 为 null，text 为 null）。 */
  function fetchTextFile(path, optional) {
    var ref = '?ref=' + encodeURIComponent(state.cfg.branch);
    return api(contentsUrl(path) + ref).then(function (meta) {
      if (Array.isArray(meta)) throw new Error('数据路径指向的是一个文件夹，请填写完整的文件路径：' + path);
      if (!meta || !meta.sha) throw new Error('远端没有返回文件信息：' + path);
      var sha = meta.sha;
      if (meta.content && meta.encoding === 'base64') {
        return { sha: sha, text: decodeB64(meta.content) };
      }
      return fetchRawContents(contentsUrl(path) + ref).then(function (text) {
        return { sha: sha, text: text };
      });
    }, function (err) {
      if (optional && err && err.status === 404) return { sha: null, text: null };
      throw err;
    });
  }

  /* 读取远端：书签数据（必需）+ 搜索引擎配置（可选，缺失时用内置默认列表） */
  function loadRemote(cfg, token) {
    state.cfg = cfg;
    state.token = token;
    return api('/user').then(function (user) {
      state.user = user;
      return Promise.all([fetchTextFile(cfg.path, false), fetchTextFile(cfg.enginesPath, true)]);
    }).then(function (arr) {
      return {
        dataSha: arr[0].sha,
        dataText: arr[0].text,
        enginesSha: arr[1].sha,
        enginesText: arr[1].text
      };
    });
  }

  /* ---------- Base64 / UTF-8 ---------- */
  function decodeB64(b64) {
    var bin = atob(String(b64).replace(/\s+/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  function encodeB64(str) {
    var bytes = new TextEncoder().encode(str);
    var out = '';
    var CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(out);
  }

  /* ==========================================================================
     配置 / 令牌存储
     ========================================================================== */
  function loadCfg() {
    var cfg = { owner: DEFAULTS.owner, repo: DEFAULTS.repo, branch: DEFAULTS.branch, path: DEFAULTS.path, enginesPath: DEFAULTS.enginesPath, remember: true };
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          if (obj.owner) cfg.owner = String(obj.owner);
          if (obj.repo) cfg.repo = String(obj.repo);
          if (obj.branch) cfg.branch = String(obj.branch);
          if (obj.path) cfg.path = String(obj.path);
          if (obj.enginesPath) cfg.enginesPath = String(obj.enginesPath);
        }
      }
    } catch (e) {}
    return cfg;
  }
  function readStoredAuth() {
    var out = { token: '', remember: false };
    try {
      var lt = localStorage.getItem(TOKEN_KEY);
      if (lt) { out.token = lt; out.remember = true; return out; }
      var st = sessionStorage.getItem(TOKEN_KEY);
      if (st) { out.token = st; out.remember = false; }
    } catch (e) {}
    return out;
  }
  function saveAuth(cfg, token, remember) {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify({ owner: cfg.owner, repo: cfg.repo, branch: cfg.branch, path: cfg.path, enginesPath: cfg.enginesPath }));
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    } catch (e) {}
  }
  function clearAuth() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(CFG_KEY);
    } catch (e) {}
  }

  /* ==========================================================================
     数据解析与树操作
     ========================================================================== */
  function normalizeData(data) {
    function fix(node) {
      if (!node || typeof node !== 'object') return;
      if (typeof node.title !== 'string') node.title = node.title == null ? '' : String(node.title);
      if (node.type === 'folder') {
        if (!Array.isArray(node.children)) node.children = [];
        node.children.forEach(fix);
      } else if (node.type === 'link') {
        if (typeof node.url !== 'string') node.url = node.url == null ? '' : String(node.url);
      }
    }
    data.forEach(fix);
  }

  function parseData(text) {
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error('数据文件不是合法的 JSON：' + e.message);
    }
    if (data && !Array.isArray(data) && data.type === 'folder') data = [data];
    if (!Array.isArray(data) || !data.length || !data[0] || data[0].type !== 'folder' || !Array.isArray(data[0].children)) {
      throw new Error('数据文件格式不符合预期：顶层应为 [{ type: "folder", title: "书签栏", children: [...] }]。');
    }
    normalizeData(data);
    return data;
  }

  /* ---------- 搜索引擎配置 ---------- */
  function defaultEngines() {
    return normalizeEngines([
      { name: '本站', value: 'local' },
      { name: 'DeepSeek', value: 'https://chat.deepseek.com/?q=', copy: true },
      { name: '元宝', value: 'https://so.qq.com/isearch?query=' },
      { name: '豆包', value: 'https://www.doubao.com/chat/?q=', copy: true },
      { name: 'ChatGPT', value: 'https://chatgpt.com/?q=', copy: true },
      { name: '谷歌', value: 'https://www.google.com.hk/search?hl=zh-CN&q=' },
      { name: '必应', value: 'https://cn.bing.com/search?q=' },
      { name: '秘塔', value: 'https://metaso.cn/?q=' },
      { name: '百度', value: 'https://www.baidu.com/s?wd=' },
      { name: '影视', value: 'https://soupian.pro/search?key=' },
      { name: '懂片帝', value: 'https://dongpian1.com/session/new?prompt=' },
      { name: '微博', value: 'https://s.weibo.com/weibo/' },
      { name: '抖音', value: 'https://www.douyin.com/search/' },
      { name: 'B站', value: 'https://search.bilibili.com/all?keyword=' },
      { name: '小红书', value: 'https://www.xiaohongshu.com/search_result?keyword=' },
      { name: '下厨房', value: 'https://www.xiachufang.com/search/?keyword=' },
      { name: '香水时代', value: 'https://www.nosetime.com/search.php?x=0&y=0&word=' }
    ]);
  }
  /* 规整成统一结构：{ name, value, copy?, hidden? }，value 为 "local" 的「本站」固定在第一位，
     不可隐藏；字段顺序固定，保证序列化结果稳定（方便比较脏状态和生成干净的 diff） */
  function normalizeEngines(list) {
    var out = [], local = null;
    (Array.isArray(list) ? list : []).forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var name = String(it.name == null ? '' : it.name).trim();
      var value = String(it.value == null ? '' : it.value).trim();
      if (!name || !value) return;
      if (value === 'local') { if (!local) local = { name: name, value: 'local' }; return; }
      if (!/^https?:\/\/\S+$/i.test(value)) return;
      var o = { name: name, value: value };
      if (it.copy) o.copy = true;
      if (it.hidden) o.hidden = true;
      out.push(o);
    });
    if (!local) local = { name: '本站', value: 'local' };
    out.unshift(local);
    return out;
  }
  function serializeEngines(list) {
    return JSON.stringify(list, null, 2) + '\n';
  }
  function parseEngines(text) {
    if (text == null) return defaultEngines();
    var list;
    try {
      list = JSON.parse(text);
    } catch (e) {
      throw new Error('搜索引擎配置文件不是合法的 JSON：' + e.message);
    }
    if (!Array.isArray(list)) throw new Error('搜索引擎配置文件格式不符合预期：顶层应为数组');
    return normalizeEngines(list);
  }
  function engineIsLocal(e) { return !!e && e.value === 'local'; }

  function rootFolder() { return state.data[0]; }
  function currentFolder() { return state.path[state.path.length - 1] || rootFolder(); }
  function pathTitles() { return state.path.map(function (f) { return f.title; }); }

  function countLinks(node) {
    var n = 0, kids = node.children || [];
    for (var i = 0; i < kids.length; i++) n += kids[i].type === 'folder' ? countLinks(kids[i]) : 1;
    return n;
  }
  function countSubFolders(node) {
    var n = 0, kids = node.children || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].type === 'folder') n += 1 + countSubFolders(kids[i]);
    }
    return n;
  }
  function findParent(target) {
    var res = null;
    (function dfs(node) {
      var kids = node.children || [];
      for (var i = 0; i < kids.length; i++) {
        if (kids[i] === target) { res = { parent: node, index: i }; return true; }
        if (kids[i].type === 'folder' && dfs(kids[i])) return true;
      }
      return false;
    })(rootFolder());
    return res;
  }
  function pathToNode(target) {
    var root = rootFolder();
    if (target === root) return [root];
    var res = null;
    (function dfs(node, chain) {
      var kids = node.children || [];
      for (var i = 0; i < kids.length; i++) {
        var c = kids[i];
        if (c.type !== 'folder') continue;
        if (c === target) { res = chain.concat(c); return true; }
        if (dfs(c, chain.concat(c))) return true;
      }
      return false;
    })(root, [root]);
    return res || [root];
  }
  /* 按标题链定位（用于撤销 / 恢复草稿后重建 path）：从根开始逐层按标题找 */
  function locate(titles) {
    var root = rootFolder();
    var path = [root];
    if (!titles || !titles.length) return path;
    var node = root;
    for (var i = 1; i < titles.length; i++) {
      var kids = node.children || [], found = null;
      for (var j = 0; j < kids.length; j++) {
        if (kids[j].type === 'folder' && kids[j].title === titles[i]) { found = kids[j]; break; }
      }
      if (!found) break;
      path.push(found);
      node = found;
    }
    return path;
  }
  function collectFolders() {
    var out = [];
    (function walk(node, depth, titles) {
      out.push({ node: node, depth: depth, path: titles.join(' / ') });
      (node.children || []).forEach(function (c) {
        if (c.type === 'folder') walk(c, depth + 1, titles.concat(c.title));
      });
    })(rootFolder(), 0, [rootFolder().title]);
    return out;
  }
  function pathString(node) {
    return pathToNode(node).map(function (f) { return f.title; }).join(' / ');
  }
  function subtreeHasMatch(node, q) {
    var kids = node.children || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].type === 'folder') {
        if (kids[i].title.toLowerCase().indexOf(q) > -1 || subtreeHasMatch(kids[i], q)) return true;
      }
    }
    return false;
  }

  /* ---------- 网址 / 标题 ---------- */
  function normalizeUrl(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: false, error: '请填写网址' };
    if (/\s/.test(s)) return { ok: false, error: '网址中不能包含空格' };
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) s = 'https://' + s;
    var scheme = s.slice(0, s.indexOf(':')).toLowerCase();
    if (/^(javascript|data|vbscript|blob|file)$/.test(scheme)) return { ok: false, error: '不支持这种链接类型（' + scheme + ':）' };
    if (scheme === 'http' || scheme === 'https') {
      try {
        var u = new URL(s);
        var hn = u.hostname || '';
        /* 必须有主机名，且要么带点（正常域名 / IP），要么是 localhost / IPv6，避免把一串汉字当成域名 */
        if (!hn || (hn.indexOf('.') === -1 && hn !== 'localhost' && hn.indexOf(':') === -1)) throw new Error('bad host');
      } catch (e) {
        return { ok: false, error: '网址格式不正确，请检查一下' };
      }
    }
    return { ok: true, url: s };
  }
  function hostTitle(url) {
    try {
      var u = new URL(url);
      var h = u.hostname.replace(/^www\./i, '');
      return h || url;
    } catch (e) { return url; }
  }
  function toneOf(key) {
    var s = String(key || ''), h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h) % 6;
  }
  function monogram(name, url) {
    var host = String(url || '').replace(/^https?:\/\//, '').replace(/^www\./, '');
    var base = host.split('/')[0].split('.')[0] || name || '?';
    var first = String(name || '').trim().charAt(0);
    var ch = /[\u4e00-\u9fa5]/.test(first) ? first : (base.charAt(0) || '?').toUpperCase();
    return { ch: ch, tone: toneOf(host || name) };
  }
  /* 书签标签：统一成去重后的字符串数组 */
  function linkTagsOf(link) {
    if (!link) return [];
    var raw = link.tags;
    var arr = [];
    if (Array.isArray(raw)) arr = raw;
    else if (typeof raw === 'string') arr = raw.split(/[,，、\n]+/);
    var out = [], seen = {};
    arr.forEach(function (t) {
      var v = String(t == null ? '' : t).replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!v) return;
      var k = v.toLowerCase();
      if (seen[k]) return;
      seen[k] = 1;
      out.push(v);
    });
    return out.slice(0, 10);
  }
  function parseTagsInput(text) {
    return linkTagsOf({ tags: String(text == null ? '' : text) });
  }
  function linkTagsRow(link) {
    var tags = linkTagsOf(link);
    if (!tags.length) return null;
    var d = el('div', 'row-tags');
    tags.forEach(function (t) { d.appendChild(el('span', 'tag tag-muted', t)); });
    return d;
  }

  /* 书签图标：优先 link.icon，其次 fav.139t.cn 代理；都失败则保留字母色块 */
  var ADM_FAVICON_BASE = 'https://fav.139t.cn/';
  function adminFaviconSrc(url) {
    try {
      var u = new URL(url, location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      var h = u.hostname.toLowerCase();
      if (!h || h === 'localhost' || h.indexOf('.') < 0 || /^\d+(?:\.\d+){3}$/.test(h)) return '';
      return ADM_FAVICON_BASE + encodeURIComponent(h);
    } catch (e) { return ''; }
  }
  function adminIconSrc(link) {
    var raw = link && link.icon != null ? String(link.icon).trim() : '';
    if (raw) {
      try {
        var u = new URL(raw, location.href);
        if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
      } catch (e) {}
    }
    return adminFaviconSrc(link && link.url);
  }
  function linkTile(link) {
    var mg = monogram(link.title, link.url);
    var tile = el('span', 'tile');
    tile.dataset.t = String(mg.tone);
    tile.textContent = mg.ch;
    tile.setAttribute('aria-hidden', 'true');
    var src = adminIconSrc(link);
    if (src) {
      var img = document.createElement('img');
      img.className = 'tile-img';
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('load', function () { tile.classList.add('has-icon'); });
      img.addEventListener('error', function () {
        tile.classList.remove('has-icon');
        if (img.parentNode) img.parentNode.removeChild(img);
      });
      img.src = src;
      tile.appendChild(img);
    }
    return tile;
  }
  function markText(text, q) {
    var s = String(text == null ? '' : text);
    var frag = document.createDocumentFragment();
    if (!q) { frag.appendChild(document.createTextNode(s)); return frag; }
    var i = s.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) { frag.appendChild(document.createTextNode(s)); return frag; }
    frag.appendChild(document.createTextNode(s.slice(0, i)));
    frag.appendChild(el('mark', '', s.slice(i, i + q.length)));
    frag.appendChild(document.createTextNode(s.slice(i + q.length)));
    return frag;
  }

  /* ==========================================================================
     变更 / 撤销 / 草稿
     ========================================================================== */
  function refreshDirty() {
    state.dataDirty = JSON.stringify(state.data) !== state.baseDataJson;
    state.enginesDirty = serializeEngines(state.engines) !== state.baseEnginesJson;
    state.dirty = state.dataDirty || state.enginesDirty;
  }

  function snapshot() {
    return {
      dataJson: JSON.stringify(state.data),
      enginesJson: serializeEngines(state.engines),
      path: pathTitles(),
      section: state.section
    };
  }

  function mutate(label, fn) {
    var snap = snapshot();
    snap.label = label;
    state.undo.push(snap);
    if (state.undo.length > 40) state.undo.shift();
    state.redo = [];
    fn();
    state.selected = new Set();
    state.highlight = null;
    refreshDirty();
    saveDraftSoon();
    render();
  }
  /* 改搜索引擎配置也走同一个 mutate（快照同时包含书签和引擎两份数据） */
  function mutateEngines(label, fn) { mutate(label, fn); }

  function restoreSnapshot(entry) {
    state.data = JSON.parse(entry.dataJson);
    state.engines = parseEngines(entry.enginesJson);
    state.section = entry.section === 'engines' ? 'engines' : 'bookmarks';
    state.path = locate(entry.path || []);
    state.expanded = new Set(state.path);
    state.selected = new Set();
    state.highlight = null;
    state.query = '';
    if (dom.globalSearch) dom.globalSearch.value = '';
    refreshDirty();
    saveDraftSoon();
    render();
  }

  function doUndo() {
    if (!state.undo.length) return;
    var entry = state.undo.pop();
    var cur = snapshot();
    cur.label = entry.label;
    state.redo.push(cur);
    restoreSnapshot(entry);
    toast('已撤销：' + entry.label, 'info');
  }
  function doRedo() {
    if (!state.redo.length) return;
    var entry = state.redo.pop();
    var cur = snapshot();
    cur.label = entry.label;
    state.undo.push(cur);
    restoreSnapshot(entry);
    toast('已重做：' + entry.label, 'info');
  }

  function draftKey() {
    return 'xh-admin-draft:v2:' + state.cfg.owner + '/' + state.cfg.repo + '@' + state.cfg.branch + ':' + state.cfg.path + '|' + state.cfg.enginesPath;
  }
  function saveDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      try {
        if (state.dirty) {
          localStorage.setItem(draftKey(), JSON.stringify({
            dataSha: state.sha,
            enginesSha: state.enginesSha,
            dataJson: JSON.stringify(state.data),
            enginesJson: serializeEngines(state.engines),
            path: pathTitles(),
            section: state.section,
            savedAt: Date.now()
          }));
        } else {
          localStorage.removeItem(draftKey());
        }
      } catch (e) {}
    }, 350);
  }
  function removeDraft() {
    clearTimeout(draftTimer);
    try { localStorage.removeItem(draftKey()); } catch (e) {}
  }
  function readDraft() {
    try {
      var raw = localStorage.getItem(draftKey());
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function hideDraftBar() {
    dom.draftBar.hidden = true;
    dom.draftBar.innerHTML = '';
  }
  function checkDraft() {
    state.draftInfo = null;
    var d = readDraft();
    if (!d || typeof d.dataJson !== 'string' || (d.dataJson === state.baseDataJson && d.enginesJson === state.baseEnginesJson)) {
      hideDraftBar();
      return;
    }
    state.draftInfo = d;
    var stale = d.dataSha !== state.sha || d.enginesSha !== state.enginesSha;
    dom.draftBar.hidden = false;
    dom.draftBar.innerHTML = '';
    dom.draftBar.appendChild(svg('clock'));
    dom.draftBar.appendChild(el('span', 'banner-text', '发现 ' + timeAgo(d.savedAt) + '保存在本机的未发布草稿' + (stale ? '（基于旧版本，远端此后有更新）' : '')));
    var r = el('button', 'btn'); r.type = 'button'; r.textContent = '恢复草稿';
    r.addEventListener('click', restoreDraft);
    var x = el('button', 'btn btn-ghost'); x.type = 'button'; x.textContent = '丢弃';
    x.addEventListener('click', function () {
      removeDraft();
      state.draftInfo = null;
      hideDraftBar();
      toast('已丢弃本地草稿', 'info');
    });
    dom.draftBar.appendChild(r);
    dom.draftBar.appendChild(x);
  }
  function restoreDraft() {
    var d = state.draftInfo || readDraft();
    if (!d || typeof d.dataJson !== 'string') { hideDraftBar(); return; }
    var data, engines;
    try {
      data = parseData(d.dataJson);
      engines = parseEngines(typeof d.enginesJson === 'string' ? d.enginesJson : null);
    } catch (e) {
      toast('草稿已损坏，无法恢复：' + e.message, 'err');
      return;
    }
    state.data = data;
    state.engines = engines;
    state.section = d.section === 'engines' ? 'engines' : 'bookmarks';
    state.path = locate(d.path || []);
    state.expanded = new Set(state.path);
    state.selected = new Set();
    state.undo = [];
    state.redo = [];
    state.highlight = null;
    state.query = '';
    if (dom.globalSearch) dom.globalSearch.value = '';
    refreshDirty();
    if (!state.dirty) removeDraft();
    hideDraftBar();
    render();
    toast(state.dirty ? '已恢复草稿，可继续编辑并发布' : '草稿内容与远端一致，无需恢复', state.dirty ? 'ok' : 'info');
  }

  /* ==========================================================================
     Toast
     ========================================================================== */
  function toast(message, type) {
    type = type || 'info';
    var t = el('div', 'toast toast-' + (type === 'ok' ? 'ok' : type === 'err' ? 'err' : 'info'));
    t.appendChild(svg(type === 'ok' ? 'check' : type === 'err' ? 'alert' : 'info'));
    t.appendChild(el('span', '', message));
    while (dom.toasts.children.length >= 4) dom.toasts.removeChild(dom.toasts.firstChild);
    dom.toasts.appendChild(t);
    setTimeout(function () {
      t.classList.add('is-out');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 260);
    }, type === 'err' ? 5200 : 3000);
  }

  /* ==========================================================================
     通用弹窗
     ========================================================================== */
  function setBusy(btn, on, text) {
    if (!btn) return;
    if (on) {
      if (btn._html == null) btn._html = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('is-busy');
      btn.innerHTML = '';
      btn.appendChild(el('span', 'spin'));
      btn.appendChild(el('span', '', text || '处理中…'));
    } else {
      btn.disabled = false;
      btn.classList.remove('is-busy');
      if (btn._html != null) btn.innerHTML = btn._html;
    }
  }

  function closeModal() {
    if (dom.modal.open && dom.modal.dataset.busy !== '1') dom.modal.close();
  }

  function openModal(o) {
    var m = dom.modal;
    m.dataset.busy = '0';
    m.innerHTML = '';
    m.className = 'modal' + (o.wide ? ' modal-wide' : '') + (o.small ? ' modal-sm' : '');
    var form = el('form', 'modal-form');
    form.noValidate = true;

    var head = el('div', 'modal-head');
    head.appendChild(el('h2', 'modal-title', o.title || ''));
    if (o.desc) head.appendChild(el('p', 'modal-desc', o.desc));
    form.appendChild(head);

    var body = el('div', 'modal-body');
    if (o.build) o.build(body);
    form.appendChild(body);

    var foot = el('div', 'modal-foot');
    var btns = [];
    (o.buttons || []).forEach(function (b, i) {
      var btn = el('button', 'btn ' + (b.cls || ''));
      btn.type = b.submit ? 'submit' : 'button';
      if (b.icon) btn.appendChild(svg(b.icon));
      btn.appendChild(el('span', '', b.label || ''));
      if (!b.submit) {
        btn.addEventListener('click', function () {
          if (m.dataset.busy === '1') return;
          if (b.onClick) b.onClick(btn);
        });
      }
      btns.push(btn);
      foot.appendChild(btn);
    });
    form.appendChild(foot);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (m.dataset.busy === '1') return;
      for (var i = 0; i < (o.buttons || []).length; i++) {
        if (o.buttons[i].submit) {
          if (o.buttons[i].onClick) o.buttons[i].onClick(btns[i]);
          return;
        }
      }
    });
    m.appendChild(form);
    if (!m.open) m.showModal();
    setTimeout(function () {
      var f = m.querySelector('[autofocus]') || m.querySelector('.modal-body input:not([type=checkbox]):not([disabled]), .modal-body textarea, .modal-body select');
      if (f) {
        try {
          f.focus();
          if (f.tagName === 'INPUT' && f.type !== 'checkbox' && f.type !== 'file' && f.select) f.select();
        } catch (e) {}
      }
    }, 30);
    return m;
  }

  function confirmModal(o) {
    openModal({
      title: o.title,
      small: true,
      build: function (body) {
        body.appendChild(el('p', 'confirm-msg', o.message));
      },
      buttons: [
        { label: o.cancelLabel || '取消', cls: 'btn-ghost', onClick: closeModal },
        {
          label: o.confirmLabel || '确定', cls: o.danger ? 'btn-danger' : 'btn-primary', submit: true,
          onClick: function () { closeModal(); o.onConfirm(); }
        }
      ]
    });
  }

  /* ==========================================================================
     渲染 · 顶栏
     ========================================================================== */
  function updateRepoBadge() {
    dom.repoBadge.textContent = state.cfg.owner + '/' + state.cfg.repo + ' · ' + state.cfg.branch;
    dom.repoBadge.title = state.cfg.owner + '/' + state.cfg.repo + ' · ' + state.cfg.branch + ' · ' + state.cfg.path;
  }

  function renderTop() {
    dom.undoBtn.disabled = !state.undo.length;
    dom.redoBtn.disabled = !state.redo.length;
    dom.publishBtn.disabled = !state.dirty;
    dom.statusPill.className = 'pill ' + (state.dirty ? 'pill-dirty' : 'pill-ok');
    dom.statusPill.textContent = state.dirty ? '有未发布的改动' : '已与远端同步';
    dom.statusPill.title = state.dirty ? '改动只保存在本机，点「发布」后才会更新线上站点' : '当前编辑区与 GitHub 上的数据一致';
    document.title = (state.dirty ? '● ' : '') + '书签后台 · 小胡小胡的书签收藏';
  }

  /* ==========================================================================
     渲染 · 侧栏树
     ========================================================================== */
  function renderEnginesEntry() {
    if (!dom.enginesEntry) return;
    var list = state.engines || [];
    var shown = 0, hidden = 0;
    list.forEach(function (e) { if (e.hidden) hidden++; else shown++; });
    dom.enginesEntrySub.textContent = '显示 ' + shown + ' / ' + list.length + (hidden ? ' · 隐藏 ' + hidden + ' 个' : '');
    dom.enginesEntry.classList.toggle('is-active', state.section === 'engines' && !state.query.trim());
  }

  function renderSidebar() {
    renderEnginesEntry();
    var box = dom.tree;
    box.innerHTML = '';
    var root = rootFolder();
    var q = state.sidebarFilter.trim().toLowerCase();
    var frag = treeBranch(root, 0, q);
    box.appendChild(frag);
    if (!box.children.length) {
      box.appendChild(el('div', 'tree-empty', q ? '没有匹配的分类' : '还没有分类，点右上角「新建」开始整理吧'));
    }
    scrollActiveIntoView();
  }

  function treeBranch(node, depth, q) {
    var frag = document.createDocumentFragment();
    var kids = (node.children || []).filter(function (c) { return c.type === 'folder'; });
    kids.forEach(function (f) {
      var selfMatch = !q || f.title.toLowerCase().indexOf(q) > -1;
      var childMatch = q ? subtreeHasMatch(f, q) : true;
      if (q && !selfMatch && !childMatch) return;
      var hasKids = (f.children || []).some(function (c) { return c.type === 'folder'; });
      var open = hasKids && (q ? (childMatch || state.expanded.has(f)) : state.expanded.has(f));

      var row = el('div', 'tree-row' + (currentFolder() === f && state.section === 'bookmarks' && !state.query.trim() ? ' is-active' : ''));
      row.style.paddingLeft = (8 + depth * 14) + 'px';
      row.title = f.title;
      row.setAttribute('data-tree-folder', '1');

      if (hasKids) {
        var tog = el('button', 'tree-tog' + (open ? ' is-open' : ''));
        tog.type = 'button';
        tog.appendChild(svg('chev'));
        tog.setAttribute('aria-label', (open ? '收起' : '展开') + '「' + f.title + '」');
        tog.addEventListener('click', function (ev) {
          ev.stopPropagation();
          if (state.expanded.has(f)) state.expanded.delete(f); else state.expanded.add(f);
          renderSidebar();
        });
        row.appendChild(tog);
      } else {
        row.appendChild(el('span', 'tree-tog-sp'));
      }
      row.appendChild(svg('folder', 'tree-ico'));
      row.appendChild(el('span', 'tree-name', f.title));
      if (f.lock) row.appendChild(svg('lock', 'tree-lock'));
      row.appendChild(el('span', 'tree-count', fmt(countLinks(f))));
      row.addEventListener('click', function () { openFolder(f); });
      frag.appendChild(row);

      if (open) frag.appendChild(treeBranch(f, depth + 1, q));
    });
    return frag;
  }

  function scrollActiveIntoView() {
    var act = dom.tree.querySelector('.tree-row.is-active');
    if (act && act.scrollIntoView) {
      try { act.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }
  }

  /* ==========================================================================
     渲染 · 主区域
     ========================================================================== */
  function render() {
    renderTop();
    renderSidebar();
    renderMain();
  }

  function renderMain() {
    var view = dom.view;
    view.innerHTML = '';
    if (state.query.trim()) {
      renderSearchView(view);
    } else if (state.section === 'engines') {
      renderEnginesView(view);
    } else {
      renderFolderView(view);
    }
    renderBatchBar();
  }

  function renderBatchBar() {
    var bar = dom.batchBar;
    var n = state.selected.size;
    if (!n || state.query.trim() || state.section === 'engines' || dom.app.hidden) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.innerHTML = '';
    bar.appendChild(el('span', 'batch-count', '已选 ' + n + ' 项'));
    var mv = el('button', 'btn'); mv.type = 'button'; mv.appendChild(svg('move')); mv.appendChild(el('span', '', '移动到…'));
    mv.addEventListener('click', moveSelectionDialog);
    var del = el('button', 'btn btn-danger'); del.type = 'button'; del.appendChild(svg('trash')); del.appendChild(el('span', '', '删除'));
    del.addEventListener('click', deleteSelectionDialog);
    var cancel = el('button', 'btn btn-ghost'); cancel.type = 'button'; cancel.textContent = '取消选择';
    cancel.addEventListener('click', function () { state.selected = new Set(); renderMain(); });
    bar.appendChild(mv); bar.appendChild(del); bar.appendChild(cancel);
  }

  /* ---------- 行构建 ---------- */
  function actBtn(act, title, icon, extra) {
    var b = el('button', 'act' + (extra ? ' ' + extra : ''));
    b.type = 'button';
    b.setAttribute('data-act', act);
    b.title = title;
    b.setAttribute('aria-label', title);
    b.appendChild(svg(icon));
    return b;
  }
  /* 打开网址按钮（新标签页），放在编辑按钮前面 */
  function openLinkBtn(link) {
    var a = document.createElement('a');
    a.className = 'act act-open';
    a.href = link.url || '#';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.title = '打开网址' + (link.url ? '：' + link.url : '');
    a.setAttribute('aria-label', '打开网址：' + (link.title || link.url || ''));
    a.appendChild(svg('external'));
    a.addEventListener('click', function (e) { e.stopPropagation(); });
    a.addEventListener('dblclick', function (e) { e.stopPropagation(); });
    return a;
  }
  function handleEl() {
    var h = el('span', 'handle');
    h.draggable = true;
    h.title = '按住拖动排序';
    h.appendChild(svg('grip'));
    return h;
  }

  function folderRow(f, idx) {
    var row = el('div', 'row folder-row');
    row.dataset.kind = 'folder';
    row.dataset.idx = String(idx);
    row.appendChild(handleEl());

    var tile = el('span', 'tile tile-folder');
    tile.appendChild(svg('folderFill'));
    row.appendChild(tile);

    var main = el('div', 'row-main');
    var line = el('div', 'row-title-line');
    line.appendChild(el('span', 'row-title', f.title || '未命名分类'));
    if (f.lock) {
      var lb = el('span', 'lock-badge');
      lb.appendChild(svg('lock'));
      lb.appendChild(el('span', '', '已加密'));
      line.appendChild(lb);
    }
    main.appendChild(line);
    var subs = (f.children || []).filter(function (c) { return c.type === 'folder'; }).length;
    main.appendChild(el('div', 'row-sub', (subs ? subs + ' 个子分类 · ' : '') + fmt(countLinks(f)) + ' 个站点'));
    row.appendChild(main);

    var acts = el('div', 'row-acts');
    acts.appendChild(actBtn('open', '打开分类', 'chev'));
    acts.appendChild(actBtn('rename', '重命名', 'edit'));
    acts.appendChild(actBtn('move', '移动到…', 'move'));
    acts.appendChild(actBtn('lock', f.lock ? '密码 / 解除加密' : '加密分类', f.lock ? 'key' : 'lock'));
    acts.appendChild(actBtn('delete', '删除分类', 'trash', 'is-danger'));
    row.appendChild(acts);
    return row;
  }

  function linkRow(link, idx) {
    var selected = state.selected.has(link);
    var row = el('div', 'row link-row' + (selected ? ' is-selected' : '') + (state.highlight === link ? ' is-flash' : ''));
    row.dataset.kind = 'link';
    row.dataset.idx = String(idx);
    row.appendChild(handleEl());

    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'row-check';
    cb.checked = selected;
    cb.setAttribute('aria-label', '选择 ' + (link.title || '书签'));
    cb.addEventListener('click', function (e) { e.stopPropagation(); });
    cb.addEventListener('change', function () { toggleSelect(link, cb.checked, row); });
    row.appendChild(cb);

    row.appendChild(linkTile(link));

    var main = el('div', 'row-main');
    main.appendChild(el('div', 'row-title', link.title || '(无标题)'));
    main.appendChild(el('div', 'row-url', link.url || ''));
    var tagsRow = linkTagsRow(link);
    if (tagsRow) main.appendChild(tagsRow);
    row.appendChild(main);

    var acts = el('div', 'row-acts');
    acts.appendChild(openLinkBtn(link));
    acts.appendChild(actBtn('edit', '编辑', 'edit'));
    acts.appendChild(actBtn('move', '移动到…', 'move'));
    acts.appendChild(actBtn('delete', '删除', 'trash', 'is-danger'));
    row.appendChild(acts);
    return row;
  }

  function toggleSelect(link, on, row) {
    if (on) state.selected.add(link); else state.selected.delete(link);
    if (row) row.classList.toggle('is-selected', on);
    updateSelAll();
    renderBatchBar();
  }
  function updateSelAll() {
    var all = document.getElementById('selAll');
    if (!all) return;
    var links = (currentFolder().children || []).filter(function (c) { return c.type === 'link'; });
    var sel = 0;
    links.forEach(function (l) { if (state.selected.has(l)) sel++; });
    all.checked = links.length > 0 && sel === links.length;
    all.indeterminate = sel > 0 && sel < links.length;
  }

  /* ---------- 分类视图 ---------- */
  function renderFolderView(view) {
    var folder = currentFolder();
    var kids = folder.children || [];
    var root = rootFolder();

    // 面包屑
    var crumbs = el('nav', 'crumbs');
    crumbs.setAttribute('aria-label', '当前位置');
    state.path.forEach(function (f, i) {
      if (i > 0) crumbs.appendChild(el('span', 'sep', '/'));
      if (i === state.path.length - 1) {
        crumbs.appendChild(el('span', 'cur', f.title || '未命名分类'));
      } else {
        var b = el('button', '', f.title || '未命名分类');
        b.type = 'button';
        b.addEventListener('click', function () { openFolder(f); });
        crumbs.appendChild(b);
      }
    });
    view.appendChild(crumbs);

    // 标题区
    var fItems = [], lItems = [];
    kids.forEach(function (c, idx) {
      if (c.type === 'folder') fItems.push({ node: c, idx: idx });
      else if (c.type === 'link') lItems.push({ node: c, idx: idx });
    });

    var head = el('div', 'page-head');
    var titleBox = el('div', 'page-title');
    titleBox.appendChild(el('h1', '', folder.title || '未命名分类'));
    if (folder.lock) {
      var lb = el('span', 'lock-badge');
      lb.appendChild(svg('lock'));
      lb.appendChild(el('span', '', '已加密'));
      titleBox.appendChild(lb);
    }
    var meta = el('p', 'page-meta');
    meta.innerHTML = '<b>' + fmt(fItems.length) + '</b> 个子分类 · <b>' + fmt(lItems.length) + '</b> 个书签 · 共 <b>' + fmt(countLinks(folder)) + '</b> 个站点';
    titleBox.appendChild(meta);
    head.appendChild(titleBox);
    view.appendChild(head);

    // 工具栏
    var bar = el('div', 'toolbar');
    function tb(label, icon, cls, fn) {
      var b = el('button', 'btn ' + (cls || ''));
      b.type = 'button';
      if (icon) b.appendChild(svg(icon));
      b.appendChild(el('span', '', label));
      b.addEventListener('click', fn);
      return b;
    }
    bar.appendChild(tb('新增书签', 'plus', 'btn-primary', function () { openLinkModal('add'); }));
    bar.appendChild(tb('批量添加', 'listPlus', '', openBatchAddModal));
    bar.appendChild(tb('新建子分类', 'folderPlus', '', function () { openFolderModal('create'); }));
    bar.appendChild(el('span', 'tb-sep'));
    bar.appendChild(tb('重命名', 'edit', '', function () { openFolderModal('rename', folder); }));
    if (folder !== root) {
      bar.appendChild(tb(folder.lock ? '加密设置' : '加密分类', folder.lock ? 'key' : 'lock', '', function () { openLockModal(folder); }));
      bar.appendChild(tb('移动到…', 'move', '', function () { moveFolderDialog(folder); }));
      bar.appendChild(el('span', 'spacer'));
      bar.appendChild(tb('删除分类', 'trash', 'btn-danger-ghost', function () { confirmDeleteFolder(folder); }));
    } else {
      bar.appendChild(el('span', 'spacer'));
    }
    view.appendChild(bar);

    // 子分类
    if (fItems.length) {
      var sec = el('section', 'section');
      var sh = el('div', 'section-head');
      sh.appendChild(el('span', 'section-title', '子分类'));
      sh.appendChild(el('span', 'section-count', String(fItems.length)));
      sh.appendChild(el('span', 'section-rule'));
      sh.appendChild(el('span', 'section-tip', '拖动左侧手柄可调整顺序'));
      sec.appendChild(sh);
      var rows = el('div', 'rows');
      fItems.forEach(function (it) { rows.appendChild(folderRow(it.node, it.idx)); });
      sec.appendChild(rows);
      view.appendChild(sec);
    }

    // 书签
    if (lItems.length) {
      var sec2 = el('section', 'section');
      var sh2 = el('div', 'section-head');
      var lab = el('label', 'check check-sm');
      var all = document.createElement('input');
      all.type = 'checkbox';
      all.id = 'selAll';
      lab.appendChild(all);
      lab.appendChild(el('span', 'section-title', '书签'));
      all.addEventListener('change', function () {
        if (all.checked) lItems.forEach(function (it) { state.selected.add(it.node); });
        else state.selected = new Set();
        renderMain();
      });
      sh2.appendChild(lab);
      sh2.appendChild(el('span', 'section-count', String(lItems.length)));
      sh2.appendChild(el('span', 'section-rule'));
      sh2.appendChild(el('span', 'section-tip', '双击书签快速编辑 · 拖动左侧手柄排序'));
      sec2.appendChild(sh2);
      var rows2 = el('div', 'rows');
      lItems.forEach(function (it) { rows2.appendChild(linkRow(it.node, it.idx)); });
      sec2.appendChild(rows2);
      view.appendChild(sec2);
      updateSelAll();
    }

    if (!fItems.length && !lItems.length) {
      var emp = el('div', 'empty');
      emp.appendChild(svg('folder'));
      emp.appendChild(el('h3', '', '这个分类还是空的'));
      emp.appendChild(el('p', '', '可以新增书签、批量粘贴一批网址，或者新建子分类来整理内容。'));
      var addBtn = el('button', 'btn btn-primary');
      addBtn.type = 'button';
      addBtn.appendChild(svg('plus'));
      addBtn.appendChild(el('span', '', '新增第一个书签'));
      addBtn.addEventListener('click', function () { openLinkModal('add'); });
      emp.appendChild(addBtn);
      view.appendChild(emp);
    }
  }

  /* ---------- 搜索引擎视图 ---------- */
  function renderEnginesView(view) {
    var list = state.engines || [];
    var shown = 0, hidden = 0;
    list.forEach(function (e) { if (e.hidden) hidden++; else shown++; });

    var head = el('div', 'page-head');
    var titleBox = el('div', 'page-title');
    titleBox.appendChild(el('h1', '', '搜索引擎'));
    var meta = el('p', 'page-meta');
    meta.innerHTML = '共 <b>' + fmt(list.length) + '</b> 个 · 显示 <b>' + fmt(shown) + '</b> 个' + (hidden ? ' · 隐藏 <b>' + fmt(hidden) + '</b> 个' : '');
    titleBox.appendChild(meta);
    titleBox.appendChild(el('p', 'page-meta', '管理首页搜索框下方那一排搜索引擎：可新增、修改、拖拽排序、隐藏。改动点右上角「发布」后生效。'));
    head.appendChild(titleBox);
    view.appendChild(head);

    var bar = el('div', 'toolbar');
    function tb(label, icon, cls, fn) {
      var b = el('button', 'btn ' + (cls || ''));
      b.type = 'button';
      if (icon) b.appendChild(svg(icon));
      b.appendChild(el('span', '', label));
      b.addEventListener('click', fn);
      return b;
    }
    bar.appendChild(tb('新增搜索引擎', 'plus', 'btn-primary', function () { openEngineModal('add'); }));
    if (hidden) {
      bar.appendChild(tb('全部显示（' + hidden + '）', 'eye', '', function () { showAllEngines(); }));
    }
    bar.appendChild(el('span', 'spacer'));
    view.appendChild(bar);

    var sec = el('section', 'section');
    var sh = el('div', 'section-head');
    sh.appendChild(el('span', 'section-title', '引擎列表'));
    sh.appendChild(el('span', 'section-count', String(list.length)));
    sh.appendChild(el('span', 'section-rule'));
    sh.appendChild(el('span', 'section-tip', '右侧开关控制显示 / 隐藏 · 拖动左侧手柄排序'));
    sec.appendChild(sh);
    var rows = el('div', 'rows');
    list.forEach(function (e, idx) { rows.appendChild(engineRow(e, idx, list.length)); });
    sec.appendChild(rows);
    view.appendChild(sec);

    var localName = list[0] && engineIsLocal(list[0]) ? list[0].name : '本站';
    view.appendChild(el('p', 'search-note', '「' + localName + '」是内置的本地搜索模式，固定在第一位，不可删除或隐藏，只可改名。搜索时关键词会先做 URL 编码再拼在搜索地址末尾；勾选「复制关键词」的引擎会先把关键词复制到剪贴板，适合不认 URL 参数的 AI 站点。'));
  }

  function engineRow(e, idx, total) {
    var local = engineIsLocal(e);
    var row = el('div', 'row engine-row' + (e.hidden ? ' is-hidden-engine' : ''));
    row.dataset.kind = 'engine';
    row.dataset.idx = String(idx);

    if (local) {
      var pin = el('span', 'handle');
      pin.style.cursor = 'default';
      pin.title = '内置的本地搜索模式，固定在第一位';
      pin.appendChild(svg('lock'));
      row.appendChild(pin);
    } else {
      row.appendChild(handleEl());
    }

    var mg = monogram(e.name, local ? 'https://xhxh.vip/' : e.value);
    var tile = el('span', 'tile');
    tile.dataset.t = String(mg.tone);
    tile.textContent = mg.ch;
    tile.setAttribute('aria-hidden', 'true');
    row.appendChild(tile);

    var main = el('div', 'row-main');
    var line = el('div', 'row-title-line');
    line.appendChild(el('span', 'row-title', e.name));
    if (local) line.appendChild(el('span', 'tag tag-accent', '内置'));
    if (e.hidden) line.appendChild(el('span', 'tag tag-warn', '已隐藏'));
    if (e.copy) line.appendChild(el('span', 'tag tag-muted', '复制关键词'));
    main.appendChild(line);
    main.appendChild(el('div', 'row-url', local ? 'local · 在本站书签里实时筛选，不跳转外站' : e.value));
    row.appendChild(main);

    // 显示 / 隐藏开关
    var sw = el('label', 'switch');
    sw.title = local ? '内置的本地搜索模式不可隐藏' : (e.hidden ? '点击显示' : '点击隐藏');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !e.hidden;
    cb.disabled = local;
    cb.setAttribute('aria-label', (e.hidden ? '显示' : '隐藏') + '「' + e.name + '」');
    cb.addEventListener('change', function () { setEngineHidden(idx, !cb.checked); });
    sw.appendChild(cb);
    sw.appendChild(el('span', 'switch-track'));
    row.appendChild(sw);

    var acts = el('div', 'row-acts');
    acts.appendChild(actBtn('edit', '编辑', 'edit'));
    if (!local) {
      var up = actBtn('up', '上移', 'arrowUp');
      if (idx <= 1) up.disabled = true;
      acts.appendChild(up);
      var down = actBtn('down', '下移', 'arrowDown');
      if (idx >= total - 1) down.disabled = true;
      acts.appendChild(down);
      acts.appendChild(actBtn('delete', '删除', 'trash', 'is-danger'));
    }
    row.appendChild(acts);
    return row;
  }

  function setEngineHidden(idx, hidden) {
    var e = state.engines[idx];
    if (!e || engineIsLocal(e) || !!e.hidden === !!hidden) return;
    mutateEngines((hidden ? '隐藏' : '显示') + '搜索引擎「' + e.name + '」', function () {
      if (hidden) e.hidden = true; else delete e.hidden;
    });
    toast(hidden ? '已隐藏「' + e.name + '」，发布后前台不再显示' : '已显示「' + e.name + '」', 'ok');
  }

  function showAllEngines() {
    var n = 0;
    state.engines.forEach(function (e) { if (e.hidden) n++; });
    if (!n) return;
    mutateEngines('显示全部搜索引擎', function () {
      state.engines.forEach(function (e) { delete e.hidden; });
    });
    toast('已显示全部搜索引擎', 'ok');
  }

  function moveEngine(idx, delta) {
    var arr = state.engines;
    var to = idx + delta;
    if (idx < 1 || to < 1 || to >= arr.length) return;
    mutateEngines('调整搜索引擎顺序', function () {
      var item = arr.splice(idx, 1)[0];
      arr.splice(to, 0, item);
    });
  }

  function openEngineModal(mode, engine, idx) {
    var editing = mode === 'edit' && !!engine;
    var local = editing && engineIsLocal(engine);

    var nameIn = el('input', 'input');
    nameIn.type = 'text'; nameIn.id = 'engineName'; nameIn.maxLength = 24; nameIn.autofocus = true;
    nameIn.placeholder = '例如：百度'; nameIn.value = editing ? engine.name : '';

    var urlIn = el('input', 'input');
    urlIn.type = 'text'; urlIn.id = 'engineUrl'; urlIn.spellcheck = false; urlIn.autocapitalize = 'off'; urlIn.autocomplete = 'off';
    urlIn.placeholder = 'https://www.baidu.com/s?wd=';
    urlIn.value = editing && !local ? engine.value : '';
    if (local) { urlIn.disabled = true; urlIn.placeholder = 'local（内置本地搜索，不可修改）'; }

    var copy = document.createElement('input');
    copy.type = 'checkbox'; copy.id = 'engineCopy';
    copy.checked = editing ? !!engine.copy : false;
    if (local) copy.disabled = true;
    var copyLab = el('label', 'check');
    copyLab.appendChild(copy);
    copyLab.appendChild(el('span', '', '打开前先把关键词复制到剪贴板（适用于 DeepSeek、豆包、ChatGPT 这类不认 URL 参数的站点）'));

    var err = el('p', 'field-err'); err.hidden = true;
    var preview = el('div', 'engine-preview'); preview.hidden = true;

    var f1 = el('div', 'field');
    var l1 = el('label', '', '显示名称'); l1.htmlFor = 'engineName';
    f1.appendChild(l1); f1.appendChild(nameIn);

    var f2 = el('div', 'field');
    var l2 = el('label', '', '搜索地址'); l2.htmlFor = 'engineUrl';
    f2.appendChild(l2); f2.appendChild(urlIn);
    f2.appendChild(el('p', 'hint', local
      ? '「本站」是内置的本地搜索模式，固定在第一位，不可删除或隐藏，只可修改显示名称。'
      : '关键词会先做 URL 编码，再直接拼在地址末尾。例如填 https://www.baidu.com/s?wd= ，搜索「书签」会打开下面预览里的地址。'));
    f2.appendChild(preview);

    function refreshPreview() {
      if (local) { preview.hidden = true; return; }
      var v = urlIn.value.trim();
      if (!v || /\s/.test(v)) { preview.hidden = true; return; }
      preview.hidden = false;
      preview.innerHTML = '';
      preview.appendChild(el('div', '', '搜索「书签」时的实际地址：'));
      preview.appendChild(el('div', 'ep-url', v + encodeURIComponent('书签')));
    }
    urlIn.addEventListener('input', refreshPreview);

    function submit() {
      err.hidden = true;
      var name = nameIn.value.trim();
      var value = local ? 'local' : urlIn.value.trim();
      var isCopy = local ? false : copy.checked;
      if (!name) { err.textContent = '请输入显示名称'; err.hidden = false; nameIn.focus(); return; }
      if (name.length > 24) { err.textContent = '名称太长了，请控制在 24 个字以内。'; err.hidden = false; nameIn.focus(); return; }
      if (!local) {
        if (!value) { err.textContent = '请输入搜索地址'; err.hidden = false; urlIn.focus(); return; }
        if (/\s/.test(value)) { err.textContent = '搜索地址中不能包含空格'; err.hidden = false; urlIn.focus(); return; }
        if (value.toLowerCase() === 'local') {
          err.textContent = '「local」是内置本地搜索的保留值，请填写以 http:// 或 https:// 开头的搜索地址。';
          err.hidden = false; urlIn.focus(); return;
        }
        if (!/^https?:\/\/[^\/\s]+/i.test(value)) {
          err.textContent = '搜索地址需要以 http:// 或 https:// 开头';
          err.hidden = false; urlIn.focus(); return;
        }
      }
      var dup = false;
      state.engines.forEach(function (e, i) {
        if (editing && i === idx) return;
        if (e.name === name) dup = true;
      });
      if (dup) {
        err.textContent = '已经有一个叫「' + name + '」的搜索引擎了，换个名称吧。';
        err.hidden = false; nameIn.focus(); return;
      }
      closeModal();
      if (editing) {
        var old = state.engines[idx];
        if (!old) return;
        if (old.name === name && old.value === value && !!old.copy === isCopy) return;
        mutateEngines('编辑搜索引擎「' + name + '」', function () {
          var o = { name: name, value: value };
          if (isCopy) o.copy = true;
          if (old.hidden && !local) o.hidden = true;
          state.engines[idx] = o;
        });
      } else {
        var o2 = { name: name, value: value };
        if (isCopy) o2.copy = true;
        mutateEngines('新增搜索引擎「' + name + '」', function () { state.engines.push(o2); });
        toast('已新增搜索引擎「' + name + '」，发布后前台生效', 'ok');
      }
    }

    openModal({
      title: editing ? '编辑搜索引擎' : '新增搜索引擎',
      desc: editing ? '修改后会先保存在本地编辑区，发布后才更新线上。' : '将添加到首页搜索框下方那一排引擎里（排在最后，可再拖动排序）。',
      build: function (body) {
        body.appendChild(f1);
        body.appendChild(f2);
        body.appendChild(copyLab);
        body.appendChild(err);
      },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        { label: editing ? '保存修改' : '添加搜索引擎', cls: 'btn-primary', icon: 'check', submit: true, onClick: submit }
      ]
    });
    refreshPreview();
  }

  function confirmDeleteEngine(engine, idx) {
    if (!engine || engineIsLocal(engine)) return;
    var msg = el('p', 'confirm-msg');
    msg.appendChild(document.createTextNode('确定删除搜索引擎「'));
    msg.appendChild(el('b', '', engine.name));
    msg.appendChild(document.createTextNode('」吗？删除后可通过「撤销」恢复，发布前不影响线上站点。'));
    openModal({
      title: '删除搜索引擎',
      small: true,
      build: function (body) { body.appendChild(msg); },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        {
          label: '删除', cls: 'btn-danger', icon: 'trash', submit: true,
          onClick: function () {
            closeModal();
            mutateEngines('删除搜索引擎「' + engine.name + '」', function () { state.engines.splice(idx, 1); });
            toast('已删除搜索引擎「' + engine.name + '」', 'ok');
          }
        }
      ]
    });
  }

  /* ---------- 搜索视图 ---------- */
  function renderSearchView(view) {
    var q = state.query.trim();
    var lower = q.toLowerCase();
    var folders = [], links = [];
    (function walk(node, titles) {
      (node.children || []).forEach(function (c) {
        if (c.type === 'folder') {
          if (c.title.toLowerCase().indexOf(lower) > -1) folders.push({ node: c, path: titles });
          walk(c, titles.concat(c.title));
        } else if (c.type === 'link') {
          var hay = (c.title || '') + ' ' + (c.url || '') + ' ' + linkDescOf(c) + ' ' + linkTagsOf(c).join(' ');
          if (hay.toLowerCase().indexOf(lower) > -1) {
            links.push({ node: c, path: titles });
          }
        }
      });
    })(rootFolder(), [rootFolder().title]);

    var head = el('div', 'search-head');
    head.appendChild(el('h1', '', '搜索“' + q + '”'));
    var p = el('p', '');
    p.innerHTML = '找到 <b>' + fmt(folders.length) + '</b> 个分类、<b>' + fmt(links.length) + '</b> 个书签';
    head.appendChild(p);
    view.appendChild(head);

    if (!folders.length && !links.length) {
      var emp = el('div', 'empty');
      emp.appendChild(svg('search'));
      emp.appendChild(el('h3', '', '没有找到匹配的书签或分类'));
      emp.appendChild(el('p', '', '换个关键词试试——标题、网址里的字母或域名都可以搜。'));
      view.appendChild(emp);
      return;
    }

    var F_LIMIT = 60, L_LIMIT = 200;

    if (folders.length) {
      var sec = el('section', 'section');
      var sh = el('div', 'section-head');
      sh.appendChild(el('span', 'section-title', '匹配的分类'));
      sh.appendChild(el('span', 'section-count', String(folders.length)));
      sh.appendChild(el('span', 'section-rule'));
      sec.appendChild(sh);
      var rows = el('div', 'rows');
      folders.slice(0, F_LIMIT).forEach(function (item) {
        var f = item.node;
        var row = el('div', 'row search-row');
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.appendChild(el('span', 'tile tile-folder')).appendChild(svg('folderFill'));
        var main = el('div', 'row-main');
        main.appendChild(el('div', 'row-title')).appendChild(markText(f.title, q));
        main.appendChild(el('div', 'row-sub', item.path.join(' / ') + ' · ' + fmt(countLinks(f)) + ' 个站点'));
        row.appendChild(main);
        if (f.lock) {
          var lb = el('span', 'lock-badge');
          lb.appendChild(svg('lock'));
          lb.appendChild(el('span', '', '已加密'));
          row.appendChild(lb);
        }
        row.appendChild(el('span', 'path-chip', item.path.join(' / ')));
        row.appendChild(actBtn('open', '打开分类', 'chev'));
        row.addEventListener('click', function () { openFolder(f); });
        row.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFolder(f); }
        });
        rows.appendChild(row);
      });
      sec.appendChild(rows);
      if (folders.length > F_LIMIT) sec.appendChild(el('p', 'search-note', '还有 ' + (folders.length - F_LIMIT) + ' 个匹配的分类未显示，继续输入可以缩小范围。'));
      view.appendChild(sec);
    }

    if (links.length) {
      var sec2 = el('section', 'section');
      var sh2 = el('div', 'section-head');
      sh2.appendChild(el('span', 'section-title', '匹配的书签'));
      sh2.appendChild(el('span', 'section-count', String(links.length)));
      sh2.appendChild(el('span', 'section-rule'));
      sec2.appendChild(sh2);
      var rows2 = el('div', 'rows');
      links.slice(0, L_LIMIT).forEach(function (item) {
        var link = item.node;
        var row = el('div', 'row search-row');
        row.appendChild(linkTile(link));
        var main = el('div', 'row-main');
        main.appendChild(el('div', 'row-title')).appendChild(markText(link.title || '(无标题)', q));
        main.appendChild(el('div', 'row-url')).appendChild(markText(link.url || '', q));
        var sTags = linkTagsRow(link);
        if (sTags) main.appendChild(sTags);
        row.appendChild(main);
        row.appendChild(el('span', 'path-chip', item.path.join(' / ')));
        var acts = el('div', 'row-acts');
        var editBtn = el('button', 'act');
        editBtn.type = 'button'; editBtn.title = '编辑'; editBtn.setAttribute('aria-label', '编辑');
        editBtn.appendChild(svg('edit'));
        editBtn.addEventListener('click', function (e) { e.stopPropagation(); openLinkModal('edit', link); });
        var locBtn = el('button', 'act');
        locBtn.type = 'button'; locBtn.title = '定位到所在分类'; locBtn.setAttribute('aria-label', '定位到所在分类');
        locBtn.appendChild(svg('chev'));
        locBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          var p = findParent(link);
          if (p) openFolder(p.parent, link);
        });
        acts.appendChild(openLinkBtn(link));
        acts.appendChild(editBtn);
        acts.appendChild(locBtn);
        row.appendChild(acts);
        row.addEventListener('dblclick', function () {
          var p = findParent(link);
          if (p) openFolder(p.parent, link);
        });
        rows2.appendChild(row);
      });
      sec2.appendChild(rows2);
      if (links.length > L_LIMIT) sec2.appendChild(el('p', 'search-note', '还有 ' + (links.length - L_LIMIT) + ' 个匹配的书签未显示，继续输入可以缩小范围。'));
      view.appendChild(sec2);
    }
  }

  /* ==========================================================================
     导航
     ========================================================================== */
  function expandAncestors() {
    /* 当前分类及其所有上级都在侧栏展开，方便直接点到它的子分类 */
    state.path.forEach(function (f) { state.expanded.add(f); });
  }

  function openFolder(folder, highlightLink) {
    state.section = 'bookmarks';
    state.path = pathToNode(folder);
    state.query = '';
    dom.globalSearch.value = '';
    state.selected = new Set();
    state.highlight = highlightLink || null;
    expandAncestors();
    closeSidebar();
    render();
    var main = dom.main;
    if (highlightLink) {
      requestAnimationFrame(function () {
        var row = dom.view.querySelector('.row.is-flash');
        if (row && row.scrollIntoView) {
          try { row.scrollIntoView({ block: 'center' }); } catch (e) {}
        }
        setTimeout(function () {
          state.highlight = null;
          var still = dom.view.querySelector('.row.is-flash');
          if (still) still.classList.remove('is-flash');
        }, 2100);
      });
    } else if (main && main.scrollIntoView) {
      window.scrollTo(0, 0);
    }
  }

  function openEngines() {
    state.section = 'engines';
    state.query = '';
    dom.globalSearch.value = '';
    state.selected = new Set();
    state.highlight = null;
    closeSidebar();
    render();
    window.scrollTo(0, 0);
  }

  function setQuery(q) {
    state.query = String(q || '');
    state.selected = new Set();
    renderMain();
  }

  function toggleSidebar() {
    var open = dom.app.classList.toggle('side-open');
    dom.sideBack.hidden = !open;
  }
  function closeSidebar() {
    dom.app.classList.remove('side-open');
    dom.sideBack.hidden = true;
  }

  /* ==========================================================================
     弹窗 · 书签（新增 / 编辑）
     ========================================================================== */
  /* 书签简介字段兼容 desc / description */
  function linkDescOf(link) {
    if (!link) return '';
    var d = link.desc != null ? link.desc : link.description;
    return d == null ? '' : String(d).trim();
  }
  /* 书签自定义图标地址（icon 字段） */
  function linkIconOf(link) {
    return link && link.icon != null ? String(link.icon).trim() : '';
  }
  /* 校验 / 规范化图标地址：只接受 http(s)，缺协议时补 https:// */
  function normalizeIconUrl(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return { ok: true, url: '' };
    if (/\s/.test(s)) return { ok: false, error: '图标地址中不能包含空格' };
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) s = 'https://' + s;
    var scheme = s.slice(0, s.indexOf(':')).toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') return { ok: false, error: '图标地址只支持 http / https 链接' };
    try {
      var u = new URL(s);
      if (!u.hostname || (u.hostname.indexOf('.') === -1 && u.hostname !== 'localhost' && u.hostname.indexOf(':') === -1)) throw new Error('bad host');
    } catch (e) {
      return { ok: false, error: '图标地址格式不正确，请检查一下' };
    }
    return { ok: true, url: s };
  }

  function openLinkModal(mode, link) {
    var editing = mode === 'edit' && !!link;
    var curParent = editing ? (findParent(link) || {}).parent : currentFolder();
    if (editing && !curParent) { toast('找不到这个书签所在的分类，请刷新页面重试', 'err'); return; }
    var folders = collectFolders();

    var titleIn = el('input', 'input');
    titleIn.type = 'text'; titleIn.id = 'lkTitle'; titleIn.maxLength = 120;
    titleIn.placeholder = '例如：百度'; titleIn.autofocus = true;
    titleIn.value = editing ? link.title : '';

    var urlIn = el('input', 'input');
    urlIn.type = 'text'; urlIn.id = 'lkUrl'; urlIn.placeholder = 'https://example.com/';
    urlIn.inputMode = 'url'; urlIn.spellcheck = false; urlIn.autocapitalize = 'off'; urlIn.autocomplete = 'off';
    urlIn.value = editing ? link.url : '';

    var descIn = el('textarea', 'input input-desc');
    descIn.id = 'lkDesc'; descIn.rows = 2; descIn.maxLength = 300;
    descIn.placeholder = '一句话介绍这个网站（选填）';
    descIn.value = editing ? linkDescOf(link) : '';

    var tagsIn = el('input', 'input');
    tagsIn.type = 'text'; tagsIn.id = 'lkTags'; tagsIn.maxLength = 160;
    tagsIn.placeholder = '用逗号分隔，如：AI, 工具, 设计（选填）';
    tagsIn.autocomplete = 'off'; tagsIn.spellcheck = false;
    tagsIn.value = editing ? linkTagsOf(link).join(', ') : '';

    var iconIn = el('input', 'input');
    iconIn.type = 'text'; iconIn.id = 'lkIcon'; iconIn.maxLength = 500;
    iconIn.placeholder = 'https://example.com/favicon.ico（选填）';
    iconIn.inputMode = 'url'; iconIn.spellcheck = false; iconIn.autocapitalize = 'off'; iconIn.autocomplete = 'off';
    iconIn.value = editing ? linkIconOf(link) : '';
    var iconPrev = el('img', 'icon-prev');
    iconPrev.alt = ''; iconPrev.referrerPolicy = 'no-referrer'; iconPrev.hidden = true;
    var iconPrevWrap = el('span', 'icon-prev-wrap');
    iconPrevWrap.appendChild(iconPrev);
    function syncIconPrev() {
      var r = normalizeIconUrl(iconIn.value);
      if (r.ok && r.url) { iconPrev.src = r.url; iconPrev.hidden = false; }
      else { iconPrev.removeAttribute('src'); iconPrev.hidden = true; }
    }
    iconPrev.addEventListener('load', function () { iconPrev.classList.add('ok'); iconPrev.hidden = false; });
    iconPrev.addEventListener('error', function () { iconPrev.classList.remove('ok'); iconPrev.hidden = true; });
    iconIn.addEventListener('input', function () { iconPrev.classList.remove('ok'); syncIconPrev(); });

    var sel = el('select', 'input');
    sel.id = 'lkFolder';
    folders.forEach(function (f, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = f.path;
      if (f.node === curParent) o.selected = true;
      sel.appendChild(o);
    });

    var dup = el('p', 'field-warn'); dup.hidden = true;
    var err = el('p', 'field-err'); err.hidden = true;

    var titleField = el('div', 'field');
    var tl = el('label', '', '书签标题'); tl.htmlFor = 'lkTitle';
    titleField.appendChild(tl); titleField.appendChild(titleIn);
    var urlField = el('div', 'field');
    var ul = el('label', '', '网址'); ul.htmlFor = 'lkUrl';
    urlField.appendChild(ul); urlField.appendChild(urlIn); urlField.appendChild(dup);
    var descField = el('div', 'field');
    var dl = el('label', '', '网站介绍（选填）'); dl.htmlFor = 'lkDesc';
    var dh = el('p', 'hint', '显示在书签卡片标题下方，最多两行；留空则和以前一样显示网址。');
    descField.appendChild(dl); descField.appendChild(descIn); descField.appendChild(dh);
    var tagsField = el('div', 'field');
    var tgl = el('label', '', '标签（选填）'); tgl.htmlFor = 'lkTags';
    var tgh = el('p', 'hint', '多个标签用逗号分隔，最多 10 个；前台搜索能按标签找到这个书签。');
    tagsField.appendChild(tgl); tagsField.appendChild(tagsIn); tagsField.appendChild(tgh);
    var iconField = el('div', 'field');
    var il = el('label', '', '图标地址（选填）'); il.htmlFor = 'lkIcon';
    var ih = el('p', 'hint', '填一张图片的直链作为网站 logo；留空则自动抓取网站图标，抓取失败时显示字母色块。');
    var iconRow = el('div', 'icon-row');
    iconRow.appendChild(iconIn); iconRow.appendChild(iconPrevWrap);
    iconField.appendChild(il); iconField.appendChild(iconRow); iconField.appendChild(ih);
    var folderField = el('div', 'field');
    var fl = el('label', '', '所属分类'); fl.htmlFor = 'lkFolder';
    folderField.appendChild(fl); folderField.appendChild(sel);

    function updateDup() {
      dup.hidden = true;
      var r = normalizeUrl(urlIn.value);
      if (!r.ok) return;
      var target = folders[+sel.value] ? folders[+sel.value].node : curParent;
      var lower = r.url.toLowerCase();
      var hit = (target.children || []).some(function (c) {
        return c.type === 'link' && c !== link && String(c.url).trim().toLowerCase() === lower;
      });
      if (hit) {
        dup.textContent = '提示：该分类下已经有一个相同网址的书签了，仍然可以继续保存。';
        dup.hidden = false;
      }
    }
    urlIn.addEventListener('input', updateDup);
    sel.addEventListener('change', updateDup);

    function showErr(msg) { err.textContent = msg; err.hidden = false; }

    function submit() {
      err.hidden = true;
      var title = titleIn.value.trim();
      var desc = descIn.value.replace(/\s+/g, ' ').trim();
      var tags = parseTagsInput(tagsIn.value);
      var ir = normalizeIconUrl(iconIn.value);
      if (!ir.ok) { showErr(ir.error); iconIn.focus(); return; }
      var icon = ir.url;
      var r = normalizeUrl(urlIn.value);
      if (!r.ok) { showErr(r.error); urlIn.focus(); return; }
      if (!title) title = hostTitle(r.url);
      var target = folders[+sel.value] ? folders[+sel.value].node : curParent;
      if (editing) {
        var p = findParent(link);
        if (!p) { showErr('找不到这个书签所在的分类，请刷新页面重试。'); return; }
        if (link.title === title && link.url === r.url && linkDescOf(link) === desc && linkTagsOf(link).join('\u0001') === tags.join('\u0001') && linkIconOf(link) === icon && p.parent === target) { closeModal(); return; }
        var moved = p.parent !== target;
        closeModal();
        mutate((moved ? '移动并编辑书签「' : '编辑书签「') + title + '」', function () {
          link.title = title;
          link.url = r.url;
          if (desc) link.desc = desc; else delete link.desc;
          delete link.description;
          if (tags.length) link.tags = tags; else delete link.tags;
          if (icon) link.icon = icon; else delete link.icon;
          if (moved) {
            var cur = findParent(link);
            if (cur) cur.parent.children.splice(cur.index, 1);
            target.children.push(link);
          }
        });
      } else {
        closeModal();
        mutate('新增书签「' + title + '」', function () {
          var item = { type: 'link', title: title, url: r.url };
          if (desc) item.desc = desc;
          if (tags.length) item.tags = tags;
          if (icon) item.icon = icon;
          target.children.push(item);
        });
        toast('已添加「' + title + '」' + (target !== currentFolder() ? '到「' + target.title + '」' : ''), 'ok');
      }
    }

    openModal({
      title: editing ? '编辑书签' : '新增书签',
      desc: editing ? '修改后会先保存在本地编辑区，发布后才更新线上。' : '将添加到「' + pathString(currentFolder()) + '」。',
      build: function (body) {
        body.appendChild(titleField);
        body.appendChild(urlField);
        body.appendChild(iconField);
        body.appendChild(descField);
        body.appendChild(tagsField);
        body.appendChild(folderField);
        body.appendChild(err);
      },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        { label: editing ? '保存修改' : '添加书签', cls: 'btn-primary', icon: 'check', submit: true, onClick: submit }
      ]
    });
    updateDup();
    syncIconPrev();
  }

  /* ==========================================================================
     弹窗 · 批量添加
     ========================================================================== */
  function parseBatch(text, existing, skipExisting) {
    var items = [], errors = [], skipped = 0;
    var seen = Object.create(null);
    var lines = String(text || '').split(/\r?\n/);
    lines.forEach(function (raw, i) {
      var line = raw.trim();
      if (!line || line.charAt(0) === '#') return;
      var title = '', url = '';
      var barIdx = line.indexOf('|');
      if (barIdx > -1) {
        title = line.slice(0, barIdx).trim();
        url = line.slice(barIdx + 1).trim();
      } else {
        var m = line.match(/(?:^|\s)((?:https?|ftp):\/\/\S+)/i);
        if (m) {
          url = m[1];
          title = (line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length)).trim();
        } else {
          var toks = line.split(/\s+/);
          if (toks.length === 1) {
            if (!/[.]/.test(toks[0]) && !/^localhost([:\/?#]|$)/i.test(toks[0])) {
              errors.push({ line: i + 1, text: line, reason: '没识别出网址' });
              return;
            }
            url = toks[0];
            title = '';
          } else {
            var last = toks[toks.length - 1];
            if (/^[\w-]+(\.[\w-]+)+(:\d+)?([\/?#].*)?$/.test(last) || /^localhost(:\d+)?([\/?#].*)?$/i.test(last)) {
              url = last;
              title = toks.slice(0, -1).join(' ');
            } else {
              errors.push({ line: i + 1, text: line, reason: '没识别出网址' });
              return;
            }
          }
        }
      }
      var r = normalizeUrl(url);
      if (!r.ok) { errors.push({ line: i + 1, text: line, reason: r.error }); return; }
      var key = r.url.trim().toLowerCase();
      if (seen[key]) { skipped++; return; }
      if (skipExisting && existing[key]) { skipped++; return; }
      seen[key] = true;
      items.push({ title: title || hostTitle(r.url), url: r.url });
    });
    return { items: items, errors: errors, skipped: skipped };
  }

  function openBatchAddModal() {
    var folder = currentFolder();
    var existing = Object.create(null);
    (folder.children || []).forEach(function (c) {
      if (c.type === 'link') existing[String(c.url).trim().toLowerCase()] = true;
    });

    var ta = el('textarea', 'input');
    ta.rows = 8;
    ta.autofocus = true;
    ta.spellcheck = false;
    ta.placeholder = '每行一条，例如：\n百度 https://www.baidu.com/\nGitHub | https://github.com/\nhttps://example.com/';
    var skip = document.createElement('input');
    skip.type = 'checkbox'; skip.checked = true;
    var skipLab = el('label', 'check');
    skipLab.appendChild(skip);
    skipLab.appendChild(el('span', '', '跳过当前分类中已存在的网址（重复的自动略过）'));
    var preview = el('div', 'batch-preview');
    var err = el('p', 'field-err'); err.hidden = true;

    var field = el('div', 'field');
    var tl = el('label', '', '书签列表'); tl.htmlFor = 'batchText';
    ta.id = 'batchText';
    field.appendChild(tl); field.appendChild(ta);

    var m = openModal({
      title: '批量添加书签',
      desc: '添加到「' + pathString(folder) + '」。支持「标题 网址」「标题 | 网址」或只写网址（标题自动取域名）；以 # 开头的行会忽略。',
      wide: true,
      build: function (body) {
        body.appendChild(field);
        body.appendChild(skipLab);
        body.appendChild(preview);
        body.appendChild(err);
      },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        { label: '添加书签', cls: 'btn-primary', icon: 'check', submit: true, onClick: submit }
      ]
    });
    var primary = m.querySelector('.modal-foot .btn-primary');
    var primaryIcon = ICONS.check;

    function refresh() {
      err.hidden = true;
      var res = parseBatch(ta.value, existing, skip.checked);
      preview.innerHTML = '';
      var l1 = el('div', '');
      var ok = el('b', 'ok', String(res.items.length));
      l1.appendChild(document.createTextNode('将添加 '));
      l1.appendChild(ok);
      l1.appendChild(document.createTextNode(' 条'));
      if (res.skipped) {
        var w = el('span', 'warn', ' · 跳过 ' + res.skipped + ' 条（已存在或重复）');
        l1.appendChild(w);
      }
      if (res.errors.length) {
        var e = el('span', 'err', ' · ' + res.errors.length + ' 行无法识别');
        l1.appendChild(e);
      }
      preview.appendChild(l1);
      if (res.errors.length) {
        var ul = el('ul', 'batch-errs');
        res.errors.slice(0, 6).forEach(function (er) {
          var txt = er.text.length > 42 ? er.text.slice(0, 42) + '…' : er.text;
          ul.appendChild(el('li', '', '第 ' + er.line + ' 行：' + er.reason + '（' + txt + '）'));
        });
        if (res.errors.length > 6) ul.appendChild(el('li', '', '…还有 ' + (res.errors.length - 6) + ' 行，修改后会自动更新'));
        preview.appendChild(ul);
      }
      primary.disabled = !res.items.length;
      primary.innerHTML = primaryIcon + '<span>' + (res.items.length ? '添加 ' + res.items.length + ' 条' : '添加书签') + '</span>';
    }

    function submit() {
      var res = parseBatch(ta.value, existing, skip.checked);
      if (!res.items.length) {
        err.textContent = '没有可添加的书签，请检查输入内容（每行一条，网址需要以 http(s):// 开头或为域名）。';
        err.hidden = false;
        return;
      }
      closeModal();
      mutate('批量添加 ' + res.items.length + ' 个书签', function () {
        res.items.forEach(function (it) { folder.children.push({ type: 'link', title: it.title, url: it.url }); });
      });
      toast('已添加 ' + res.items.length + ' 个书签' + (res.skipped ? '，跳过 ' + res.skipped + ' 条重复' : ''), 'ok');
    }

    ta.addEventListener('input', refresh);
    skip.addEventListener('change', refresh);
    refresh();
  }

  /* ==========================================================================
     弹窗 · 分类（新建 / 重命名）
     ========================================================================== */
  function openFolderModal(mode, folder) {
    var editing = mode === 'rename' && !!folder;
    var parent = editing ? (findParent(folder) || {}).parent : currentFolder();
    if (!editing && !parent) parent = currentFolder();

    var nameIn = el('input', 'input');
    nameIn.type = 'text'; nameIn.id = 'folderNameInput'; nameIn.maxLength = 60;
    nameIn.placeholder = '例如：我的常用'; nameIn.autofocus = true;
    nameIn.value = editing ? folder.title : '';

    var err = el('p', 'field-err'); err.hidden = true;
    var field = el('div', 'field');
    var lb = el('label', '', '分类名称'); lb.htmlFor = 'folderNameInput';
    field.appendChild(lb); field.appendChild(nameIn);

    var desc;
    if (editing) {
      desc = parent ? '位于「' + pathString(parent) + '」。改名后前台该分类的访问地址会跟着变化。' : '这是根分类，改名后前台首页入口的名称会跟着变化。';
    } else {
      desc = '将创建在「' + pathString(parent) + '」下。';
    }

    function submit() {
      err.hidden = true;
      var name = nameIn.value.trim();
      if (!name) { err.textContent = '请输入分类名称'; err.hidden = false; nameIn.focus(); return; }
      if (name.length > 60) { err.textContent = '分类名称太长了，请控制在 60 个字以内。'; err.hidden = false; nameIn.focus(); return; }
      var siblings = parent ? (parent.children || []).filter(function (c) { return c.type === 'folder' && c !== folder; }) : [];
      if (siblings.some(function (c) { return c.title === name; })) {
        err.textContent = '同一级下已经有一个叫「' + name + '」的分类了，换个名称吧。';
        err.hidden = false; nameIn.focus(); return;
      }
      if (editing) {
        if (name === folder.title) { closeModal(); return; }
        closeModal();
        mutate('重命名分类为「' + name + '」', function () { folder.title = name; });
      } else {
        var nf = { type: 'folder', title: name, children: [] };
        state.expanded.add(parent);
        closeModal();
        mutate('新建分类「' + name + '」', function () { parent.children.push(nf); });
        toast('已新建分类「' + name + '」', 'ok');
      }
    }

    openModal({
      title: editing ? '重命名分类' : '新建子分类',
      desc: desc,
      build: function (body) { body.appendChild(field); body.appendChild(err); },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        { label: editing ? '保存' : '创建分类', cls: 'btn-primary', icon: 'check', submit: true, onClick: submit }
      ]
    });
  }

  /* ==========================================================================
     弹窗 · 加密设置
     ========================================================================== */
  function openLockModal(folder) {
    var locked = !!folder.lock;
    var pwIn = el('input', 'input');
    pwIn.type = 'password'; pwIn.id = 'lockPwInput'; pwIn.autocomplete = 'new-password';
    pwIn.placeholder = locked ? '输入新密码（留空则保持不变）' : '设置访问密码';
    pwIn.autofocus = true;

    var err = el('p', 'field-err'); err.hidden = true;
    var field = el('div', 'field');
    var lb = el('label', '', '访问密码'); lb.htmlFor = 'lockPwInput';
    field.appendChild(lb); field.appendChild(pwIn);
    var hint = el('p', 'hint', '密码用于前台打开该分类时的访问校验（以 btoa 编码写入 lock 字段）。这只是简单的访问限制，不是真正的加密——数据文件里内容仍是明文，请不要放重要隐私。密码仅支持英文字母、数字和常见符号，不支持中文。');

    var buttons = [{ label: '取消', cls: 'btn-ghost', onClick: closeModal }];
    if (locked) {
      buttons.push({
        label: '解除加密', cls: 'btn-danger-ghost', icon: 'unlock',
        onClick: function () {
          closeModal();
          var title = folder.title;
          mutate('解除加密「' + title + '」', function () { delete folder.lock; });
          toast('已解除「' + title + '」的访问密码', 'ok');
        }
      });
    }
    buttons.push({
      label: locked ? '保存密码' : '加密此分类', cls: 'btn-primary', icon: 'lock', submit: true,
      onClick: function () {
        err.hidden = true;
        var pw = pwIn.value;
        if (locked && !pw) { closeModal(); return; }
        if (!pw) { err.textContent = '请输入密码'; err.hidden = false; pwIn.focus(); return; }
        if (/[^\x00-\xff]/.test(pw)) { err.textContent = '密码只能使用英文字母、数字和常见符号（不支持中文）。'; err.hidden = false; pwIn.focus(); return; }
        var lockVal;
        try { lockVal = btoa(pw); } catch (e) { err.textContent = '密码包含不支持的字符，请换一个。'; err.hidden = false; pwIn.focus(); return; }
        if (folder.lock === lockVal) { closeModal(); return; }
        var title = folder.title;
        closeModal();
        mutate((locked ? '修改「' : '加密「') + title + '」的密码', function () { folder.lock = lockVal; });
        toast((locked ? '已修改「' : '已加密「') + title + '」的访问密码', 'ok');
      }
    });

    openModal({
      title: locked ? '加密设置' : '加密分类',
      desc: '「' + folder.title + '」' + (locked ? '当前已设置访问密码。' : ''),
      build: function (body) { body.appendChild(field); body.appendChild(hint); body.appendChild(err); },
      buttons: buttons
    });
  }

  /* ==========================================================================
     弹窗 · 移动到（分类树选择器）
     ========================================================================== */
  function openMoveModal(opts) {
    var selected = opts.defaultTarget || rootFolder();
    var picker = el('div', 'picker');
    var rows = [];
    var primary = null;

    function walk(node, depth) {
      if (opts.exclude && node === opts.exclude) return;
      var row = el('div', 'pick-row' + (node === selected ? ' is-sel' : ''));
      row.style.paddingLeft = (8 + depth * 16) + 'px';
      row.appendChild(el('span', 'pick-radio'));
      row.appendChild(svg('folder'));
      row.appendChild(el('span', 'pick-name', node.title || '未命名分类'));
      if (node.lock) row.appendChild(svg('lock'));
      row.appendChild(el('span', 'pick-count', fmt(countLinks(node))));
      row.addEventListener('click', function () {
        selected = node;
        rows.forEach(function (r) { r.el.classList.toggle('is-sel', r.node === node); });
        updateBtn();
      });
      rows.push({ el: row, node: node });
      picker.appendChild(row);
      (node.children || []).forEach(function (c) { if (c.type === 'folder') walk(c, depth + 1); });
    }
    walk(rootFolder(), 0);

    var m = openModal({
      title: opts.title,
      desc: opts.desc,
      wide: true,
      build: function (body) { body.appendChild(picker); },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        {
          label: '移动到此处', cls: 'btn-primary', icon: 'move', submit: true,
          onClick: function () {
            if (!selected || selected === opts.noopTarget) return;
            var target = selected;
            closeModal();
            opts.onPick(target);
          }
        }
      ]
    });
    primary = m.querySelector('.modal-foot .btn-primary');
    function updateBtn() { primary.disabled = !selected || selected === opts.noopTarget; }
    updateBtn();
  }

  function moveFolderDialog(folder) {
    var p = findParent(folder);
    if (!p) return;
    openMoveModal({
      title: '移动分类',
      desc: '把「' + folder.title + '」移动到另一个分类下（不能移动到它自己或它的子分类里）。',
      exclude: folder,
      defaultTarget: p.parent,
      noopTarget: p.parent,
      onPick: function (target) {
        state.expanded.add(target);
        mutate('移动分类「' + folder.title + '」', function () {
          var cur = findParent(folder);
          if (cur) cur.parent.children.splice(cur.index, 1);
          target.children.push(folder);
          if (state.path.indexOf(folder) > -1) state.path = pathToNode(folder);
        });
        toast('已把「' + folder.title + '」移动到「' + target.title + '」', 'ok');
      }
    });
  }

  function moveSelectionDialog() {
    var list = (currentFolder().children || []).filter(function (c) { return c.type === 'link' && state.selected.has(c); });
    if (!list.length) return;
    openMoveModal({
      title: '移动书签',
      desc: '把选中的 ' + list.length + ' 个书签移动到…',
      defaultTarget: currentFolder(),
      noopTarget: currentFolder(),
      onPick: function (target) {
        state.expanded.add(target);
        mutate('移动 ' + list.length + ' 个书签', function () {
          list.forEach(function (link) {
            var p = findParent(link);
            if (!p) return;
            p.parent.children.splice(p.index, 1);
            target.children.push(link);
          });
        });
        toast('已移动 ' + list.length + ' 个书签到「' + target.title + '」', 'ok');
      }
    });
  }

  function moveLinkDialog(link) {
    var p = findParent(link);
    if (!p) return;
    openMoveModal({
      title: '移动书签',
      desc: '把「' + link.title + '」移动到…',
      defaultTarget: p.parent,
      noopTarget: p.parent,
      onPick: function (target) {
        state.expanded.add(target);
        mutate('移动书签「' + link.title + '」', function () {
          var cur = findParent(link);
          if (!cur) return;
          cur.parent.children.splice(cur.index, 1);
          target.children.push(link);
        });
        toast('已把「' + link.title + '」移动到「' + target.title + '」', 'ok');
      }
    });
  }

  /* ==========================================================================
     删除确认
     ========================================================================== */
  function confirmDeleteFolder(folder) {
    if (folder === rootFolder()) return;
    var links = countLinks(folder);
    var subs = countSubFolders(folder);
    var msg = el('p', 'confirm-msg');
    msg.appendChild(document.createTextNode('确定删除分类「'));
    var b = el('b', '', folder.title);
    msg.appendChild(b);
    msg.appendChild(document.createTextNode('」吗？它包含 ' + links + ' 个书签' + (subs ? '、' + subs + ' 个子分类' : '') + '，删除后可以通过「撤销」恢复，发布前不会影响线上站点。'));
    openModal({
      title: '删除分类',
      small: true,
      build: function (body) { body.appendChild(msg); },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        {
          label: '删除分类', cls: 'btn-danger', icon: 'trash', submit: true,
          onClick: function () {
            var title = folder.title;
            closeModal();
            mutate('删除分类「' + title + '」', function () {
              var p = findParent(folder);
              if (p) p.parent.children.splice(p.index, 1);
              var i = state.path.indexOf(folder);
              if (i > -1) state.path = state.path.slice(0, i);
              state.expanded.delete(folder);
            });
            toast('已删除分类「' + title + '」', 'ok');
          }
        }
      ]
    });
  }

  function confirmDeleteLink(link) {
    var p = findParent(link);
    if (!p) return;
    var msg = el('p', 'confirm-msg');
    msg.appendChild(document.createTextNode('确定删除书签「'));
    msg.appendChild(el('b', '', link.title || link.url));
    msg.appendChild(document.createTextNode('」吗？删除后可以通过「撤销」恢复，发布前不会影响线上站点。'));
    openModal({
      title: '删除书签',
      small: true,
      build: function (body) { body.appendChild(msg); },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        {
          label: '删除', cls: 'btn-danger', icon: 'trash', submit: true,
          onClick: function () {
            var title = link.title || link.url;
            closeModal();
            mutate('删除书签「' + title + '」', function () {
              var cur = findParent(link);
              if (cur) cur.parent.children.splice(cur.index, 1);
            });
            toast('已删除书签「' + title + '」', 'ok');
          }
        }
      ]
    });
  }

  function deleteSelectionDialog() {
    var list = (currentFolder().children || []).filter(function (c) { return c.type === 'link' && state.selected.has(c); });
    if (!list.length) return;
    confirmModal({
      title: '删除书签',
      message: '确定删除选中的 ' + list.length + ' 个书签吗？删除后可以通过「撤销」恢复，发布前不会影响线上站点。',
      confirmLabel: '删除 ' + list.length + ' 项',
      danger: true,
      onConfirm: function () {
        mutate('删除 ' + list.length + ' 个书签', function () {
          list.forEach(function (link) {
            var p = findParent(link);
            if (p) p.parent.children.splice(p.index, 1);
          });
        });
        toast('已删除 ' + list.length + ' 个书签', 'ok');
      }
    });
  }

  /* ==========================================================================
     弹窗 · 发布
     ========================================================================== */
  /* 发布：用 Git Data API 把本次改动的文件合并成「一个提交」推到分支。
     流程：校验远端文件 sha 没变 → 取分支最新 commit 与 tree → 上传改动文件的 blob →
           建新 tree → 建新 commit → 非强制更新分支引用（远端若被别人推进会失败，不会覆盖）。 */
  function publishChanges(message) {
    var cfg = state.cfg;
    var dataJson = JSON.stringify(state.data);
    var enginesJson = serializeEngines(state.engines);
    var files = [];
    if (dataJson !== state.baseDataJson) files.push({ path: cfg.path, content: dataJson, baseSha: state.sha, kind: 'data' });
    if (enginesJson !== state.baseEnginesJson) files.push({ path: cfg.enginesPath, content: enginesJson, baseSha: state.enginesSha, kind: 'engines' });
    if (!files.length) return Promise.resolve(null);

    var refQuery = '?ref=' + encodeURIComponent(cfg.branch);
    function conflict(msg) {
      var e = new Error(msg + '（409 冲突）');
      e.status = 409;
      return e;
    }

    // 1) 校验远端文件相对编辑起点没有被改过
    return Promise.all(files.map(function (f) {
      return api(contentsUrl(f.path) + refQuery).then(function (meta) {
        var sha = meta && meta.sha;
        if (!f.baseSha) throw conflict('远端已经存在 ' + f.path + '，而本地是在它不存在时开始编辑的');
        if (sha !== f.baseSha) throw conflict('远端文件 ' + f.path + ' 在你编辑期间被更新了');
      }, function (err) {
        if (err && err.status === 404 && !f.baseSha) return; // 远端仍不存在，可以新建
        throw err;
      });
    })).then(function () {
      // 2) 分支最新 commit 与 tree
      return api(repoPath() + '/git/ref/heads/' + encodeURIComponent(cfg.branch));
    }).then(function (refData) {
      var commitSha = refData && refData.object && refData.object.sha;
      if (!commitSha) throw new Error('没有取到分支最新提交，请稍后重试。');
      return api(repoPath() + '/git/commits/' + commitSha).then(function (commit) {
        if (!commit || !commit.tree || !commit.tree.sha) throw new Error('没有取到分支的目录树信息，请稍后重试。');
        return { commitSha: commitSha, treeSha: commit.tree.sha };
      });
    }).then(function (base) {
      // 3) 上传每个改动文件的 blob
      return files.reduce(function (chain, f) {
        return chain.then(function () {
          return api(repoPath() + '/git/blobs', {
            method: 'POST',
            body: { content: encodeB64(f.content), encoding: 'base64' }
          }).then(function (blob) {
            if (!blob || !blob.sha) throw new Error('上传 ' + f.path + ' 失败。');
            f.newSha = blob.sha;
          });
        });
      }, Promise.resolve()).then(function () { return base; });
    }).then(function (base) {
      // 4) 新 tree（基于原 tree，只替换本次改动的文件）
      return api(repoPath() + '/git/trees', {
        method: 'POST',
        body: {
          base_tree: base.treeSha,
          tree: files.map(function (f) {
            return { path: f.path, mode: '100644', type: 'blob', sha: f.newSha };
          })
        }
      }).then(function (tree) {
        if (!tree || !tree.sha) throw new Error('创建目录树失败。');
        return { base: base, treeSha: tree.sha };
      });
    }).then(function (ctx) {
      // 5) 新 commit
      return api(repoPath() + '/git/commits', {
        method: 'POST',
        body: { message: message, tree: ctx.treeSha, parents: [ctx.base.commitSha] }
      }).then(function (commit) {
        if (!commit || !commit.sha) throw new Error('创建提交失败。');
        return commit.sha;
      });
    }).then(function (newCommitSha) {
      // 6) 非强制更新分支引用；不是快进说明期间又有人推了提交
      return api(repoPath() + '/git/refs/heads/' + encodeURIComponent(cfg.branch), {
        method: 'PATCH',
        body: { sha: newCommitSha, force: false }
      }).then(function () {
        return newCommitSha;
      }, function (err) {
        if (err && (err.status === 422 || err.status === 409)) throw conflict('远端分支刚刚有了新的提交');
        throw err;
      });
    }).then(function (newCommitSha) {
      // 7) 更新本地基准（只有全部成功才更新）
      files.forEach(function (f) {
        if (f.kind === 'data') { state.sha = f.newSha; state.baseDataJson = f.content; }
        else { state.enginesSha = f.newSha; state.baseEnginesJson = f.content; }
      });
      refreshDirty();
      removeDraft();
      state.draftInfo = null;
      hideDraftBar();
      return { sha: newCommitSha, url: 'https://github.com/' + cfg.owner + '/' + cfg.repo + '/commit/' + newCommitSha };
    });
  }

  function openPublishModal() {
    if (!state.dirty) return;
    var dataChanged = JSON.stringify(state.data) !== state.baseDataJson;
    var enginesChanged = serializeEngines(state.engines) !== state.baseEnginesJson;
    var hiddenCount = 0;
    state.engines.forEach(function (e) { if (e.hidden) hiddenCount++; });

    var msgIn = el('input', 'input');
    msgIn.type = 'text'; msgIn.id = 'commitMsg'; msgIn.maxLength = 120; msgIn.autofocus = true;
    var defaultWhat = dataChanged && enginesChanged ? '书签数据与搜索引擎配置' : enginesChanged ? '搜索引擎配置' : '书签数据';
    msgIn.value = '更新' + defaultWhat + '（' + fmtDateTime(new Date()) + '）';
    var field = el('div', 'field');
    var lb = el('label', '', '提交说明（commit message）'); lb.htmlFor = 'commitMsg';
    field.appendChild(lb); field.appendChild(msgIn);

    var info = el('div', 'alert alert-ok');
    info.appendChild(el('div', '', '将提交到 ' + state.cfg.owner + '/' + state.cfg.repo + ' 的 ' + state.cfg.branch + ' 分支（本次改动合并为 1 个提交）：'));
    if (dataChanged) {
      info.appendChild(el('div', '', '· ' + state.cfg.path + '（共 ' + fmt(countLinks(rootFolder())) + ' 个书签 · ' + fmt(countSubFolders(rootFolder()) + 1) + ' 个分类）'));
    }
    if (enginesChanged) {
      info.appendChild(el('div', '', '· ' + state.cfg.enginesPath + '（共 ' + fmt(state.engines.length) + ' 个搜索引擎' + (hiddenCount ? '，其中 ' + hiddenCount + ' 个隐藏' : '') + '）'));
    }
    info.appendChild(el('div', '', '发布后 GitHub Pages 会自动重新部署，通常 1–2 分钟生效。'));
    var errBox = el('div', 'alert alert-err'); errBox.hidden = true;

    openModal({
      title: '发布到 GitHub',
      desc: '把当前编辑区的改动提交到仓库，线上书签站随后自动更新。',
      build: function (body) { body.appendChild(field); body.appendChild(info); body.appendChild(errBox); },
      buttons: [
        { label: '取消', cls: 'btn-ghost', onClick: closeModal },
        {
          label: '确认发布', cls: 'btn-primary', icon: 'upload', submit: true,
          onClick: function (btn) {
            errBox.hidden = true;
            var msg = msgIn.value.trim() || '更新书签数据';
            dom.modal.dataset.busy = '1';
            setBusy(btn, true, '正在发布…');
            publishChanges(msg).then(function (res) {
              dom.modal.dataset.busy = '0';
              if (!res) { closeModal(); render(); return; }
              render();
              showPublishSuccess(res);
            }).catch(function (err) {
              dom.modal.dataset.busy = '0';
              setBusy(btn, false);
              errBox.hidden = false;
              errBox.textContent = '发布失败：' + err.message +
                (err.status === 409 ? ' 你的改动还在本地编辑区，建议先到「设置 → 导出书签 JSON」备份，再刷新页面重新加载最新数据后合并。' : '');
            });
          }
        }
      ]
    });
  }

  function showPublishSuccess(res) {
    var commitUrl = res && res.url;
    var m = dom.modal;
    m.dataset.busy = '0';
    m.innerHTML = '';
    m.className = 'modal';
    var wrap = el('div', 'modal-form');
    var body = el('div', 'modal-body');
    body.style.paddingBottom = '18px';
    var done = el('div', 'pub-done');
    var ico = el('span', 'ok-ico');
    ico.appendChild(svg('check'));
    done.appendChild(ico);
    done.appendChild(el('h3', '', '发布成功'));
    done.appendChild(el('p', '', '已提交到 ' + state.cfg.owner + '/' + state.cfg.repo + '（' + state.cfg.branch + '）。GitHub Pages 通常会在 1–2 分钟内完成部署，稍后刷新前台即可看到更新。'));
    if (commitUrl) {
      var a = el('a', '', '在 GitHub 查看这次提交 ↗');
      a.href = commitUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      done.appendChild(a);
    }
    body.appendChild(done);
    wrap.appendChild(body);
    var foot = el('div', 'modal-foot');
    foot.style.justifyContent = 'center';
    var ok = el('button', 'btn btn-primary');
    ok.type = 'button';
    ok.textContent = '完成';
    ok.addEventListener('click', function () { m.close(); });
    foot.appendChild(ok);
    wrap.appendChild(foot);
    m.appendChild(wrap);
    try { ok.focus(); } catch (e) {}
    toast('已发布到 GitHub，1–2 分钟后生效', 'ok');
  }

  /* ==========================================================================
     弹窗 · 设置
     ========================================================================== */
  function setTheme(theme) {
    var dark = theme === 'dark';
    applyTheme(dark);
    try { localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light'); } catch (e) {}
  }
  function currentTheme() {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  }
  function exportJson() {
    var blob = new Blob([JSON.stringify(state.data)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'pintree-' + stamp() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('已导出当前编辑区的数据（发布前仍只是本地文件）', 'info');
  }
  function importJsonFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try {
        data = parseData(String(reader.result || ''));
      } catch (e) {
        toast('导入失败：' + e.message, 'err');
        return;
      }
      confirmModal({
        title: '导入 JSON 数据',
        message: '将用「' + file.name + '」里的数据替换当前编辑区（共 ' + fmt(countLinks(data[0])) + ' 个书签、' + fmt(countSubFolders(data[0]) + 1) + ' 个分类）。导入后可以撤销，发布前不会影响线上站点。',
        confirmLabel: '替换编辑区',
        danger: true,
        onConfirm: function () {
          mutate('导入 JSON 数据', function () {
            state.data = data;
            state.path = [data[0]];
            state.expanded = new Set([data[0]]);
          });
          toast('已导入，确认无误后记得发布', 'ok');
        }
      });
    };
    reader.onerror = function () { toast('读取文件失败，请重试', 'err'); };
    reader.readAsText(file, 'utf-8');
  }
  function resetToPublished() {
    if (!state.dirty) { toast('当前已经和远端一致，没有需要放弃的改动', 'info'); return; }
    confirmModal({
      title: '恢复已发布版本',
      message: '放弃所有未发布的改动，把编辑区恢复成最近一次从 GitHub 读取的数据？',
      confirmLabel: '恢复',
      danger: true,
      onConfirm: function () {
        var titles = pathTitles();
        mutate('恢复到已发布版本', function () {
          state.data = parseData(state.baseDataJson);
          state.engines = parseEngines(state.baseEnginesJson);
          state.path = locate(titles);
          state.expanded = new Set(state.path);
        });
        removeDraft();
        state.draftInfo = null;
        hideDraftBar();
        toast('已恢复到已发布版本', 'ok');
      }
    });
  }

  function openSettingsModal() {
    openModal({
      title: '设置',
      wide: true,
      build: function (body) {
        /* 连接信息 */
        var b1 = el('div', 'set-block');
        b1.appendChild(el('div', 'set-title', 'GitHub 连接'));
        function kv(k, v, mono) {
          var box = el('div', 'set-kv');
          box.appendChild(el('span', 'k', k));
          box.appendChild(el('span', 'v' + (mono ? ' mono' : ''), v));
          return box;
        }
        b1.appendChild(kv('当前账号', state.user && state.user.login ? state.user.login : '—'));
        b1.appendChild(kv('仓库 · 分支', state.cfg.owner + '/' + state.cfg.repo + ' · ' + state.cfg.branch, true));
        b1.appendChild(kv('书签数据文件', state.cfg.path, true));
        b1.appendChild(kv('搜索引擎配置文件', state.cfg.enginesPath, true));
        var tk = state.token || '';
        b1.appendChild(kv('访问令牌', tk.length > 14 ? tk.slice(0, 8) + '••••••' + tk.slice(-4) : '••••••', true));
        var acts = el('div', 'set-actions');
        var changeBtn = el('button', 'btn btn-sm'); changeBtn.type = 'button';
        changeBtn.appendChild(svg('key')); changeBtn.appendChild(el('span', '', '更换令牌 / 仓库'));
        changeBtn.addEventListener('click', function () {
          closeModal();
          confirmModal({
            title: '更换令牌 / 仓库',
            message: '会清除当前保存的令牌并回到登录页；未发布的改动如果没有草稿将丢失，建议先发布或导出备份。',
            confirmLabel: '继续',
            danger: true,
            onConfirm: function () { clearAuth(); location.reload(); }
          });
        });
        var outBtn = el('button', 'btn btn-sm'); outBtn.type = 'button';
        outBtn.appendChild(svg('logout')); outBtn.appendChild(el('span', '', '退出登录'));
        outBtn.addEventListener('click', function () {
          closeModal();
          confirmModal({
            title: '退出登录',
            message: '会清除本机保存的令牌并回到登录页；未发布的改动如果没有草稿将丢失。',
            confirmLabel: '退出',
            danger: true,
            onConfirm: function () { clearAuth(); location.reload(); }
          });
        });
        acts.appendChild(changeBtn);
        acts.appendChild(outBtn);
        b1.appendChild(acts);
        body.appendChild(b1);

        /* 外观 */
        var b2 = el('div', 'set-block');
        b2.appendChild(el('div', 'set-title', '外观'));
        var row2 = el('div', 'set-row');
        row2.appendChild(el('span', 'hint', '与前台书签站共用同一个主题设置。'));
        var seg = el('div', 'seg');
        [['light', '浅色'], ['dark', '深色']].forEach(function (it) {
          var sb = el('button', '', it[1]);
          sb.type = 'button';
          if (currentTheme() === it[0]) sb.classList.add('is-on');
          sb.addEventListener('click', function () {
            setTheme(it[0]);
            for (var i = 0; i < seg.children.length; i++) seg.children[i].classList.remove('is-on');
            sb.classList.add('is-on');
          });
          seg.appendChild(sb);
        });
        row2.appendChild(seg);
        b2.appendChild(row2);
        body.appendChild(b2);

        /* 数据 */
        var b3 = el('div', 'set-block');
        b3.appendChild(el('div', 'set-title', '数据'));
        var fileIn = document.createElement('input');
        fileIn.type = 'file'; fileIn.accept = '.json,application/json'; fileIn.hidden = true;
        fileIn.addEventListener('change', function () {
          var f = fileIn.files && fileIn.files[0];
          fileIn.value = '';
          if (f) importJsonFile(f);
        });
        var acts3 = el('div', 'set-actions');
        var exBtn = el('button', 'btn btn-sm'); exBtn.type = 'button';
        exBtn.appendChild(svg('download')); exBtn.appendChild(el('span', '', '导出书签 JSON'));
        exBtn.addEventListener('click', exportJson);
        var imBtn = el('button', 'btn btn-sm'); imBtn.type = 'button';
        imBtn.appendChild(svg('upload')); imBtn.appendChild(el('span', '', '导入书签 JSON'));
        imBtn.addEventListener('click', function () { fileIn.click(); });
        var rsBtn = el('button', 'btn btn-sm btn-danger-ghost'); rsBtn.type = 'button';
        rsBtn.appendChild(svg('refresh')); rsBtn.appendChild(el('span', '', '恢复已发布版本'));
        rsBtn.addEventListener('click', function () { closeModal(); resetToPublished(); });
        acts3.appendChild(exBtn); acts3.appendChild(imBtn); acts3.appendChild(rsBtn);
        b3.appendChild(acts3);
        b3.appendChild(fileIn);
        b3.appendChild(el('p', 'hint', '这里导入导出的是书签数据（与 json/pintree.json 格式一致）；导入只会替换当前编辑区，点「发布」后才会生效。搜索引擎配置不在此处导入导出。'));
        body.appendChild(b3);

        /* 链接 */
        var b4 = el('div', 'set-block');
        b4.appendChild(el('div', 'set-title', '相关链接'));
        var links = el('div', 'set-links');
        [['https://github.com/' + state.cfg.owner + '/' + state.cfg.repo, 'GitHub 仓库'],
         ['https://github.com/' + state.cfg.owner + '/' + state.cfg.repo + '/actions', 'Actions 部署记录'],
         ['../', '前台书签站']].forEach(function (it) {
          var a = el('a', '', it[1] + ' ↗');
          a.href = it[0];
          if (it[0].indexOf('http') === 0) { a.target = '_blank'; a.rel = 'noopener'; }
          links.appendChild(a);
        });
        b4.appendChild(links);
        body.appendChild(b4);
      },
      buttons: [{ label: '完成', cls: 'btn-primary', icon: 'check', submit: true, onClick: closeModal }]
    });
  }

  /* ==========================================================================
     事件绑定
     ========================================================================== */
  function cacheDom() {
    dom.boot = $('#boot');
    dom.bootText = $('#bootText');
    dom.loginView = $('#loginView');
    dom.loginForm = $('#loginForm');
    dom.tokenInput = $('#tokenInput');
    dom.tokenEye = $('#tokenEye');
    dom.rememberInput = $('#rememberInput');
    dom.loginError = $('#loginError');
    dom.loginBtn = $('#loginBtn');
    dom.cfgOwner = $('#cfgOwner');
    dom.cfgRepo = $('#cfgRepo');
    dom.cfgBranch = $('#cfgBranch');
    dom.cfgPath = $('#cfgPath');
    dom.cfgEnginesPath = $('#cfgEnginesPath');
    dom.enginesEntry = $('#enginesEntry');
    dom.enginesEntryIco = $('#enginesEntryIco');
    dom.enginesEntrySub = $('#enginesEntrySub');
    dom.enginesEntryChev = $('#enginesEntryChev');
    dom.app = $('#app');
    dom.repoBadge = $('#repoBadge');
    dom.globalSearch = $('#globalSearch');
    dom.gsearchIco = $('#gsearchIco');
    dom.gsearchKbd = $('#gsearchKbd');
    dom.statusPill = $('#statusPill');
    dom.undoBtn = $('#undoBtn');
    dom.redoBtn = $('#redoBtn');
    dom.publishBtn = $('#publishBtn');
    dom.settingsBtn = $('#settingsBtn');
    dom.sideToggle = $('#sideToggle');
    dom.draftBar = $('#draftBar');
    dom.sidebar = $('#sidebar');
    dom.sideBack = $('#sideBack');
    dom.treeFilter = $('#treeFilter');
    dom.tree = $('#tree');
    dom.newRootFolderBtn = $('#newRootFolderBtn');
    dom.main = $('#main');
    dom.view = $('#view');
    dom.batchBar = $('#batchBar');
    dom.toasts = $('#toasts');
    dom.modal = $('#modal');
  }

  function decorateStatic() {
    dom.tokenEye.appendChild(svg('eye'));
    dom.sideToggle.appendChild(svg('menu'));
    dom.gsearchIco.appendChild(svg('search'));
    dom.gsearchKbd.textContent = IS_MAC ? '⌘K' : 'Ctrl K';
    dom.undoBtn.appendChild(svg('undo'));
    dom.redoBtn.appendChild(svg('redo'));
    dom.settingsBtn.appendChild(svg('settings'));
    dom.publishBtn.innerHTML = ICONS.upload + '<span>发布</span>';
    dom.newRootFolderBtn.innerHTML = ICONS.plus + '<span>新建</span>';
    dom.newRootFolderBtn.title = '在「书签栏」下新建分类';
    dom.enginesEntryIco.appendChild(svg('compass'));
    dom.enginesEntryChev.appendChild(svg('chev'));
  }

  function setLoginError(msg) {
    if (msg) {
      dom.loginError.textContent = msg;
      dom.loginError.hidden = false;
    } else {
      dom.loginError.textContent = '';
      dom.loginError.hidden = true;
    }
  }
  function setLoginBusy(on) {
    dom.loginBtn.disabled = !!on;
    dom.loginBtn.innerHTML = '';
    if (on) {
      dom.loginBtn.appendChild(el('span', 'spin'));
      dom.loginBtn.appendChild(el('span', '', '正在连接 GitHub…'));
    } else {
      dom.loginBtn.appendChild(el('span', '', '连接 GitHub'));
    }
  }

  function showLogin(message, cfg, remember) {
    hide(dom.boot);
    hide(dom.app);
    show(dom.loginView);
    dom.cfgOwner.value = cfg.owner;
    dom.cfgRepo.value = cfg.repo;
    dom.cfgBranch.value = cfg.branch;
    dom.cfgPath.value = cfg.path;
    dom.cfgEnginesPath.value = cfg.enginesPath;
    dom.tokenInput.value = '';
    dom.tokenInput.type = 'password';
    dom.tokenEye.innerHTML = '';
    dom.tokenEye.appendChild(svg('eye'));
    dom.tokenEye.setAttribute('aria-label', '显示令牌');
    dom.rememberInput.checked = remember !== false;
    setLoginError(message || '');
    setLoginBusy(false);
    setTimeout(function () { try { dom.tokenInput.focus(); } catch (e) {} }, 30);
  }

  function onLoginSubmit(e) {
    if (e) e.preventDefault();
    setLoginError('');
    var token = dom.tokenInput.value.trim();
    if (!token) { setLoginError('请先粘贴 GitHub 访问令牌。'); dom.tokenInput.focus(); return; }
    var cfg = {
      owner: dom.cfgOwner.value.trim() || DEFAULTS.owner,
      repo: dom.cfgRepo.value.trim() || DEFAULTS.repo,
      branch: dom.cfgBranch.value.trim() || DEFAULTS.branch,
      path: (dom.cfgPath.value.trim() || DEFAULTS.path).replace(/^\/+/, ''),
      enginesPath: (dom.cfgEnginesPath.value.trim() || DEFAULTS.enginesPath).replace(/^\/+/, ''),
      remember: dom.rememberInput.checked
    };
    setLoginBusy(true);
    loadRemote(cfg, token).then(function (payload) {
      parseData(payload.dataText);
      saveAuth(cfg, token, cfg.remember);
      setLoginBusy(false);
      startWithData(payload);
    }).catch(function (err) {
      setLoginBusy(false);
      setLoginError(err && err.message ? err.message : '连接失败，请检查网络后重试。');
    });
  }

  function startWithData(payload) {
    var data = parseData(payload.dataText);
    var engines, enginesWarn = '';
    try {
      engines = parseEngines(payload.enginesText);
    } catch (e) {
      engines = defaultEngines();
      enginesWarn = e.message;
    }
    state.data = data;
    state.engines = engines;
    state.baseDataJson = JSON.stringify(data);
    state.baseEnginesJson = serializeEngines(engines);
    state.sha = payload.dataSha;
    state.enginesSha = payload.enginesSha;
    state.section = 'bookmarks';
    state.path = [data[0]];
    state.expanded = new Set([data[0]]);
    state.undo = [];
    state.redo = [];
    state.selected = new Set();
    state.query = '';
    state.sidebarFilter = '';
    state.highlight = null;
    refreshDirty();
    state.draftInfo = null;
    dom.globalSearch.value = '';
    dom.treeFilter.value = '';
    hide(dom.boot);
    hide(dom.loginView);
    show(dom.app);
    closeSidebar();
    updateRepoBadge();
    checkDraft();
    render();
    if (enginesWarn) toast('搜索引擎配置解析失败，已临时使用默认列表：' + enginesWarn, 'err');
  }

  function enterApp(cfg, token) {
    show(dom.boot);
    if (dom.bootText) dom.bootText.textContent = '正在读取书签数据…';
    hide(dom.loginView);
    hide(dom.app);
    loadRemote(cfg, token).then(function (payload) {
      parseData(payload.dataText);
      startWithData(payload);
    }).catch(function (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        try {
          localStorage.removeItem(TOKEN_KEY);
          sessionStorage.removeItem(TOKEN_KEY);
        } catch (e) {}
      }
      showLogin(err && err.message ? err.message : '连接失败，请检查网络后重试。', cfg, cfg.remember);
    });
  }

  /* ---------- 视图事件 ---------- */
  function handleViewClick(e) {
    var actEl = e.target.closest ? e.target.closest('[data-act]') : null;
    var row = actEl && actEl.closest ? actEl.closest('.row[data-idx]') : null;
    if (!actEl || !row) {
      var frow = e.target.closest ? e.target.closest('.folder-row[data-idx]') : null;
      if (frow && !(e.target.closest && e.target.closest('button, input, a, .handle'))) {
        var node0 = (currentFolder().children || [])[+frow.dataset.idx];
        if (node0 && node0.type === 'folder') openFolder(node0);
      }
      return;
    }
    var act = actEl.getAttribute('data-act');
    if (row.dataset.kind === 'engine') {
      var eIdx = +row.dataset.idx;
      var eng = state.engines[eIdx];
      if (!eng) return;
      if (act === 'edit') openEngineModal('edit', eng, eIdx);
      else if (act === 'up') moveEngine(eIdx, -1);
      else if (act === 'down') moveEngine(eIdx, 1);
      else if (act === 'delete') confirmDeleteEngine(eng, eIdx);
      return;
    }
    var node = (currentFolder().children || [])[+row.dataset.idx];
    if (!node) return;
    if (node.type === 'folder') {
      if (act === 'open') openFolder(node);
      else if (act === 'rename') openFolderModal('rename', node);
      else if (act === 'move') moveFolderDialog(node);
      else if (act === 'lock') openLockModal(node);
      else if (act === 'delete') confirmDeleteFolder(node);
    } else if (node.type === 'link') {
      if (act === 'edit') openLinkModal('edit', node);
      else if (act === 'move') moveLinkDialog(node);
      else if (act === 'delete') confirmDeleteLink(node);
    }
  }

  function handleViewDblClick(e) {
    if (e.target.closest && e.target.closest('button, input, a, .handle, .switch')) return;
    var row = e.target.closest ? e.target.closest('.row[data-idx]') : null;
    if (!row) return;
    if (row.dataset.kind === 'engine') {
      var idx = +row.dataset.idx;
      if (state.engines[idx]) openEngineModal('edit', state.engines[idx], idx);
      return;
    }
    if (!row.classList.contains('link-row')) return;
    var node = (currentFolder().children || [])[+row.dataset.idx];
    if (node && node.type === 'link') openLinkModal('edit', node);
  }

  /* ---------- 拖拽排序 ---------- */
  var drag = null;
  function clearDropMarks() {
    var els = dom.view.querySelectorAll('.row.drop-before, .row.drop-after');
    for (var i = 0; i < els.length; i++) els[i].classList.remove('drop-before', 'drop-after');
  }
  function onDragStart(e) {
    var h = e.target.closest ? e.target.closest('.handle') : null;
    if (!h) return;
    var row = h.closest('.row[data-idx]');
    if (!row || dom.modal.open) { e.preventDefault(); return; }
    drag = { kind: row.dataset.kind, idx: +row.dataset.idx, row: row, target: null };
    row.classList.add('is-dragging');
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'xh-row');
      if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(row, 24, 22);
    } catch (err) {}
  }
  function onDragOver(e) {
    if (!drag) return;
    var row = e.target.closest ? e.target.closest('.row[data-idx]') : null;
    if (!row || row.dataset.kind !== drag.kind) { drag.target = null; clearDropMarks(); return; }
    e.preventDefault();
    try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
    if (row === drag.row) { drag.target = null; clearDropMarks(); return; }
    var rect = row.getBoundingClientRect();
    var after = e.clientY > rect.top + rect.height / 2;
    /* 「本站」固定第一位：拖到它身上一律视为放到它后面 */
    if (drag.kind === 'engine' && row.dataset.idx === '0') after = true;
    clearDropMarks();
    row.classList.add(after ? 'drop-after' : 'drop-before');
    drag.target = { idx: +row.dataset.idx, after: after };
  }
  function onDrop(e) {
    if (!drag) return;
    e.preventDefault();
    var d = drag;
    drag = null;
    clearDropMarks();
    if (d.row) d.row.classList.remove('is-dragging');
    var tgt = d.target;
    if (!tgt || tgt.idx === d.idx) return;
    if (d.kind === 'engine') {
      var arr = state.engines;
      var target = arr[tgt.idx];
      var fromE = d.idx;
      if (!target || fromE < 1) return;
      var posE;
      if (engineIsLocal(target)) posE = 1;
      else {
        posE = tgt.idx + (tgt.after ? 1 : 0);
        if (fromE < tgt.idx) posE -= 1;
        if (posE < 1) posE = 1;
      }
      if (posE === fromE) return;
      mutateEngines('调整搜索引擎顺序', function () {
        var item = arr.splice(fromE, 1)[0];
        arr.splice(posE, 0, item);
      });
      return;
    }
    var kids = currentFolder().children || [];
    var from = d.idx;
    var targetNode = kids[tgt.idx];
    if (!targetNode || targetNode.type !== (d.kind === 'folder' ? 'folder' : 'link')) return;
    var targetIdx = tgt.idx;
    var pos = targetIdx + (tgt.after ? 1 : 0);
    if (from < targetIdx) pos -= 1;
    if (pos === from || pos < 0) return;
    mutate('调整顺序', function () {
      var item = kids.splice(from, 1)[0];
      kids.splice(pos, 0, item);
    });
  }
  function onDragEnd() {
    if (drag && drag.row) drag.row.classList.remove('is-dragging');
    drag = null;
    clearDropMarks();
  }

  function bindEvents() {
    // 登录
    dom.loginForm.addEventListener('submit', onLoginSubmit);
    dom.tokenEye.addEventListener('click', function () {
      var showPw = dom.tokenInput.type === 'password';
      dom.tokenInput.type = showPw ? 'text' : 'password';
      dom.tokenEye.innerHTML = '';
      dom.tokenEye.appendChild(svg(showPw ? 'eyeOff' : 'eye'));
      dom.tokenEye.setAttribute('aria-label', showPw ? '隐藏令牌' : '显示令牌');
      dom.tokenInput.focus();
    });

    // 顶栏
    dom.globalSearch.addEventListener('input', function () {
      clearTimeout(searchTimer);
      var v = dom.globalSearch.value;
      searchTimer = setTimeout(function () { setQuery(v); }, 110);
    });
    dom.globalSearch.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && dom.globalSearch.value) {
        e.preventDefault();
        dom.globalSearch.value = '';
        setQuery('');
      }
    });
    dom.undoBtn.addEventListener('click', doUndo);
    dom.redoBtn.addEventListener('click', doRedo);
    dom.publishBtn.addEventListener('click', openPublishModal);
    dom.settingsBtn.addEventListener('click', openSettingsModal);
    dom.sideToggle.addEventListener('click', toggleSidebar);
    dom.sideBack.addEventListener('click', closeSidebar);
    dom.enginesEntry.addEventListener('click', openEngines);

    // 侧栏
    dom.treeFilter.addEventListener('input', function () {
      clearTimeout(treeTimer);
      var v = dom.treeFilter.value;
      treeTimer = setTimeout(function () { state.sidebarFilter = v; renderSidebar(); }, 100);
    });
    dom.newRootFolderBtn.addEventListener('click', function () {
      if (!state.data) return;
      state.section = 'bookmarks';
      state.path = [rootFolder()];
      state.query = '';
      dom.globalSearch.value = '';
      render();
      openFolderModal('create', null);
    });

    // 主区域（事件委托）
    dom.view.addEventListener('click', handleViewClick);
    dom.view.addEventListener('dblclick', handleViewDblClick);
    dom.view.addEventListener('dragstart', onDragStart);
    dom.view.addEventListener('dragover', onDragOver);
    dom.view.addEventListener('drop', onDrop);
    dom.view.addEventListener('dragend', onDragEnd);

    // 弹窗
    dom.modal.addEventListener('cancel', function (e) {
      if (dom.modal.dataset.busy === '1') e.preventDefault();
    });
    dom.modal.addEventListener('click', function (e) {
      if (e.target === dom.modal && dom.modal.dataset.busy !== '1') dom.modal.close();
    });

    // 快捷键
    document.addEventListener('keydown', function (e) {
      var mod = e.metaKey || e.ctrlKey;
      var key = (e.key || '').toLowerCase();
      var ae = document.activeElement;
      var tag = ae && ae.tagName ? ae.tagName : '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ae && ae.isContentEditable);
      if (mod && key === 'k') {
        if (dom.app.hidden) return;
        e.preventDefault();
        dom.globalSearch.focus();
        dom.globalSearch.select();
        return;
      }
      if (dom.app.hidden || dom.modal.open) return;
      if (mod && key === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) doRedo(); else doUndo();
      } else if (mod && key === 'y' && !typing) {
        e.preventDefault();
        doRedo();
      }
    });

    // 离开前提醒
    window.addEventListener('beforeunload', function (e) {
      if (state.dirty) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    });

    // 窗口尺寸变化时收起移动端侧栏
    window.addEventListener('resize', function () {
      if (window.innerWidth > 920) closeSidebar();
    });
  }

  /* ==========================================================================
     启动
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', function () {
    cacheDom();
    decorateStatic();
    bindEvents();
    var cfg = loadCfg();
    var auth = readStoredAuth();
    if (auth.token) {
      cfg.remember = auth.remember;
      enterApp(cfg, auth.token);
    } else {
      showLogin('', cfg, true);
    }
  });
})();

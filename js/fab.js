/* 右下角悬浮按钮组：手机扫码打开 / 打赏 / 反馈更新 / 深浅色切换 / 返回顶部
   用法：在任意页面 </head> 前加 <link rel="stylesheet" href="css/fab.css">，
        </body> 前加 <script src="js/fab.js"></script>（子目录页面用 ../ 前缀即可，
        资源路径会根据本脚本的 src 自动推算）。
*/
(function () {
  'use strict';

  if (window.__xhFabLoaded) return;
  window.__xhFabLoaded = true;

  /* ---------- 资源前缀：从当前脚本地址反推 ---------- */
  var BASE = (function () {
    var s = document.currentScript;
    if (!s) {
      var all = document.getElementsByTagName('script');
      for (var i = all.length - 1; i >= 0; i--) {
        if (/js\/fab\.js/.test(all[i].getAttribute('src') || all[i].src)) { s = all[i]; break; }
      }
    }
    if (!s) return './';
    var src = s.getAttribute('src') || '';
    if (src && /js\/fab\.js/.test(src)) return src.replace(/js\/fab\.js.*$/, '');
    if (s.src) return s.src.replace(/js\/fab\.js.*$/, '');
    return './';
  })();

  var ICO = {
    scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20v.01M20 20v.01"/></svg>',
    reward: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h13v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M7 3v2M11 3v2M15 3v2"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-11.9 7.3L4 20l1.2-4.6A8.4 8.4 0 1 1 21 11.5Z"/><path d="M8.5 10.5h7M8.5 14h4.5"/></svg>',
    wechat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.3 4.2C5.6 4.2 2.6 6.7 2.6 9.8c0 1.8 1 3.4 2.7 4.4l-.7 2.1 2.5-1.3c.6.2 1.4.3 2.2.3"/><path d="M21.4 13.7c0-2.8-2.7-5-5.9-5s-5.9 2.2-5.9 5 2.7 5 5.9 5c.7 0 1.4-.1 2-.3l2.1 1.1-.6-2c1.4-.9 2.4-2.3 2.4-3.8Z"/><circle cx="7" cy="8.5" r=".7" fill="currentColor" stroke="none"/><circle cx="11.6" cy="8.5" r=".7" fill="currentColor" stroke="none"/><circle cx="13.4" cy="13.2" r=".6" fill="currentColor" stroke="none"/><circle cx="17.4" cy="13.2" r=".6" fill="currentColor" stroke="none"/></svg>',
    top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/><path d="m18 20-6-6-6 6" opacity=".55"/></svg>',
    moon: '<svg class="xh-i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.8 6.8 0 0 0 9.7 9.7Z"/></svg>',
    sun: '<svg class="xh-i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41"/></svg>'
  };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function btn(cls, label, icon) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'xh-fab-btn ' + cls;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = icon;
    return b;
  }

  /* ---------- 弹层 ---------- */

  var lastFocus = null;

  function closeModal() {
    var back = document.querySelector('.xh-modal-back');
    if (back) back.remove();
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
  }

  function openShell(title, bodyHTML) {
    closeModal();
    lastFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'xh-modal-back';
    back.innerHTML =
      '<div class="xh-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<button type="button" class="xh-close" aria-label="关闭">&times;</button>' +
      '<h3>' + esc(title) + '</h3>' + bodyHTML +
      '</div>';
    back.addEventListener('click', function (e) { if (e.target === back) closeModal(); });
    back.querySelector('.xh-close').addEventListener('click', closeModal);
    document.body.appendChild(back);
    return back;
  }

  function loadQrLib() {
    if (window.qrcode) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + 'js/qrcode.min.js';
      s.onload = function () { window.qrcode ? resolve() : reject(new Error('no qrcode')); };
      s.onerror = function () { reject(new Error('load failed')); };
      document.head.appendChild(s);
    });
  }

  function openQr() {
    var url = location.href;
    var back = openShell('用手机打开本页',
      '<div class="xh-qr-box">生成中…</div>' +
      '<p>用手机扫码，随时随地打开这个页面</p>' +
      '<code></code>');
    back.querySelector('code').textContent = url;
    loadQrLib().then(function () {
      var q = window.qrcode(0, 'M');
      q.addData(url);
      q.make();
      var box = back.querySelector('.xh-qr-box');
      if (box) box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    }).catch(function () {
      var box = back.querySelector('.xh-qr-box');
      if (box) box.textContent = '二维码生成失败';
    });
  }

  var IMG_SIZE = { 'reward-qr.jpg': [432, 480], 'feedback-qr.jpg': [480, 444] };

  function openImage(title, src, captionHTML) {
    var key = src.split('/').pop();
    var dim = IMG_SIZE[key] || [480, 480];
    openShell(title,
      '<div class="xh-qr-img"><img src="' + src + '" alt="' + esc(title) + '"' +
      ' width="' + dim[0] + '" height="' + dim[1] + '" decoding="async"></div>' +
      '<p>' + captionHTML + '</p>');
  }

  /* ---------- 留言反馈（移植自 httcup/support：企业微信群机器人 Webhook） ----------
     纯前端直接推送到企业微信群，无后端；发送内容、联系方式、本地时间一并带上。
     与 support 页共用 localStorage 键（同域下共享「最近发送」记录）与频率限制。 */
  var MSG_WEBHOOK = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=42a1a9e9-798c-437d-ae1a-ff2f3dc8e39b';
  var MSG_MAX_BYTES = 2048;
  var MSG_STORAGE_KEY = 'wecom-note:recent';
  var MSG_SENDLOG_KEY = 'wecom-note:sendlog';
  var MSG_RATE_LIMIT = 10;
  var MSG_RATE_WINDOW = 60 * 1000;
  var MSG_MAX_RECENT = 12;

  function msgBytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length;
    return unescape(encodeURIComponent(str)).length;
  }
  function msgPad(n) { return n < 10 ? '0' + n : '' + n; }
  function msgTime(d) {
    return d.getFullYear() + '-' + msgPad(d.getMonth() + 1) + '-' + msgPad(d.getDate()) + ' ' +
      msgPad(d.getHours()) + ':' + msgPad(d.getMinutes()) + ':' + msgPad(d.getSeconds());
  }
  function msgText(text, contactVal, date) {
    return '📮 新投稿\n内容：' + text + '\n联系方式：' + (contactVal || '未填写') + '\n发送时间：' + msgTime(date);
  }
  var MSG_BASE_BYTES = msgBytes(msgText('', '', new Date(2020, 0, 1, 0, 0, 0)));
  var MSG_LIMIT_BYTES = MSG_MAX_BYTES - MSG_BASE_BYTES;

  var msgMemLog = [];
  function msgLoadLog() {
    var raw = null, arr;
    try { raw = localStorage.getItem(MSG_SENDLOG_KEY); } catch (e) {}
    if (raw === null || raw === undefined) arr = msgMemLog.slice();
    else { try { arr = JSON.parse(raw); } catch (e) { arr = []; } }
    if (!Array.isArray(arr)) arr = [];
    var cutoff = Date.now() - MSG_RATE_WINDOW;
    return arr.filter(function (t) { return typeof t === 'number' && t > cutoff; }).sort(function (a, b) { return a - b; });
  }
  function msgSaveLog(arr) {
    msgMemLog = arr.slice();
    try { localStorage.setItem(MSG_SENDLOG_KEY, JSON.stringify(msgMemLog)); } catch (e) {}
  }
  function msgRecordSend(ts) { var arr = msgLoadLog(); arr.push(ts); msgSaveLog(arr); }
  function msgRate(now) {
    var arr = msgLoadLog();
    if (arr.length < MSG_RATE_LIMIT) return { count: arr.length, waitSec: 0 };
    var releaseAt = arr[arr.length - MSG_RATE_LIMIT] + MSG_RATE_WINDOW;
    var ms = releaseAt - now;
    return { count: arr.length, waitSec: ms > 0 ? Math.ceil(ms / 1000) : 0 };
  }
  function msgRecent() {
    try {
      var arr = JSON.parse(localStorage.getItem(MSG_STORAGE_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(function (x) { return x && typeof x.text === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function msgSaveRecent(arr) {
    try { localStorage.setItem(MSG_STORAGE_KEY, JSON.stringify(arr.slice(0, MSG_MAX_RECENT))); } catch (e) {}
  }
  function msgWhen(ts) {
    var d = new Date(ts), now = new Date();
    var hm = msgPad(d.getHours()) + ':' + msgPad(d.getMinutes());
    return d.toDateString() === now.toDateString() ? '今天 ' + hm : (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  }

  function showToast(type, text) {
    var old = document.querySelector('.xh-toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'xh-toast ' + type;
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    t.textContent = text;
    document.body.appendChild(t);
    void t.offsetWidth;
    t.classList.add('show');
    setTimeout(function () {
      t.classList.remove('show');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 260);
    }, 2400);
  }

  function openMessage() {
    closeModal();
    lastFocus = document.activeElement;
    var back = document.createElement('div');
    back.className = 'xh-modal-back';
    back.innerHTML =
      '<div class="xh-modal xh-msg-modal" role="dialog" aria-modal="true" aria-label="留言反馈">' +
        '<button type="button" class="xh-close" aria-label="关闭">&times;</button>' +
        '<h3>留言反馈</h3>' +
        '<p class="xh-msg-sub">我只能收到你的信息，不能回复喔，需要回复请留下您的联系方式</p>' +
        '<div class="xh-msg-field">' +
          '<textarea class="xh-msg-text" rows="4" placeholder="在这里输入要发送的内容…" maxlength="4000" aria-label="留言内容" autocomplete="off" spellcheck="false"></textarea>' +
          '<div class="xh-msg-meta"><span class="xh-msg-tip">按 <kbd class="xh-msg-mod">Ctrl</kbd> + <kbd>Enter</kbd> 快速发送</span><span class="xh-msg-count">0 / 0</span></div>' +
        '</div>' +
        '<div class="xh-msg-contact">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15.5v2.8a1.9 1.9 0 0 1-2.1 1.9 18.9 18.9 0 0 1-8.2-2.9 18.6 18.6 0 0 1-5.7-5.7A18.9 18.9 0 0 1 2.1 3.4 1.9 1.9 0 0 1 4 1.3h2.8a1.9 1.9 0 0 1 1.9 1.6c.1.9.3 1.8.6 2.7a1.9 1.9 0 0 1-.4 2L7.8 8.7a15.2 15.2 0 0 0 5.7 5.7l1.1-1.1a1.9 1.9 0 0 1 2-.4c.9.3 1.8.5 2.7.6a1.9 1.9 0 0 1 1.7 2Z"/></svg>' +
          '<input type="text" class="xh-msg-contact-in" placeholder="联系方式（手机号 / 微信号 / 邮箱，选填）" maxlength="100" autocomplete="off" spellcheck="false" aria-label="联系方式">' +
        '</div>' +
        '<div class="xh-msg-actions"><button type="button" class="xh-msg-send" disabled><span class="xh-msg-spin" aria-hidden="true"></span><span class="xh-msg-send-label">发送</span></button></div>' +
        '<div class="xh-msg-recent"><div class="xh-msg-recent-head"><span>最近发送</span><button type="button" class="xh-msg-clear" hidden>清空记录</button></div><ul class="xh-msg-list"></ul></div>' +
      '</div>';

    var msgEl = back.querySelector('.xh-msg-text');
    var countEl = back.querySelector('.xh-msg-count');
    var fieldEl = back.querySelector('.xh-msg-field');
    var contactEl = back.querySelector('.xh-msg-contact-in');
    var sendBtn = back.querySelector('.xh-msg-send');
    var sendLabel = back.querySelector('.xh-msg-send-label');
    var recentBox = back.querySelector('.xh-msg-list');
    var clearBtn = back.querySelector('.xh-msg-clear');
    var sending = false, coolTimer = null;

    if (/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)) {
      var mk = back.querySelector('.xh-msg-mod');
      if (mk) mk.textContent = '⌘';
    }

    function autoSize() {
      msgEl.style.height = 'auto';
      msgEl.style.height = Math.min(Math.max(msgEl.scrollHeight, 110), 220) + 'px';
    }

    function refresh() {
      var text = msgEl.value;
      var total = msgBytes(msgText(text.trim(), contactEl.value.trim(), new Date()));
      var used = Math.max(0, total - MSG_BASE_BYTES);
      var over = total > MSG_MAX_BYTES;
      var rate = msgRate(Date.now());
      var blocked = rate.waitSec > 0;
      countEl.textContent = used + ' / ' + MSG_LIMIT_BYTES;
      countEl.classList.toggle('over', over);
      fieldEl.classList.toggle('over', over);
      sendBtn.disabled = sending || text.trim().length === 0 || over || blocked;
      sendBtn.title = blocked ? '发送过于频繁，请 ' + rate.waitSec + ' 秒后再试' : '';
      if (!sending) sendLabel.textContent = blocked ? '发送过于频繁，' + rate.waitSec + 's 后可再发' : '发送';
      if (blocked) {
        clearTimeout(coolTimer);
        coolTimer = setTimeout(function () { if (document.body.contains(back)) refresh(); }, 1000);
      }
      autoSize();
    }

    function renderRecent() {
      var arr = msgRecent();
      recentBox.innerHTML = '';
      if (!arr.length) {
        clearBtn.hidden = true;
        var li0 = document.createElement('li');
        li0.className = 'xh-msg-empty';
        li0.textContent = '还没有发送记录';
        recentBox.appendChild(li0);
        return;
      }
      clearBtn.hidden = false;
      arr.forEach(function (it) {
        var li = document.createElement('li');
        li.className = 'xh-msg-item';
        var c = document.createElement('div');
        c.className = 'xh-msg-item-text';
        c.textContent = it.text;
        li.appendChild(c);
        var meta = document.createElement('div');
        meta.className = 'xh-msg-item-meta';
        meta.textContent = (it.contact ? '联系方式：' + it.contact + ' · ' : '') + msgWhen(it.ts);
        li.appendChild(meta);
        recentBox.appendChild(li);
      });
    }

    function send() {
      if (sending) return;
      var text = msgEl.value.trim();
      if (!text) return;
      if (msgBytes(text) > MSG_MAX_BYTES) { showToast('err', '内容超过 ' + MSG_MAX_BYTES + ' 字节上限'); return; }
      var rate = msgRate(Date.now());
      if (rate.waitSec > 0) { showToast('err', '发送过于频繁，请 ' + rate.waitSec + ' 秒后再试'); refresh(); return; }

      sending = true;
      sendBtn.classList.add('loading');
      sendBtn.disabled = true;
      sendLabel.textContent = '发送中…';

      var contactVal = contactEl.value.trim();
      var now = new Date();
      var finalText = msgText(text, contactVal, now);
      var payload = JSON.stringify({ msgtype: 'text', text: { content: finalText } });

      var finish = function (ok) {
        sending = false;
        sendBtn.classList.remove('loading');
        sendLabel.textContent = '发送';
        if (ok) {
          msgRecordSend(now.getTime());
          var arr = msgRecent();
          arr.unshift({ text: text, contact: contactVal, ts: now.getTime() });
          msgSaveRecent(arr);
          renderRecent();
          msgEl.value = '';
          contactEl.value = '';
          showToast('ok', '已发送，感谢反馈！');
        } else {
          showToast('err', '发送失败，请检查网络后重试');
        }
        refresh();
        if (ok) msgEl.focus();
      };

      // 企业微信接口不返回 CORS 头：no-cors + text/plain 发简单请求，服务端照常解析 JSON。
      fetch(MSG_WEBHOOK, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: payload
      }).then(function () {
        setTimeout(function () { finish(true); }, 450);
      }).catch(function () { finish(false); });
    }

    msgEl.addEventListener('input', refresh);
    contactEl.addEventListener('input', refresh);
    contactEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); send(); }
    });
    msgEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); }
    });
    sendBtn.addEventListener('click', send);
    clearBtn.addEventListener('click', function () { msgSaveRecent([]); renderRecent(); });
    function closeMsg() { clearTimeout(coolTimer); closeModal(); }
    back.addEventListener('click', function (e) { if (e.target === back) closeMsg(); });
    back.querySelector('.xh-close').addEventListener('click', closeMsg);

    document.body.appendChild(back);
    renderRecent();
    refresh();
    setTimeout(function () {
      if (window.matchMedia && window.matchMedia('(pointer:fine)').matches) msgEl.focus();
    }, 80);
  }

  /* 空闲时把两张二维码预加载进缓存，点开就是秒出，不再等网络 */
  function preloadImages() {
    ['assets/fab/reward-qr.jpg', 'assets/fab/feedback-qr.jpg'].forEach(function (p) {
      var img = new Image();
      img.src = BASE + p;
    });
  }

  /* ---------- 深浅色主题 ----------
     状态真源是 <html class="dark"> + localStorage['xh-theme']；
     首页 head 里的防闪烁脚本、首页 applyColorTheme、404 页自己的主题按钮
     都会直接改 html.dark，这里用 MutationObserver 兜住图标与文案。         */

  var THEME_KEY = 'xh-theme';
  var LEGACY_KEY = 'theme';          /* 404.html 的历史键，写入时一并兼容 */
  var themeBtn = null;

  function readSavedTheme() {
    try { return localStorage.getItem(THEME_KEY) || localStorage.getItem(LEGACY_KEY); }
    catch (e) { return null; }
  }
  function isDark() { return document.documentElement.classList.contains('dark'); }

  function syncThemeMeta(dark) {
    var color = dark ? '#12161b' : '#ffffff';
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', color);
  }

  function syncThemeUI() {
    var dark = isDark();
    if (themeBtn) {
      /* WAI-ARIA toggle button：名称固定表达状态，aria-pressed 表达开关，
         title 才用作鼠标悬浮时的动作提示，避免读屏时「名称」与「已按下」自相矛盾 */
      themeBtn.title = dark ? '切换到浅色模式' : '切换到深色模式';
      themeBtn.setAttribute('aria-label', '深色模式');
      themeBtn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    }
    syncThemeMeta(dark);
  }

  /* persist=false 用于「跟随系统」和「别的标签页改了主题」，避免回写造成循环 */
  function setTheme(dark, persist) {
    document.documentElement.classList.toggle('dark', dark);
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
        localStorage.setItem(LEGACY_KEY, dark ? 'dark' : 'light');
      } catch (e) {}
    }
    syncThemeUI();
    try {
      window.dispatchEvent(new CustomEvent('xh:themechange', { detail: { theme: dark ? 'dark' : 'light' } }));
    } catch (e) {}
  }

  /* 供其它页面脚本复用，保证全站只走这一套逻辑 */
  window.xhSetTheme = function (theme) { setTheme(theme === 'dark', true); };

  if ('MutationObserver' in window) {
    new MutationObserver(syncThemeUI).observe(document.documentElement, {
      attributes: true, attributeFilter: ['class']
    });
  }

  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSchemeChange = function (e) { if (!readSavedTheme()) setTheme(e.matches, false); };
    if (mq.addEventListener) mq.addEventListener('change', onSchemeChange);
    else if (mq.addListener) mq.addListener(onSchemeChange);
  } catch (e) {}

  window.addEventListener('storage', function (e) {
    if (e.key !== THEME_KEY && e.key !== LEGACY_KEY) return;
    var v = e.newValue || readSavedTheme();
    if (v) setTheme(v === 'dark', false);
  });

  /* ---------- 按钮组 ---------- */

  function build() {
    var fab = document.createElement('div');
    fab.id = 'xh-fab';

    var scan = btn('xh-fab-scan', '手机扫码打开', ICO.scan);
    scan.addEventListener('click', openQr);
    fab.appendChild(scan);

    var msgBtn = btn('xh-fab-msg', '留言反馈', ICO.send);
    msgBtn.addEventListener('click', openMessage);
    fab.appendChild(msgBtn);

    var reward = btn('xh-fab-reward', '打赏一杯咖啡', ICO.reward);
    reward.addEventListener('click', function () {
      openImage('打赏一杯咖啡', BASE + 'assets/fab/reward-qr.jpg',
        '如果这些书签对你有用，可以扫码支持更新。');
    });
    fab.appendChild(reward);

    var wechat = btn('xh-fab-wechat', '微信公众号', ICO.wechat);
    wechat.addEventListener('click', function () {
      openImage('微信公众号', BASE + 'assets/fab/feedback-qr.jpg', '微信扫码关注公众号，获取更新与反馈渠道');
    });
    fab.appendChild(wechat);

    /* 浅色显示月亮（点击进入深色），深色显示太阳；图标由 fab.css 按 html.dark 切换 */
    themeBtn = btn('xh-fab-theme', '深色模式', ICO.moon + ICO.sun);
    themeBtn.addEventListener('click', function () { setTheme(!isDark(), true); });
    fab.appendChild(themeBtn);
    syncThemeUI();

    var top = btn('xh-fab-top', '返回顶部', ICO.top);
    top.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    fab.appendChild(top);

    /* 哨兵元素 + IntersectionObserver 代替逐帧 scroll 监听 */
    var sentinel = document.createElement('div');
    sentinel.className = 'xh-scroll-sentinel';
    sentinel.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(sentinel, document.body.firstChild);
    function setTopVisible(show) { top.classList.toggle('show', show); }
    if ('IntersectionObserver' in window) {
      var topObserver = new IntersectionObserver(function (entries) {
        setTopVisible(!entries[0].isIntersecting);
      }, { threshold: 0 });
      topObserver.observe(sentinel);
    } else {
      function syncTopFallback() {
        setTopVisible((window.scrollY || document.documentElement.scrollTop || 0) > window.innerHeight);
      }
      window.addEventListener('scroll', syncTopFallback, { passive: true });
      syncTopFallback();
    }

    document.body.appendChild(fab);
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });

  /* 立即构建（脚本放在 body 末尾）；个别页面有阻塞式外链脚本，
     不能等 DOMContentLoaded，否则悬浮按钮会迟迟不出现 */
  function init() {
    build();
    if ('requestIdleCallback' in window) {
      requestIdleCallback(preloadImages, { timeout: 2500 });
    } else {
      setTimeout(preloadImages, 1800);
    }
  }

  if (document.body) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init);
  }
})();

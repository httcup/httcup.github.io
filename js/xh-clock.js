/* ============================================================
   xh-clock.js —— 首页「时间 / 日期 / 天气」台历条
   · 农历/干支：js/calendar.js（来自 kindletime，离线，1900-2100）
   · 天气：Open-Meteo（免费、无需 API Key、支持 CORS）
   · 定位：优先手动选择（localStorage）；否则用上次定位缓存（30 分钟内）；
           否则浏览器定位 + 反地理编码取城市名；都失败回退默认城市厦门
   ============================================================ */
(function () {
    'use strict';

    var CFG = {
        defaultLoc: { name: '厦门', lat: 24.4798, lon: 118.0894 },
        weatherRefreshMs: 30 * 60 * 1000,
        geoCacheMs: 30 * 60 * 1000
    };
    var QUICK_CITIES = [
        { name: '厦门', lat: 24.4798, lon: 118.0894 },
        { name: '北京', lat: 39.9042, lon: 116.4074 },
        { name: '上海', lat: 31.2304, lon: 121.4737 },
        { name: '广州', lat: 23.1291, lon: 113.2644 },
        { name: '深圳', lat: 22.5431, lon: 114.0579 },
        { name: '杭州', lat: 30.2741, lon: 120.1551 },
        { name: '成都', lat: 30.5728, lon: 104.0668 },
        { name: '武汉', lat: 30.5928, lon: 114.3055 }
    ];
    var KEY_LOC = 'xh-clock-loc';   // 用户手动选择的城市
    var KEY_GEO = 'xh-clock-geo';   // 最近一次定位结果（带时间戳）

    var $ = function (id) { return document.getElementById(id); };
    var box = $('xhClock');
    if (!box) return;

    var el = {
        hm: $('xcHm'), sec: $('xcSec'),
        ym: $('xcYm'), day: $('xcDay'), week: $('xcWeek'), lunar: $('xcLunar'),
        icon: $('xcWIcon'), temp: $('xcTemp'), desc: $('xcWDesc'), city: $('xcCity'),
        hours: $('xcHours'), days: $('xcDays'), weekNum: $('xcWeekNum'), sun: $('xcSun')
    };
    if (!el.hm) return;

    /* ---------------- 小工具 ---------------- */
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function readJSON(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
    function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function removeKey(k) { try { localStorage.removeItem(k); } catch (e) {} }

    /* ---------------- WMO 天气代码 → 中文 + 线性图标 ---------------- */
    var WMO = {
        0: ['晴', 'sun'], 1: ['晴间多云', 'partly'], 2: ['多云', 'partly'], 3: ['阴', 'cloud'],
        45: ['雾', 'fog'], 48: ['雾凇', 'fog'],
        51: ['毛毛雨', 'rain'], 53: ['小雨', 'rain'], 55: ['中雨', 'rain'],
        56: ['冻雨', 'rain'], 57: ['冻雨', 'rain'],
        61: ['小雨', 'rain'], 63: ['中雨', 'rain'], 65: ['大雨', 'rain'],
        66: ['冻雨', 'rain'], 67: ['冻雨', 'rain'],
        71: ['小雪', 'snow'], 73: ['中雪', 'snow'], 75: ['大雪', 'snow'], 77: ['米雪', 'snow'],
        80: ['阵雨', 'rain'], 81: ['阵雨', 'rain'], 82: ['强阵雨', 'rain'],
        85: ['阵雪', 'snow'], 86: ['阵雪', 'snow'],
        95: ['雷雨', 'thunder'], 96: ['雷雨伴冰雹', 'thunder'], 99: ['雷雨伴冰雹', 'thunder']
    };
    var CLOUD = '<path d="M6.5 17.5h10.2a3.6 3.6 0 0 0 .3-7.2 5.6 5.6 0 0 0-10.8-1.1 3.4 3.4 0 0 0 .3 8.3z"/>';
    function svg(kind) {
        var s = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
        if (kind === 'sun') {
            s += '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>';
        } else if (kind === 'partly') {
            s += '<circle cx="17" cy="7" r="3"/><path d="M17 1.5v1.2M22.5 7h-1.2M20.6 3.4l-.9.9M20.6 10.6l-.9-.9"/>' + CLOUD;
        } else if (kind === 'rain') {
            s += CLOUD + '<path d="M8.5 20.5l-1 2M13 20.5l-1 2M17.5 20.5l-1 2"/>';
        } else if (kind === 'snow') {
            s += CLOUD + '<path d="M8.5 21h.01M13 21h.01M17.5 21h.01"/>';
        } else if (kind === 'fog') {
            s += CLOUD + '<path d="M5 21h14M7.5 23h9"/>';
        } else if (kind === 'thunder') {
            s += CLOUD + '<path d="M12.5 18.5l-2 3h3l-1 2.5"/>';
        } else {
            s += CLOUD;
        }
        return s + '</svg>';
    }
    function wmo(code) { return WMO[code] || ['未知', 'cloud']; }

    /* ---------------- 时钟 / 日期 / 农历 / 周数 ---------------- */
    function isoWeek(d) {
        var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
        var yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
        return Math.ceil((((t - yearStart) / 86400000) + 1) / 7);
    }

    var lastHM = '', lastDate = '', lastSec = '';
    function tick() {
        var now = new Date();
        var hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
        if (hm !== lastHM) { el.hm.textContent = hm; lastHM = hm; }
        if (el.sec) {
            var ss = pad(now.getSeconds());
            if (ss !== lastSec) { el.sec.textContent = ss; lastSec = ss; }
        }

        var dateKey = now.getFullYear() + '-' + now.getMonth() + '-' + now.getDate();
        if (dateKey === lastDate) return;
        lastDate = dateKey;

        var cal = window.ChineseCalendar ? window.ChineseCalendar.get(now) : null;
        el.ym.textContent = cal ? cal.monthText : (now.getFullYear() + '年' + (now.getMonth() + 1) + '月');
        el.day.textContent = cal ? cal.dayText : pad(now.getDate());
        el.week.textContent = cal ? cal.weekday : ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()];
        if (cal) {
            el.lunar.textContent = '';
            el.lunar.appendChild(document.createTextNode(cal.lunarText.slice(0, cal.lunarText.length - cal.lunarShort.length)));
            var lunarMd = document.createElement('span');
            lunarMd.className = 'xc-lunar-md';
            lunarMd.textContent = cal.lunarShort;
            el.lunar.appendChild(lunarMd);
        } else {
            el.lunar.textContent = '';
        }
        el.lunar.title = cal ? cal.lunarText + '　' + cal.ganzhiText : '';
        if (el.weekNum) el.weekNum.textContent = '第' + isoWeek(now) + '周';
    }
    tick();
    // 对齐整秒跳变，避免秒数显示滞后
    (function loop() {
        setTimeout(function () { tick(); loop(); }, 1000 - new Date().getMilliseconds());
    })();

    /* ---------------- 城市管理 ---------------- */
    var loc = null;

    function shortName(name) {
        return String(name || '').replace(/市$/, '').trim() || '当前位置';
    }

    function setCityLabel() {
        if (!el.city || !loc) return;
        el.city.innerHTML = '';
        el.city.appendChild(document.createTextNode(loc.name));
        var caret = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        caret.setAttribute('viewBox', '0 0 24 24');
        caret.setAttribute('fill', 'none');
        caret.setAttribute('stroke', 'currentColor');
        caret.setAttribute('stroke-width', '2');
        caret.setAttribute('stroke-linecap', 'round');
        caret.setAttribute('aria-hidden', 'true');
        caret.innerHTML = '<path d="m6 9 6 6 6-6"/>';
        el.city.appendChild(caret);
        el.city.title = '点击切换城市（当前：' + loc.name + '）';
    }

    function setLoc(next) {
        loc = { name: shortName(next.name), lat: Number(next.lat), lon: Number(next.lon) };
        setCityLabel();
    }

    /* ---------------- 天气请求（Open-Meteo） ---------------- */
    var seq = 0;
    var lastWeather = null;

    function weatherURL() {
        return 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
            '&current=temperature_2m,weather_code' +
            '&hourly=temperature_2m,weather_code' +
            '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset' +
            '&timezone=Asia%2FShanghai&forecast_days=3';
    }

    /* 未来 +3 / +6 / +9 小时预报（时间基准取 API 返回的当地当前时刻） */
    function renderHours(d) {
        if (!el.hours) return;
        var h = d.hourly || {}, times = h.time || [], temps = h.temperature_2m || [], codes = h.weather_code || [];
        var base = (d.current || {}).time || '';
        var i = 0;
        while (i < times.length && times[i] <= base) i++;
        var html = '';
        for (var n = 0; n < 3; n++) {
            var k = i + n * 3;
            if (k >= times.length) break;
            var info = wmo(codes[k]);
            html += '<div class="xc-hour" title="' + info[0] + '">' +
                '<span class="xc-h-t">' + String(times[k]).slice(11, 16) + '</span>' +
                '<span class="xc-h-i">' + svg(info[1]) + '</span>' +
                '<span class="xc-h-c">' + (typeof temps[k] === 'number' ? Math.round(temps[k]) + '°' : '--') + '</span>' +
                '</div>';
        }
        el.hours.innerHTML = html;
    }

    /* 底栏今明后天：天气图标 + 温度区间 */
    function renderDays(d) {
        if (!el.days) return;
        var daily = d.daily || {};
        var codes = daily.weather_code || [], tmax = daily.temperature_2m_max || [], tmin = daily.temperature_2m_min || [];
        var labels = ['今天', '明天', '后天'];
        var fmt = function (v) { return typeof v === 'number' ? Math.round(v) : '--'; };
        var html = '';
        for (var i = 0; i < 3; i++) {
            if (codes[i] === undefined) break;
            var info = wmo(codes[i]);
            html += '<span class="xc-dday" title="' + labels[i] + ' ' + info[0] + '">' +
                '<b>' + labels[i] + '</b>' +
                '<i class="xc-dico">' + svg(info[1]) + '</i>' +
                '<span>' + fmt(tmin[i]) + '-' + fmt(tmax[i]) + '℃</span>' +
                '</span>';
        }
        el.days.innerHTML = html;
    }

    function renderWeather(d) {
        lastWeather = d;
        var cur = d.current || {}, daily = d.daily || {};
        var info = wmo(cur.weather_code);
        el.icon.innerHTML = svg(info[1]);
        el.desc.textContent = info[0];
        el.temp.textContent = typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) + '°' : '--°';
        var rise = (daily.sunrise || [])[0], set = (daily.sunset || [])[0];
        if (el.sun) el.sun.textContent = (rise && set) ? String(rise).slice(11, 16) + ' 日出　' + String(set).slice(11, 16) + ' 日落' : '';
        renderHours(d);
        renderDays(d);
    }

    function loadWeather() {
        if (!loc) return;
        var mySeq = ++seq;
        fetch(weatherURL(), { cache: 'no-cache' })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function (d) {
                if (mySeq !== seq) return; // 已切换城市，丢弃旧响应
                renderWeather(d);
            })
            .catch(function () {
                if (mySeq !== seq) return;
                if (!lastWeather) {
                    el.desc.textContent = '天气暂不可用';
                    el.icon.innerHTML = svg('cloud');
                }
                clearTimeout(retryTimer);
                retryTimer = setTimeout(loadWeather, 5 * 60 * 1000);
            });
    }
    var retryTimer = null;

    /* ---------------- 定位与反地理编码 ---------------- */
    function reverseName(lat, lon) {
        var u = 'https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=zh-CN&lat=' + lat + '&lon=' + lon;
        return fetch(u).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function (j) {
                var a = j.address || {};
                var parts = String(j.display_name || '').split(/[,，]/);
                var cityPart = '';
                for (var i = 0; i < parts.length; i++) {
                    if (/市$/.test(parts[i].trim())) { cityPart = parts[i].trim(); break; }
                }
                return cityPart || a.city || a.town || a.county || a.state || '';
            })
            .catch(function () { return ''; });
    }

    function locateAndApply(opts) {
        opts = opts || {};
        if (!navigator.geolocation) { if (opts.onFail) opts.onFail('当前浏览器不支持定位'); return; }
        locating = true;
        navigator.geolocation.getCurrentPosition(function (pos) {
            locating = false;
            var lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
            reverseName(lat, lon).then(function (name) {
                var next = { name: name || '当前位置', lat: lat, lon: lon };
                writeJSON(KEY_GEO, { name: next.name, lat: lat, lon: lon, ts: Date.now() });
                setLoc(next);
                loadWeather();
                if (opts.onOk) opts.onOk(loc.name);
            });
        }, function (err) {
            locating = false;
            var msg = (err && err.code === 1) ? '定位权限被拒绝' : '定位失败（可手动选择城市）';
            if (opts.onFail) opts.onFail(msg);
        }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 });
    }
    var locating = false;

    /* 初始化位置：手动 > 定位缓存(30min) > 默认；无手动/缓存时后台自动定位 */
    function initLocation() {
        var saved = readJSON(KEY_LOC);
        if (saved && typeof saved.lat === 'number') {
            setLoc(saved);
            loadWeather();
            return;
        }
        var geo = readJSON(KEY_GEO);
        if (geo && typeof geo.lat === 'number' && Date.now() - (geo.ts || 0) < CFG.geoCacheMs) {
            setLoc(geo);
        } else {
            setLoc(CFG.defaultLoc);
            locateAndApply(null);
        }
        loadWeather();
    }

    /* ---------------- 城市选择浮层 ---------------- */
    var pop = null, resBox = null, inputEl = null, msgBox = null;

    function closePop() {
        if (!pop) return;
        pop.remove();
        pop = null;
        el.city.setAttribute('aria-expanded', 'false');
    }

    function openPop() {
        if (pop) { closePop(); return; }
        pop = document.createElement('div');
        pop.className = 'xc-pop';
        pop.setAttribute('role', 'dialog');
        pop.setAttribute('aria-label', '选择城市');
        pop.innerHTML =
            '<div class="xc-pop-h">选择城市</div>' +
            '<form class="xc-pop-search">' +
            '<input type="search" placeholder="输入城市名，如 上海" autocomplete="off" aria-label="城市名">' +
            '<button type="submit">搜索</button>' +
            '</form>' +
            '<div class="xc-pop-res"></div>' +
            '<div class="xc-pop-quick"></div>' +
            '<button type="button" class="xc-pop-geo">📍 自动定位当前位置</button>' +
            '<div class="xc-pop-msg"></div>';

        var quickBox = pop.querySelector('.xc-pop-quick');
        QUICK_CITIES.forEach(function (c) {
            var b = document.createElement('button');
            b.type = 'button';
            b.textContent = c.name;
            b.addEventListener('click', function () {
                writeJSON(KEY_LOC, c);
                setLoc(c);
                closePop();
                loadWeather();
            });
            quickBox.appendChild(b);
        });

        inputEl = pop.querySelector('input');
        resBox = pop.querySelector('.xc-pop-res');
        msgBox = pop.querySelector('.xc-pop-msg');
        var form = pop.querySelector('form');
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            searchCity(inputEl.value.trim());
        });
        pop.querySelector('.xc-pop-geo').addEventListener('click', function () {
            removeKey(KEY_LOC);
            removeKey(KEY_GEO);
            msgBox.textContent = '正在定位…';
            locateAndApply({
                onOk: function (name) {
                    if (!pop) return;
                    msgBox.textContent = '已定位：' + name;
                    setTimeout(function () { if (pop) closePop(); }, 600);
                },
                onFail: function (m) {
                    if (pop) msgBox.textContent = m;
                }
            });
        });

        document.body.appendChild(pop);
        el.city.setAttribute('aria-expanded', 'true');

        var rect = el.city.getBoundingClientRect();
        var pw = pop.offsetWidth, ph = pop.offsetHeight;
        var left = Math.min(rect.left, window.innerWidth - pw - 12);
        left = Math.max(12, left);
        var top = rect.bottom + 6;
        if (top + ph > window.innerHeight - 12) top = Math.max(12, rect.top - ph - 6);
        pop.style.left = left + 'px';
        pop.style.top = top + 'px';

        setTimeout(function () { if (inputEl) inputEl.focus(); }, 0);
    }

    function searchCity(q) {
        if (!q) return;
        resBox.innerHTML = '<div class="xc-pop-hint">搜索中…</div>';
        fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=5&language=zh&format=json')
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function (j) {
                var list = (j && j.results) || [];
                if (!list.length) { resBox.innerHTML = '<div class="xc-pop-hint">没找到城市，换个名字试试</div>'; return; }
                resBox.innerHTML = '';
                list.forEach(function (r) {
                    var item = document.createElement('button');
                    item.type = 'button';
                    item.className = 'xc-pop-item';
                    var region = [r.admin1, r.country].filter(Boolean).join(' · ');
                    item.innerHTML = '<span>' + r.name + '</span><small>' + region + '</small>';
                    item.addEventListener('click', function () {
                        var chosen = { name: r.name, lat: r.latitude, lon: r.longitude };
                        writeJSON(KEY_LOC, chosen);
                        setLoc(chosen);
                        closePop();
                        loadWeather();
                    });
                    resBox.appendChild(item);
                });
            })
            .catch(function () { resBox.innerHTML = '<div class="xc-pop-hint">搜索失败，请检查网络</div>'; });
    }

    el.city.setAttribute('aria-expanded', 'false');
    el.city.addEventListener('click', function (e) { e.stopPropagation(); openPop(); });
    document.addEventListener('click', function (e) {
        if (pop && !pop.contains(e.target) && e.target !== el.city) closePop();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closePop();
    });

    /* ---------------- 启动 ---------------- */
    initLocation();
    setInterval(loadWeather, CFG.weatherRefreshMs);
})();

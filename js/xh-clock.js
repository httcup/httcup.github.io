/* ============================================================
   xh-clock.js —— 首页「时间 / 日期 / 天气」紧凑台历卡片
   · 农历/干支：js/calendar.js（来自 kindletime，离线计算，1900-2100）
   · 天气：Open-Meteo（免费、无需 API Key、支持 CORS）
   · 时钟/日历全部用本地时间；天气失败不影响时钟显示
   ============================================================ */
(function () {
    'use strict';

    // 默认城市：厦门（与 kindletime 的 config.js 一致）。改这里即可换城市。
    var CFG = {
        lat: 24.4798,
        lon: 118.0894,
        city: '厦门',
        weatherRefreshMs: 30 * 60 * 1000
    };

    var $ = function (id) { return document.getElementById(id); };
    var box = $('xhClock');
    if (!box) return;

    var el = {
        hm: $('xcHm'), timeSub: $('xcTimeSub'),
        ym: $('xcYm'), day: $('xcDay'), week: $('xcWeek'), lunar: $('xcLunar'),
        icon: $('xcWIcon'), temp: $('xcTemp'), desc: $('xcWDesc'), city: $('xcCity'),
        range: $('xcRange'), sun: $('xcSun'), hours: $('xcHours')
    };
    if (!el.hm) return;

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
            s += '<circle cx="17" cy="7" r="3"/><path d="M17 1.5v1.2M22.5 7h-1.2M20.6 3.4l-.9.9M20.6 10.6l-.9-.9"/>';
            s += CLOUD;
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

    /* ---------------- 时钟 / 日历 ---------------- */
    function pad(n) { return n < 10 ? '0' + n : '' + n; }

    function isoWeek(d) {
        var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
        var yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
        return Math.ceil((((t - yearStart) / 86400000) + 1) / 7);
    }

    var lastHM = '', lastDate = '';
    function tick() {
        var now = new Date();
        var hm = pad(now.getHours()) + ':' + pad(now.getMinutes());
        if (hm !== lastHM) { el.hm.textContent = hm; lastHM = hm; }

        var dateKey = now.getFullYear() + '-' + now.getMonth() + '-' + now.getDate();
        if (dateKey === lastDate) return;
        lastDate = dateKey;

        var cal = window.ChineseCalendar ? window.ChineseCalendar.get(now) : null;
        el.ym.textContent = cal ? cal.monthText : (now.getFullYear() + '年' + (now.getMonth() + 1) + '月');
        el.day.textContent = cal ? cal.dayText : pad(now.getDate());
        el.week.textContent = cal ? cal.weekday : ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()];
        el.lunar.textContent = cal ? cal.lunarText : '';
        el.lunar.title = cal ? cal.lunarText + '　' + cal.ganzhiText : '';
        if (el.timeSub) el.timeSub.textContent = '第' + isoWeek(now) + '周';
    }
    tick();
    setInterval(tick, 1000);

    /* ---------------- 天气（Open-Meteo） ---------------- */
    var API = 'https://api.open-meteo.com/v1/forecast?latitude=' + CFG.lat + '&longitude=' + CFG.lon +
        '&current=temperature_2m,weather_code' +
        '&hourly=temperature_2m,weather_code' +
        '&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset' +
        '&timezone=Asia%2FShanghai&forecast_days=2';

    if (el.city) el.city.textContent = CFG.city;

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
            var info = WMO[codes[k]] || ['', 'cloud'];
            html += '<div class="xc-hour" title="' + info[0] + '">' +
                '<span class="xc-h-t">' + String(times[k]).slice(11, 16) + '</span>' +
                '<span class="xc-h-i">' + svg(info[1]) + '</span>' +
                '<span class="xc-h-c">' + (typeof temps[k] === 'number' ? Math.round(temps[k]) + '°' : '--') + '</span>' +
                '</div>';
        }
        el.hours.innerHTML = html;
    }

    function renderWeather(d) {
        var cur = d.current || {}, daily = d.daily || {};
        var code = cur.weather_code;
        var info = WMO[code] || ['未知', 'cloud'];
        el.icon.innerHTML = svg(info[1]);
        el.desc.textContent = info[0];
        if (typeof cur.temperature_2m === 'number') {
            el.temp.textContent = Math.round(cur.temperature_2m) + '°';
        }
        var max = daily.temperature_2m_max || [], min = daily.temperature_2m_min || [];
        var fmt = function (v) { return typeof v === 'number' ? Math.round(v) : '--'; };
        el.range.textContent = '今天 ' + fmt(min[0]) + '-' + fmt(max[0]) + '℃　明天 ' + fmt(min[1]) + '-' + fmt(max[1]) + '℃';
        var rise = (daily.sunrise || [])[0], set = (daily.sunset || [])[0];
        if (rise && set && el.sun) {
            el.sun.textContent = String(rise).slice(11, 16) + ' 日出　' + String(set).slice(11, 16) + ' 日落';
        }
        renderHours(d);
    }

    function loadWeather() {
        fetch(API, { cache: 'no-cache' })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(renderWeather)
            .catch(function () {
                el.desc.textContent = '天气暂不可用';
                el.icon.innerHTML = svg('cloud');
                if (!el.temp.textContent) el.temp.textContent = '--°';
                // 5 分钟后重试，不影响时钟
                setTimeout(loadWeather, 5 * 60 * 1000);
            });
    }
    loadWeather();
    setInterval(loadWeather, CFG.weatherRefreshMs);
})();

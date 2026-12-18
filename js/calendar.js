/**
 * chinese-calendar.js —— 极简中文历法计算（离线可用，不依赖任何库）
 * 提供：公历日号 / 年月 / 星期 / 农历（含闰月）/ 干支纪年·纪月·纪日
 *
 * 用法：
 *   var c = ChineseCalendar.get(new Date());
 *   c.day        -> 12
 *   c.monthText  -> "2026年11月"
 *   c.weekday    -> "星期四"
 *   c.lunarText  -> "农历丙午年十月初四"
 *   c.lunarShort -> "十月初四"
 *   c.ganzhiText -> "丙午年己亥月庚寅日"
 *
 * 说明：
 * - 农历数据表覆盖 1900-2100 年；
 * - 干支月以“节”（立春、惊蛰……）为界，节气用经典近似公式计算，
 *   个别年份在节气交节当天可能有 ±1 天误差，用于台历展示足够。
 */
(function (global) {
    "use strict";

    /* 1900-2100 年农历数据：低 4 位 = 闰月月份（0 为无闰），
       0x10000 位 = 闰月大小（1 大 30 天 / 0 小 29 天），
       其余 12 位从正月到腊月，1 = 大月 30 天，0 = 小月 29 天 */
    var lunarInfo = [
        0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
        0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
        0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
        0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
        0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
        0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
        0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
        0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
        0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
        0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0,
        0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
        0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
        0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
        0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
        0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
        0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0,
        0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
        0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
        0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160,
        0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252,
        0x0d520
    ];

    var GAN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
    var ZHI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
    var WEEK = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    var LUNAR_MONTH_NAME = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
    var LUNAR_DAY_NAME = [
        "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
        "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
        "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
    ];

    // 农历 1900 年正月初一 = 公历 1900-01-31
    var LUNAR_BASE = Date.UTC(1900, 0, 31);

    function lYearDays(y) {
        var i, sum = 348;
        for (i = 0x8000; i > 0x8; i >>= 1) {
            sum += (lunarInfo[y - 1900] & i) ? 1 : 0;
        }
        return sum + leapDays(y);
    }

    function leapMonth(y) {
        return lunarInfo[y - 1900] & 0xf;
    }

    function leapDays(y) {
        if (leapMonth(y)) {
            return (lunarInfo[y - 1900] & 0x10000) ? 30 : 29;
        }
        return 0;
    }

    function monthDays(y, m) {
        return (lunarInfo[y - 1900] & (0x10000 >> m)) ? 30 : 29;
    }

    /** 公历 -> 农历 */
    function solarToLunar(y, m, d) {
        var offset = Math.round((Date.UTC(y, m - 1, d) - LUNAR_BASE) / 86400000);
        var i, temp = 0;

        for (i = 1900; i < 2101 && offset > 0; i++) {
            temp = lYearDays(i);
            offset -= temp;
        }
        if (offset < 0) {
            offset += temp;
            i--;
        }
        var lunarYear = i;

        var leap = leapMonth(lunarYear);
        var isLeap = false;
        for (i = 1; i < 13 && offset > 0; i++) {
            if (leap > 0 && i === (leap + 1) && isLeap === false) {
                --i;
                isLeap = true;
                temp = leapDays(lunarYear);
            } else {
                temp = monthDays(lunarYear, i);
            }
            if (isLeap === true && i === (leap + 1)) {
                isLeap = false;
            }
            offset -= temp;
        }
        if (offset === 0 && leap > 0 && i === leap + 1) {
            if (isLeap) {
                isLeap = false;
            } else {
                isLeap = true;
                --i;
            }
        }
        if (offset < 0) {
            offset += temp;
            --i;
        }

        return {
            year: lunarYear,
            month: i,
            day: offset + 1,
            isLeap: isLeap
        };
    }

    /* ---------- 节气（24 节气，用于干支月分界） ---------- */
    var sTermInfo = [0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149, 195551,
        218072, 240693, 263343, 285989, 308563, 331033, 353350, 375494, 397447, 419210,
        440795, 462224, 483532, 504758];

    /** 第 n 个节气在 y 年的日期（n=0 小寒 … n=23 冬至） */
    function sTermDate(y, n) {
        var t = 31556925974.7 * (y - 1900) + sTermInfo[n] * 60000 + Date.UTC(1900, 0, 6, 2, 5);
        var dt = new Date(t);
        return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), t: Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()) };
    }

    /** 儒略日数（用于干支纪日） */
    function jdn(y, m, d) {
        var a = Math.floor((14 - m) / 12);
        var yy = y + 4800 - a;
        var mm = m + 12 * a - 3;
        return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4)
            - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
    }

    /** 干支纪年：以立春为界 */
    function yearGanZhi(y, m, d) {
        var lichun = sTermDate(y, 2); // 立春
        var gy = (Date.UTC(y, m - 1, d) < lichun.t) ? y - 1 : y;
        var idx = ((gy - 4) % 60 + 60) % 60;
        return { year: gy, index: idx, gan: idx % 10, zhi: idx % 12, text: GAN[idx % 10] + ZHI[idx % 12] };
    }

    /** 干支纪月：以“节”为界 */
    function monthGanZhi(y, m, d) {
        var cur = Date.UTC(y, m - 1, d);
        // 收集当年 12 个“节” + 上一年大雪（子月起点）
        var jie = [];
        for (var n = 0; n < 24; n += 2) {
            jie.push({ n: n, t: sTermDate(y, n).t });
        }
        jie.push({ n: 22, t: sTermDate(y - 1, 22).t });

        var picked = jie[0];
        for (var i = 0; i < jie.length; i++) {
            if (jie[i].t <= cur && jie[i].t >= picked.t) {
                picked = jie[i];
            }
        }
        // 节 -> 月支（子=0, 丑=1, 寅=2 …）
        var zhi = (picked.n / 2 + 1) % 12;
        var g = yearGanZhi(y, m, d).gan;
        var yinGan = (2 * g + 2) % 10;            // 寅月天干
        var offset = ((zhi - 2) % 12 + 12) % 12;  // 距寅月几个月
        var gan = (yinGan + offset) % 10;
        return { gan: gan, zhi: zhi, text: GAN[gan] + ZHI[zhi] };
    }

    /** 干支纪日 */
    function dayGanZhi(y, m, d) {
        // 校准：2026-11-12 为庚寅日（干支序号 26，甲子=0）
        var idx = ((jdn(y, m, d) + 49) % 60 + 60) % 60;
        return { index: idx, text: GAN[idx % 10] + ZHI[idx % 12] };
    }

    function get(date) {
        var y = date.getFullYear();
        var m = date.getMonth() + 1;
        var d = date.getDate();

        var lunar = solarToLunar(y, m, d);
        var ygz = yearGanZhi(y, m, d);
        var mgz = monthGanZhi(y, m, d);
        var dgz = dayGanZhi(y, m, d);

        var monthName = (lunar.isLeap ? "闰" : "") + LUNAR_MONTH_NAME[lunar.month - 1] + "月";
        var lunarShort = monthName + LUNAR_DAY_NAME[lunar.day - 1];

        return {
            year: y,
            month: m,
            day: d,
            dayText: d < 10 ? "0" + d : "" + d,
            monthText: y + "年" + m + "月",
            weekday: WEEK[date.getDay()],
            lunarYearGanZhi: GAN[(lunar.year - 4) % 10] + ZHI[(lunar.year - 4) % 12],
            lunarShort: lunarShort,
            lunarText: "农历" + (GAN[(lunar.year - 4) % 10] + ZHI[(lunar.year - 4) % 12]) + "年" + lunarShort,
            ganzhiText: ygz.text + "年" + mgz.text + "月" + dgz.text + "日"
        };
    }

    var api = {
        get: get,
        solarToLunar: solarToLunar,
        yearGanZhi: yearGanZhi,
        monthGanZhi: monthGanZhi,
        dayGanZhi: dayGanZhi,
        sTermDate: sTermDate
    };
    global.ChineseCalendar = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : this);

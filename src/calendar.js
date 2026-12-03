const jalaali = require('jalaali-js');

const PERSIAN_DAYS = [
    'شنبه',
    'یکشنبه',
    'دوشنبه',
    'سه‌شنبه',
    'چهارشنبه',
    'پنج‌شنبه',
    'جمعه'
];

const PERSIAN_MONTHS = [
    '',
    'فروردین',
    'اردیبهشت',
    'خرداد',
    'تیر',
    'مرداد',
    'شهریور',
    'مهر',
    'آبان',
    'آذر',
    'دی',
    'بهمن',
    'اسفند'
];

/**
 * Convert JS Date object to Jalali day of week
 * JavaScript getDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat
 * Jalali day of week: 0 = Sat, 1 = Sun, 2 = Mon, 3 = Tue, 4 = Wed, 5 = Thu, 6 = Fri
 */
function getJalaliDayOfWeek(date) {
    const jsDay = date.getDay(); // 0 is Sunday, 6 is Saturday
    return (jsDay + 1) % 7;
}

function formatDateString(gy, gm, gd) {
    return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

function getDayInfo(gregorianDateStr) {
    const d = new Date(gregorianDateStr + 'T12:00:00');
    const gy = d.getFullYear();
    const gm = d.getMonth() + 1;
    const gd = d.getDate();

    const j = jalaali.toJalaali(gy, gm, gd);
    const dayOfWeek = getJalaliDayOfWeek(d);
    const dayName = PERSIAN_DAYS[dayOfWeek];
    const monthName = PERSIAN_MONTHS[j.jm];

    // Prev / Next days
    const prev = new Date(d);
    prev.setDate(prev.getDate() - 1);
    const next = new Date(d);
    next.setDate(next.getDate() + 1);

    const now = new Date();
    const todayStr = formatDateString(now.getFullYear(), now.getMonth() + 1, now.getDate());

    return {
        gregorian_date: gregorianDateStr,
        prev_date: formatDateString(prev.getFullYear(), prev.getMonth() + 1, prev.getDate()),
        next_date: formatDateString(next.getFullYear(), next.getMonth() + 1, next.getDate()),
        is_today: (gregorianDateStr === todayStr),
        jalali: {
            year: j.jy,
            month: j.jm,
            day: j.jd,
            day_of_week: dayOfWeek,
            day_name: dayName,
            month_name: monthName,
            formatted: `${dayName}، ${j.jd} ${monthName} ${j.jy}`,
            short: `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`
        }
    };
}

function getMonthCalendar(jYear, jMonth, logCountsByDate = {}) {
    if (jMonth < 1) {
        jYear -= 1;
        jMonth = 12;
    } else if (jMonth > 12) {
        jYear += 1;
        jMonth = 1;
    }

    const daysInMonth = jalaali.jalaaliMonthLength(jYear, jMonth);

    // Find first day's weekday
    const firstG = jalaali.toGregorian(jYear, jMonth, 1);
    const firstDateObj = new Date(firstG.gy, firstG.gm - 1, firstG.gd, 12);
    const firstDayWeekday = getJalaliDayOfWeek(firstDateObj);

    const now = new Date();
    const todayStr = formatDateString(now.getFullYear(), now.getMonth() + 1, now.getDate());

    const days = [];
    for (let day = 1; day <= daysInMonth; day++) {
        const g = jalaali.toGregorian(jYear, jMonth, day);
        const gDateStr = formatDateString(g.gy, g.gm, g.gd);
        const logCount = logCountsByDate[gDateStr] || 0;

        days.push({
            day: day,
            gregorian_date: gDateStr,
            has_logs: logCount > 0,
            log_count: logCount,
            is_today: (gDateStr === todayStr)
        });
    }

    let prevMonth = jMonth - 1;
    let prevYear = jYear;
    if (prevMonth < 1) {
        prevMonth = 12;
        prevYear -= 1;
    }

    let nextMonth = jMonth + 1;
    let nextYear = jYear;
    if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
    }

    return {
        year: jYear,
        month: jMonth,
        month_name: PERSIAN_MONTHS[jMonth],
        days_in_month: daysInMonth,
        first_day_weekday: firstDayWeekday,
        days: days,
        prev_month: {
            year: prevYear,
            month: prevMonth,
            month_name: PERSIAN_MONTHS[prevMonth]
        },
        next_month: {
            year: nextYear,
            month: nextMonth,
            month_name: PERSIAN_MONTHS[nextMonth]
        }
    };
}

function getTodayGregorian() {
    const now = new Date();
    return formatDateString(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

module.exports = {
    PERSIAN_DAYS,
    PERSIAN_MONTHS,
    getJalaliDayOfWeek,
    getDayInfo,
    getMonthCalendar,
    getTodayGregorian
};

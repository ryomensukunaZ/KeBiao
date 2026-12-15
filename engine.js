(function () {
  "use strict";

  const DAY = 86400000;
  const MINUTE = 60000;
  const TAIPEI_OFFSET = 8 * 60;
  const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

  // Treat calendar dates as whole UTC days. Browser time zones and DST must
  // never shift a date or change how many weeks have elapsed.
  function dateMs(date) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000")) {
      return NaN;
    }
    const ms = Date.parse(date + "T00:00:00Z");
    return Number.isFinite(ms) && isoDate(ms) === date ? ms : NaN;
  }

  function isoDate(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function validDate(date) {
    return Number.isFinite(dateMs(date));
  }

  function addDays(date, delta) {
    if (!Number.isSafeInteger(delta)) return "";
    const ms = dateMs(date) + delta * DAY;
    const year = new Date(ms).getUTCFullYear();
    return year >= 1 && year <= 9999 ? isoDate(ms) : "";
  }

  function mondayDay(ms) {
    return (new Date(ms).getUTCDay() + 6) % 7 + 1;
  }

  function weekday(date) {
    return mondayDay(dateMs(date));
  }

  function weekOf(termStart, date) {
    const start = dateMs(termStart);
    const monday = start - (mondayDay(start) - 1) * DAY;
    return 1 + Math.floor((dateMs(date) - monday) / (7 * DAY));
  }

  function termOf(state) {
    const start = dateMs(state?.start);
    const end = dateMs(state?.end);
    if (!(start <= end)) return null;
    return {
      start, end,
      firstDay: mondayDay(start),
      excluded: new Set(Array.isArray(state.excluded) ? state.excluded : [])
    };
  }

  function validSchedule(course) {
    return Number.isInteger(course?.day) && course.day >= 1 && course.day <= 7 &&
      ["all", "odd", "even"].includes(course.frequency);
  }

  function validTimes(course) {
    return typeof course.start === "string" && TIME.test(course.start) &&
      typeof course.end === "string" && TIME.test(course.end) && course.start < course.end;
  }

  function interval(course) {
    return course.frequency === "all" ? 1 : 2;
  }

  function datesFor(term, course) {
    if (!term || !validSchedule(course)) return [];
    const excluded = new Set(Array.isArray(course.excluded) ? course.excluded : []);
    // Start at the target weekday in week 1, even for a partial first week.
    // Skipping a holiday never changes the parity of later weeks.
    const step = interval(course) * 7 * DAY;
    const offset = course.day - term.firstDay + (course.frequency === "even" ? 7 : 0);
    const dates = [];
    for (let ms = term.start + offset * DAY; ms <= term.end; ms += step) {
      if (ms < term.start) continue;
      const date = isoDate(ms);
      if (!term.excluded.has(date) && !excluded.has(date)) dates.push(date);
    }
    return dates;
  }

  function courseDates(state, course) {
    return datesFor(termOf(state), course);
  }

  function conflicts(state) {
    const term = termOf(state);
    if (!term || !Array.isArray(state.courses)) return [];
    const courses = state.courses.filter(c => validSchedule(c) && validTimes(c) && c.id);
    const meetings = courses.map(c => new Set(datesFor(term, c)));
    const pairs = [];
    for (let i = 0; i < courses.length; i++) {
      const a = courses[i];
      for (let j = i + 1; j < courses.length; j++) {
        const b = courses[j];
        if (a.day !== b.day || a.end <= b.start || b.end <= a.start) continue;
        const dates = [...meetings[i]].filter(date => meetings[j].has(date));
        if (dates.length) pairs.push({ a: a.id, b: b.id, dates });
      }
    }
    return pairs;
  }

  function utcStamp(date) {
    return date.toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
  }

  function taipeiStamp(ms, time) {
    const [hours, minutes] = time.split(":").map(Number);
    return utcStamp(new Date(ms + (hours * 60 + minutes - TAIPEI_OFFSET) * MINUTE));
  }

  function escapeText(text) {
    return text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
      .replace(/[\\,;]/g, "\\$&")
      .replace(/\r\n|\r|\n/g, "\\n");
  }

  // RFC 5545 folds lines at 75 octets, counting the continuation space.
  function fold(line) {
    let result = "";
    let bytes = 0;
    for (const char of line) {
      const code = char.codePointAt(0);
      const size = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      if (bytes + size > 75) {
        result += "\r\n ";
        bytes = 1;
      }
      result += char;
      bytes += size;
    }
    return result;
  }

  function toICS(state, now = new Date()) {
    const term = termOf(state);
    if (!term || !Array.isArray(state.courses)) throw new RangeError("請確認學期日期與課表。");
    const lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//KeBiao//Timetable//EN", "CALSCALE:GREGORIAN"
    ];
    const stamp = utcStamp(now);
    const ids = new Set();
    for (const c of state.courses) {
      if (!validSchedule(c) || !validTimes(c) ||
          typeof c.id !== "string" || !c.id.trim() || ids.has(c.id) ||
          typeof c.name !== "string" || !c.name.trim() ||
          (c.room != null && typeof c.room !== "string")) {
        throw new RangeError("請確認課程名稱、識別碼、教室與上課時間。");
      }
      ids.add(c.id);
      const dates = datesFor(term, c);
      if (!dates.length) continue;
      const first = dateMs(dates[0]);
      const last = dateMs(dates[dates.length - 1]);
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + encodeURIComponent(c.id) + "@kebiao.local",
        "DTSTAMP:" + stamp,
        "DTSTART:" + taipeiStamp(first, c.start),
        "DTEND:" + taipeiStamp(first, c.end),
        "SUMMARY:" + escapeText(c.name)
      );
      if (c.room) lines.push("LOCATION:" + escapeText(c.room));
      if (first !== last) {
        // In UTC, early Taipei classes start on the previous weekday. Let
        // DTSTART supply that weekday and bound the series by actual meetings.
        const weeks = interval(c);
        lines.push("RRULE:FREQ=WEEKLY;INTERVAL=" + weeks + ";UNTIL=" + taipeiStamp(last, c.start));
        const active = new Set(dates);
        const missing = [];
        for (let ms = first + weeks * 7 * DAY; ms < last; ms += weeks * 7 * DAY) {
          if (!active.has(isoDate(ms))) missing.push(taipeiStamp(ms, c.start));
        }
        if (missing.length) lines.push("EXDATE:" + missing.join(","));
      }
      lines.push("END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  const engine = Object.freeze({ validDate, addDays, weekday, weekOf, courseDates, conflicts, toICS });
  globalThis.CourseEngine = engine;
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
})();

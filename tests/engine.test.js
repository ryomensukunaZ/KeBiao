"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validDate, weekday, addDays, weekOf, courseDates, conflicts, toICS
} = require("../engine.js");

const now = new Date("2026-12-15T03:45:12.987Z");
function course(fields = {}) {
  return {
    id: "a", name: "統計學", room: "A101", day: 1, start: "07:30", end: "08:20",
    frequency: "all", color: "blue", ...fields
  };
}
function term(fields = {}) {
  return {
    start: "2026-12-21", end: "2027-01-18", excluded: [], courses: [course()], ...fields
  };
}
function unfold(text) {
  return text.replace(/\r\n /g, "");
}

test("date validation rejects rollover and noncanonical dates", () => {
  for (const invalid of [
    null, undefined, 0, [], {}, "", "2026-02-29", "2024-02-30", "2026-06-31", "2026-13-01",
    "2026-00-10", "2026-01-00", "0000-01-01", "2026-1-01", " 2026-01-01", "2026-01-01Z"
  ]) assert.equal(validDate(invalid), false);
  assert.ok(validDate("2024-02-29"));
  assert.ok(validDate("2026-12-31"));
});

test("date arithmetic handles leap days, Sundays and partial semester weeks", () => {
  assert.equal(addDays("2024-03-01", -1), "2024-02-29");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(weekday("2026-12-21"), 1);
  assert.equal(weekday("2026-12-27"), 7);
  assert.equal(weekOf("2026-12-23", "2026-12-27"), 1);
  assert.equal(weekOf("2026-12-23", "2026-12-28"), 2);
  assert.equal(weekOf("2026-12-23", "2027-01-04"), 3);
  assert.equal(weekOf("2026-12-23", "2026-12-20"), 0);
  assert.ok(Number.isNaN(weekday("invalid")));
  assert.ok(Number.isNaN(weekOf("", "2026-12-20")));
  assert.equal(addDays("invalid", 10), "");
  assert.equal(addDays("2026-01-01", 1.5), "");
  assert.equal(addDays("9999-12-31", 1), "");
});

test("week parity crosses New Year and includes term endpoints", () => {
  assert.deepEqual(courseDates(term(), course({ frequency: "odd" })),
    ["2026-12-21", "2027-01-04", "2027-01-18"]);
  assert.deepEqual(courseDates(term(), course({ frequency: "even" })),
    ["2026-12-28", "2027-01-11"]);
  const partial = term({ start: "2026-12-23", end: "2027-01-05" });
  assert.deepEqual(courseDates(partial, course({ frequency: "odd" })), ["2027-01-04"]);
  assert.deepEqual(courseDates(partial, course({ frequency: "even" })), ["2026-12-28"]);
  assert.deepEqual(courseDates(partial, course({ day: 7 })), ["2026-12-27", "2027-01-03"]);
  assert.deepEqual(courseDates(partial, course({ day: 2 })), ["2026-12-29", "2027-01-05"]);
});

test("term and course exclusions combine without re-numbering weeks", () => {
  const state = term({ excluded: ["2026-12-21", "2026-12-21", "2027-01-06"] });
  const c = course({ frequency: "odd", excluded: ["2027-01-04", "2026-12-21"] });
  assert.deepEqual(courseDates(state, c), ["2027-01-18"]);
  assert.deepEqual(courseDates(state, course({ frequency: "odd" })), ["2027-01-04", "2027-01-18"]);
  assert.deepEqual(courseDates(state, course({ frequency: "even" })), ["2026-12-28", "2027-01-11"]);
});

test("collision pairs include only actual shared dates and positive time overlap", () => {
  const state = term({
    excluded: ["2026-12-21"],
    courses: [
      course({ frequency: "odd" }),
      course({ id: "b", frequency: "even" }),
      course({ id: "c", start: "08:19", end: "09:00", excluded: ["2027-01-04"] }),
      course({ id: "d", start: "09:00", end: "10:00" }),
      course({ id: "e", day: 2 }),
      course({ id: "f", start: "07:40", end: "07:50", frequency: "odd", excluded: ["2027-01-04", "2027-01-18"] })
    ]
  });
  assert.deepEqual(conflicts(state), [
    { a: "a", b: "c", dates: ["2027-01-18"] },
    { a: "b", b: "c", dates: ["2026-12-28", "2027-01-11"] }
  ]);
});

test("three simultaneous courses produce exactly three pairs", () => {
  const state = term({
    end: "2026-12-21",
    courses: [course(), course({ id: "b", start: "07:40", end: "07:50" }), course({ id: "c" })]
  });
  assert.deepEqual(conflicts(state), [
    { a: "a", b: "b", dates: [state.start] },
    { a: "a", b: "c", dates: [state.start] },
    { a: "b", b: "c", dates: [state.start] }
  ]);
});

test("Taipei morning uses previous UTC day and inclusive biweekly UNTIL", () => {
  const ics = toICS(term({
    courses: [course({ frequency: "odd", excluded: ["2027-01-04"] })]
  }), now);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTAMP:20261215T034512Z\r\n"));
  assert.ok(ics.includes("DTSTART:20261220T233000Z\r\nDTEND:20261221T002000Z\r\n"));
  assert.ok(ics.includes("RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20270117T233000Z\r\n"));
  assert.ok(ics.includes("EXDATE:20270103T233000Z\r\n"));
  assert.ok(ics.includes("SUMMARY:統計學\r\nLOCATION:A101\r\n"));
});

test("first and last cancelled meetings never expand beyond the actual range", () => {
  const ics = toICS(term({
    excluded: ["2026-12-21", "2027-01-04"],
    courses: [course({ excluded: ["2027-01-18"] })]
  }), now);
  assert.ok(ics.includes("DTSTART:20261227T233000Z\r\n"));
  assert.ok(ics.includes("RRULE:FREQ=WEEKLY;INTERVAL=1;UNTIL=20270110T233000Z\r\n"));
  assert.ok(ics.includes("EXDATE:20270103T233000Z\r\n"));
});

test("single meeting, cancelled course and empty timetable", () => {
  const state = term({
    end: "2026-12-21", courses: [course({ room: "" }), course({ id: "b", day: 3 })]
  });
  const ics = toICS(state, now);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
  assert.doesNotMatch(ics, /RRULE|EXDATE|LOCATION/);
  assert.doesNotMatch(toICS({ ...state, excluded: [state.start] }, now), /VEVENT/);
  assert.doesNotMatch(toICS(term({ courses: [] }), now), /VEVENT/);
});

test("UTF-8 folding and escaping protect event boundaries and preserve text", () => {
  const title = "資料結構😀".repeat(22);
  const name = title + ",;\\\r\nEND:VEVENT\nBEGIN:VEVENT";
  const room = "館,1;樓\\2\r3";
  const state = term({ courses: [course({ id: "id:\r\nX:bad", name, room })] });
  const ics = toICS(state, now);
  assert.doesNotMatch(ics.replace(/\r\n/g, ""), /[\r\n]/);
  assert.ok(ics.includes("\r\n "));
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75);
  const text = unfold(Buffer.from(ics).toString("utf8"));
  assert.ok(text.includes("SUMMARY:" + title + "\\,\\;\\\\\\nEND:VEVENT\\nBEGIN:VEVENT\r\n"));
  assert.ok(text.includes("LOCATION:館\\,1\\;樓\\\\2\\n3\r\n"));
  assert.doesNotMatch(text, /\r\nX:bad/);
  assert.equal(text.match(/\r\nBEGIN:VEVENT\r\n/g).length, 1);
});

test("UID stays unique per course and stable across reordering, renaming and export times", () => {
  const a = course({ id: "一/二" });
  const b = course({ id: "%E4%B8%80%2F%E4%BA%8C" });
  const uids = (courses, time) => unfold(toICS(term({ courses }), time)).match(/^UID:.+$/gm);
  const first = uids([a, b], now);
  assert.equal(new Set(first).size, 2);
  assert.deepEqual(uids([b, { ...a, name: "新課名" }], new Date(0)), first.reverse());
});

test("ICS recurrence expansion agrees with the schedule for every weekday and frequency", () => {
  // Miniature independent expansion of the weekly UTC subset generated here.
  const ms = value => Date.parse(value.replace(
    /(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, "$1-$2-$3T$4:$5:$6Z"
  ));
  for (let day = 1; day <= 7; day++) {
    for (const frequency of ["all", "odd", "even"]) {
      const c = course({ day, frequency, excluded: ["2027-03-07", "2027-03-14", "2027-03-21"] });
      const state = term({
        start: "2027-02-17", end: "2027-06-15", courses: [c],
        excluded: Array.from({ length: 30 }, (_, i) => addDays("2027-04-01", i))
      });
      const ics = unfold(toICS(state, now));
      const start = ms(ics.match(/DTSTART:(\w+)/)[1]);
      const [, interval, until] = ics.match(/RRULE:FREQ=WEEKLY;INTERVAL=(\d);UNTIL=(\w+)/);
      const skipped = new Set(ics.match(/EXDATE:([\w,]+)/)[1].split(",").map(ms));
      const actual = [];
      for (let value = start; value <= ms(until); value += Number(interval) * 7 * 86400000) {
        if (!skipped.has(value)) actual.push(value);
      }
      const expected = courseDates(state, c).map(d => Date.parse(d + "T07:30:00+08:00"));
      assert.deepEqual(actual, expected, day + " " + frequency);
    }
  }
});

test("invalid schedules do not crash previews or silently become valid calendar entries", () => {
  for (const bad of [null, {}, term({ start: "oops" }), term({ end: "2025-01-01" })]) {
    assert.deepEqual(courseDates(bad, course()), []);
    assert.deepEqual(conflicts(bad), []);
    assert.throws(() => toICS(bad), RangeError);
  }
  for (const bad of [
    null, course({ day: 0 }), course({ day: 8 }), course({ frequency: "weekly" }),
    course({ start: "24:00" }), course({ start: "08:20" }), course({ end: "06:50" }),
    course({ end: "09:60" }), course({ name: " " }), course({ id: "" })
  ]) assert.throws(() => toICS(term({ courses: [bad] })), RangeError);
  assert.throws(() => toICS(term({ courses: [course(), course()] })), RangeError);
});

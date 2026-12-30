// BetterMoodle web app: words for days and times, the same as in the Android app (core/Format.kt).
// Times are Moodle's: seconds since 1970. `from` is the time that it is now.
'use strict';

globalThis.BMDates = (() => {
  const { tr, upper, lower } = BetterMoodleI18n;
  const MONTH_DAY = { month: 'long', day: 'numeric' };
  const SHORT_DAY = { month: 'short', day: 'numeric' };

  const formats = new Map(); // making one takes longer than using it, and a list has hundreds of dates
  function write(t, options) {
    const key = BetterMoodleI18n.locale + JSON.stringify(options);
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(BetterMoodleI18n.locale, options));
    return formats.get(key).format(new Date(t * 1000));
  }

  const now = () => Math.floor(Date.now() / 1000);
  const time = (t) => write(t, { hour: '2-digit', minute: '2-digit' });
  /** "2026. dec. 10., 20:00" */
  const full = (t) => `${write(t, { ...SHORT_DAY, year: 'numeric' })}, ${time(t)}`;
  /** "2026. december 10., csütörtök" */
  const wholeDay = (t) => write(t, { ...MONTH_DAY, year: 'numeric', weekday: 'long' });
  /** "2026. december" */
  const month = (year, number) => write(new Date(year, number - 1, 1, 12) / 1000, { year: 'numeric', month: 'long' });

  // The calendar's days, not 24 hours: when the clocks change, a day has 23 or 25.
  const dayNumber = (t) => { const d = new Date(t * 1000); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; };
  /** How many days from today, below zero for the past. */
  const daysTo = (t, from = now()) => dayNumber(t) - dayNumber(from);
  const sameYear = (t, from) => new Date(t * 1000).getFullYear() === new Date(from * 1000).getFullYear();

  /** "Holnap", "Hétfő", "December 22.", "2027. január 5." */
  function day(t, from = now()) {
    const days = daysTo(t, from);
    if (days >= -1 && days <= 1) return [tr('Tegnap'), tr('Ma'), tr('Holnap')][days + 1];
    if (days > 1 && days < 7) return upper(write(t, { weekday: 'long' }));
    return sameYear(t, from) ? upper(write(t, MONTH_DAY)) : write(t, { ...MONTH_DAY, year: 'numeric' });
  }
  /** Fits a narrow column: "Tegnap", "Dec. 22." */
  const shortDay = (t, from = now()) => (Math.abs(daysTo(t, from)) <= 1 ? day(t, from) : upper(write(t, SHORT_DAY)));
  /** For lists that reach back: "Tegnap", "Szept. 22.", "2025. nov. 3." */
  const listDay = (t, from = now()) => (sameYear(t, from) || Math.abs(daysTo(t, from)) <= 1 ? shortDay(t, from) : write(t, { ...SHORT_DAY, year: 'numeric' }));
  /** The date itself, where the day's name stands beside it: "december 25." */
  const plainDay = (t) => write(t, MONTH_DAY);
  /** "Holnap, december 25." */
  function longDay(t, from = now()) {
    const name = day(t, from);
    return !sameYear(t, from) || name === upper(plainDay(t)) ? name : `${name}, ${plainDay(t)}`;
  }

  /** The end of a deadline's row, in two lines: "Holnap" and "20:00", or "2 napja lejárt" and "dec. 22." */
  function dueSide(due, from = now()) {
    const days = daysTo(due, from);
    if (due < from) {
      return days >= -1 ? { main: days === 0 ? tr('Ma lejárt') : tr('Tegnap lejárt'), small: time(due), late: true }
        : { main: tr('{1} napja lejárt', -days), small: lower(listDay(due, from)), late: true };
    }
    return { main: days > 1 && days < 7 ? day(due, from) : listDay(due, from), small: time(due), soon: due - from < 86400 };
  }

  function ago(t, from = now()) {
    const seconds = from - t;
    if (seconds < 60) return tr('most');
    if (seconds < 3600) return tr('{1} perce', Math.floor(seconds / 60));
    return seconds < 86400 ? tr('{1} órája', Math.floor(seconds / 3600)) : day(t, from);
  }

  /** "2 nap 3 óra" */
  function span(seconds) {
    const [d, h, m] = [Math.floor(seconds / 86400), Math.floor((seconds % 86400) / 3600), Math.floor((seconds % 3600) / 60)];
    if (d >= 7 || (d && !h)) return tr('{1} nap', d);
    if (d) return tr('{1} nap {2} óra', d, h);
    return h ? (m ? tr('{1} óra {2} perc', h, m) : tr('{1} óra', h)) : tr('{1} perc', m);
  }

  return { now, time, full, wholeDay, month, daysTo, day, shortDay, listDay, plainDay, longDay, dueSide, ago, span };
})();

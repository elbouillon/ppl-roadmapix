'use strict';

/**
 * Aides calendaires. Toutes les dates manipulées ici sont des "jours civils
 * suisses" représentés à minuit UTC : Odoo stocke ses datetimes en UTC, on les
 * convertit d'abord vers le fuseau Europe/Zurich, puis on ne garde que le jour.
 */
const TZ = 'Europe/Zurich';
const DAY = 86400000;

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_FR_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_FR_TICK = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN',
  'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
const DAYS_FR_SHORT = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];

/** Jour civil à Zurich pour un instant donné, sous forme de Date à minuit UTC. */
function zurichDay(instant = new Date()) {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(instant);
  return new Date(ymd + 'T00:00:00Z');
}

/** Champ date/datetime Odoo ("YYYY-MM-DD" ou "YYYY-MM-DD HH:MM:SS" en UTC) → jour civil. */
function odooDay(value) {
  if (!value || typeof value !== 'string') return null;
  if (value.length <= 10) return new Date(value + 'T00:00:00Z');
  return zurichDay(new Date(value.replace(' ', 'T') + 'Z'));
}

function addDays(d, n) { return new Date(d.getTime() + n * DAY); }

function mondayOf(d) {
  const wd = (d.getUTCDay() + 6) % 7;
  return addDays(d, -wd);
}

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const wd = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - wd + 3);
  const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const fwd = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - fwd + 3);
  return { year: t.getUTCFullYear(), week: 1 + Math.round((t - firstThu) / (7 * DAY)) };
}

function weekKey(d) {
  const { year, week } = isoWeek(d);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Nombre de semaines entières entre le lundi de `from` et le lundi de `d` (peut être négatif). */
function weeksBetween(fromMonday, d) {
  return Math.floor((mondayOf(d) - fromMonday) / (7 * DAY));
}

function fmtDayMonth(d, long = false) {
  const months = long ? MONTHS_FR : MONTHS_FR_SHORT;
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

/** "31 août – 4 sept." pour la semaine commençant le lundi donné. */
function weekRangeLabel(monday) {
  return `${fmtDayMonth(monday)} – ${fmtDayMonth(addDays(monday, 4))}`;
}

/** "lundi 24 – vendredi 28 août" pour l'en-tête de la semaine courante. */
function weekLongLabel(monday) {
  const friday = addDays(monday, 4);
  const sameMonth = monday.getUTCMonth() === friday.getUTCMonth();
  const left = sameMonth ? String(monday.getUTCDate()) : fmtDayMonth(monday, true);
  return `lundi ${left} – vendredi ${fmtDayMonth(friday, true)}`;
}

module.exports = {
  TZ, DAY, MONTHS_FR_TICK, DAYS_FR_SHORT,
  zurichDay, odooDay, addDays, mondayOf, isoWeek, weekKey, weeksBetween,
  fmtDayMonth, weekRangeLabel, weekLongLabel,
};

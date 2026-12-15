/**
 * How a year is stored and how it should be read.
 *
 * Each On This Day entry has an integer `y`. A negative year is already BC
 * (49 BC is stored as -49) and the page slug keeps that sign. Most BC entries
 * were stored as ordinary positive years, so "43" was printed with no era.
 *
 * BC_YEAR and UNCLEAR_YEAR are keyed `month-day-year` after reading the entry.
 * A positive year under 1000 that is in neither set is AD: the text names an
 * event that only happened after the era change, and a bare number that small
 * is ambiguous next to the BC dates. Years from 1000 on are left bare.
 * UNCLEAR_YEAR is deliberately unlabelled. Do not add BC or AD there without
 * a source that settles the year.
 */

const BC_YEAR = new Set([
  "1-1-45",
  "1-10-49",
  "1-16-27",
  "2-11-660",
  "3-10-241",
  "3-14-44",
  "3-15-44",
  "3-17-45",
  "4-21-753",
  "5-28-585",
  "6-13-323",
  "8-2-216",
  "8-9-48",
  "8-12-30",
  "8-19-43",
  "8-23-30",
  "8-27-55",
  "8-30-30",
  "9-2-31",
  "9-12-490",
  "9-28-48",
  "10-23-42",
  "11-26-43",
  "12-7-43",
]);

/** Positive years whose era the entry itself does not settle. Left bare. */
export const UNCLEAR_YEAR = new Set([
  "1-4-46",
  "2-14-278",
  "4-27-497",
  "9-21-19",
  "10-22-400",
]);

export function yearKey(event) {
  return `${event.m}-${event.d}-${event.y}`;
}

/** @returns {"BC" | "AD" | ""} */
export function yearEra(event) {
  if (!event || typeof event.y !== "number") return "";
  if (event.y < 0) return "BC";
  const key = yearKey(event);
  if (UNCLEAR_YEAR.has(key)) return "";
  if (BC_YEAR.has(key)) return "BC";
  if (event.y > 0 && event.y < 1000) return "AD";
  return "";
}

export function formatYear(event) {
  const era = yearEra(event);
  if (era === "BC") return `${Math.abs(event.y)} BC`;
  if (era === "AD") return `${event.y} AD`;
  return String(event.y);
}

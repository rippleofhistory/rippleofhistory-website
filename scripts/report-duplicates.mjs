/**
 * Report probable On This Day duplicates.
 *
 * Clear pairs (same day, same year, same event) are listed with the page that
 * stays canonical. Same-day pairs that describe different events, and the same
 * title filed on two different days, are listed and left alone.
 *
 *   node scripts/report-duplicates.mjs
 */
import { classifyDuplicates } from "../src/js/duplicates.js";

const { clear, distinct, crossDay } = classifyDuplicates();

function line(event) {
  return `${event.path}  ${event.title}`;
}

console.log(`Clear duplicates: ${clear.length} groups`);
let pages = 0;
for (const group of clear) {
  pages += group.duplicates.length;
  console.log(`\n${group.date}`);
  console.log(`  canonical  ${line(group.canonical)}`);
  for (const duplicate of group.duplicates) console.log(`  duplicate   ${line(duplicate)}`);
}
console.log(`\n${pages} duplicate pages point at a canonical page.\n`);

console.log(`Same day and year, different events (not canonicalised): ${distinct.length}`);
for (const group of distinct) {
  console.log(`\n${group.date}`);
  for (const pair of group.pairs) {
    console.log(`  ${pair.left.path}  ${pair.left.title}`);
    console.log(`    ${pair.left.blurb}`);
    console.log(`  ${pair.right.path}  ${pair.right.title}`);
    console.log(`    ${pair.right.blurb}`);
  }
}

console.log(`\nSame title and year on different days (not canonicalised): ${crossDay.length}`);
for (const group of crossDay) {
  console.log(`\n${group[0].y}  ${group[0].title}`);
  for (const event of group) console.log(`  ${event.m}-${event.d}  ${event.path}`);
}

// Run with Node 22+ from the repository root to refresh the public calendar.
import { writeFile } from 'node:fs/promises';

const response = await fetch('https://github.com/users/ankith5356/contributions', {
  headers: { 'Accept-Language': 'en', 'User-Agent': 'ankith5356-profile-calendar' }
});
if (!response.ok) throw Error('GitHub calendar returned ' + response.status);
const html = await response.text();
const cells = [];
for (const [,tag,amount] of html.matchAll(/<td ([^>]*data-date="[^"]+"[^>]*)><\/td>\s*<tool-tip[^>]*>(No|[\d,]+) contribution/g)) {
  const date = tag.match(/data-date="([\d-]+)"/)[1];
  const level = Number(tag.match(/data-level="([0-4])"/)[1]);
  const count = amount === 'No' ? 0 : Number(amount.replaceAll(',',''));
  cells.push({ date, count, level });
}
cells.sort((a,b) => a.date.localeCompare(b.date));
const liveTotal = cells.reduce((sum, cell) => sum + cell.count, 0);
const reported = html.match(/([\d,]+)\s+contributions?\s+in the last year/);
if (cells.length < 365 || cells.length > 371 || liveTotal !== Number(reported?.[1].replaceAll(',','')))
  throw Error('Calendar incomplete. Keeping the previous graphic.');

// Refuse duplicate or missing dates so a partial response cannot distort the streak.
for (let i = 1; i < cells.length; i++) {
  if (Date.parse(cells[i].date) - Date.parse(cells[i-1].date) !== 86400000)
    throw Error('Non-contiguous contribution calendar.');
}

// Only include completed days so today's count cannot change after publishing.
cells.pop();
const total = cells.reduce((sum, cell) => sum + cell.count, 0);
let streak = 0, longest = 0;
const startDay = new Date(cells[0].date).getUTCDay();
const active = [];
const palette = ['#292e25','#486139','#709747','#98c563','#c4ed80'];
for (const [i,cell] of cells.entries()) {
  cell.x = 47 + 21 * Math.floor((i + startDay)/7);
  cell.y = 116 + 21 * ((i + startDay)%7);
  streak = cell.count ? streak + 1 : 0;
  longest = Math.max(longest,streak);
  if (cell.count) active.push(cell);
}

// Weave between active days in alternating directions, then loop below the grid.
const path = ['M21 116'];
let y = 116;
for (const x of new Set(active.map(c=>c.x))) {
  const rows = active.filter(c=>c.x===x).map(c=>c.y);
  if (Math.abs(y-rows.at(-1)) < Math.abs(y-rows[0])) rows.reverse();
  path.push('H'+x, 'V'+rows[0], 'V'+rows.at(-1));
  y = rows.at(-1);
}
path.push('H1179 V270 H21 Z');
const snake = Array.from({length:10},(_,i) =>
  `<rect x="-8" y="-8" width="16" height="16" rx="5" fill="${i===0?'#f6ffe6':'#c4ed80'}" opacity="${(1-i*.078).toFixed(3)}">
    <animateMotion dur="23s" begin="-${(2-i*.122).toFixed(3)}s" repeatCount="indefinite" path="${path.join(' ')}"/>
  </rect>`).reverse().join('\n');
const dateLabel = date => new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const range = dateLabel(cells[0].date) + ' – ' + dateLabel(cells.at(-1).date);
const days = active.length;
const grid = cells.map(c=>`<rect x="${c.x-8}" y="${c.y-8}" width="16" height="16" rx="3" fill="${palette[c.level]}"/>`).join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="292" viewBox="0 0 1200 292" role="img">
<title>${range} · ${total} contributions · ${days} active days · ${longest}-day longest streak</title>
<desc>Daily public GitHub activity for ankith5356. The snake follows active days. The date range excludes the current day.</desc>
<style>
  text{font:500 21px Arial,sans-serif;fill:#eeeee7}
  .number{font-size:35px;font-weight:700;fill:#c4ed80}
  .range{font-size:19px;fill:#c2c8bb}
  @media (prefers-reduced-motion:reduce){.snake{display:none}}
</style>
<rect width="1200" height="292" rx="22" fill="#11120f"/>
<text x="38" y="65"><tspan class="number">${total}</tspan> contributions</text>
<text x="322" y="65"><tspan class="number">${days}</tspan> active days</text>
<text x="562" y="65"><tspan class="number">${longest}</tspan> days in longest streak</text>
<text x="1160" y="64" text-anchor="end" class="range">${range}</text>
${grid}
<g class="snake">${snake}</g>
</svg>\n`;
await writeFile('assets/activity.svg',svg);
console.log(range,total,days,longest);

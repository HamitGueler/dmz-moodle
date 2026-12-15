// Schreibt die Jest-Coverage (coverage/coverage-summary.json) als Markdown-Tabelle für die
// Zusammenfassung eines CI-Laufs ($GITHUB_STEP_SUMMARY). Aufruf: node scripts/coverage-summary.js [Titel]
const fs = require('fs');
const path = require('path');

const title = process.argv[2] || 'Mobile';
const file = path.join(__dirname, '..', 'coverage', 'coverage-summary.json');
const summary = JSON.parse(fs.readFileSync(file, 'utf8'));
const pct = (m) => `${m.pct}% (${m.covered}/${m.total})`;
const rows = Object.entries(summary)
  .filter(([key]) => key !== 'total')
  .map(([key, m]) => [path.relative(path.join(__dirname, '..'), key), m])
  .sort(([a], [b]) => a.localeCompare(b));

const out = [];
const t = summary.total;
out.push(`## Coverage ${title}`, '');
out.push(`**Zeilen:** ${pct(t.lines)} · **Zweige:** ${pct(t.branches)} · **Funktionen:** ${pct(t.functions)}`, '');
out.push('<details><summary>Je Datei</summary>', '', '| Datei | Zeilen | Zweige |', '|:---|---:|---:|');
for (const [name, m] of rows) out.push(`| ${name} | ${m.lines.pct}% | ${m.branches.pct}% |`);
out.push('', '</details>', '');
process.stdout.write(out.join('\n'));

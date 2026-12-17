import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export function report(data, issues) {
  const { range, totals, pages, sitemaps } = data.searchConsole;
  const lines = [`Google Search Console · ${range.startDate} through ${range.endDate}`, ''];
  if (totals.length) {
    const { clicks, impressions, ctr, position } = totals[0];
    if (![clicks, impressions, ctr, position].every(Number.isFinite)) throw Error('Invalid search totals');
    lines.push(`**${clicks} clicks** from **${impressions} impressions**. CTR was ${(ctr*100).toFixed(2)}% and average position was ${position.toFixed(1)}.`);
  } else {
    lines.push('No clicks or impressions returned for this period.');
  }
  const opportunities = pages.filter(p => p.impressions > 0 && p.position > 10 && p.position <= 20);
  lines.push('', `Of the ${pages.length} page rows returned, ${opportunities.length} had an average position between 10 and 20 (excluding 10).`);
  for (const map of sitemaps.sitemap || []) {
    lines.push('', `Sitemap processing — ${Number(map.errors || 0)} errors and ${Number(map.warnings || 0)} warnings.`);
  }
  if (sitemaps.error) lines.push('', 'Sitemap status unavailable.');
  const links = issues.filter(i => i.author.login === 'app/claude').map(i => '#' + Number(i.number));
  lines.push('', 'Open growth proposals — ' + (links.join(', ') || 'none'));
  return lines.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = path => JSON.parse(fs.readFileSync(path,'utf8'));
  process.stdout.write(report(read(process.argv[2]), read(process.argv[3])));
}

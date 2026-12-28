// Deterministic PRNG, GitHub API fetching, and contribution date helpers
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function fmtDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}

export function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000) + 1;
}

export function getYears(data) {
  const ys = new Set();
  for (const c of data.contributions || []) ys.add(c.date.slice(0, 4));
  return Array.from(ys).sort().reverse();
}

export function getFilteredContributions(data, year) {
  const all = data.contributions || [];
  return year === 'all' ? all : all.filter((c) => c.date.startsWith(year));
}

export function findReposForDate(data, dateStr) {
  const repos = data.repos || [];
  const exact = repos.filter((r) => r.created_at?.slice(0, 10) === dateStr || r.pushed_at?.slice(0, 10) === dateStr);
  if (exact.length) return exact;
  const target = new Date(dateStr + 'T00:00:00Z').getTime();
  return repos.filter((r) => {
    const c = r.created_at ? new Date(r.created_at).getTime() : 0;
    const p = r.pushed_at ? new Date(r.pushed_at).getTime() : 0;
    return (c && Math.abs(c - target) <= 3 * 86400000) || (p && Math.abs(p - target) <= 3 * 86400000);
  });
}

export function findQuietStretches(contribs) {
  const sorted = [...contribs].sort((a, b) => a.date.localeCompare(b.date));
  const out = [];
  let start = null, prev = null;
  for (const d of sorted) {
    if (d.count === 0) {
      if (!start) start = d.date;
      prev = d.date;
    } else if (start) {
      const len = daysBetween(start, prev);
      if (len >= 5) out.push({ start, end: prev, days: len });
      start = null; prev = null;
    }
  }
  if (start) {
    const len = daysBetween(start, prev);
    if (len >= 5) out.push({ start, end: prev, days: len });
  }
  return out.sort((a, b) => b.days - a.days);
}

export async function fetchGitHubProfile(username) {
  const clean = username.trim().replace(/^@/, '');
  const [contribRes, userRes, reposRes] = await Promise.all([
    fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(clean)}`),
    fetch(`https://api.github.com/users/${encodeURIComponent(clean)}`),
    fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=100&sort=updated`),
  ]);
  if (!contribRes.ok) throw new Error(`Could not find contributions for @${clean}`);
  const contribJson = await contribRes.json();
  const userJson = userRes.ok
    ? await userRes.json()
    : { login: clean, name: clean, html_url: `https://github.com/${clean}` };
  const reposJson = reposRes.ok ? await reposRes.json() : [];
  return {
    user: userJson,
    totals: contribJson.total || {},
    contributions: contribJson.contributions || [],
    repos: Array.isArray(reposJson) ? reposJson : [],
  };
}

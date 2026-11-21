const BASE_URL = 'https://id5.fandom.com';
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function stripWiki(text) {
  return text
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => label || target)
    .replace(/\[https?:\/\/[^\s]+\s+([^\]]+)\]/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/'''?/g, '')
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function latestPatchFromWikitext(wikitext, now = new Date()) {
  const matches = [...wikitext.matchAll(/!<center>([^<]+)<\/center>[\s\S]*?\n\|-\n\|\n([\s\S]*?)(?=\n\|-\n!<center>|\n\|}\n\|}|$)/g)];
  if (!matches.length) return null;
  const dated = matches.map((match) => {
    const date = match[1].match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i);
    if (!date) return null;
    return { match, timestamp: Date.UTC(Number(date[3]), months.findIndex((month) => month.toLowerCase() === date[1].toLowerCase()), Number(date[2])) };
  }).filter((item) => item && item.timestamp <= now.getTime()).sort((a, b) => b.timestamp - a.timestamp);
  if (!dated.length) return null;
  const latest = dated[0].match;
  const lines = latest[2].split(/\r?\n/).map(stripWiki);
  const bullets = lines.filter((line) => line.startsWith('*')).map((line) => line.replace(/^\*+\s*/, '').trim()).filter(Boolean).slice(0, 4).map((line) => line.length > 280 ? `${line.slice(0, 277)}...` : line);
  return { date: latest[1].trim(), bullets };
}

async function fetchLatestUpdate(fetcher = fetch, now = new Date()) {
  const year = now.getUTCFullYear();
  const source = `${BASE_URL}/wiki/Patch_Notes/${year}`;
  const query = async (params) => {
    const url = new URL('/api.php', BASE_URL);
    url.search = new URLSearchParams({ action: 'parse', page: `Patch_Notes/${year}`, format: 'json', ...params });
    const response = await fetcher(url.toString(), { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'identity-v-random-bot/1.0 (Discord update command)' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  };
  const sections = (await query({ prop: 'sections' }))?.parse?.sections;
  if (!Array.isArray(sections)) throw new Error('패치 목록을 읽을 수 없습니다.');
  const candidates = sections.filter((section) => months.includes(section.line) && months.indexOf(section.line) <= now.getUTCMonth()).sort((a, b) => months.indexOf(b.line) - months.indexOf(a.line));
  for (const section of candidates.slice(0, 2)) {
    const text = (await query({ prop: 'wikitext', section: section.index }))?.parse?.wikitext?.['*'];
    const update = typeof text === 'string' ? latestPatchFromWikitext(text, now) : null;
    if (update) return { ...update, source: `${source}#${section.anchor}`, fetchedAt: now.toISOString() };
  }
  throw new Error('패치 정보 형식을 인식할 수 없습니다.');
}

module.exports = { fetchLatestUpdate, latestPatchFromWikitext, stripWiki };
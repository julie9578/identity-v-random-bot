const X_PROFILES = {
  kr: { label: '한국어', handle: 'identity5kr', profileUrl: 'https://x.com/identity5kr', statusPrefix: 'https://x.com/identity5kr/status/' },
  jp: { label: '일본어', handle: 'IdentityVJP', profileUrl: 'https://x.com/IdentityVJP', statusPrefix: 'https://x.com/IdentityVJP/status/' },
  en: { label: '영어', handle: 'GameIdentityV', profileUrl: 'https://x.com/GameIdentityV', statusPrefix: 'https://x.com/GameIdentityV/status/' },
};
const X_MEDIA_URL = 'https://pbs.twimg.com/';
const X_CACHE_TTL_MS = 60 * 60 * 1000;
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function rewriteNoticeSentence(sentence) {
  return sentence
    .replace(/^방문객\s*여러분은\s+/, '')
    .replace(/(이벤트\s*임무를\s*완료)하고\s+/g, '$1하면 ')
    .replace(/공개한다네(?=[~.!?。！？]|$)/g, '공개합니다')
    .replace(/시작된다네(?=[~.!?。！？]|$)/g, '시작됩니다')
    .replace(/찾아온다네(?=[~.!?。！？]|$)/g, '찾아옵니다')
    .replace(/이어진다네(?=[~.!?。！？]|$)/g, '이어집니다')
    .replace(/획득할\s*수\s*있다네(?=[~.!?。！？]|$)/g, '획득할 수 있습니다')
    .replace(/확인해\s*주시기\s*바란다네(?=[~.!?。！？]|$)/g, '확인해 주세요')
    .replace(/확인해\s*주시게나(?=[~.!?。！？]|$)/g, '확인해 주세요')
    .replace(/(공개합니다|시작됩니다|찾아옵니다|이어집니다|획득할 수 있습니다|확인해 주세요)~+/g, '$1.')
    .trim();
}

function isMaintenancePost(text) {
  return /점검|업데이트|패치|서버\s*(?:정비|보수)|メンテナンス|定期点検|アップデート|修正パッチ|\bmaintenance\b|\bserver\s*(?:downtime|repair)\b|\bpatch\s*notes?\b|\bupdate\s*(?:notes?|maintenance)\b/i.test(text);
}

function splitSentences(text, language = 'kr') {
  if (language === 'jp') {
    // Japanese posts wrap lines without spaces: join wrapped lines directly and treat blank lines as sentence boundaries.
    return text.split(/\n\s*\n/)
      .map((paragraph) => paragraph.split('\n').map((line) => line.trim()).join(''))
      .flatMap((paragraph) => paragraph.split(/(?<=[。！？!?♪…〜~])(?![。！？!?♪…〜~」』）)])/));
  }
  return text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?。！？~])\s+/);
}

function summarizePost(text, maxLines = isMaintenancePost(text) ? 2 : 3, language = 'kr') {
  const sentences = splitSentences(text, language)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence && !/^방문객(?:님|\s*여러분)[!,.，\s]*안녕하신가[~.!?。！？]*$/.test(sentence))
    .map(rewriteNoticeSentence);
  if (!sentences.length) return text.replace(/\s+/g, ' ').trim();
  const lines = [];
  const addLine = (value) => {
    if (!value) return;
    if (value.length <= 240) lines.push(value);
    else lines.push(`${value.slice(0, 237)}...`);
  };
  for (const sentence of sentences) {
    if (sentence.length > 240 && !sentence.includes(' ')) {
      addLine(sentence);
      continue;
    }
    const words = sentence.split(' ');
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > 240 && line) {
        addLine(line);
        line = word;
      } else {
        line = candidate;
      }
      if (line.length > 240) {
        addLine(line);
        line = '';
      }
    }
    addLine(line);
  }
  return lines.slice(0, maxLines).join('\n');
}

const MONTH_PATTERN = new RegExp(`\\b(${months.map((month) => `${month}|${month.slice(0, 3)}`).join('|')}|Sept)\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi');

function englishMonthNumber(name) {
  return months.findIndex((month) => month.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase()) + 1;
}

const TRANSLATION_RULES = {
  en: [
    [/^\s*(?:Dear|Hello|Hi)\s+Visitors\s*[,!.]?\s*/i, ''],
    [MONTH_PATTERN, (_, month, day) => `${englishMonthNumber(month)}월 ${Number(day)}일`],
    [/\bmaintenance\b/gi, '점검'], [/\bpatch notes?\b/gi, '패치 노트'], [/\bupdates?\b/gi, '업데이트'],
    [/\bevents?\b/gi, '이벤트'], [/\b(?:crossover|collaboration|collab)s?\b/gi, '컬래버레이션'],
    [/\bcostumes?\b/gi, '스킨'], [/\brewards?\b/gi, '보상'],
    [/\bin[- ]game\b/gi, '게임 내'], [/\bavailable\b/gi, '이용 가능'],
    [/\bfree(?:ly)?\b/gi, '무료'], [/\bcoming soon\b/gi, '곧 출시'],
    [/\blog[- ]?in\b/gi, '로그인'], [/\b(?:is|are) here\b/gi, '등장'],
  ],
  jp: [
    [/(\d{1,2})月(\d{1,2})日/g, '$1월 $2일'],
    [/メンテナンス/g, '점검'], [/アップデート/g, '업데이트'], [/お知らせ/g, '안내'],
    [/イベント/g, '이벤트'], [/コラボ/g, '컬래버레이션'],
    [/新衣装/g, '신규 스킨'], [/衣装/g, '스킨'], [/報酬/g, '보상'], [/ゲーム内/g, '게임 내'],
    [/無料で/g, '무료로 '], [/無料/g, '무료'], [/登場/g, '등장'], [/開催/g, '개최'], [/公開/g, '공개'],
    [/ログイン/g, '로그인'], [/入手/g, '획득'], [/記念日/g, '기념일'], [/詳細/g, '상세 내용'],
    [/開発チーム/g, '개발팀'], [/期間限定/g, '기간 한정'], [/お楽しみに/g, '기대해 주세요'],
  ],
};

function translateNotice(text, language) {
  const rules = TRANSLATION_RULES[language];
  if (!rules) return { text, partial: false };
  let translated = text;
  for (const [pattern, replacement] of rules) translated = translated.replace(pattern, replacement);
  return { text: translated.trim(), partial: true };
}

function formatNotice(text, language) {
  const lines = isMaintenancePost(text) ? 2 : 3;
  const translated = translateNotice(text, language);
  return { summary: summarizePost(translated.text, lines, language), partial: translated.partial };
}

function parseXProfileHtml(html, now = new Date(), profile = X_PROFILES.kr) {
  const posts = [];
  const seen = new Set();
  // X embeds its public timeline as JSON escaped inside a JavaScript string.
  const decoded = html.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const segments = decoded.split('"tweet_results":');
  for (const segment of segments.slice(1)) {
    const id = segment.match(/^\{"id":"[^"]+","rest_id":"(\d+)"/)?.[1];
    const createdAt = Number(segment.match(/"details":\{[^}]*?"created_at_ms":(\d+)/)?.[1]);
    const textValue = segment.match(/"full_text":("(?:\\.|[^"\\])*")/)?.[1];
    if (!id || seen.has(id) || !createdAt || createdAt > now.getTime() || !textValue) continue;
    let text;
    try { text = JSON.parse(textValue); } catch { continue; }
    const source = segment.slice(0, segment.indexOf('"entry_id"') === -1 ? 12000 : segment.indexOf('"entry_id"'));
    const mediaUrl = source.match(/"media_url_https":"(https:\/\/pbs\.twimg\.com\/[^"\\]+)"/)?.[1];
    const media = mediaUrl && mediaUrl.startsWith(X_MEDIA_URL) ? [mediaUrl] : [];
    const video = /"type":"(?:video|animated_gif)"/.test(source);
    text = text.replace(/https:\/\/t\.co\/\w+/g, '').replace(/^\s*#.*$/gm, '').replace(/^\s*바로가기:\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) continue;
    posts.push({ id, text, summary: summarizePost(text), createdAt, media, video, source: `${profile.statusPrefix}${id}` });
    seen.add(id);
  }
  return posts.sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
}

async function fetchLatestXPosts(fetcher = fetch, now = new Date(), language = 'kr') {
  const profile = X_PROFILES[language] || X_PROFILES.kr;
  const response = await fetcher(profile.profileUrl, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'identity-v-random-bot/1.0 (Discord update command)' },
  });
  if (!response.ok) throw new Error(`X HTTP ${response.status}`);
  const posts = parseXProfileHtml(await response.text(), now, profile);
  if (posts.length < 3) throw new Error('X 최신 게시글을 충분히 읽을 수 없습니다.');
  return posts.map((post) => ({
    ...post,
    date: new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(post.createdAt)),
  }));
}
function createCachedXPostsFetcher(fetchPosts = fetchLatestXPosts, options = {}) {
  const caches = new Map();
  const flights = new Map();
  const now = options.now || Date.now;
  const cacheTtl = options.ttlMs ?? X_CACHE_TTL_MS;
  return function getCachedXPosts(language = 'kr') {
    const currentTime = now();
    const cache = caches.get(language);
    if (cache && currentTime >= cache.fetchedAt && currentTime - cache.fetchedAt < cacheTtl) {
      return Promise.resolve(cache.posts);
    }
    if (flights.has(language)) return flights.get(language);
    const inFlight = Promise.resolve().then(() => fetchPosts(fetch, new Date(), language)).then((posts) => {
      caches.set(language, { posts, fetchedAt: now() });
      return posts;
    }).finally(() => { flights.delete(language); });
    flights.set(language, inFlight);
    return inFlight;
  };
}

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

module.exports = { X_PROFILES, createCachedXPostsFetcher, fetchLatestUpdate, fetchLatestXPosts, formatNotice, isMaintenancePost, latestPatchFromWikitext, parseXProfileHtml, stripWiki, summarizePost, translateNotice };
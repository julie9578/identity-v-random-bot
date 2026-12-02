const X_PROFILES = {
  kr: { label: '한국어', emoji: '🇰🇷', handle: 'identity5kr', profileUrl: 'https://x.com/identity5kr', statusPrefix: 'https://x.com/identity5kr/status/' },
  jp: { label: '일본어', emoji: '🇯🇵', handle: 'IdentityVJP', profileUrl: 'https://x.com/IdentityVJP', statusPrefix: 'https://x.com/IdentityVJP/status/' },
  en: { label: '영어', emoji: '🌐', handle: 'GameIdentityV', profileUrl: 'https://x.com/GameIdentityV', statusPrefix: 'https://x.com/GameIdentityV/status/' },
  // 일본 공식 계정이 운영하는 엠마의 콜라보·굿즈 소식 계정입니다. 일본어 번역 규칙을 사용합니다.
  // 한국 🇰🇷, 일본 🇯🇵 국기는 Discord가 자체 이모지 그림으로 보여 주므로 기기와 관계없이 국기로 보입니다(Windows 터미널에서만 글자로 보임).
  // 영어는 글로벌 계정이라 지구본 🌐, 엠마는 게임 속 정원사 캐릭터라서 정원사를 나타내는 새싹 이모지(🌱)를 씁니다.
  emma: { label: '엠마 소식', emoji: '🌱', title: '공식 엠마 소식 X 계정 (일본어 콜라보·굿즈)', translation: 'jp', handle: 'EmmaIdentityVJP', profileUrl: 'https://x.com/EmmaIdentityVJP', statusPrefix: 'https://x.com/EmmaIdentityVJP/status/' },
};

function profileTranslation(code) {
  return X_PROFILES[code]?.translation || code;
}
const X_MEDIA_URL = 'https://pbs.twimg.com/';
const X_CACHE_TTL_MS = 60 * 60 * 1000;
const { MONTHS: months, TRANSLATION_RULES } = require('./translations');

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
    // 일본어 글은 띄어쓰기 없이 줄을 바꾸므로 그대로 이어 붙이고, 번역된 한국어·영문이 맞닿는 곳만 띄웁니다.
    const needsSpace = (left, right) => /[가-힣A-Za-z0-9]/.test(left.slice(-1)) || /[가-힣A-Za-z0-9]/.test(right[0]);
    return text.split(/\n\s*\n/)
      .map((paragraph) => paragraph.split('\n').map((line) => line.trim()).filter(Boolean)
        .reduce((joined, line) => (joined && needsSpace(joined, line) ? `${joined} ${line}` : `${joined}${line}`), ''))
      .flatMap((paragraph) => paragraph.split(/(?<=[。！？!?♪…〜~])(?![。！？!?♪…〜~」』）)\d])|(?<=\.)\s+/));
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

function translateNotice(text, language) {
  const rules = TRANSLATION_RULES[language];
  if (!rules) return { text, partial: false };
  // URL과 문장 속 해시태그는 번역 규칙이 건드리지 않도록 가렸다가 되돌립니다.
  const protectedTokens = [];
  // 전각 공백(U+3000)은 번역 결과에 그대로 남지 않도록 일반 공백으로 바꿉니다.
  let translated = text.replace(/\u3000/g, ' ').replace(/https?:\/\/\S+|[#＃][^\s#＃]+|「ベインの巡回郷」/g, (token) => {
    protectedTokens.push(token);
    return `\u0002${protectedTokens.length - 1}\u0002`;
  });
  for (const [pattern, replacement] of rules) translated = translated.replace(pattern, replacement);
  translated = translated.replace(/\u0002(\d+)\u0002/g, (_, index) => protectedTokens[Number(index)]);
  return { text: translated.trim(), partial: true };
}

function formatNotice(text, language) {
  const lines = isMaintenancePost(text) ? 2 : 3;
  const translated = translateNotice(text, language);
  return { summary: summarizePost(translated.text, lines, language), partial: translated.partial };
}

// 봇이 게시글에서 링크와 해시태그 줄을 걷어 내는 정리입니다. 번역 점검도 같은 정리를 써야 결과가 일치합니다.
function cleanPostText(text) {
  return text.replace(/https:\/\/t\.co\/\w+/g, '').replace(/^\s*#.*$/gm, '').replace(/^\s*바로가기:\s*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

function parseXProfileHtml(html, now = new Date(), profile = X_PROFILES.kr, limit = 3) {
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
    text = cleanPostText(text);
    if (!text) continue;
    posts.push({ id, text, summary: summarizePost(text), createdAt, media, video, source: `${profile.statusPrefix}${id}` });
    seen.add(id);
  }
  return posts.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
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
  // 언어별 마지막 조회 성공·실패 시각(/상태 명령에서 보여 줍니다). 실패 메시지는 짧게만 남깁니다.
  const stats = new Map();
  function getCachedXPosts(language = 'kr') {
    const currentTime = now();
    const cache = caches.get(language);
    if (cache && currentTime >= cache.fetchedAt && currentTime - cache.fetchedAt < cacheTtl) {
      return Promise.resolve(cache.posts);
    }
    if (flights.has(language)) return flights.get(language);
    const inFlight = Promise.resolve().then(() => fetchPosts(fetch, new Date(), language)).then((posts) => {
      caches.set(language, { posts, fetchedAt: now() });
      stats.set(language, { ...(stats.get(language) || {}), okAt: now() });
      return posts;
    }).catch((error) => {
      stats.set(language, { ...(stats.get(language) || {}), failedAt: now(), error: String(error?.message || error).slice(0, 80) });
      throw error;
    }).finally(() => { flights.delete(language); });
    flights.set(language, inFlight);
    return inFlight;
  }
  getCachedXPosts.stats = () => new Map(stats);
  return getCachedXPosts;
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

module.exports = { cleanPostText, X_PROFILES, profileTranslation, createCachedXPostsFetcher, fetchLatestUpdate, fetchLatestXPosts, formatNotice, isMaintenancePost, latestPatchFromWikitext, parseXProfileHtml, stripWiki, summarizePost, translateNotice };

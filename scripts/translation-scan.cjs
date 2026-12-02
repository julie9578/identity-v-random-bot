#!/usr/bin/env node
// 일본어·영어·엠마 소식 공식 X 계정의 최근 게시글을 읽어 번역 규칙이 놓친 표현을 찾습니다.
// 놓친 표현이 있는 게시글마다 GitHub 이슈(라벨 translation-gap)를 한 번만 만듭니다.
// Discord 자격 증명은 필요 없으며 이슈 작성에는 GitHub 토큰(Issues 쓰기 권한)만 사용합니다.
//
//   node scripts/translation-scan.cjs              게시글을 읽고 이슈를 만듭니다(GITHUB_TOKEN 또는 gh 로그인 필요)
//   node scripts/translation-scan.cjs --dry-run    이슈를 만들지 않고 결과만 출력합니다
//   node scripts/translation-scan.cjs --json       결과를 JSON으로 출력합니다(--dry-run 포함)
//   node scripts/translation-scan.cjs --archive FILE         읽은 게시글을 JSONL 파일에 누적합니다(중복 제외)
//   node scripts/translation-scan.cjs --archive FILE --merge OTHER.jsonl   다른 누적 파일을 FILE에 합칩니다

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { X_PROFILES, cleanPostText, parseXProfileHtml, profileTranslation, translateNotice } = require('../src/updates');

const ACCOUNTS = ['jp', 'en', 'emma'];
const POSTS_PER_ACCOUNT = 10;
const ISSUE_LABEL = 'translation-gap';
const NEW_CHARACTER_LABEL = 'new-character';
const characters = require('../characters.json');
// 문장 첫머리에 오는 흔한 영어 단어는 용어가 아니므로 제외합니다.
const ENGLISH_COMMON = new Set(['The', 'This', 'That', 'These', 'Those', 'Here', 'There', 'Have', 'Has', 'Her', 'His', 'Our', 'Your', 'Their', 'And', 'But', 'With', 'For', 'From', 'Race', 'Think', 'Capture', 'May', 'Team', 'Dear', 'Visitors', 'Shall', 'Don', 'Heaven', 'Will', 'Can', 'Let', 'Join', 'Get', 'Identity', 'ONCE', 'PerVade', 'Speed', 'Memories', 'Herztier', 'Ordinary Day', 'Team REV', 'IDOL', 'IVTSEA', 'YouTube', 'TikTok', 'English', 'Identity V', 'After', 'Round', 'Draw', 'Winter', 'Season', 'Signature', 'EVERYTHING', 'Shanghai Film Infinity', 'Shanghai Animation Film Studio', 'Undead', 'RICHARD', 'Richard', 'SRE', 'DAY1', 'DAY2', 'Don’t', 'Step', 'Queen', 'Classics', 'Roy', 'Kafe', 'Roy Kafe']);

// 번역 후에도 남은 일본어 덩어리(가나·한자)와 영어 고유 용어를 돌려줍니다.
function findGaps(text, language) {
  // 봇과 같은 정리(링크·해시태그 줄 제거)를 거친 글을 번역해 점검합니다.
  const translated = translateNotice(cleanPostText(text), language).text;
  const residual = new Set();
  if (language === 'jp') {
    // 해시태그는 번역하지 않는 정책이므로 미번역 잔여 표현 판정에서 제외합니다.
    const withoutHashtags = translated.replace(/[#＃][^\s#＃]+/g, ' ');
    for (const token of withoutHashtags.match(/[぀-ヿ一-鿿ｦ-ﾟ]+/g) || []) {
      // 조사·어미 한두 글자(な, なの 등)는 규칙 누락이 아니라 문장 말투이므로 제외합니다.
      if (!/^[぀-ゟ]{1,2}$/.test(token)) residual.add(token);
    }
  } else {
    // 영어는 문장 대부분이 원문으로 남는 부분 번역이므로, 번역 규칙이 필요한 대문자 용어만 모읍니다.
    // 따옴표 안의 영문 제목은 한국어 게시글에서도 그대로 쓰이므로 점검에서 뺍니다.
    const unquoted = translated.replace(/["“][^"”\n]{1,60}["”]/g, ' ');
    for (const match of unquoted.matchAll(/\b[A-Z][A-Za-z0-9’']{3,}(?:\s+[A-Z][A-Za-z0-9’']{2,})*/g)) {
      let words = match[0].split(/\s+/);
      // 문장 첫 단어는 대문자라서 용어와 구별할 수 없으므로 뺍니다.
      if (match.index === 0 || /[.!?…\n]\s*$/.test(unquoted.slice(0, match.index))) words = words.slice(1);
      // 소유격(SRE's)을 떼고 단어마다 허용 목록과 비교합니다.
      const parts = words.map((word) => word.replace(/[’']s$/, '').replace(/[’'](?:d|ll|re|ve)$/, '')).filter(Boolean);
      const term = parts.join(' ');
      if (term.length > 2 && !ENGLISH_COMMON.has(term) && !parts.every((part) => ENGLISH_COMMON.has(part))) residual.add(term);
    }
  }
  return { translated, residual: [...residual] };
}

function issueTranslationSource(issue) {
  const body = String(issue?.body || '');
  const account = body.match(/\(@(IdentityVJP|GameIdentityV|EmmaIdentityVJP)\)/)?.[1];
  const language = account ? profileTranslation(account === 'GameIdentityV' ? 'en' : account === 'EmmaIdentityVJP' ? 'emma' : 'jp') : null;
  const original = body.match(/### 원문\s*\r?\n```text\s*\r?\n([\s\S]*?)\r?\n```/)?.[1];
  return language && original ? { language, original } : null;
}

// 닫힘 조건: 번역 이슈 라벨 + 자동 생성 템플릿의 원문 + 지원 계정 + 현재 검사기상 잔여 없음.
// needs-info는 사람 확인이 필요하므로 자동 종료하지 않습니다.
function canAutoCloseTranslationIssue(issue) {
  if (!issue || issue.pull_request || !Array.isArray(issue.labels)) return false;
  const labels = issue.labels.map((label) => typeof label === 'string' ? label : label.name);
  if (!labels.includes(ISSUE_LABEL) || labels.includes('needs-info')) return false;
  const source = issueTranslationSource(issue);
  if (!source) return false;
  return findGaps(source.original, source.language).residual.length === 0;
}

async function fetchPosts(code, fetcher = fetch) {
  const profile = X_PROFILES[code];
  const response = await fetcher(profile.profileUrl, {
    signal: AbortSignal.timeout(15000),
    headers: { 'User-Agent': 'identity-v-random-bot/1.0 (translation scan)' },
  });
  if (!response.ok) throw new Error(`X HTTP ${response.status}`);
  return parseXProfileHtml(await response.text(), new Date(), profile, POSTS_PER_ACCOUNT);
}

function issueBody(code, post, gaps) {
  const profile = X_PROFILES[code];
  const fence = (value) => `\`\`\`text\n${value.replace(/```/g, "'''")}\n\`\`\``;
  return [
    `**계정:** ${profile.label} (@${profile.handle}) · **게시글:** ${post.source}`,
    '',
    `번역 규칙이 처리하지 못한 표현: ${gaps.residual.map((term) => `\`${term}\``).join(', ')}`,
    '',
    '### 원문',
    fence(post.text),
    '### 현재 번역 결과',
    fence(gaps.translated),
    '### 처리 방법',
    '`src/translations.js`에 규칙을 추가하고 `scripts/harness.cjs`에 이 게시글 형식의 테스트를 더한 뒤 `npm test`를 통과시킵니다. 고유명사처럼 한국 서버 표기를 확인할 수 없는 단어는 임의로 번역하지 말고 이슈에 확인이 필요하다고 남깁니다.',
  ].join('\n');
}

// GitHub REST API로 이슈를 다룹니다. gh CLI가 없는 서버에서도 동작하도록 fetch만 사용합니다.
// 토큰은 GITHUB_TOKEN/GH_TOKEN 환경변수에서 읽고, 없으면 로컬 gh 로그인 토큰을 빌립니다. 출력하거나 기록하지 않습니다.
const REPOSITORY = process.env.GITHUB_REPOSITORY || 'julie9578/identity-v-random-bot';

function githubToken() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) return token;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error('GitHub 토큰이 없습니다. GITHUB_TOKEN을 설정하거나 gh auth login을 하세요.');
  }
}

// GitHub가 알려 주는 토큰 만료 시각(fine-grained 토큰)을 기억해 두었다가 임박하면 이슈로 알립니다.
let tokenExpiry = null;
const OPS_LABEL = 'ops-alert';
const TOKEN_WARNING_DAYS = 14;

// "2027-02-26 00:00:00 UTC" 형식의 만료 시각까지 남은 일수(소수)를 돌려줍니다. 알 수 없으면 null.
function tokenDaysLeft(header, now = Date.now()) {
  if (!header) return null;
  const time = Date.parse(String(header).trim().replace(' UTC', 'Z').replace(' ', 'T'));
  return Number.isNaN(time) ? null : (time - now) / 86400000;
}

async function github(method, route, body, { allow = [] } = {}) {
  const response = await fetch(`https://api.github.com/repos/${REPOSITORY}${route}`, {
    method,
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: `Bearer ${githubToken()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'identity-v-random-bot translation scan',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  tokenExpiry = response.headers.get('github-authentication-token-expiration') || tokenExpiry;
  if (!response.ok && !allow.includes(response.status)) throw new Error(`GitHub API ${method} ${route} → HTTP ${response.status}`);
  return response.status === 204 ? null : response.json().catch(() => null);
}

// 이미 이슈가 있는(열림·닫힘 모두) 게시글 ID 집합입니다.
async function existingPostIds(label = ISSUE_LABEL) {
  const ids = new Set();
  for (let page = 1; page <= 10; page += 1) {
    const issues = await github('GET', `/issues?labels=${encodeURIComponent(label)}&state=all&per_page=100&page=${page}`);
    for (const issue of issues || []) {
      const id = issue.title?.match(/\[post:(\d+)\]/)?.[1];
      if (id && !issue.pull_request) ids.add(id);
    }
    if (!issues || issues.length < 100) break;
  }
  return ids;
}

async function openTranslationIssues() {
  const all = [];
  for (let page = 1; page <= 10; page += 1) {
    const issues = await github('GET', `/issues?labels=${encodeURIComponent(ISSUE_LABEL)}&state=open&per_page=100&page=${page}`);
    all.push(...(issues || []).filter((issue) => !issue.pull_request));
    if (!issues || issues.length < 100) break;
  }
  return all;
}

async function closeResolvedTranslationIssues() {
  const issues = await openTranslationIssues();
  let closed = 0;
  for (const issue of issues) {
    if (!canAutoCloseTranslationIssue(issue)) continue;
    await github('PATCH', `/issues/${issue.number}`, { state: 'closed', state_reason: 'completed' });
    closed += 1;
    try {
      await github('POST', `/issues/${issue.number}/comments`, {
        body: '자동 번역 점검에서 이 이슈의 원문을 현재 규칙으로 다시 검사했고, 미번역 항목이 남지 않아 닫았습니다. 새 누락이 확인되면 이슈를 다시 열어 주세요.',
      });
    } catch (error) {
      console.error(`이슈 #${issue.number}은 닫았지만 안내 댓글은 남기지 못했습니다: ${error.message}`);
    }
    console.log(`해결된 번역 이슈 자동 종료: #${issue.number}`);
  }
  console.log(`해결된 번역 이슈 ${closed}개 자동 종료`);
  return closed;
}

async function ensureLabel(name = ISSUE_LABEL, color = 'fbca04', description = '번역 규칙이 놓친 표현') {
  // 이미 있으면 422이므로 무시합니다.
  await github('POST', '/labels', { name, color, description }, { allow: [422] });
}

// 운영 문제(점검 실패, 토큰 만료 임박)를 `ops-alert` 이슈로 알립니다. 같은 제목의 열린 이슈가 있으면 다시 만들지 않으며,
// 알림 자체가 실패해도 점검을 막지 않습니다(GitHub에 닿지 않으면 알릴 방법이 없습니다).
async function raiseOpsAlert(title, body) {
  try {
    await ensureLabel(OPS_LABEL, 'b60205', '번역 점검·봇 운영 알림');
    const open = await github('GET', `/issues?labels=${OPS_LABEL}&state=open&per_page=50`);
    if ((open || []).some((issue) => !issue.pull_request && issue.title === title)) return null;
    const issue = await github('POST', '/issues', { title, body, labels: [OPS_LABEL] });
    console.log(`운영 알림 이슈 생성: ${issue.html_url}`);
    return issue.html_url;
  } catch (error) {
    console.error(`운영 알림을 올리지 못했습니다: ${error.message}`);
    return null;
  }
}

// 선택 사항: HEALTHCHECK_SCAN_URL(Healthchecks.io 형식)에 성공 신호나 실패 신호(/fail)를 보냅니다. 주소는 비밀이라 기록하지 않습니다.
async function pingHealthcheck(success) {
  const base = process.env.HEALTHCHECK_SCAN_URL;
  if (!base) return false;
  try {
    const response = await fetch(success ? base : `${base.replace(/\/$/, '')}/fail`, { signal: AbortSignal.timeout(10000) });
    return response.ok;
  } catch {
    return false;
  }
}

// 새 생존자·감시자 출시를 알리는 게시글인지 찾습니다. 이미 characters.json에 있는 캐릭터는 제외합니다.
// 새 캐릭터는 characters.json에 손으로 추가해야 /랜덤 캐릭터에 나오므로, 놓치지 않게 이슈로 알립니다.
function findNewCharacter(text, language, knownNames) {
  const flat = cleanPostText(text).replace(/\s+/g, ' ');
  let kind;
  let fragment;
  if (language === 'jp') {
    const match = flat.match(/新(サバイバー|ハンター)[\s　]*([^。！]{0,40}?(?:やってくる|登場|実装|参戦|追加))/);
    if (!match) return null;
    kind = match[1] === 'サバイバー' ? '생존자' : '감시자';
    fragment = match[2];
  } else {
    const match = flat.match(/\b(?:welcome|introducing|meet|joins?|arrives?)\b[^.!?]{0,40}\bnew (Survivor|Hunter)\b[,:\s]*([^.!?]{1,60})/i)
      || flat.match(/\bnew (Survivor|Hunter)\b[,:\s]*([^.!?]{1,60}?)\s*(?:is |will |arrives?|joins?|has )/i);
    if (!match) return null;
    kind = match[1].toLowerCase() === 'survivor' ? '생존자' : '감시자';
    fragment = match[2];
  }
  // 의상·진수·시리즈 소개 글은 출시 알림이 아니므로 제외합니다.
  if (/衣装|真髄|シリーズ|costume|essence|series/i.test(fragment)) return null;
  const hint = translateNotice(fragment, language).text.trim();
  if ([...knownNames].some((name) => hint.includes(name))) return null;
  return { kind, hint };
}

async function createNewCharacterIssue(code, post, found) {
  const profile = X_PROFILES[code];
  const title = `새 ${found.kind} 출시 확인: ${found.hint.slice(0, 30)} [post:${post.id}]`;
  const body = [
    `**계정:** ${profile.label} (@${profile.handle}) · **게시글:** ${post.source}`,
    '',
    `새 ${found.kind} 출시를 알리는 게시글로 보입니다(번역된 단서: \`${found.hint}\`). \`characters.json\`에 이 캐릭터가 없습니다.`,
    '',
    '### 처리 방법',
    '1. 한국 서버 표기를 나무위키(`제5인격/생존자`·`제5인격/감시자`)에서 확인합니다. 한국어 이름이 없으면 임의로 정하지 말고 이슈에 `needs-info`로 남깁니다.',
    '2. **출시일 이후에** `characters.json`의 알맞은 진영 배열에 `{ "name": "...", "image": "" }`를 추가합니다(출시 전에 넣으면 `/랜덤 캐릭터`에 미출시 캐릭터가 나옵니다).',
    '3. 인격 조합·이모지(`characterEmojis`)·번역 규칙(`src/translations.js`)에도 필요한 항목이 있는지 확인하고 테스트를 통과시킵니다.',
    '',
    '출시일이 아직 지나지 않았다면 이슈를 닫지 말고 출시일을 코멘트로 남겨 둡니다.',
    '',
    '```text',
    cleanPostText(post.text).replace(/```/g, "'''"),
    '```',
  ].join('\n');
  const issue = await github('POST', '/issues', { title, body, labels: [NEW_CHARACTER_LABEL] });
  return issue.html_url;
}

async function createIssue(code, post, gaps) {
  const profile = X_PROFILES[code];
  const title = `번역 점검: ${profile.label} ${post.date || ''} [post:${post.id}]`.replace(/\s+/g, ' ');
  const issue = await github('POST', '/issues', { title, body: issueBody(code, post, gaps), labels: [ISSUE_LABEL] });
  return issue.html_url;
}

// 읽은 게시글을 JSONL 파일에 누적합니다(게시글 ID 기준 중복 제외). X가 계정당 최근 몇 개만 보여 주므로
// 매일 점검하며 쌓아 두면 놓친 게시글 없이 번역 검토와 회귀 테스트에 쓸 수 있습니다.
function readArchive(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
}

function appendArchive(file, records) {
  const known = new Set(readArchive(file).map((record) => record.id));
  const added = [];
  for (const record of records) {
    if (!record?.id || !record.account || !record.text || known.has(record.id)) continue;
    // 한국어 화면의 X가 외국어 게시글을 자동 번역해 보여 주는 경우가 있어, 한글 위주의 글은 원문이 아니므로 누적하지 않습니다.
    if ((record.text.match(/[가-힣]/g) || []).length / Math.max(1, record.text.replace(/\s/g, '').length) > 0.3) continue;
    known.add(record.id);
    added.push({ account: record.account, id: record.id, source: record.source, createdAt: record.createdAt, text: record.text });
  }
  if (added.length) {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    fs.appendFileSync(file, `${added.map((record) => JSON.stringify(record)).join('\n')}\n`, 'utf8');
  }
  return { added: added.length, total: known.size };
}

function optionValue(argv, name) {
  const index = argv.indexOf(name);
  return index !== -1 ? argv[index + 1] : undefined;
}

async function main(argv = process.argv.slice(2)) {
  const dryRun = argv.includes('--dry-run');
  const asJson = argv.includes('--json');
  const archiveFile = optionValue(argv, '--archive');
  const mergeFile = optionValue(argv, '--merge');
  if (mergeFile && !archiveFile) throw new Error('--merge는 --archive와 함께 써야 합니다.');
  if (mergeFile) {
    const merged = appendArchive(archiveFile, readArchive(mergeFile));
    console.error(`병합: ${merged.added}개 추가(누적 ${merged.total}개)`);
  }
  const report = [];
  let failures = 0;
  for (const code of ACCOUNTS) {
    let posts;
    try {
      posts = await fetchPosts(code);
    } catch (error) {
      failures += 1;
      console.error(`::warning::${code} 게시글을 읽지 못했습니다: ${error.message}`);
      continue;
    }
    for (const post of posts) {
      const gaps = findGaps(post.text, profileTranslation(code));
      report.push({ account: code, id: post.id, source: post.source, residual: gaps.residual, text: post.text, translated: gaps.translated, createdAt: post.createdAt });
    }
  }
  if (asJson) {
    console.log(JSON.stringify(report, null, 1));
  } else {
    for (const item of report) console.log(`${item.account} ${item.id} 남은 표현 ${item.residual.length}개${item.residual.length ? `: ${item.residual.join(', ')}` : ''}`);
  }
  if (!report.length) {
    console.error('읽은 게시글이 없습니다.');
    if (!dryRun && failures < ACCOUNTS.length) await closeResolvedTranslationIssues();
    if (failures === ACCOUNTS.length && !dryRun) {
      await raiseOpsAlert('운영 알림: 번역 점검이 X 게시글을 읽지 못함', [
        '일본어·영어·엠마 소식 세 계정 모두에서 게시글을 읽지 못했습니다(점검 서비스 로그의 `::warning` 줄에 원인이 있습니다).',
        '',
        '- X가 접속을 막았거나(HTTP 403/429) 페이지 구조가 바뀌었을 수 있습니다.',
        '- VM에서 `sudo journalctl -u identity-v-translation-scan.service -n 50`으로 확인하세요.',
        '',
        '원인을 해결한 뒤 이 이슈를 닫으면 됩니다.',
      ].join('\n'));
    }
    return failures === ACCOUNTS.length ? 1 : 0;
  }
  if (archiveFile) {
    const archived = appendArchive(archiveFile, report);
    console.error(`누적: ${archived.added}개 추가(총 ${archived.total}개)`);
    console.error(`번역 완료율(누적 기준): ${coverageSummary(readArchive(archiveFile))}`);
  }
  if (dryRun) return 0;

  await ensureLabel();
  const known = await existingPostIds();
  let created = 0;
  for (const item of report.filter((entry) => entry.residual.length)) {
    if (known.has(item.id)) continue;
    const url = await createIssue(item.account, { id: item.id, source: item.source, text: item.text, date: new Date(item.createdAt).toISOString().slice(0, 10) }, item);
    created += 1;
    console.log(`이슈 생성: ${url}`);
  }
  console.log(`새 이슈 ${created}개`);

  // 현재 규칙에서 미번역 잔여가 사라진 기존 이슈만 종료합니다.
  await closeResolvedTranslationIssues();

  // 새 생존자·감시자 출시 확인
  const knownNames = new Set(Object.values(characters).flat().map((entry) => entry.name));
  await ensureLabel(NEW_CHARACTER_LABEL, '1d76db', 'characters.json에 추가해야 하는 새 캐릭터');
  const knownCharacterPosts = await existingPostIds(NEW_CHARACTER_LABEL);
  let newCharacterIssues = 0;
  for (const item of report) {
    if (knownCharacterPosts.has(item.id)) continue;
    const found = findNewCharacter(item.text, profileTranslation(item.account), knownNames);
    if (!found) continue;
    const url = await createNewCharacterIssue(item.account, { id: item.id, source: item.source, text: item.text }, found);
    newCharacterIssues += 1;
    console.log(`새 캐릭터 이슈 생성: ${url}`);
  }
  console.log(`새 캐릭터 이슈 ${newCharacterIssues}개`);

  // 점검용 토큰이 곧 만료되면 알립니다(만료되면 점검이 조용히 멈춥니다).
  const daysLeft = tokenDaysLeft(tokenExpiry);
  if (daysLeft !== null && daysLeft <= TOKEN_WARNING_DAYS) {
    await raiseOpsAlert('운영 알림: 점검용 GitHub 토큰 만료 임박', [
      `번역 점검이 쓰는 GitHub 토큰이 약 ${Math.max(0, Math.ceil(daysLeft))}일 뒤(${tokenExpiry})에 만료됩니다. 만료되면 이슈를 올리지 못해 점검이 멈춥니다.`,
      '',
      '1. https://github.com/settings/personal-access-tokens/new 에서 같은 설정(이 저장소만, Issues Read and write)으로 새 토큰을 만듭니다.',
      '2. VM에서 `sudoedit /etc/identity-v-translation-scan.env`로 `GITHUB_TOKEN=` 값을 바꿉니다.',
      '3. 이전 토큰을 폐기하고 이 이슈를 닫습니다.',
    ].join('\n'));
  }
  return 0;
}

// 점검을 실행하고, 실패하면 운영 알림 이슈와 외부 상태 확인 실패 신호를 남깁니다(--dry-run은 알리지 않습니다).
async function run() {
  const dryRun = process.argv.includes('--dry-run');
  let code;
  try {
    code = await main();
  } catch (error) {
    console.error(error.message);
    if (!dryRun) {
      await raiseOpsAlert('운영 알림: 번역 점검 실행 오류', `번역 점검이 오류로 끝났습니다.\n\n\`${String(error.message).slice(0, 300)}\`\n\nVM에서 \`sudo journalctl -u identity-v-translation-scan.service -n 50\`으로 확인하세요. 원인을 해결한 뒤 이 이슈를 닫으면 됩니다.`);
    }
    code = 1;
  }
  if (!dryRun) await pingHealthcheck(code === 0);
  return code;
}

if (require.main === module) {
  run().then((code) => { process.exitCode = code; });
}

// 누적 게시글 중 번역 후 일본어(가나·한자)나 확인이 필요한 용어가 남지 않은 글의 비율입니다. 규칙 보강 효과를 숫자로 봅니다.
function coverage(records) {
  const result = {};
  for (const record of records) {
    const language = profileTranslation(record.account);
    const gaps = findGaps(record.text, language);
    const entry = (result[language] ??= { total: 0, clean: 0, jpOriginal: 0, jpLeft: 0 });
    entry.total += 1;
    const japaneseLeft = language === 'jp' && /[぀-ヿ一-鿿]/.test(gaps.translated);
    if (!japaneseLeft && gaps.residual.length === 0) entry.clean += 1;
    if (language === 'jp') {
      // 링크·해시태그는 번역 대상이 아니므로 빼고 가나·한자 글자 수를 셉니다.
      const countJapanese = (text) => (text.replace(/https?:\/\/\S+|[#＃][^\s#＃]+/g, '').match(/[぀-ヿ一-鿿]/g) || []).length;
      entry.jpOriginal += countJapanese(cleanPostText(record.text));
      entry.jpLeft += countJapanese(gaps.translated);
    }
  }
  return result;
}

function coverageSummary(records) {
  return Object.entries(coverage(records)).map(([language, { total, clean, jpOriginal, jpLeft }]) => {
    const chars = language === 'jp' && jpOriginal ? `, 문자 번역률 ${Math.round((1 - jpLeft / jpOriginal) * 100)}%` : '';
    return `${language} ${clean}/${total} (${Math.round((clean / Math.max(1, total)) * 100)}%)${chars}`;
  }).join(', ');
}

module.exports = { appendArchive, canAutoCloseTranslationIssue, closeResolvedTranslationIssues, coverage, coverageSummary, findGaps, findNewCharacter, issueBody, issueTranslationSource, readArchive, tokenDaysLeft };

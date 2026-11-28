#!/usr/bin/env node
// 일본어·영어·엠마 소식 공식 X 계정의 최근 게시글을 읽어 번역 규칙이 놓친 표현을 찾습니다.
// 놓친 표현이 있는 게시글마다 GitHub 이슈(라벨 translation-gap)를 한 번만 만듭니다.
// 토큰이나 Discord 자격 증명은 필요 없으며 이슈 작성에는 gh CLI의 GITHUB_TOKEN만 사용합니다.
//
//   node scripts/translation-scan.cjs              게시글을 읽고 이슈를 만듭니다(gh 필요)
//   node scripts/translation-scan.cjs --dry-run    이슈를 만들지 않고 결과만 출력합니다
//   node scripts/translation-scan.cjs --json       결과를 JSON으로 출력합니다(--dry-run 포함)

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { X_PROFILES, parseXProfileHtml, profileTranslation, translateNotice } = require('../src/updates');

const ACCOUNTS = ['jp', 'en', 'emma'];
const POSTS_PER_ACCOUNT = 10;
const ISSUE_LABEL = 'translation-gap';
// 문장 첫머리에 오는 흔한 영어 단어는 용어가 아니므로 제외합니다.
const ENGLISH_COMMON = new Set(['The', 'This', 'That', 'These', 'Those', 'Here', 'There', 'Have', 'Has', 'Her', 'His', 'Our', 'Your', 'Their', 'And', 'But', 'With', 'For', 'From', 'Race', 'Think', 'Capture', 'May', 'Team', 'Dear', 'Visitors', 'Shall', 'Don', 'Heaven', 'Will', 'Can', 'Let', 'Join', 'Get', 'Identity']);

// 번역 후에도 남은 일본어 덩어리(가나·한자)와 영어 고유 용어를 돌려줍니다.
function findGaps(text, language) {
  const translated = translateNotice(text, language).text;
  const residual = new Set();
  if (language === 'jp') {
    for (const token of translated.match(/[぀-ヿ一-鿿ｦ-ﾟ]+/g) || []) {
      // 조사·어미 한두 글자(な, なの 등)는 규칙 누락이 아니라 문장 말투이므로 제외합니다.
      if (!/^[぀-ゟ]{1,2}$/.test(token)) residual.add(token);
    }
  } else {
    // 영어는 문장 대부분이 원문으로 남는 부분 번역이므로, 번역 규칙이 필요한 대문자 용어만 모읍니다.
    for (const match of translated.matchAll(/\b[A-Z][A-Za-z0-9’']{3,}(?:\s+[A-Z][A-Za-z0-9’']{2,})*/g)) {
      let words = match[0].split(/\s+/);
      // 문장 첫 단어는 대문자라서 용어와 구별할 수 없으므로 뺍니다.
      if (match.index === 0 || /[.!?…\n]\s*$/.test(translated.slice(0, match.index))) words = words.slice(1);
      const term = words.join(' ').replace(/[’'](?:s|d|ll|re|ve)$/, '');
      if (term.length > 2 && !ENGLISH_COMMON.has(term)) residual.add(term);
    }
  }
  return { translated, residual: [...residual] };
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

function gh(args, options = {}) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
}

function issueExists(postId) {
  const found = JSON.parse(gh(['issue', 'list', '--state', 'all', '--label', ISSUE_LABEL, '--search', `[post:${postId}] in:title`, '--json', 'number,title', '--limit', '5']));
  return found.some((issue) => issue.title.includes(`[post:${postId}]`));
}

function ensureLabel() {
  try {
    gh(['label', 'create', ISSUE_LABEL, '--color', 'fbca04', '--description', '번역 규칙이 놓친 표현']);
  } catch {
    // 이미 있으면 무시합니다.
  }
}

function createIssue(code, post, gaps) {
  const profile = X_PROFILES[code];
  const title = `번역 점검: ${profile.label} ${post.date || ''} [post:${post.id}]`.replace(/\s+/g, ' ');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'translation-scan-')), 'body.md');
  fs.writeFileSync(file, issueBody(code, post, gaps), 'utf8');
  try {
    return gh(['issue', 'create', '--title', title, '--label', ISSUE_LABEL, '--body-file', file]).trim();
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
}

async function main(argv = process.argv.slice(2)) {
  const dryRun = argv.includes('--dry-run');
  const asJson = argv.includes('--json');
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
    return failures === ACCOUNTS.length ? 1 : 0;
  }
  if (dryRun) return 0;

  ensureLabel();
  let created = 0;
  for (const item of report.filter((entry) => entry.residual.length)) {
    if (issueExists(item.id)) continue;
    const url = createIssue(item.account, { id: item.id, source: item.source, text: item.text, date: new Date(item.createdAt).toISOString().slice(0, 10) }, item);
    created += 1;
    console.log(`이슈 생성: ${url}`);
  }
  console.log(`새 이슈 ${created}개`);
  return 0;
}

if (require.main === module) {
  main().then((code) => { process.exitCode = code; }, (error) => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { findGaps, issueBody };

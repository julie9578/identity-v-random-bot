const fs = require('node:fs/promises');
const path = require('node:path');
const { cacheName, imageDirectory, validImageUrl } = require('../src/character-images');
const groups = require('../characters.json');

const signature = Buffer.from('89504e470d0a1a0a', 'hex');
const limit = 1024 * 1024;
const allowedHost = 'id5.res.netease.com';

async function download(url) {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== allowedHost || parsed.port || parsed.username || parsed.password) {
    throw new Error('캐시 다운로드는 공식 이미지 서버만 지원합니다.');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > limit) throw new Error('이미지가 너무 큽니다.');
    parts.push(part);
  }
  const data = Buffer.concat(parts);
  if (data.length < 24 || !data.subarray(0, 8).equals(signature)) throw new Error('유효한 PNG가 아닙니다.');
  return data;
}

async function main() {
  const urls = [...new Set([...groups.survivor, ...groups.hunter].map((item) => validImageUrl(item.image)).filter(Boolean))];
  await fs.mkdir(imageDirectory, { recursive: true });
  let next = 0;
  let success = 0;
  const failed = [];
  async function worker() {
    while (next < urls.length) {
      const url = urls[next++];
      try {
        const file = path.join(imageDirectory, cacheName(url));
        try {
          const existing = await fs.readFile(file);
          if (existing.length >= 24 && existing.subarray(0, 8).equals(signature)) { success += 1; continue; }
        } catch {
          // 누락된 파일은 새로 다운로드합니다.
        }
        await fs.writeFile(file, await download(url));
        success += 1;
      } catch (error) {
        failed.push(`${new URL(url).pathname}: ${error.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(`캐릭터 이미지 캐시: ${success}/${urls.length}`);
  for (const message of failed) console.error(message);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error('캐릭터 이미지 캐시 생성 실패:', error.message);
  process.exitCode = 1;
});
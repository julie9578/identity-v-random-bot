const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const imageDirectory = path.join(__dirname, '..', 'assets', 'characters');
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function validImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function cacheName(url) {
  return `${crypto.createHash('sha256').update(url).digest('hex')}.png`;
}

function characterImage(value, directory = imageDirectory) {
  const url = validImageUrl(value);
  if (!url) return null;
  const name = cacheName(url);
  try {
    const data = fs.readFileSync(path.join(directory, name));
    if (data.length >= 24 && data.subarray(0, 8).equals(pngSignature)) {
      return { attachment: data, name: 'character.png' };
    }
  } catch {
    // 캐시가 없거나 읽을 수 없으면 URL로 대체합니다.
  }
  return null;
}

module.exports = { cacheName, characterImage, imageDirectory, validImageUrl };
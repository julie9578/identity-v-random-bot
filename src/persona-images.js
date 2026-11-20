const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const clocks = new Set(['3시', '6시', '9시', '12시']);
const iconNames = {
  survivor: {
    '3시': 'borrowed-time.png',
    '6시': 'tide-turner.png',
    '9시': 'knee-jerk-reflex.png',
    '12시': 'flywheel-effect.png',
  },
  hunter: {
    '3시': 'trump-card.png',
    '6시': 'detention.png',
    '9시': 'insolence.png',
    '12시': 'confined-space.png',
  },
};

const personaAssetsPath = path.join(__dirname, '..', 'assets', 'personas');

function iconPath(group, clock, assetsPath) {
  const name = iconNames[group]?.[clock];
  if (!name) return null;
  const filePath = path.join(assetsPath, 'icons', name);
  return fs.existsSync(filePath) ? filePath : null;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([size, name, data, checksum]);
}

function decodePng(data) {
  if (!data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw new Error('Invalid PNG');
  let offset = 8;
  let width;
  let height;
  let colorType;
  let bitDepth;
  let interlace;
  const compressed = [];
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.toString('ascii', offset + 4, offset + 8);
    if (length > data.length - offset - 12) throw new Error('Truncated PNG');
    const chunk = data.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      if (length !== 13) throw new Error('Invalid PNG header');
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8];
      colorType = chunk[9];
      interlace = chunk[12];
    }
    if (type === 'IDAT') compressed.push(chunk);
    offset += length + 12;
    if (type === 'IEND') break;
  }
  if (!width || !height || width > 2048 || height > 2048 || bitDepth !== 8 || ![2, 6].includes(colorType) || interlace !== 0) {
    throw new Error('PNG must be non-interlaced 8-bit RGB or RGBA');
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(compressed), { maxOutputLength: (stride + 1) * height });
  if (raw.length !== (stride + 1) * height) throw new Error('Invalid PNG data length');
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new Error('Invalid PNG filter');
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? pixels[y * stride + x - channels] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upperLeft = y > 0 && x >= channels ? pixels[(y - 1) * stride + x - channels] : 0;
      const p = left + up - upperLeft;
      const pa = Math.abs(p - left);
      const pb = Math.abs(p - up);
      const pc = Math.abs(p - upperLeft);
      const prediction = filter === 1 ? left : filter === 2 ? up : filter === 3 ? Math.floor((left + up) / 2) : filter === 4 ? (pa <= pb && pa <= pc ? left : pb <= pc ? up : upperLeft) : 0;
      pixels[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + prediction) & 255;
    }
  }
  return { width, height, channels, pixels };
}

function createIconImage(group, selected, icons) {
  const width = 360;
  const height = 360;
  const pixels = Buffer.alloc(width * height * 4);
  const positions = { '3시': [255, 180], '6시': [180, 255], '9시': [105, 180], '12시': [180, 105] };
  const accent = group === 'survivor' ? [76, 175, 80] : [229, 57, 53];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const distance = Math.hypot(x - 180, y - 180);
      const color = distance < 157 ? [31, 35, 43] : [20, 23, 29];
      if (distance > 145 && distance < 148) color.splice(0, 3, ...accent);
      const index = (y * width + x) * 4;
      pixels.set([...color, 255], index);
    }
  }
  icons.forEach((icon, index) => {
    const source = decodePng(fs.readFileSync(icon));
    const [centerX, centerY] = positions[selected[index]];
    const size = 92;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const sourceX = Math.floor(x * source.width / size);
        const sourceY = Math.floor(y * source.height / size);
        const from = (sourceY * source.width + sourceX) * source.channels;
        const to = ((centerY - size / 2 + y) * width + centerX - size / 2 + x) * 4;
        const alpha = source.channels === 4 ? source.pixels[from + 3] / 255 : 1;
        for (let channel = 0; channel < 3; channel += 1) {
          pixels[to + channel] = Math.round(source.pixels[from + channel] * alpha + pixels[to + channel] * (1 - alpha));
        }
      }
    }
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) pixels.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header), pngChunk('IDAT', zlib.deflateSync(rows)), pngChunk('IEND', Buffer.alloc(0))]);
}

function personaImage(group, personas, assetsPath = personaAssetsPath) {
  if (!['survivor', 'hunter'].includes(group) || !Array.isArray(personas) || personas.length !== 2) return null;

  const selected = personas.map((persona) => persona?.clock);
  if (selected.some((clock) => !clocks.has(clock)) || new Set(selected).size !== 2) return null;

  const numbers = selected.map((clock) => Number.parseInt(clock, 10)).sort((a, b) => a - b);
  const name = `${group}-${numbers.join('-')}.png`;
  const filePath = path.join(assetsPath, name);
  const icons = selected.map((clock) => iconPath(group, clock, assetsPath));
  if (icons.every(Boolean)) {
    try {
      return { attachment: createIconImage(group, selected, icons), name };
    } catch {
      // 사용할 수 없는 아이콘은 기존 도식으로 대체합니다.
    }
  }
  return fs.existsSync(filePath) ? { attachment: filePath, name } : null;
}

module.exports = { iconNames, personaImage };
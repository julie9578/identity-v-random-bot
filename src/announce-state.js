// 채널마다·언어마다 마지막으로 알린 공식 게시글 ID를 JSON 파일에 저장합니다(봇이 재시작해도 같은 글을 다시 알리지 않게 합니다).
// 파일이 없거나 깨져 있으면 빈 상태로 시작하며, 이 경우 처음 보는 채널은 조용히 현재 최신 글을 기준으로만 저장합니다.

const fs = require('node:fs');
const path = require('node:path');

function createAnnounceState(file) {
  let data = null;

  const load = () => {
    if (data) return data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      data = {};
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
    return data;
  };

  return {
    get(channelId) {
      return load()[channelId];
    },
    // 임시 파일에 쓴 뒤 바꿔치기해서 도중에 꺼져도 파일이 깨지지 않게 합니다. 저장에 실패하면 false를 돌려줍니다.
    set(channelId, value) {
      load()[channelId] = value;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
        fs.renameSync(`${file}.tmp`, file);
        return true;
      } catch {
        return false;
      }
    },
  };
}

module.exports = { createAnnounceState };

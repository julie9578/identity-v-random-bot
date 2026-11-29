// /랜덤 맵이 쓰는 한국어 맵 이름 목록입니다(나무위키 `제5인격/맵` 문서 기준). 맵 구성은 업데이트로 바뀔 수 있어 게임 공지와 다를 수 있습니다.
// 모드별 구분:
//  - 랭킹전: 화이트샌드가 정신병원과 황금 석굴은 랭킹전에서 제외됩니다.
//  - 연합 사냥: 호수 마을, 달빛강 공원, 에버슬리핑 타운, 레오의 기억
//  - 모든 맵: 위 전부(돌아올 수 없는 숲 포함)

const ALL_MAPS = [
  '군수 공장', '붉은 성당', '성심 병원', '호수 마을', '달빛강 공원', '레오의 기억', '에버슬리핑 타운',
  '차이나 타운', '화이트샌드가 정신병원', '황금 석굴', '클레이버그 경마장', '돌아올 수 없는 숲',
];
const RANKED_EXCLUDED = new Set(['화이트샌드가 정신병원', '황금 석굴']);
const COOP_MAPS = ['호수 마을', '달빛강 공원', '에버슬리핑 타운', '레오의 기억'];

const MAP_MODES = {
  ranked: { label: '랭킹전', maps: ALL_MAPS.filter((name) => !RANKED_EXCLUDED.has(name)) },
  all: { label: '모든 맵', maps: ALL_MAPS },
  coop: { label: '연합 사냥', maps: COOP_MAPS },
};

// 모드에 해당하는 맵 중 하나를 같은 확률로 고릅니다. 알 수 없는 모드나 빈 목록은 명확히 실패합니다.
function pickMap(mode, random = Math.random) {
  const entry = Object.hasOwn(MAP_MODES, mode) ? MAP_MODES[mode] : null;
  if (!entry || entry.maps.length === 0) throw new Error('맵 목록을 찾을 수 없습니다.');
  const index = Math.floor(random() * entry.maps.length);
  return { name: entry.maps[Math.min(index, entry.maps.length - 1)], modeLabel: entry.label };
}

module.exports = { ALL_MAPS, COOP_MAPS, MAP_MODES, pickMap };

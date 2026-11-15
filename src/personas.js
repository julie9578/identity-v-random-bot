const personaGroups = {
  survivor: [
    { clock: '3시', name: '마지막 희망' },
    { clock: '6시', name: '위기 모면' },
    { clock: '9시', name: '무릎 반사' },
    { clock: '12시', name: '플라이휠 효과' },
  ],
  hunter: [
    { clock: '3시', name: '히든카드' },
    { clock: '6시', name: '만류' },
    { clock: '9시', name: '요란법석' },
    { clock: '12시', name: '밀폐 공간' },
  ],
};

function personaPairs(group) {
  const personas = personaGroups[group];
  if (!personas) return [];

  const pairs = [];
  for (let first = 0; first < personas.length; first += 1) {
    for (let second = first + 1; second < personas.length; second += 1) {
      pairs.push([personas[first], personas[second]]);
    }
  }
  return pairs;
}

function pickPersonaPair(group, random = Math.random) {
  const pairs = personaPairs(group);
  if (pairs.length === 0) return null;
  return pairs[Math.floor(random() * pairs.length)];
}

module.exports = { personaGroups, personaPairs, pickPersonaPair };
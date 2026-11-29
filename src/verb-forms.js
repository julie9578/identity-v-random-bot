// 일본어 동사의 활용형(て형, 〜ている, 〜ない, 〜たら/〜れば, 〜たい, 〜ますように, 〜てくれる/〜てほしい 등)을
// 사전형 표 하나에서 자동으로 만들어 한국어 번역 규칙으로 바꿉니다. 활용형마다 문장을 외우지 않고 어간+어미 규칙을 쓰며,
// 표에 있는 동사만 대상이라 그 밖의 말을 건드리지 않습니다. 한국어 어미는 받침(ㄹ 포함)에 따라 고릅니다.

const BASE = 0xac00;
const jongOf = (char) => (char.charCodeAt(0) - BASE) % 28;
const isHangul = (char) => char >= '가' && char <= '힣';
const lastChar = (text) => text[text.length - 1];
const hasBatchim = (text) => isHangul(lastChar(text)) && jongOf(lastChar(text)) !== 0;
const isRieul = (text) => isHangul(lastChar(text)) && jongOf(lastChar(text)) === 8;
// 마지막 글자에 받침(ㄴ=4, ㄹ=8)을 붙이거나(받침이 없을 때) 떼어 낸 글자로 바꿉니다.
const withJong = (text, jong) => text.slice(0, -1) + String.fromCharCode(lastChar(text).charCodeAt(0) - jongOf(lastChar(text)) + jong);
const dropRieul = (text) => withJong(text, 0);

// 한국어 활용 도우미
const korean = {
  // ~할(수 있는): 받침 없음 → ㄹ 받침, ㄹ 받침 → 그대로, 그 밖의 받침 → 을
  rieul: (stem) => (!hasBatchim(stem) ? withJong(stem, 8) : isRieul(stem) ? stem : `${stem}을`),
  // ~하는: ㄹ 받침은 ㄹ이 탈락(알→아는, 만들→만드는)
  neun: (stem) => `${isRieul(stem) ? dropRieul(stem) : stem}는`,
  // ~한(과거 관형형): 받침 없음 → ㄴ, ㄹ 받침 → ㄹ 탈락 후 ㄴ, 그 밖 → 은
  pastAttributive: (stem) => (!hasBatchim(stem) ? withJong(stem, 4) : isRieul(stem) ? withJong(stem, 4) : `${stem}은`),
  // ~하면
  conditional: (stem) => (hasBatchim(stem) && !isRieul(stem) ? `${stem}으면` : `${stem}면`),
  // ~한다면(사전형+なら)
  nara: (stem) => (!hasBatchim(stem) ? `${withJong(stem, 4)}다면` : isRieul(stem) ? `${withJong(stem, 4)}다면` : `${stem}는다면`),
  // ~하면서
  while: (stem) => (hasBatchim(stem) && !isRieul(stem) ? `${stem}으면서` : `${stem}면서`),
};
// 받침이 있는 글자 뒤에서 ㄹ 받침을 ㄴ으로 바꿀 때(알→안)와 달리 ㄹ 받침 자체를 지우는 경우를 위해 withJong(…, 4)를 씁니다.
// (ㄹ 받침인 글자에 withJong(…, 4)를 하면 받침만 ㄴ으로 바뀝니다: 알→안)

// 동사 어미(사전형 끝 글자)별 활용 어간. 행: う단→あ단(ない)/い단(ます,たい)/え단(ば), て형·た형 음편.
const GODAN = {
  う: { a: 'わ', i: 'い', e: 'え', te: 'って', ta: 'った' },
  つ: { a: 'た', i: 'ち', e: 'て', te: 'って', ta: 'った' },
  る: { a: 'ら', i: 'り', e: 'れ', te: 'って', ta: 'った' },
  く: { a: 'か', i: 'き', e: 'け', te: 'いて', ta: 'いた' },
  ぐ: { a: 'が', i: 'ぎ', e: 'げ', te: 'いで', ta: 'いだ' },
  む: { a: 'ま', i: 'み', e: 'め', te: 'んで', ta: 'んだ' },
  ぶ: { a: 'ば', i: 'び', e: 'べ', te: 'んで', ta: 'んだ' },
  ぬ: { a: 'な', i: 'に', e: 'ね', te: 'んで', ta: 'んだ' },
  す: { a: 'さ', i: 'し', e: 'せ', te: 'して', ta: 'した' },
};

// ko: 한국어 어간(…다 앞), a: 아/어 형태(아요/어요 앞), past: 과거 어간(…았/었/했)
// type: 'v1'(일단동사, ~る) 또는 'v5'(오단동사). 행く(行く)처럼 음편이 다른 동사는 irregularTe로 지정합니다.
const VERBS = [
  { ja: '知る', type: 'v5', ko: '알', a: '알아', past: '알았' },
  { ja: '温める', type: 'v1', ko: '따뜻하게 하', a: '따뜻하게 해', past: '따뜻하게 했' },
  { ja: '秘める', type: 'v1', ko: '품', a: '품어', past: '품었' },
  { ja: '待つ', type: 'v5', ko: '기다리', a: '기다려', past: '기다렸' },
  { ja: '漂う', type: 'v5', ko: '감돌', a: '감돌아', past: '감돌았' },
  { ja: '考える', type: 'v1', ko: '생각하', a: '생각해', past: '생각했' },
  { ja: '届く', type: 'v5', ko: '닿', a: '닿아', past: '닿았' },
  { ja: '迎える', type: 'v1', ko: '맞이하', a: '맞이해', past: '맞이했' },
  { ja: '作る', type: 'v5', ko: '만들', a: '만들어', past: '만들었' },
  { ja: '創る', type: 'v5', ko: '만들', a: '만들어', past: '만들었' },
  { ja: '遊ぶ', type: 'v5', ko: '놀', a: '놀아', past: '놀았' },
  { ja: '楽しむ', type: 'v5', ko: '즐기', a: '즐겨', past: '즐겼' },
  { ja: '見る', type: 'v1', ko: '보', a: '봐', past: '봤' },
  { ja: '行く', type: 'v5', ko: '가', a: '가', past: '갔', irregularTe: { te: '行って', ta: '行った' } },
  { ja: '使う', type: 'v5', ko: '사용하', a: '사용해', past: '사용했' },
  { ja: '持つ', type: 'v5', ko: '가지', a: '가져', past: '가졌' },
  { ja: '終わる', type: 'v5', ko: '끝나', a: '끝나', past: '끝났' },
  { ja: '集める', type: 'v1', ko: '모으', a: '모아', past: '모았' },
  { ja: '受ける', type: 'v1', ko: '받', a: '받아', past: '받았' },
  { ja: '思う', type: 'v5', ko: '생각하', a: '생각해', past: '생각했' },
  { ja: '言う', type: 'v5', ko: '말하', a: '말해', past: '말했' },
  { ja: '話す', type: 'v5', ko: '이야기하', a: '이야기해', past: '이야기했' },
  { ja: '会う', type: 'v5', ko: '만나', a: '만나', past: '만났' },
  { ja: '笑う', type: 'v5', ko: '웃', a: '웃어', past: '웃었' },
  { ja: '泣く', type: 'v5', ko: '울', a: '울어', past: '울었' },
  { ja: '走る', type: 'v5', ko: '달리', a: '달려', past: '달렸' },
  { ja: '歩く', type: 'v5', ko: '걷', a: '걸어', past: '걸었' },
  { ja: '描く', type: 'v5', ko: '그리', a: '그려', past: '그렸' },
  { ja: '守る', type: 'v5', ko: '지키', a: '지켜', past: '지켰' },
  { ja: '繋がる', type: 'v5', ko: '이어지', a: '이어져', past: '이어졌' },
  { ja: '慣れる', type: 'v1', ko: '익숙해지', a: '익숙해져', past: '익숙해졌' },
  { ja: '着る', type: 'v1', ko: '입', a: '입어', past: '입었' },
  { ja: '飛ぶ', type: 'v5', ko: '날', a: '날아', past: '날았' },
  { ja: '舞う', type: 'v5', ko: '날리', a: '날려', past: '날렸' },
  { ja: '見つける', type: 'v1', ko: '찾', a: '찾아', past: '찾았' },
  { ja: '教える', type: 'v1', ko: '알려 주', a: '알려', past: '알려 줬' },
  { ja: 'かかる', type: 'v5', ko: '걸리', a: '걸려', past: '걸렸' },
  { ja: '現れる', type: 'v1', ko: '나타나', a: '나타나', past: '나타났' },
  { ja: '包まれる', type: 'v1', ko: '싸이', a: '싸여', past: '싸였' },
  { ja: '着こなす', type: 'v5', ko: '소화하', a: '소화해', past: '소화했' },
  { ja: '溶ける', type: 'v1', ko: '녹', a: '녹아', past: '녹았' },
  { ja: '繋ぐ', type: 'v5', ko: '잇', a: '이어', past: '이었' },
];

const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lastKana = (text) => lastChar(text);

// 한 동사의 활용 표면형(일본어)을 만듭니다.
function surfaces(verb) {
  const { ja, type } = verb;
  const stemEnd = lastKana(ja);
  const stem = ja.slice(0, -1);
  if (type === 'v1') {
    return { te: `${stem}て`, ta: `${stem}た`, a: `${stem}ない`, i: stem, e: `${stem}れ`, nai: `${stem}ない`, base: stem };
  }
  const row = GODAN[stemEnd];
  if (!row) throw new Error(`활용 표에 없는 동사 어미: ${ja}`);
  const irregular = verb.irregularTe;
  return {
    te: irregular ? irregular.te : `${stem}${row.te}`,
    ta: irregular ? irregular.ta : `${stem}${row.ta}`,
    nai: `${stem}${row.a}ない`,
    a: `${stem}${row.a}`,
    i: `${stem}${row.i}`,
    e: `${stem}${row.e}`,
    base: stem,
  };
}

// 규칙 목록을 만듭니다. wrap(text)는 번역 결과를 단어 경계 표지로 감싸는 함수입니다(translations.js의 WORD).
function verbRules(wrap) {
  const rules = [];
  const add = (surface, result, { before, after } = {}) => {
    rules.push([new RegExp(`${before || ''}${esc(surface)}${after || ''}`, 'g'), typeof result === 'function' ? result : wrap(result)]);
  };
  // 뒤에 명사처럼 보이는 한자·가타카나가 이어지면 관형형으로, 아니면 문장 끝 형태로 봅니다.
  const attributive = '(?=[一-鿿ァ-ヶ])';
  const final = '(?![一-鿿ァ-ヶ])';
  // 긴 어미를 먼저 적용하도록 동사별로 길이순으로 정렬해서 추가합니다.
  const perVerb = [];
  for (const verb of VERBS) {
    const s = surfaces(verb);
    const { ko, a, past } = verb;
    const list = [];
    const push = (surface, result, options) => list.push({ surface, result, options });
    // 〜てくれる / 〜てほしい / 〜てください (아/어 형태 사용)
    push(`${s.te}くれるよ`, `${a} 줄 거야`);
    push(`${s.te}くれたら`, `${a} 주면`);
    push(`${s.te}くれて`, `${a} 줘서`);
    push(`${s.te}くれた`, `${a} 줬어`);
    push(`${s.te}くれる`, `${a} 주는`, { after: attributive });
    push(`${s.te}くれる`, `${a} 줘`, { after: final });
    push(`${s.te}ほしい`, `${a} 줬으면 해`);
    push(`${s.te}欲しい`, `${a} 줬으면 해`);
    push(`${s.te}よ`, `${a} 줘`);
    push(`${s.te}ください`, `${a} 주세요`);
    push(`${s.te}下さい`, `${a} 주세요`);
    // 〜ている 계열(축약형 〜てる 포함)
    push(`${s.te}いるのだから`, `${ko}고 있으니까`);
    push(`${s.te}いません`, `${ko}고 있지 않아요`);
    push(`${s.te}いない`, `${ko}고 있지 않아`);
    push(`${s.te}いました`, `${ko}고 있었어요`);
    push(`${s.te}いた`, `${ko}고 있었어`);
    push(`${s.te}います`, `${ko}고 있어요`);
    push(`${s.te}いる`, `${ko}고 있는`, { after: attributive });
    push(`${s.te}いる`, `${ko}고 있어`, { after: final });
    push(`${s.te.slice(0, -1)}${s.te.slice(-1)}る`, `${ko}고 있어`, { after: final });
    push(`${s.te.slice(0, -1)}${s.te.slice(-1)}た`, `${ko}고 있었어`);
    // 기원·희망·가정
    push(`${s.i}ますように`, `${ko}기를`);
    push(`${s.i}ましょう`, `${a}요`);
    push(`${s.i}たかった`, `${ko}고 싶었어`);
    push(`${s.i}たい`, `${ko}고 싶은`, { after: attributive });
    push(`${s.i}たい`, `${ko}고 싶어`, { after: final });
    push(`${s.i}ながら`, korean.while(ko));
    push(`${s.e}ば`, korean.conditional(ko));
    push(`${s.ta}ら`, korean.conditional(ko));
    push(`${verb.ja}なら`, korean.nara(ko));
    // 부정
    if (verb.type === 'v1') {
      push(`${s.base}られない`, `${korean.rieul(ko)} 수 없는`, { after: attributive });
      push(`${s.base}られない`, `${korean.rieul(ko)} 수 없어`, { after: final });
    }
    push(`${s.nai}なかった`, `${ko}지 않았어`);
    push(`${s.nai}なくて`, `${ko}지 않아서`);
    push(`${s.nai}ません`, `${ko}지 않아요`);
    push(`${s.nai}`, `${ko}지 않는`, { after: attributive });
    push(`${s.nai}`, `${ko}지 않아`, { after: final });
    // 과거(문장 끝 / 관형형 / 의문 종결)
    push(`${s.ta}かな`, `${past}을까`);
    push(`${s.ta}`, korean.pastAttributive(ko), { after: attributive });
    push(`${s.ta}`, `${past}어`, { after: final });
    // 연결형(て형): 마지막에 처리해야 위의 긴 형태가 먼저 적용됩니다.
    push(`${s.te}`, `${ko}고`);
    // 사전형 + の + 조사: "待つのは" → "기다리는 것은"
    push(`${verb.ja}のは`, `${korean.neun(ko)} 것은`);
    push(`${verb.ja}のを`, `${korean.neun(ko)} 것을`);
    push(`${verb.ja}のが`, `${korean.neun(ko)} 것이`);
    list.sort((x, y) => y.surface.length - x.surface.length);
    perVerb.push(...list);
  }
  // 모든 동사에 걸쳐 긴 표면형부터 적용해, 다른 동사의 짧은 활용형이 먼저 가로채지 않게 합니다.
  perVerb.sort((x, y) => y.surface.length - x.surface.length);
  for (const { surface, result, options } of perVerb) add(surface, result, options);
  return rules;
}

module.exports = { VERBS, korean, verbRules };

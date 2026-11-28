// 외부 API 없이 공식 일본어·영어 X 게시글을 부분 번역하는 규칙입니다.
// 규칙은 순서대로 적용되므로 긴 표현을 짧은 단어보다 먼저 둡니다.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_PATTERN = new RegExp(`\\b(${MONTHS.map((month) => `${month}|${month.slice(0, 3)}`).join('|')}|Sept)\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi');

// 일본어 치환 결과는 경계 표시(WORD)로 감싸 두었다가 조사 처리 전에 띄어쓰기로 바꿉니다.
const WORD = '\u0001';

function monthNumber(name) {
  return MONTHS.findIndex((month) => month.slice(0, 3).toLowerCase() === name.slice(0, 3).toLowerCase()) + 1;
}

function hasFinalConsonant(char) {
  const code = char.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

function hasRieulFinal(char) {
  const code = char.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 === 8;
}

const pick = (char, withFinal, withoutFinal) => (hasFinalConsonant(char) ? withFinal : withoutFinal);
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function nameRules(names, english) {
  return Object.entries(names)
    .sort(([a], [b]) => b.length - a.length)
    .map(([source, target]) => english
      ? [new RegExp(`\\b${escapeRegExp(source)}s?\\b`, 'g'), target]
      : [new RegExp(escapeRegExp(source), 'g'), `${WORD}${target}${WORD}`]);
}

function wordRules(rules) {
  return rules.map(([pattern, target]) => [pattern, `${WORD}${target}${WORD}`]);
}

// 영어 이름은 대문자 표기만 바꿔 일반 단어(forward, patient 등)를 잘못 번역하지 않습니다.
const ENGLISH_CHARACTERS = {
  'Lucky Guy': '행운아', Doctor: '의사', Lawyer: '변호사', Thief: '도둑', Gardener: '정원사', Magician: '마술사',
  Explorer: '모험가', Mercenary: '용병', Coordinator: '공군', Priestess: '샤먼', Mechanic: '기계공',
  "The Mind's Eye": '맹인', Perfumer: '조향사', Cowboy: '카우보이', 'Female Dancer': '무희', Seer: '선지자',
  Embalmer: '납관사', Prospector: '탐사원', Enchantress: '주술사', Wildling: '야만인', Acrobat: '곡예사',
  'First Officer': '항해사', Barmaid: '바텐더', Postman: '우편 배달부', 'Grave Keeper': '묘지기', Prisoner: '죄수',
  Entomologist: '곤충학자', Painter: '화가', Batter: '타자', 'Toy Merchant': '장난감 상인', Psychologist: '심리학자',
  Novelist: '소설가', 'Little Girl': '여자아이', 'Weeping Clown': '우는 광대', Professor: '교수',
  Antiquarian: '골동품 상인', Composer: '작곡가', Journalist: '기자', Aeroplanist: '항공 전문가',
  Cheerleader: '치어리더', Puppeteer: '인형사', 'Fire Investigator': '화재조사관', 'Faro Lady': '파로 부인',
  Knight: '기사', Meteorologist: '기상학자', Archer: '궁수', Escapologist: '탈출 마스터', Matador: '투우사',
  'Hell Ember': '공장장', 'Smiley Face': '광대', Gamekeeper: '사냥터지기', Ripper: '리퍼', 'Soul Weaver': '거미',
  Geisha: '붉은 나비', 'Wu Chang': '우산의 영혼', Photographer: '사진사', 'Mad Eyes': '광기의 눈',
  Feaster: '노란 옷의 왕', 'Dream Witch': '꿈의 마녀', 'Axe Boy': '울보', 'Evil Reptilian': '재앙의 도마뱀',
  'Bloody Queen': '블러디 퀸', 'Guard 26': '수위 26호', Disciple: '사도', Violinist: '바이올리니스트',
  Sculptor: '조각가', 'Breaking Wheel': '파멸의 바퀴', Naiad: '나이아스', 'Wax Artist': '밀랍인형사',
  Clerk: '서기관', Hermit: '은둔자', 'Night Watch': '나이트 워치', 'Opera Singer': '오페라 가수',
  "Fool's Gold": '파이라이트', Hullabaloo: '훌라발루', 'Billiard Player': '당구 선수', 'Queen Bee': '여왕벌',
};

const JAPANESE_CHARACTERS = {
  幸運児: '행운아', 医師: '의사', 弁護士: '변호사', 泥棒: '도둑', 庭師: '정원사', マジシャン: '마술사',
  冒険家: '모험가', 傭兵: '용병', 空軍: '공군', 祭司: '샤먼', 機械技師: '기계공', 心眼: '맹인', 調香師: '조향사',
  カウボーイ: '카우보이', 踊り子: '무희', 占い師: '선지자', 納棺師: '납관사', 探鉱者: '탐사원', 呪術師: '주술사',
  野人: '야만인', 曲芸師: '곡예사', 一等航海士: '항해사', バーメイド: '바텐더', ポストマン: '우편 배달부',
  墓守: '묘지기', 囚人: '죄수', 昆虫学者: '곤충학자', 画家: '화가', 玩具職人: '장난감 상인', 心理学者: '심리학자',
  患者: '환자', 小説家: '소설가', 泣きピエロ: '우는 광대', 教授: '교수', 骨董商: '골동품 상인', 作曲家: '작곡가',
  記者: '기자', 航空エンジニア: '항공 전문가', 応援団員: '치어리더', 人形師: '인형사', 火災調査員: '화재조사관',
  ファウロ夫人: '파로 부인', 騎士: '기사', 気象学者: '기상학자', 弓使い: '궁수', 脱出マスター: '탈출 마스터',
  闘牛士: '투우사', 出版編集者: '출판 편집자', 道化師: '광대', 断罪狩人: '사냥터지기', リッパー: '리퍼',
  結魂者: '거미', 紅蝶: '붉은 나비', 白黒無常: '우산의 영혼', 写真家: '사진사', 狂眼: '광기의 눈',
  黄衣の王: '노란 옷의 왕', 夢の魔女: '꿈의 마녀', 泣き虫: '울보', 魔トカゲ: '재앙의 도마뱀', 血の女王: '블러디 퀸',
  使徒: '사도', ヴァイオリニスト: '바이올리니스트', 彫刻師: '조각가', 破輪: '파멸의 바퀴', 蝋人形師: '밀랍인형사',
  書記官: '서기관', 隠者: '은둔자', 夜の番人: '나이트 워치', オペラ歌手: '오페라 가수', 愚人の金: '파이라이트',
  ビリヤードプレイヤー: '당구 선수', 女王蜂: '여왕벌',
};

const ENGLISH_RULES = [
  [/^\s*(?:Dear|Hello|Hi)\s+Visitors\s*[,!.]?\s*/i, ''],
  [MONTH_PATTERN, (_, month, day) => `${monthNumber(month)}월 ${Number(day)}일`],
  // 12시간제 시각: 3 PM → 오후 3시, 10:30 AM → 오전 10:30
  [/\b(\d{1,2})(?::(\d{2}))?\s*(a|p)(?:m|\.m\.?)(?![A-Za-z])/gi, (_, hour, minute, meridiem) => `${meridiem.toLowerCase() === 'a' ? '오전' : '오후'} ${minute ? `${Number(hour)}:${minute}` : `${Number(hour)}시`}`],
  // 자주 쓰는 문장 표현
  [/\bDon't miss (?:its|their|the|his|her) arrival on ([^!.?~]+)/gi, '$1 출시를 놓치지 마세요'],
  [/\bwill be available (?:on|from) ([^!.?,~]+)/gi, '$1부터 이용 가능합니다'],
  [/\b(?:don't|do not) forget to log ?in and (?:get|claim|collect) (?:it|them)\b/gi, '잊지 말고 로그인해서 받아 가세요'],
  [/\b(?:don't|do not) forget to log ?in to (?:the )?game\b/gi, '잊지 말고 게임에 로그인하세요'],
  [/\b(?:don't|do not) forget to log ?in\b/gi, '잊지 말고 로그인하세요'],
  [/\b(?:don't|do not) forget to\b/gi, '잊지 말고'],
  [/\b(?:don't|do not) miss (?:it|out)\b/gi, '놓치지 마세요'],
  [/\bstay tuned(?: for more(?: details| information)?)?\b/gi, '기대해 주세요'],
  [/\bcoming soon\b/gi, '곧 출시'], [/\bcheck (?:it )?out\b/gi, '확인해 보세요'],
  [/\b(?:is|are) here\b/gi, '등장'], [/\b(?:is|are) (?:now )?live\b/gi, '진행 중'],
  [/\b(?:is|are) waiting\b/gi, '기다리고 있어요'], [/\b(?:has|have) (?:started|begun)\b/gi, '시작되었습니다'],
  [/\bWe've prepared\b/gi, '준비했어요:'], [/\bThank you\b/gi, '감사합니다'], [/\bTeam up with\b/gi, '함께하세요:'],
  [/\blimited[- ]time\b/gi, '기간 한정'], [/\bin[- ]game\b/gi, '게임 내'],
  [/\b(?:we )?apologi[sz]e for (?:any|the) inconvenience(?: caused)?\b/gi, '불편을 드려 죄송합니다'],
  [/\bplease note(?: that)?\b/gi, '참고해 주세요:'], [/\bis (?:currently )?scheduled (?:to|for)\b/gi, '예정:'],
  [/\bbug fix(?:es)?\b/gi, '버그 수정'], [/\bknown issues?\b/gi, '알려진 문제'], [/\blogin bonus(?:es)?\b/gi, '로그인 보상'],
  [/\bpre-?registration\b/gi, '사전 등록'], [/\b(?:re-?post|retweet)s?\b/gi, '리포스트'], [/\bfollow us\b/gi, '팔로우해 주세요'],
  [/\bpatch notes?\b/gi, '패치 노트'], [/\bdiscount cards?\b/gi, '할인 카드'], [/\bwish ?list\b/gi, '위시리스트'],
  [/\bDeduction Star\b/gi, '추리의 별'], [/\bBlack Friday\b/gi, '블랙 프라이데이'], [/\bThanksgiving\b/gi, '추수감사절'],
  [/\bChristmas\b/gi, '크리스마스'], [/\bHalloween\b/gi, '할로윈'], [/\bLunar New Year\b/gi, '설날'], [/\bNew Year\b/gi, '새해'],
  [/\bSeries\b/g, '시리즈'], [/\bcostumes?\b/gi, '스킨'], [/\bskins?\b/gi, '스킨'],
  ...nameRules(ENGLISH_CHARACTERS, true),
  [/([가-힣])'s\b/g, '$1의'],
  [/((?:[A-Za-z0-9]+ )*시리즈(?: [A-Z]+)? 스킨) for ([가-힣]+(?: [가-힣]+)*)/g, '$2의 $1'],
  // 단어
  [/\bmaintenance\b/gi, '점검'], [/\bupdates?\b/gi, '업데이트'], [/\bevents?\b/gi, '이벤트'],
  [/\b(?:crossover|collaboration|collab)s?\b/gi, '컬래버레이션'],
  [/\baccessor(?:y|ies)\b/gi, '액세서리'], [/\brewards?\b/gi, '보상'], [/\bgifts?\b/gi, '선물'],
  [/\bgiveaways?\b/gi, '경품 이벤트'], [/\bcompensation\b/gi, '보상'], [/\b(?:announcement|notice)s?\b/gi, '공지'],
  [/\bavailable\b/gi, '이용 가능'], [/\bfree(?:ly)?\b/gi, '무료'], [/\blog[- ]?in\b/gi, '로그인'],
  [/\bSurvivors?\b/gi, '생존자'], [/\bHunters?\b/gi, '감시자'], [/\bManor\b/g, '장원'],
  [/\bEssences?\b/g, '정수'], [/\bInspirations?\b/g, '영감'], [/\bClues\b/g, '단서'], [/\bEchoes\b/g, '에코'],
  [/\bcommunity\b/gi, '커뮤니티'], [/\btournament\b/gi, '대회'], [/\bchampionship\b/gi, '챔피언십'],
  [/\banniversary\b/gi, '기념일'], [/\bbirthday\b/gi, '생일'], [/\bdetails\b/gi, '상세 내용'],
  [/\bwinners?\b/gi, '당첨자'], [/\bdownload\b/gi, '다운로드'], [/\bseason\b/gi, '시즌'], [/\bfix(?:ed|es)?\b/gi, '수정'],
  [/\badjust(?:ed|ments?)?\b/gi, '조정'], [/\boptimi[sz]ations?\b/gi, '최적화'], [/\bongoing\b/gi, '진행 중'],
  [/\bdiscounts?\b/gi, '할인'], [/\bexclusive\b/gi, '전용'], [/\bestimated\b/gi, '예상'], [/\bissues?\b/gi, '문제'],
  [/\bspecial\b/gi, '특별'], [/\bnew\b/gi, '신규'], [/\bversion\b/gi, '버전'], [/\bserver\b/gi, '서버'],
  [/\b(?:starts?|begins?)\b/gi, '시작'], [/\bends\b/gi, '종료'], [/\btogether\b/gi, '함께'], [/\badventure\b/gi, '모험'],
];

const JAPANESE_RULES = [
  [/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0)],
  [/(\d{1,2})月(\d{1,2})日/g, '$1월 $2일'], [/(\d{1,2})月/g, '$1월'],
  [/(\d+)(?:名様|名|人)/g, `$1명${WORD}`],
  // 자주 쓰는 문장 표현
  ...wordRules([
    [/お楽しみに/g, '기대해 주세요'], [/お見逃しなく/g, '놓치지 마세요'], [/お知らせ/g, '안내'],
    [/詳しくは/g, '자세한 내용은'], [/ご確認ください/g, '확인해 주세요'], [/ください/g, '주세요'],
    [/お届けします/g, '전해 드리겠습니다'], [/お届けする/g, '전해 드릴'], [/待ちきれない/g, '기다릴 수 없어'],
    [/嬉しい/g, '기뻐'], [/遊び尽くそう/g, '마음껏 즐기자'], [/まとめてみた/g, '정리해 봤어'],
    [/わくわくする/g, '설레는'], [/かっこいい/g, '멋있어'], [/今後も/g, '앞으로도'],
    [/たくさん|沢山/g, '많이'], [/以下の通り/g, '아래와 같이'],
    [/お待ちしてます|お待ちしております|お待ちしています/g, '기다리고 있을게요'], [/ご来店/g, '방문'],
    [/(?:貰える|もらえる)/g, '받을 수 있어'], [/購入すると/g, '구매하면'], [/引換はこちら/g, '교환은 여기'],
    [/本ポスト/g, '이 게시물'], [/引用RP|引用リポスト/g, '인용 리포스트'], [/コメントした方/g, '댓글을 단 분'],
    [/ついに/g, '드디어'], [/ぜひ/g, '꼭'], [/偽りのない/g, '거짓 없는'], [/謎めいた/g, '수수께끼의'],
    [/釘付けにする/g, '사로잡는'],
  ]),
  [/にむけて|に向けて/g, (_, offset, text) => `${pick(text.slice(0, offset).replace(/\u0001+$/, '').slice(-1), '을', '를')} 향한${WORD}`],
  ...nameRules(JAPANESE_CHARACTERS, false),
  ...wordRules([
    [/メンテナンス/g, '점검'], [/定期点検/g, '정기 점검'], [/アップデート/g, '업데이트'], [/修正パッチ/g, '수정 패치'],
    [/イベント/g, '이벤트'], [/コラボ/g, '컬래버레이션'], [/新衣装/g, '신규 스킨'], [/衣装/g, '스킨'],
    [/アクセサリー/g, '액세서리'], [/報酬/g, '보상'], [/ゲーム内/g, '게임 내'], [/ゲーム/g, '게임'],
    [/無料で/g, '무료로'], [/無料/g, '무료'], [/登場/g, '등장'], [/開催/g, '개최'], [/公開/g, '공개'],
    [/ログイン/g, '로그인'], [/入手/g, '획득'], [/獲得/g, '획득'], [/記念日/g, '기념일'], [/誕生日/g, '생일'],
    [/詳細/g, '상세 내용'], [/開発チーム/g, '개발팀'], [/期間限定/g, '기간 한정'], [/限定/g, '한정'], [/期間/g, '기간'],
    [/新サバイバー/g, '신규 생존자'], [/サバイバー/g, '생존자'], [/ハンター/g, '감시자'], [/荘園/g, '장원'],
    [/真髄/g, '정수'], [/手がかり/g, '단서'], [/霊感/g, '영감'], [/エコー/g, '에코'],
    [/情報番組/g, '정보 방송'], [/続報/g, '후속 소식'], [/情報/g, '정보'], [/サブストーリー/g, '서브 스토리'],
    [/シリーズ/g, '시리즈'], [/アイドル/g, '아이돌'], [/クリスマス/g, '크리스마스'], [/ハロウィン/g, '할로윈'],
    [/お正月/g, '설날'], [/周年/g, '주년'], [/演繹の星/g, '추리의 별'], [/プレゼント/g, '선물'], [/キャンペーン/g, '캠페인'],
    [/フォロー/g, '팔로우'], [/リポスト/g, '리포스트'], [/抽選/g, '추첨'], [/当選/g, '당첨'], [/公式サイト/g, '공식 사이트'],
    [/画像/g, '이미지'], [/動画/g, '영상'], [/内容/g, '내용'], [/配信/g, '배포'], [/開始/g, '시작'], [/終了/g, '종료'],
    [/日本時間/g, '일본 시간'], [/時間/g, '시간'], [/予定/g, '예정'], [/確認/g, '확인'], [/今回の/g, '이번'], [/今回/g, '이번'], [/今から/g, '지금부터'],
    [/勇士/g, '용사'], [/装い/g, '차림'], [/秋冬/g, '가을·겨울'], [/色合い/g, '색감'], [/未来/g, '미래'],
    [/舞台/g, '무대'], [/人間/g, '인간'], [/物語/g, '이야기'], [/見事に?/g, '훌륭하게'],
    [/コンプリート/g, '컴플리트'], [/皆様/g, '여러분'], [/ご意見/g, '의견'],
    [/調整/g, '조정'], [/実施/g, '실시'], [/実装/g, '추가'], [/本日/g, '오늘'], [/とっても|とても/g, '아주'],
    [/輝いた/g, '빛난'], [/身を包んだ/g, '차려입은'], [/夢見た/g, '꿈꾸던'], [/彼女/g, '그녀'], [/杖/g, '지팡이'],
    [/ブローチ/g, '브로치'], [/基盤/g, '기반'], [/甘言/g, '감언'], [/罠/g, '함정'], [/すべて/g, '모든 것'],
    [/あそんで|遊んで/g, '놀아'], [/もらえたら/g, '주면'], [/もらった/g, '받았어'],
    [/第五人格/g, '제5인격'], [/グッズ/g, '굿즈'], [/通販/g, '온라인 판매'], [/発売/g, '발매'], [/販売/g, '판매'],
    [/購入/g, '구매'], [/予約/g, '예약'], [/受付/g, '접수'], [/店舗/g, '매장'], [/特典/g, '특전'], [/先着/g, '선착순'],
    [/配布/g, '배포'], [/引換/g, '교환'], [/シリアルコード/g, '시리얼 코드'], [/クリアファイル/g, '클리어 파일'],
    [/アクリルスタンド|アクスタ/g, '아크릴 스탠드'], [/缶バッジ/g, '캔배지'], [/ぬいぐるみ/g, '인형'],
    [/落書き/g, '낙서'], [/セット/g, '세트'], [/ポテト/g, '감자튀김'], [/プロジェクト/g, '프로젝트'],
    [/ご注目/g, '주목'], [/視線/g, '시선'], [/皆さん|皆/g, '모두'], [/関連/g, '관련'], [/幼稚園/g, '유치원'],
    [/おひるね|お昼寝/g, '낮잠'], [/タイム/g, '타임'], [/一等賞/g, '1등상'], [/祝福/g, '축복'], [/誇り/g, '자부심'],
    [/不具合/g, '오류'], [/修正/g, '수정'], [/改善/g, '개선'], [/対応/g, '대응'], [/お詫び申し上げます/g, '사과드립니다'], [/申し訳ございません/g, '죄송합니다'], [/ご迷惑をおかけし(?:ます|ました)?/g, '불편을 드려'], [/お詫び|申し訳/g, '사과'], [/影響/g, '영향'],
    [/一部/g, '일부'], [/全て/g, '모든 것'], [/追加/g, '추가'], [/変更/g, '변경'], [/延長/g, '연장'], [/臨時/g, '임시'], [/緊急/g, '긴급'],
    [/当選者/g, '당첨자'], [/応募/g, '응모'], [/参加/g, '참가'], [/対象/g, '대상'], [/以降/g, '이후'], [/以前/g, '이전'],
    [/最新/g, '최신'], [/ダウンロード/g, '다운로드'], [/ランク戦/g, '랭크전'], [/ランク/g, '랭크'], [/シーズン/g, '시즌'], [/最適化/g, '최적화'],
    [/過去/g, '과거'], [/方法/g, '방법'], [/コメント/g, '댓글'], [/こちら/g, '여기'],
  ]),
  [/新\u0001/g, `${WORD}신규 `],
  // 경계 표시: 히라가나(조사·어미) 앞에서는 붙이고, 나머지는 띄어쓰기로 바꿉니다.
  [/\u0001+(?=[぀-ゟ])/g, ''], [/\u0001+/g, ' '],
  // 한국어로 바뀐 단어 뒤의 동사 어미와 조사
  [/([가-힣])して\s*주세요/g, '$1해 주세요'], [/([가-힣])した方/g, '$1한 분'],
  [/([가-힣])(?:しました|した)/g, '$1했습니다'], [/([가-힣])(?:します|する)/g, '$1합니다'],
  [/([가-힣])(?:されます|される)/g, '$1됩니다'], [/([가-힣])(?:できます|できる)/g, '$1할 수 있습니다'],
  [/([가-힣])いたします/g, '$1합니다'], [/([가-힣])でした/g, '$1였습니다'], [/([가-힣])です/g, '$1입니다'], [/([가-힣])中(?![가-힣])/g, '$1 중'],
  [/([가-힣ァ-ヶー])(?:さん|ちゃん|くん)/g, '$1 씨'], [/([가-힣])らしい/g, '$1다운'], [/([가-힣])など/g, '$1 등'],
  // 문장 끝의 の·なの(엠마 말투)는 생략합니다. 뒤에 단어가 이어지면 조사로 봅니다.
  [/([가-힣])なの(?![぀-ヿ一-鿿가-힣A-Za-z0-9 ])/g, '$1'], [/([가-힣])の(?![぀-ヿ一-鿿가-힣A-Za-z0-9 ])/g, '$1'],
  [/([가-힣])すると/g, '$1하면'], [/([가-힣])より/g, '$1부터 '], [/([가-힣])して(?=\s*[぀-ヿ一-鿿가-힣])/g, '$1하고 '],
  [/([「『])\s+/g, '$1'], [/\s+([」』])/g, '$1'], [/([」』])の/g, '$1의 '],
  [/([가-힣])ので/g, '$1 테니'], [/([가-힣])を受け/g, (_, c) => `${c}${pick(c, '을', '를')} 받아`],
  [/([가-힣])としての/g, (_, c) => `${c}${hasFinalConsonant(c) && !hasRieulFinal(c) ? '으로서의' : '로서의'} `],
  [/([가-힣])からの/g, '$1에게서의 '],
  [/([가-힣])には/g, '$1에는 '], [/([가-힣])では/g, '$1에서는 '], [/([가-힣])から/g, '$1에서 '], [/([가-힣])まで/g, '$1까지 '],
  [/([가-힣])への/g, '$1로의 '], [/([가-힣])に関する/g, '$1에 관한 '],
  [/([가-힣])を/g, (_, c) => `${c}${pick(c, '을', '를')} `],
  [/([가-힣])は/g, (_, c) => `${c}${pick(c, '은', '는')} `],
  [/([가-힣])が/g, (_, c) => `${c}${pick(c, '이', '가')} `],
  [/([가-힣])と(?![가-힣])/g, (_, c) => `${c}${pick(c, '과', '와')} `],
  [/([가-힣])で(?!き)/g, (_, c) => `${c}${hasFinalConsonant(c) && !hasRieulFinal(c) ? '으로' : '로'} `],
  [/([가-힣])の/g, '$1의 '], [/([가-힣])に/g, '$1에 '], [/([가-힣])も/g, '$1도 '], [/([가-힣])や/g, (_, c) => `${c}${pick(c, '이나', '나')} `],
  // 가타카나 이름 뒤 조사 (ン으로 끝나면 받침이 있다고 봅니다)
  [/([ァ-ヶー])が/g, (_, c) => `${c}${c === 'ン' ? '이' : '가'} `],
  [/([ァ-ヶー])を/g, (_, c) => `${c}${c === 'ン' ? '을' : '를'} `],
  [/([ァ-ヶー])は/g, (_, c) => `${c}${c === 'ン' ? '은' : '는'} `],
  [/([ァ-ヶー])の/g, '$1의 '],
  // 한국어 뒤의 일본어 문장부호를 한국어 문장부호로 바꿉니다.
  [/([가-힣])\s*、\s*/g, '$1, '], [/([가-힣])\s*。/g, '$1. '], [/([가-힣])\s*！/g, '$1! '], [/([가-힣])\s*？/g, '$1? '],
  // 띄어쓰기 정리
  [/[ \t]+(?=[\n。！？!?、,.♪…】])/g, ''], [/【[ \t]+/g, '【'], [/^[ \t]+/gm, ''], [/[ \t]{2,}/g, ' '],
];

const TRANSLATION_RULES = { en: ENGLISH_RULES, jp: JAPANESE_RULES };

module.exports = { MONTHS, TRANSLATION_RULES };

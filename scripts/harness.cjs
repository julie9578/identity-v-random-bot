const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const checks = [];

function check(name, fn) {
  try {
    fn();
    checks.push({ name, ok: true });
  } catch (error) {
    checks.push({ name, ok: false, message: error.message });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

check('package scripts and dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert(pkg.scripts?.start === 'node src/index.js', 'start script should launch the bot');
  assert(pkg.scripts?.['register-commands'] === 'node src/register-commands.js', 'command registration script missing');
  assert(pkg.scripts?.invite === 'node src/invite.js', 'invite script missing');
  assert(pkg.scripts?.['cache-character-images'] === 'node scripts/cache-character-images.cjs', 'character image cache script missing');
  assert(pkg.dependencies?.['discord.js'], 'discord.js dependency missing');
  assert(pkg.dependencies?.dotenv, 'dotenv dependency missing');
});

check('character data shape and uniqueness', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'characters.json'), 'utf8'));
  const { characterEmojis } = require(path.join(root, 'src', 'interactions.js'));
  const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });
  for (const group of ['survivor', 'hunter']) {
    assert(Array.isArray(data[group]) && data[group].length > 0, `${group} roster must be a non-empty array`);
    const names = new Set();
    for (const character of data[group]) {
      assert(character && typeof character.name === 'string' && character.name.trim(), `${group} entry has an invalid name`);
      assert(typeof character.image === 'string', `${character.name} image must be a string`);
      const emoji = characterEmojis.get(character.name);
      assert(typeof emoji === 'string' && [...segmenter.segment(emoji)].length === 1 && /\p{Extended_Pictographic}/u.test(emoji), `${character.name} must have one character emoji`);
      assert(!names.has(character.name), `${group} contains duplicate name: ${character.name}`);
      names.add(character.name);
      if (character.image.trim()) {
        const url = new URL(character.image);
        assert(['http:', 'https:'].includes(url.protocol), `${character.name} image URL must use HTTP(S)`);
      }
    }
    console.log(`  ${group}: ${data[group].length} characters`);
  }
});

check('cached character image files', () => {
  const { characterImage } = require(path.join(root, 'src', 'character-images.js'));
  const data = JSON.parse(fs.readFileSync(path.join(root, 'characters.json'), 'utf8'));
  for (const character of [...data.survivor, ...data.hunter]) {
    if (character.image && new URL(character.image).hostname === 'id5.res.netease.com') {
      assert(Buffer.isBuffer(characterImage(character.image)?.attachment), `${character.name} cached image missing`);
    }
  }
});

check('Discord slash command definition', () => {
  const { randomCharacterCommand: command, randomCharacterSubcommandName, randomPersonaSubcommandName } = require(path.join(root, 'src', 'commands.js'));
  assert(command.name === '랜덤', 'unexpected top-level slash command name');
  assert(command.options?.length === 4, 'expected character, persona, team and map subcommands');
  assert(randomCharacterSubcommandName === '캐릭터', 'character handler name mismatch');
  assert(randomPersonaSubcommandName === '인격', 'persona handler name mismatch');
  for (const name of [randomCharacterSubcommandName, randomPersonaSubcommandName]) {
    const subcommand = command.options.find((option) => option.name === name);
    assert(subcommand?.type === 1, `${name} subcommand missing`);
    assert(subcommand.options?.length === 1, `${name} should have one faction option`);
    const faction = subcommand.options[0];
    assert(faction.type === 3 && faction.name === '진영' && faction.required, `${name} required faction option missing`);
    assert(JSON.stringify(faction.choices.map((choice) => choice.value)) === JSON.stringify(['survivor', 'hunter']), `${name} faction choices mismatch`);
  }
  const { updateCommand, updateCommandName, channelCommand, channelCommandName } = require(path.join(root, 'src', 'commands.js'));
  assert(updateCommand.name === updateCommandName && updateCommand.description, 'update command missing');
  assert(channelCommand.name === channelCommandName, 'channel creation command missing');
  const { statusCommand, statusCommandName } = require(path.join(root, 'src', 'commands.js'));
  assert(statusCommand.name === statusCommandName && statusCommand.default_member_permissions, 'status command must exist and require server management permission');
  // Discord는 명령·하위 명령·옵션 설명을 100자까지만 허용하므로, 넘으면 등록이 실패합니다.
  const allCommands = require(path.join(root, 'src', 'commands.js'));
  const walkDescriptions = (node, where) => {
    assert(typeof node.description === 'string' && node.description.length >= 1 && node.description.length <= 100, `${where} description must be 1-100 characters (got ${node.description?.length})`);
    for (const option of node.options || []) walkDescriptions(option, `${where} ${option.name}`);
  };
  for (const key of ['randomCharacterCommand', 'updateCommand', 'channelCommand', 'statusCommand', 'notifyCommand']) walkDescriptions(allCommands[key], `/${allCommands[key].name}`);
  const { notifyCommand, notifyCommandName } = require(path.join(root, 'src', 'commands.js'));
  assert(notifyCommand.name === notifyCommandName && !notifyCommand.default_member_permissions, 'notify command must exist and be usable by everyone (on/off permission is checked in code)');
  assert(JSON.stringify(notifyCommand.options.map((option) => option.name)) === JSON.stringify(['켜기', '끄기', '상태']) && notifyCommand.options.every((option) => option.type === 1), 'notify command must have on, off and status subcommands');
  assert(JSON.stringify(notifyCommand.contexts) === JSON.stringify([0]), 'notify command must be guild-only');
});

check('persona data and random combinations', () => {
  const { personaGroups, personaPairs, pickPersonaPair } = require(path.join(root, 'src', 'personas.js'));
  const expected = {
    survivor: [['3시', '마지막 희망'], ['6시', '위기 모면'], ['9시', '무릎 반사'], ['12시', '플라이휠 효과']],
    hunter: [['3시', '히든카드'], ['6시', '만류'], ['9시', '요란법석'], ['12시', '밀폐 공간']],
  };
  for (const group of ['survivor', 'hunter']) {
    assert(JSON.stringify(personaGroups[group].map(({ clock, name }) => [clock, name])) === JSON.stringify(expected[group]), `${group} persona list mismatch`);
    const pairs = personaPairs(group);
    assert(pairs.length === 6, `${group} must have exactly six combinations`);
    const keys = pairs.map((pair) => pair.map((persona) => persona.clock).join('+'));
    assert(new Set(keys).size === 6, `${group} combinations must be unique`);
    for (let index = 0; index < pairs.length; index += 1) {
      const selected = pickPersonaPair(group, () => (index + 0.5) / pairs.length);
      assert(selected === pairs[index] || JSON.stringify(selected) === JSON.stringify(pairs[index]), `${group} random selection mismatch`);
      assert(selected.length === 2 && selected[0] !== selected[1], `${group} pair must contain two different personas`);
    }
  }
  assert(pickPersonaPair('unknown') === null, 'unknown faction should not return a persona pair');
});

check('persona combination images', () => {
  const { personaPairs } = require(path.join(root, 'src', 'personas.js'));
  const { iconNames, personaImage } = require(path.join(root, 'src', 'persona-images.js'));
  const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
  for (const group of ['survivor', 'hunter']) {
    const images = new Set();
    for (const pair of personaPairs(group)) {
      const image = personaImage(group, pair);
      assert(image && (Buffer.isBuffer(image.attachment) || fs.existsSync(image.attachment)), `${group} persona image missing`);
      assert(Buffer.isBuffer(image.attachment), `${group} persona icons must render without fallback`);
      const png = Buffer.isBuffer(image.attachment) ? image.attachment : fs.readFileSync(image.attachment);
      assert(png.subarray(0, 8).equals(pngSignature), `${image.name} is not a PNG`);
      assert(png.readUInt32BE(16) === 360 && png.readUInt32BE(20) === 360, `${image.name} has unexpected dimensions`);
      assert(personaImage(group, [...pair].reverse())?.name === image.name, `${image.name} depends on pair order`);
      images.add(image.name);
    }
    assert(images.size === 6, `${group} must have six distinct pair images`);
  }
  assert(personaImage('unknown', [{ clock: '3시' }, { clock: '6시' }]) === null, 'unknown faction must not select an image');
  assert(personaImage('survivor', [{ clock: '3시' }, { clock: '3시' }]) === null, 'duplicate clocks must not select an image');
  assert(personaImage('survivor', [{ clock: '../3시' }, { clock: '6시' }]) === null, 'invalid clocks must not select an image');
  for (const group of ['survivor', 'hunter']) {
    for (const clock of ['3시', '6시', '9시', '12시']) {
      assert(iconNames[group][clock].endsWith('.png'), `${group} ${clock} icon mapping must be PNG`);
    }
  }
});

check('persona icon rendering and fallback', () => {
  const os = require('node:os');
  const zlib = require('node:zlib');
  const { personaPairs } = require(path.join(root, 'src', 'personas.js'));
  const { iconNames, personaImage } = require(path.join(root, 'src', 'persona-images.js'));
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'persona-icons-'));
  try {
    const iconDir = path.join(temporary, 'icons');
    fs.mkdirSync(iconDir);
    // 기존 RGBA PNG를 테스트용 아이콘으로 사용합니다.
    const sample = fs.readFileSync(path.join(root, 'assets', 'personas', 'survivor-3-6.png'));
    for (const group of ['survivor', 'hunter']) {
      for (const name of Object.values(iconNames[group])) fs.writeFileSync(path.join(iconDir, name), sample);
      for (const pair of personaPairs(group)) {
        const image = personaImage(group, pair, temporary);
        const reversed = personaImage(group, [...pair].reverse(), temporary);
        assert(Buffer.isBuffer(image?.attachment), `${group} icons did not render`);
        assert(image.attachment.equals(reversed.attachment), `${group} image depends on selection order`);
        assert(image.attachment.readUInt32BE(16) === 360 && image.attachment.readUInt32BE(20) === 360, 'rendered image dimensions mismatch');
        let offset = 8;
        const data = [];
        while (offset + 12 <= image.attachment.length) {
          const length = image.attachment.readUInt32BE(offset);
          const type = image.attachment.toString('ascii', offset + 4, offset + 8);
          if (type === 'IDAT') data.push(image.attachment.subarray(offset + 8, offset + 8 + length));
          offset += length + 12;
          if (type === 'IEND') break;
        }
        assert(zlib.inflateSync(Buffer.concat(data)).length === (360 * 4 + 1) * 360, 'rendered PNG data invalid');
      }
    }
    const pair = personaPairs('survivor')[0];
    const fallback = path.join(temporary, 'survivor-3-6.png');
    fs.writeFileSync(fallback, sample);
    fs.writeFileSync(path.join(iconDir, iconNames.survivor['3시']), 'invalid PNG');
    assert(personaImage('survivor', pair, temporary)?.attachment === fallback, 'invalid icon must use fallback');
    fs.rmSync(path.join(iconDir, iconNames.survivor['6시']));
    assert(personaImage('survivor', pair, temporary)?.attachment === fallback, 'missing icon must use fallback');
    fs.rmSync(fallback);
    assert(personaImage('survivor', pair, temporary) === null, 'missing fallback must return null');
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
});

check('JavaScript syntax', () => {
  for (const file of ['src/index.js', 'src/interactions.js', 'src/channel-cleanup.js', 'src/news-board.js', 'src/updates.js', 'src/translations.js', 'src/verb-forms.js', 'src/character-images.js', 'src/register-commands.js', 'src/invite.js', 'src/commands.js', 'src/personas.js', 'src/persona-images.js', 'src/heartbeat.js', 'src/announce-state.js', 'src/status.js', 'src/maps.js', 'scripts/translation-scan.cjs', 'scripts/heartbeat-tests.cjs', 'scripts/announce-tests.cjs', 'scripts/status-tests.cjs', 'scripts/random-extra-tests.cjs']) {
    const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
    assert(result.status === 0, `${file}: ${result.stderr || result.stdout}`);
  }
});

check('interaction handling and error recovery', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'interaction-tests.cjs')], { encoding: 'utf8' });
  assert(result.status === 0, result.stderr || result.stdout || 'interaction tests failed');
});

check('dedicated channel cleanup', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'channel-cleanup-tests.cjs')], { encoding: 'utf8' });
  assert(result.status === 0, result.stderr || result.stdout || 'channel cleanup tests failed');
});

check('random team and map', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'random-extra-tests.cjs')], { encoding: 'utf8' });
  assert(result.status === 0, result.stderr || result.stdout || 'random team and map tests failed');
});

check('status command', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'status-tests.cjs')], { encoding: 'utf8' });
  assert(result.status === 0, result.stderr || result.stdout || 'status command tests failed');
});

check('new post announcements', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'announce-tests.cjs')], { encoding: 'utf8' });
  assert(result.status === 0, result.stderr || result.stdout || 'announcement tests failed');
});

check('health check heartbeat and token expiry', () => {
  const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'heartbeat-tests.cjs')], { encoding: 'utf8' });
  assert(result.status === 0, result.stderr || result.stdout || 'heartbeat tests failed');
});

check('update parsing', () => {
  const { formatNotice, latestPatchFromWikitext, parseXProfileHtml, summarizePost } = require(path.join(root, 'src', 'updates.js'));
  const update = latestPatchFromWikitext('==November==\n|-\n|\n!<center>November 5th, 2026 Hotfix</center>\n|-\n|\n;New Map\n*Added [Phosphorescence Disease].\n*Fixed a bug.', new Date('2026-11-21T00:00:00Z'));
  assert(update?.date === 'November 5th, 2026 Hotfix', 'latest update date parsing failed');
  assert(update.bullets.length === 2 && update.bullets[0].includes('Phosphorescence'), 'latest update bullets parsing failed');
  const x = JSON.stringify({ tweet_results: { id: 'fixture', rest_id: '123', result: { details: { created_at_ms: 1795053602000, full_text: '테스트 게시물\n#제5인격' }, media_entities2: [{ media_url_https: 'https://pbs.twimg.com/media/test.jpg', type: 'photo' }] } } }).replace(/"/g, '\\"').replace(/\\\\n/g, '\\\\n');
  const posts = parseXProfileHtml(x, new Date('2026-11-21T00:00:00Z'));
  assert(posts.length === 1 && posts[0].text.includes('테스트 게시물') && posts[0].media.length === 1, 'X post parsing failed');
  assert(summarizePost('점검 첫 번째 안내입니다. 두 번째 일정입니다. 세 번째 세부사항입니다.') === '점검 첫 번째 안내입니다.\n두 번째 일정입니다.', 'maintenance posts should have at most two lines');
  assert(summarizePost('업데이트 첫 번째 안내입니다. 두 번째 일정입니다. 세 번째 내용입니다.') === '업데이트 첫 번째 안내입니다.\n두 번째 일정입니다.', 'update posts should have at most two lines');
  assert(summarizePost('이벤트 첫 번째 안내입니다. 두 번째 일정입니다. 세 번째 보상입니다. 네 번째 안내입니다.') === '이벤트 첫 번째 안내입니다.\n두 번째 일정입니다.\n세 번째 보상입니다.', 'event posts should have at most three lines');
  const japaneseMaintenance = formatNotice('メンテナンスのお知らせ。 開始時間です。 詳細です。', 'jp');
  assert(japaneseMaintenance.partial && japaneseMaintenance.summary.split('\n').length === 2 && japaneseMaintenance.summary.includes('점검'), 'Japanese maintenance must use two lines and partial translation');
  const japaneseEvent = formatNotice('イベント開催。 衣装登場。 報酬入手。 詳細です。', 'jp');
  assert(japaneseEvent.summary.split('\n').length === 3 && japaneseEvent.summary.includes('이벤트'), 'Japanese event must use three lines');
  const englishMaintenance = formatNotice('Server maintenance starts. The event is delayed. More details. Last line.', 'en');
  assert(englishMaintenance.summary.split('\n').length === 2 && englishMaintenance.summary.includes('점검'), 'English maintenance must use two lines');
  const englishEvent = formatNotice('Event starts. Free costume. Reward available. More details.', 'en');
  assert(englishEvent.summary.split('\n').length === 3 && englishEvent.summary.includes('이벤트'), 'English event must use three lines');
  const japaneseWrapped = formatNotice('演繹の星に見事輝いた\nエルナンドさんのSSR衣装を公開！\n\n勇士としての装いに\nムレータがかっこいい…！\n\n12月3日が待ちきれないの！', 'jp');
  assert(japaneseWrapped.summary === '연역의 별에 훌륭하게 빛난 에르난도 씨의 SSR 스킨을 공개!\n용사로서의 차림에 물레타가 멋있어…!\n12월 3일이 기다려져!', 'Japanese wrapped lines must join, translate words and particles, and split into sentences');
  const japaneseParagraphs = formatNotice('11月27日は狂眼\nバルクの記念日\n\n舞台、人間、物語\nすべては基盤の上で踊らされている。', 'jp');
  assert(japaneseParagraphs.summary === '11월 27일은 광기의 눈 발크의 기념일\n무대, 인간, 이야기 모든 것은 기반의 위에서 농락당하고 있어.', 'Japanese blank lines must separate sentences');
  assert(formatNotice('イベント開催。衣装登場。報酬入手。詳細です。', 'jp').summary === '이벤트 개최.\n스킨 등장.\n보상 획득.', 'Japanese sentences without spaces must split after translated punctuation');
  assert(formatNotice('庭師のアイドルシリーズ衣装を入手できる！', 'jp').summary === '정원사의 아이돌 시리즈 스킨을 획득할 수 있습니다!', 'Japanese character names, verb endings and particles must be translated');
  assert(formatNotice('エマがログインした。', 'jp').summary === '엠마가 로그인했습니다.', 'particles after katakana names must be translated');
  const { X_PROFILES, profileTranslation } = require(path.join(root, 'src', 'updates.js'));
  assert(X_PROFILES.emma?.handle === 'EmmaIdentityVJP' && X_PROFILES.emma.profileUrl === 'https://x.com/EmmaIdentityVJP' && profileTranslation('emma') === 'jp', 'Emma account must use the Japanese translation rules');
  assert(Object.keys(X_PROFILES).join(',') === 'kr,jp,en,emma', 'update buttons must keep their order');
  assert(formatNotice('コラボポテトセットを購入すると\nゲーム内「落書き」の\nシリアルコードが貰えるの♪', 'jp').summary === '컬래버레이션 감자튀김 세트를 구매하면 게임 내 「낙서」의 시리얼 코드를 받을 수 있어♪', 'Emma goods posts must translate goods terms');
  assert(formatNotice('本日より通販が開始なの✨\n\n抽選で３名様に関連グッズを🎁', 'jp').summary === '오늘부터 온라인 판매가 시작✨\n추첨으로 3명에 관련 굿즈를 🎁', 'full-width numbers and Emma sentence endings must be handled');
  const englishGreeting = formatNotice('Dear Visitors,\nMatador\'s Costume is here!~ Don\'t miss its arrival on December 3! Log in for events.', 'en');
  assert(englishGreeting.summary === '투우사의 스킨 등장!~\n12월 3일 출시를 놓치지 마세요!\n로그인 for 이벤트.', 'English greeting must be removed and names, phrases and months translated');
  assert(formatNotice('ONCE Series Costume for The Mind\'s Eye will be available on December 3, don\'t forget to log in and get it!', 'en').summary === '맹인의 회귀 시리즈 스킨 12월 3일부터 이용 가능합니다, 잊지 말고 로그인해서 받아 가세요!', 'English costume announcements must be rearranged');
  assert(formatNotice('The forward pass. A patient visitor.', 'en').summary === 'The forward pass.\nA patient visitor.', 'lowercase common words must not be treated as character names');
  assert(formatNotice('Starts Sept. 5th and Jan 12.', 'en').summary === '시작 9월 5일 and 1월 12일.', 'English month abbreviations must be translated');
  assert(formatNotice('Maintenance starts at 10:30 AM and ends at 3 PM. We apologize for the inconvenience.', 'en').summary === '점검 시작 at 오전 10:30 and 종료 at 오후 3시.\n불편을 드려 죄송합니다.', 'English times and apology phrases must be translated');
  assert(formatNotice('Follow us and repost to be one of 5 winners! Pre-registration is ongoing.', 'en').summary === '팔로우해 주세요와 리포스트 to be one of 5 당첨자!\n사전 등록 is 진행 중.', 'English giveaway and registration terms must be translated');
  assert(formatNotice('Samsung 9 PMS is not a time.', 'en').summary === 'Samsung 9 PMS is not a time.', 'PM inside another word must not be treated as a time');
  assert(formatNotice('不具合の修正を実施しました。ご迷惑をおかけし申し訳ございません。', 'jp').summary === '오류의 수정을 실시했습니다.\n불편을 드려 죄송합니다.', 'Japanese bug-fix and apology phrases must be translated');
  assert(formatNotice('新シーズンのランク戦に参加した方が応募対象です。最新版をダウンロードしてください。', 'jp').summary.split('\n')[0] === '신규 시즌의 랭크전에 참가한 분이 응모 대상입니다.', 'Japanese season, rank and participation terms must be translated');
  // 공식 계정 실제 게시글 형식을 바탕으로 한 사례
  assert(formatNotice('遡及シリーズ新衣装の\n衣装プレビューを公開！\n\n衣装もまさに…文学・読書の秋！', 'jp').summary === '회귀 시리즈 신규 스킨 프리뷰를 공개!\n스킨도 바로…\n문학·독서의 가을!', 'Japanese preview post must not repeat the costume word and must join middle dots');
  assert(formatNotice('子どもの成長はとてもはやいけど\nいつまで経っても\n頑張り屋さんで大事な娘', 'jp').summary === '아이의 성장은 아주 빠르지만 언제까지나 노력가이고 소중한 딸', 'Japanese adjective+けど must not leave a stray particle');
  assert(formatNotice('「ストーリーリングセット」が登場\n実店舗でも展示・販売中！', 'jp').summary === '「스토리 링 세트」가 등장 오프라인 매장에서도 전시·판매 중!', 'Japanese goods post must translate quotes particles, でも and 中');
  assert(formatNotice('本ポストを引用RPして\n寝かしつけ方法をコメントした方から\n抽選で３名様に関連グッズを', 'jp').summary === '이 게시물을 인용 리포스트하고 재우는 방법을 댓글을 단 분 중에서 추첨으로 3명에 관련 굿즈를', 'Japanese giveaway wording must read naturally');
  const englishChapter = formatNotice('Dear Visitors,\nHeaven or hell...Shall we begin the next chapter?\nOn Dec 10, S45 Essence 2 is waiting for you to discover! New Survivor Chief Editor’s S costume, Opera Singer and Fire Investigator’s A costume are coming soon.', 'en');
  assert(englishChapter.summary === '천국이냐 지옥이냐...다음 장을 시작해 볼까요?\n12월 10일에 S45 정수 2 여러분을 기다리고 있어요!\n신규 생존자 편집자의 S 스킨, 오페라 가수와 화재조사관의 A 스킨 곧 출시됩니다.', 'English chapter post must handle on-dates, curly possessives and coming soon');
  assert(formatNotice("Here's a preview of The Mind's Eye's new ONCE Series Costume!\nDon't forget to log in to the game and get on December 3!", 'en').summary === '미리 보기: 맹인의 신규 회귀 시리즈 스킨!\n잊지 말고 게임에 로그인해서 받아 가세요 12월 3일에!', 'English preview post must translate preview and login reminder');
  assert(formatNotice("We've prepared two special Thanksgiving community events!", 'en').summary === '준비했어요: 두 특별 추수감사절 커뮤니티 이벤트!', 'English numbers before translated nouns must be translated');
  const { canAutoCloseTranslationIssue, findGaps, issueBody } = require(path.join(root, 'scripts', 'translation-scan.cjs'));
  assert(findGaps('庭師がログインした。', 'jp').residual.length === 0, 'fully translated Japanese must report no gaps');
  assert(findGaps('今日は #第五人格座談会 のQ＆A！', 'jp').residual.length === 0, 'protected Japanese hashtags must not prevent a translation issue from being auto-closed');
  assert(findGaps('新しい謎のキャラ「ゼノン」が登場！', 'jp').residual.includes('ゼノン'), 'untranslated katakana names must be reported');
  assert(findGaps('Dear Visitors, Matador is here!', 'en').residual.length === 0, 'translated English names must not be reported');
  assert(findGaps('Meet Zephyrus at Rosewood!', 'en').residual.join(',') === 'Zephyrus,Rosewood', 'untranslated English terms must be reported');
  const solvedSource = '庭師がログインした。';
  const solvedGaps = findGaps(solvedSource, 'jp');
  const solvedIssue = { labels: [{ name: 'translation-gap' }], body: issueBody('jp', { source: 'https://x.com/IdentityVJP/status/1', text: solvedSource }, solvedGaps) };
  assert(canAutoCloseTranslationIssue(solvedIssue), 'translation issues with no remaining gaps must be eligible for automatic closure');
  const unresolvedSource = '新しい謎のキャラ「ゼノン」が登場！';
  const unresolvedIssue = { labels: [{ name: 'translation-gap' }], body: issueBody('jp', { source: 'https://x.com/IdentityVJP/status/2', text: unresolvedSource }, findGaps(unresolvedSource, 'jp')) };
  assert(!canAutoCloseTranslationIssue(unresolvedIssue), 'translation issues with residual terms must remain open');
  assert(!canAutoCloseTranslationIssue({ ...solvedIssue, labels: [{ name: 'translation-gap' }, { name: 'needs-info' }] }), 'needs-info translation issues must remain open for human review');
  assert(!canAutoCloseTranslationIssue({ ...solvedIssue, body: 'manually written issue without the source template' }), 'issues without a supported account and original text must remain open');
  assert(formatNotice('今からロメロさんと\nかけっこしてくるの！', 'jp').summary === '지금부터 로메로 씨와 달리기하고 올게!', 'Japanese かけっこしてくる must read as running and coming back');
  assert(formatNotice('繊細なモチーフや輝きを\nぜひ間近でご覧くださいなの✨', 'jp').summary === '섬세한 모티프나 반짝임을 꼭 가까이서 살펴봐 주세요✨', 'Japanese ご覧ください must not be split by the generic ください rule');
  assert(formatNotice('ウェンディーズ・ファーストキッチンコラボ', 'jp').summary === '웬디스 퍼스트키친 컬래버레이션', 'Wendy\'s First Kitchen must use the Korean brand transliteration');
  assert(formatNotice('▼お迎え', 'jp').summary === '▼ 맞이하기', 'Japanese お迎え link label must be translated');
  assert(findGaps('Here\'s a preview of The Mind\'s Eye\'s new ONCE Series Costume! PerVade.Emma is here!', 'en').residual.length === 0, 'brand names that stay in Latin letters must not be reported');
  assert(formatNotice('Deduction Star Series A Costume', 'en').summary.includes('연역의 별 시리즈 A 스킨'), 'Deduction Star must use the Korean name 연역의 별');
  const verifiedNames = formatNotice('演繹の星のヘレナ、遡及シリーズのバルク、エルナンド・ロメロのムレータ', 'jp').summary;
  assert(verifiedNames.startsWith('연역의 별의 헬레나, 회귀 시리즈의 발크') && verifiedNames.includes('에르난도') && verifiedNames.includes('로메로') && verifiedNames.includes('물레타'), 'verified Korean names for Helena, Bulk, Hernando Romero, muleta and the Once series must be used');
  assert(formatNotice('Think you can conquer Darkwoods at record speed?', 'en').summary === 'Think you can conquer 돌아올 수 없는 숲 at record speed?', 'Darkwoods must use the Korean map name 돌아올 수 없는 숲');
  assert(findGaps('The Speed Championship: race through Darkwoods! My Memories: share moments.', 'en').residual.length === 0, 'English-only community event names and translated map names must not be reported');
  const os = require('node:os');
  const { cleanPostText, translateNotice } = require(path.join(root, 'src', 'updates.js'));
  const { appendArchive, readArchive } = require(path.join(root, 'scripts', 'translation-scan.cjs'));
  const archiveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-test-'));
  const archiveFile = path.join(archiveDir, 'posts.jsonl');
  assert(appendArchive(archiveFile, [{ account: 'jp', id: '1', text: 'a' }, { account: 'en', id: '2', text: 'b' }, { account: 'en', id: '2', text: 'b' }]).added === 2, 'archive must skip duplicate post ids');
  assert(appendArchive(archiveFile, [{ account: 'jp', id: '1', text: 'a' }, { account: 'jp', id: '3', text: 'c' }]).total === 3 && readArchive(archiveFile).length === 3, 'archive must accumulate only new posts across runs');
  fs.rmSync(archiveDir, { recursive: true, force: true });
  // 누적한 실제 게시글은 번역이 예외 없이 끝나고 내부 경계 표시()가 남지 않아야 합니다.
  const corpusFile = path.join(root, 'data', 'post-archive.jsonl');
  for (const post of fs.existsSync(corpusFile) ? readArchive(corpusFile) : []) {
    const translated = translateNotice(cleanPostText(post.text), post.account === 'en' ? 'en' : 'jp').text;
    assert(!translated.includes('\u0001') && !translated.includes('\u0002'), `archived post ${post.id} leaked an internal marker`);
  }
  // 이슈 #11~#25: 실제 공식 게시글에서 확인한 형식을 기준으로 한 사례
  assert(formatNotice('【メンテナンス告知】\n\n11月26日9時よりメンテナンスを行う予定です。\n\n↓更新内容の詳細\n\nメンテナンス中でも\n第五人格はプレイできるので', 'jp').summary.startsWith('【점검 공지】\n11월 26일 9시부터 점검을 진행 예정입니다.'), 'Japanese maintenance notice must translate 告知, 時 and 行う');
  assert(formatNotice('11月19日9時より約4時間の\nメンテナンスを行う予定です。\nメンテナンス期間中は\nゲームにログインできませんので、\nあらかじめご了承ください。', 'jp').summary === '11월 19일 9시부터 약 4시간 점검을 진행 예정입니다.\n점검 기간 중에는 게임에 로그인할 수 없으니, 미리 양해 부탁드립니다.', 'Japanese maintenance period must translate times, 中は, できませんので and ご了承ください');
  assert(formatNotice('メンテナンスが完了したの！\n\n↓更新内容の詳細\n\nまた更新後に不具合等を発見された場合は', 'jp').summary.includes('점검이 완료했어') || formatNotice('メンテナンスが完了したの！\n\n↓更新内容の詳細', 'jp').summary.includes('업데이트 내용'), 'Japanese 更新内容 must not be split into 更 + 신규');
  assert(formatNotice('2026年12月3日（水）10:00～14:00（日本時間）にサーバーメンテナンスを実施いたします。', 'jp').summary === '2026년 12월 3일(수) 10:00~14:00(일본 시간)에 서버 점검을 실시합니다.', 'Japanese year, weekday, time range and parentheses must be translated');
  assert(formatNotice('11月24日（火）から放送開始！', 'jp').summary === '11월 24일(화)부터 방송 시작!', 'Japanese weekday and date から must read as 부터');
  assert(formatNotice('お楽しみに、なの！\n今からロメロさんと', 'jp').summary.startsWith('기대해 주세요!'), 'Japanese comma + なの must be dropped');
  assert(formatNotice('一部の不具合に対応するため、全てのプレイヤーに補償をお送りします。受け取り期限は12月10日までです。', 'jp').summary === '일부 오류에 대응하기 위해, 모든 플레이어에게 보상을 보내 드립니다.\n수령 기한은 12월 10일까지입니다.', 'Japanese compensation notice must translate');
  assert(formatNotice('次の更新をお待ちしてますの！\n12月17日からご来店をお待ちしてますの！', 'jp').summary.includes('12월 17일부터 방문을'), 'dates followed by から must use 부터');
  assert(formatNotice('内容を試して欲しいの！送って欲しいの！', 'jp').summary.includes('시도해 줬으면 해'), 'Japanese 〜て欲しい must be translated');
  assert(formatNotice('ゲームを遊んでダイスをためよう！\n皆で楽しもう！', 'jp').summary.includes('즐기자'), 'Japanese volitional forms must be translated');
  assert(formatNotice('今日はイベントー！', 'jp').summary.includes('이벤트~'), 'Japanese long vowel mark after Korean must become a tilde');
  assert(formatNotice('#サンクスギビングデー の\n風船パレードにエマ達も参加中！', 'jp').summary.startsWith('#サンクスギビングデー의'), 'inline hashtags must be protected from translation');
  assert(formatNotice('詳細は https://identityvgame.com/jp/news/update/20261118/x.html をご確認ください。', 'jp').summary.includes('https://identityvgame.com/jp/news/update/20261118/x.html'), 'URLs must not be altered by translation rules');
  assert(formatNotice('See https://identityvgame.com/news/update/20261118 for the update.', 'en').summary.includes('https://identityvgame.com/news/update/20261118'), 'English update word inside URLs must not be translated');
  assert(formatNotice('ジョゼフさんとトレイシーちゃん、エミールさん、ノートンさん、神童さん', 'jp').summary === '조제프 씨와 트레이시 씨, 에밀 씨, 노튼 씨, 신동 씨', 'verified Korean survivor names must be used');
  assert(formatNotice('The server maintenance will start on December 3, 2026 at 10:00 (UTC+8) and last for about 4 hours.', 'en').summary.includes('2026년 12월 3일에'), 'English dates with a year must be translated');
  assert(formatNotice('During the maintenance, you will not be able to log in. Thank you for your understanding and support!', 'en').summary === '점검 중에는 you will not be able to 로그인.\n이해와 협조에 감사드립니다!', 'English maintenance phrases must be translated');
  assert(formatNotice('Opera Singer and Fire Investigator are coming soon!', 'en').summary.startsWith('오페라 가수와 화재조사관'), 'and between translated words must become 와/과');
  assert(formatNotice('Her outfit captures the spirit of autumn, a season for literature!', 'en').summary === 'Her outfit captures the spirit of autumn, a season for literature!', 'generic English words inside untranslated sentences must stay as written');
  assert(formatNotice('The Speed Championship starts Thursday at the Shop!', 'en').summary.includes('목요일') && formatNotice('Open the Shop!', 'en').summary.includes('상점'), 'English weekdays and Shop must be translated');
  // 번역 완료율 강화: 일반 어휘·문법 규칙(어느 글에나 나오는 표현)
  assert(formatNotice('幻想的な夜のショーをテーマにしたご予約はこちら', 'jp').summary === '환상적인 夜の 쇼를 테마로 한 예약은 여기', 'Japanese 的な, loanwords and honorific prefix ご must be translated');
  // 번역 규칙 강화(이슈 #37–#63): 동사 활용·조사·관용 표현·이름 — 실제 공식 게시글 원문 기준
  // 이슈 #64–#66: 신작 의상·생존자 소개와 e스포츠 요약 공지의 실제 게시글 전체를 회귀 점검
  const translationNoticeCases = [
    ['jp', 'エルナンドさんが馬に乗って登場！\n演繹の星シリーズでは\n彼は英雄になって皆を助けに行くの！\n\n炎を纏った衣装も\n冬の寒さを溶かすぐらい\nとってもかっこいいの…！\n\nエルナンドさんの新SSR衣装は\n12月3日に登場！\nショップへの実装をお楽しみに✨', '에르난도 씨가 말을 타고 등장!\n연역의 별 시리즈에서는\n그는 영웅이 되어 모두를 구하러 가!\n\n불꽃을 두른 스킨도\n겨울 추위도 녹일 만큼\n아주 멋있어…!\n\n에르난도 씨의 신규 SSR 스킨은\n12월 3일에 등장!\n상점으로의 추가를 기대해 주세요 ✨'],
    ['jp', 'チェイスを彼の理想に修訂！？\n移動速度を低下させたり\nノックバックさせたり\nマップの上は彼の原稿なの！\n\n新サバイバー出版編集者は\n12月10日に荘園に来訪するの！\n\n※最終的なスキル効果は\nゲーム内の実装効果に準じます\n\nロイさんと一緒に\n荘園で原稿を修正しよう！', '추격을 그의 이상대로 수정!？\n이동 속도를 낮추거나\n밀쳐내거나\n맵 위는 그의 원고야!\n\n신규 생존자 편집자는\n12월 10일에 장원에 찾아와!\n\n※최종 스킬 효과는\n게임 내 실제 효과를 따릅니다\n\nRoy Kafe 씨와 함께\n장원에서 원고를 수정하자!'],
    ['en', "Dear Visitors,\nMatador is here on horseback! This time, he becomes a hero, riding out to save everyone.\nMatador's Deduction Series A Costume arrives in the Shop on December 3! Stay tuned! ✨", '투우사가 말을 타고 등장했어요! 이번에는 영웅이 되어 모두를 구하러 나서요.\n투우사의 연역의 별 시리즈 A 스킨이 12월 3일 상점에 출시됩니다! 기대해 주세요! ✨'],
  ];
  for (const [language, source, expected] of translationNoticeCases) {
    const actual = translateNotice(source, language).text;
    assert(actual === expected, `Official notice translation regression (${language}): ${actual}`);
  }
  assert(formatNotice('Let’s take a look at the Top 5 standings and celebrate their achievements!', 'en').summary.includes('상위 5개 팀 순위를 확인하고 이들의 성과를 축하해요'), 'English esports standings phrase must translate as a unit');
  assert(formatNotice('how teams performed throughout the tournament', 'en').summary.includes('대회 내내 팀들이 어떤 경기를 펼쳤는지'), 'English tournament recap phrase must translate as a unit');
  const issueCases = [
    ['皆もエマのことを知って', '모두도 엠마 에 대해 알고'],
    ['もっと好きになってほしいの！', '더 좋아해 줬으면 해!'],
    ['再び雪の結晶となって——', '다시 눈의 결정이 되어——'],
    ['子どもの心を温めてくれるよ。', '아이의 마음을 따뜻하게 해 줄 거야.'],
    ['神戸国際展示場で皆のことを待ってるの！', '고베 국제 전시장에서 모두를 기다리고 있어!'],
    ['常識では考えられない事件も', '상식에서는 생각할 수 없는 사건도'],
    ['すべては創られたものに過ぎない。', '모든 것은 만들어진 것에 불과하다.'],
    ['初めての第五人格は楽しかったかな？', '첫 제5인격은 즐거웠을까?'],
    ['次は9/26＆27のミニステージでお会いしましょう！', '다음은 9/26·27의 미니 스테이지로 만나요!'],
    ['11月に誕生日＆記念日を迎えるのは', '11월에 생일과 기념일을 맞이하는 것은'],
    ['ありがとうございます！', '감사합니다!'],
    ['毎日たくさんのご来場ありがとうございます！', '매일 많은 방문해 주셔서 감사합니다!'],
    ['マルチ戦や協力狩りなど', '멀티전이나 협력 사냥 등'],
    ['リリー・バリエルの誕生日', '릴리 바릴의 생일'],
    ['イライ・クラークの誕生日', '일라이 클락의 생일'],
    ['ボンボンの新衣装、', '봉봉의 신규 스킨,'],
    ['【SSR衣装】ガードNo.26-ゆきのこ', '【SSR 스킨】 수위 26호 - 눈 아이'],
    ['ウィル三兄弟の記念日', '윌 삼형제의 기념일'],
    ['ガラテアの記念日', '갈라테이아의 기념일'],
    ['濃紺のコートを着こなした', '짙은 남색의 코트를 소화했어'],
    ['無垢ゆえの咎の象徴だ。', '순수 때문에 생긴 죄의 상징이다.'],
    ['①「感謝祭・私の思い出」', '①「감사제·나의 추억」'],
    ['遊んでくれたら嬉しいの！', '놀아 주면 기뻐!'],
    ['ハンタープレイ時のコツを', '감시자 플레이 때의 요령을'],
  ];
  for (const [source, expected] of issueCases) {
    const actual = translateNotice(source, 'jp').text;
    assert(actual === expected, `Japanese rule regression for ${source}: ${actual}`);
  }
  const remainingIssueCases = [
    ['バリアフリーの道へ繋がりますように。', '배리어프리의 길로 이어지기를.'],
    ['必ず主役になれる日だ。', '반드시 주인공이 될 수 있는 날이다.'],
    ['出演者に聞きたいことや #第五人格 に関する質問を大募集！', '출연자에게 묻고 싶은 것이나 #第五人格 에 관한 질문을 크게 모집!'],
    ['でも何かあったみたい...？', '하지만 무슨 일이 있었던 것 같아...？'],
    ['でも、まだ時間があるよ！', '하지만 아직 시간이 있어!'],
    ['でも、それもまた思い出の１つ！', '하지만 그것도 또한 추억의 1개!'],
    ['試合も仕事も同じ…かな？', '경기도 일도 마찬가지…려나?'],
    ['本日は…ベインさんの曲なの！', '오늘은… 베인 씨의 곡이야!'],
  ];
  for (const [source, expected] of remainingIssueCases) {
    const actual = translateNotice(source, 'jp').text;
    assert(actual === expected, `Japanese rule regression for ${source}: ${actual}`);
  }
  // 이슈 #53, #68–#77: 새 게시글과 제목 사례는 전체 문맥을 기준으로 회귀 점검한다.
  const recentTranslationCases = [
    ['jp', '①「感謝祭・私の思い出」\n②「最速選手権」\n「平凡な1日」に参加すると\n「ベインの巡回郷」', '①「감사제·나의 추억」\n②「최속 선수권」\n「평범한 하루」에 참가하면\n「ベインの巡回郷」'],
    ['jp', '第2話「テスト中はお静かに」\n\n学園ではもちろんテストもあるの！\n第五人格が好きな皆なら\n問題もきっと余裕…あれ？ウィリアムさん？\n\n一体何が起きたのかは\nあす7:05に学園に集合して\nアニメを見ようなの！\n\n第1話も見逃し配信でチェックなの！', '제2화 「시험 중에는 조용히」\n\n학원에서는 물론 시험도 있어!\n제5인격을 좋아하는 모두라면\n문제도 분명 쉽겠지… 어라? 윌리엄 씨?\n\n대체 무슨 일이 있었는지는\n내일 7:05에 학원에 모여서\n애니메이션을 보자!\n\n제1화도 다시 보기로 확인해!'],
    ['jp', '2026年11月 #第五人格座談会 のQ＆A！\n\n今回はゲームの体験関連を中心に\n沢山答えてもらったの！\n\n次回の質問も募集中♪\n\n恒例のテストサーバー\n体験キャンペーンも実施！\nリプライした方\n抽選5名様に招待コードを🎁\n\n〆：12/7', '2026년 11월 #第五人格座談会 의 Q&A!\n\n이번에는 게임 체험 관련을 중심으로\n많이 답변해 주셨어!\n\n다음 질문도 모집 중♪\n\n정례 테스트 서버\n체험 캠페인도 진행!\n답글을 남긴 분\n추첨으로 5명에게 초대 코드를🎁\n\n마감: 12/7'],
    ['jp', '新サブストーリー「分岐点」\n予告実写PVを公開！\n\n新サバイバー 出版編集者\n別の視点から物語の本質を捉える\n新たな人物が\n12月10日、荘園に姿を現す。\n\n『彼の名前は……』\nロイ・カフィ', '신규 서브 스토리 「분기점」\n실사 예고 PV 공개!\n\n신규 생존자 편집자\n다른 시점에서 이야기의 본질을 포착하는\n새로운 인물이\n12월 10일, 장원에 모습을 드러낸다.\n\n『그의 이름은……』\nRoy Kafe'],
    ['jp', '🎄情報発表番組🎄\n\n開発サンタチームから\n12月18日にゲームの最新情報を\nクリスマスプレゼントとして\nお届けするのー！\n\nCOAX、ニンフ賞など\n2027年度の最新情報を\n皆さんにプレゼント予定なの！\n\n放送を予約して\n絶対視聴しようなの！\n\n▼予約', '🎄정보 발표 방송🎄\n\n개발자 산타 팀이\n12월 18일 게임 최신 정보를\n크리스마스 선물로\n전해 드릴게!\n\nCOAX, 님프 어워즈 등의\n2027년 최신 정보를\n여러분께 선물할 예정이야!\n\n방송을 예약하고\n꼭 시청하자!\n\n▼ 예약'],
    ['en', "Dear Visitors, \nHere are our answers from Dev's Q&amp;A! The collection for the next round of Q&amp;A will end on Dec 13. Please, submit your questions via the link below: \n \nLeave your comment and we will pick 5 visitors for the test server code.", '개발자 Q&A 답변을 준비했어요! 다음 Q&A 질문 접수는 12월 13일에 마감됩니다. 아래 링크로 질문을 보내 주세요:\n\n댓글을 남겨 주시면 테스트 서버 코드 당첨자 5명을 선정할게요.'],
    ['en', "Dear Visitors, \nA special Christmas present is waiting for you! 🎁\nGet ready for a sneak peek at what's coming in 2027, including COA X, the Nymph Awards, and more! 👀 Mark your calendars — December 18 at 18:00 (UTC+8), we're going LIVE with the Identity V Reveal Show.", '특별한 크리스마스 선물이 기다리고 있어요! 🎁\nCOA X, 님프 어워즈 등을 포함한 2027년 소식을 미리 만나 보세요! 👀 12월 18일 18:00(UTC+8)에 Identity V 공개 방송이 생중계되니 달력에 표시해 주세요.'],
    ['jp', '「PerVade」の皆でライブ後の打ち上げに\n火鍋を食べにきたの！🎤✨\n\n皆で頑張ったご褒美、おいしいのー！', '「PerVade」 멤버들과 라이브 뒤풀이로\n훠궈를 먹으러 왔어! 🎤✨\n\n다 같이 열심히 한 보상, 맛있어!'],
    ['jp', '全国アニメイトにて\n『#第五人格 IdentityV』\nSweet Collection Ver. フェア\n開催決定なの！\n\n渋谷店では展示コーナーを設けた\nオンリーショップも開催！\n\nバレンタインをイメージした\n甘く華やかな描き下ろしイラストを\n使用したグッズも登場！\nお見逃しなく！\n\n🔽詳細', '전국 애니메이트에서\n『#第五人格 IdentityV』\nSweet Collection Ver. 페어\n개최 결정!\n\n시부야점에서는 전시 코너를 마련한\n온리 숍도 개최!\n\n발렌타인을 테마로 한\n달콤하고 화려한 신작 일러스트 굿즈도 등장!\n놓치지 마세요!\n\n🔽 상세 내용'],
    ['jp', '2026年ももうあと1カ月で終わり！\n12月のカレンダーをお届けするの🎄\n\n12月10日に新サバイバー\n出版編集者が登場し\nサブストーリー「分岐点」も実装📖\n\n18日には情報発表会もあって\n第五のクリスマスも沢山楽しめるの♪\nお楽しみになのー！', '2026년도 이제 한 달이면 끝이야!\n12월 달력을 전해 줄게🎄\n\n12월 10일 신규 생존자\n편집자가 등장하고\n서브 스토리 「분기점」도 추가돼📖\n\n18일에는 정보 발표회도 있고\n제5인격의 크리스마스도 많이 즐길 수 있어♪\n기대해 줘!'],
    ['jp', 'お耳が取られちゃう…！？', '귀를 빼앗기겠어…!?'],
  ];
  for (const [language, source, expected] of recentTranslationCases) {
    const actual = translateNotice(source, language).text.trim().replace(/[ \t]+\n/g, '\n');
    assert(actual === expected, `Recent translation issue regression (${language}): ${actual}`);
  }
  const englishIssueCases = [
    ['November 26th Maintenance has been completed. Check details here:', '11월 26일 점검이 완료되었습니다. 상세 내용은 여기에서 확인하세요:'],
    ['Log in to claim 40% off Discount Card, alongside the return of the Thanksgiving Costumes!', '로그인해서 40% 할인 카드를 받으세요. 추수감사절 스킨도 돌아왔어요!'],
    ['Identity V × Shanghai Animation Film Studio Snow Child crossover starts today!', 'Identity V × Shanghai Animation Film Studio 눈 아이 컬래버레이션이 오늘 시작!'],
    ['with their outstanding performance', '뛰어난 경기력으로'],
    ['Congratulations to the winning teams! Check the standings tomorrow.', '우승 팀을 축하합니다! 내일 순위를 확인해 보세요.'],
    ['Let’s welcome the new Survivor tonight. Take a look!', '오늘 밤 새 생존자를 환영해 주세요. 확인해 보세요!'],
  ];
  for (const [source, expected] of englishIssueCases) {
    const actual = translateNotice(source, 'en').text;
    assert(actual === expected, `English rule regression for ${source}: ${actual}`);
  }
  assert(formatNotice('ストーリーPVを大公開！ゲームを遊んでダイスをためよう！', 'jp').summary.startsWith('스토리 PV를 대공개!') && formatNotice('ダイスをためよう', 'jp').summary.includes('주사위'), 'Japanese PV particles, 大公開 and ダイス(주사위) must be translated');
  assert(formatNotice('手記の加筆に新SSR衣装', 'jp').summary.startsWith('수기 작성에 신규 SSR 스킨'), 'Japanese 手記の加筆 and 新+Latin must be translated');
  assert(formatNotice('Cryptic Notes furniture and Emote are in the Little Nightmares collab', 'en').summary === '수기 가구 and 감정 표현 are in the 리틀 나이트메어 컬래버레이션', 'English game terms with Korean names must be translated');
  // 이슈 #21, #22: 나무위키에서 확인한 한국어 표기와 한국어 표기가 없는 이름(영어 공식 표기 유지)
  assert(formatNotice('キーガンさん、ウェンディさん、キーガン・ニコラス・キーオ', 'jp').summary === '코건 씨, 웬디 씨, 코건 니콜라스 키오', 'Clerk Keegan(코건) and Meteorologist Wendy(웬디) must use the Korean names');
  assert(formatNotice('機械技師＆「心の獣」のSSR衣装、ロイ・カフィさん', 'jp').summary.includes('마음의 짐승') && formatNotice('出版編集者ロイ・カフィさん', 'jp').summary.includes('Roy Kafe'), '心の獣 must use the Korean hunter name 마음의 짐승 and names without Korean spelling keep the official English spelling');
  assert(formatNotice("Wendy's A Costume and Wendy's First Kitchen", 'en').summary.startsWith('웬디의 A 스킨'), 'Wendy possessive before a costume is the character, not the restaurant');
  // 이슈 #26: 스토리 PV 공지 형식(S45・정수 2의, 満たす, ドラマティックに, 望むがままに, 含む)
  assert(formatNotice('S45・真髄2のストーリーPVを公開！\n\n人間の欲望を満たすこの容器は\nどんな物語もドラマティックに演出する。', 'jp').summary === 'S45·정수 2의 스토리 PV를 공개!\n인간의 욕망을 채우는 이 그릇은 어떤 이야기도 드라마틱하게 연출합니다.', 'Japanese story PV notice must translate dots, particles after digits and common verbs');
  assert(formatNotice('すべては、望むがままに！\nオペラ歌手のSSR衣装を含む新真髄', 'jp').summary === '모든 것은, 바라는 대로!\n오페라 가수의 SSR 스킨을 포함한 신규 정수', 'Japanese 望むがままに and 含む must be translated');
  // 이슈 #27~#30: 전각 부호, すると, 조사 결합, 영어 Season N
  assert(formatNotice('抽選期間：11月19日(木)～11月26日(木)', 'jp').summary === '추첨 기간: 11월 19일(목)~11월 26일(목)', 'full-width colon and tilde ranges must become Korean punctuation');
  assert(formatNotice('ムレータがかっこいい…！', 'jp').summary === '물레타가 멋있어…!', 'ellipsis followed by a full-width exclamation must be normalized');
  assert(formatNotice('～ おひるねタイム ～Vol.2', 'jp').summary.startsWith('～ '), 'decorative tildes around titles must stay');
  assert(formatNotice('イベントに参加すると、ますます楽しい', 'jp').summary === '이벤트에 참가하면, 점점 더 즐거운', 'する+と must be 하면 and ますます must be translated');
  assert(formatNotice('エマたちも参加中！荘園への縁を繋ごう', 'jp').summary.startsWith('엠마들도 참가 중!') && formatNotice('荘園への縁', 'jp').summary.startsWith('장원으로의'), 'たち+も and へ+の must choose the right Korean particles');
  assert(formatNotice('11月26日からのコラボ', 'jp').summary === '11월 26일부터의 컬래버레이션', 'から+の after a date must be 부터의');
  assert(formatNotice('素直にさらけ出して。キュートなエマが', 'jp').summary.includes('솔직하게') && formatNotice('キュートなエマが', 'jp').summary.startsWith('큐트한 엠마'), 'na-adjective particles に and な must be translated');
  assert(formatNotice('Cryptic Notes Season 1 starts with the limited-edition S Costume', 'en').summary === '수기 시즌 1 시작 with the 한정판 S 스킨', 'English Season N and limited-edition must be translated');
  // 이슈 #31: 영어 점검 오탐 정리(따옴표 안의 제목, 소유격, 일반 단어)와 Trick or Treat
  assert(findGaps('Uncover the secrets of "Phosphorescence Disease" and the “Aura Rise Time” Series.', 'en').residual.length === 0, 'quoted English titles must not be reported as gaps');
  assert(findGaps("Meet SRE's RICHARD. Step into the world of Roy Kafe!", 'en').residual.length === 0, 'possessives of allowed names and ordinary words must not be reported');
  assert(findGaps('Welcome to Bane\'s Woodlands and the Eternal Garden', 'en').residual.length > 0, 'unknown location names must still be reported');
  assert(formatNotice('Happy Halloween~ Trick or Treat!', 'en').summary.includes('트릭 오어 트릿'), 'Trick or Treat must be translated');
  // 이슈 #32, #33: 완료율 목표 1차 반복(일반 어휘 추가와 후속 정리)
  assert(formatNotice('綿菓子みたいに可愛い雲が飛ぶの', 'jp').summary.startsWith('솜사탕처럼 귀여운 구름이'), 'みたいに must read as 처럼 and 綿菓子 as 솜사탕');
  assert(formatNotice('商用利用はご遠慮下さいなの', 'jp').summary === '상업적 이용은 자제해 주세요', 'ご遠慮下さい must be 자제해 주세요');
  assert(formatNotice('11/19に始まる。80/130回で、2つのSSR衣装', 'jp').summary === '11월 19일에 시작되는.\n80/130회로, 2개의 SSR 스킨', 'slash dates, counters 回 and つ must be translated');
  assert(formatNotice('「アンデッド」と気象学者のレディ・ファウロ', 'jp').summary === '「언데드」와 기상학자의 파로 부인', 'a particle と after a quote and レディ・ファウロ must be translated');
  assert(formatNotice('ランク秘宝と質問、危険な秘密', 'jp').summary.startsWith('랭크 보물과 질문, 위험'), 'general vocabulary from the first coverage round must be translated');
  // 이슈 #34, #35: 장난감 상인 생일 게시글(2026-11-29 일일 점검)
  assert(formatNotice('11月29日は玩具職人\nアニー・レスターの誕生日\n\n子どもの頃に誰もが夢見る\nかわいいお洋服のお人形\n\n次は彼女が子どもたちに\n夢を与える番だ。', 'jp').summary === '11월 29일은 장난감 상인 앤 레스터의 생일\n어릴 적에 누구나 꿈꾸는 귀여운 옷의 인형\n다음은 그녀가 아이들에게 꿈을 주는 차례야.', 'Japanese birthday post must translate the Korean name 앤 레스터, たちに and common words');
  // 캐릭터 이름 일관성: 번역 규칙의 한국어 캐릭터 이름은 characters.json의 이름이어야 합니다(아래는 확인된 예외).
  const translationNames = require(path.join(root, 'src', 'translations.js'));
  const knownNames = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(root, 'characters.json'), 'utf8'))).flat().map((entry) => entry.name));
  // 편집자는 2026-12-10 출시 예정이라 characters.json에 아직 없고, 나머지는 캐릭터 이름이 아니라 본명(이름)·컬래버 표기입니다.
  const allowedExtras = new Set(['편집자', '조제프', '트레이시', '에밀', '노튼', '눈 아이']);
  const unknownNames = [...new Set([...Object.values(translationNames.ENGLISH_CHARACTERS), ...Object.values(translationNames.JAPANESE_CHARACTERS)])].filter((name) => !knownNames.has(name) && !allowedExtras.has(name));
  assert(unknownNames.length === 0, `translation character names missing from characters.json: ${unknownNames.join(', ')}`);
  assert(formatNotice('Costumes for Mechanic and "Herztier", and the Dentist', 'en').summary === '스킨 for 기계공 and "마음의 짐승", and the 치과의사', 'English Herztier and Dentist must use the Korean hunter names');
  // 새 생존자·감시자 출시 감지: characters.json에 없는 캐릭터만 이슈 대상입니다.
  const { findNewCharacter } = require(path.join(root, 'scripts', 'translation-scan.cjs'));
  const knownForNew = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(root, 'characters.json'), 'utf8'))).flat().map((entry) => entry.name));
  const newJp = findNewCharacter('新サバイバー 出版編集者\nロイ・カフィさんが\n12月10日に荘園にやってくるの！', 'jp', knownForNew);
  assert(newJp && newJp.kind === '생존자' && newJp.hint.includes('편집자'), 'a new survivor announcement missing from characters.json must be detected');
  const newEn = findNewCharacter("Let's welcome our new Survivor Roy Kafe, Chief Editor to the Manor!", 'en', knownForNew);
  assert(newEn && newEn.kind === '생존자', 'English new survivor announcements must be detected');
  assert(findNewCharacter('新サバイバー「神童」が ついに明日実装されるの', 'jp', knownForNew) === null, 'characters already in characters.json must not be reported');
  assert(findNewCharacter('S45・真髄2のストーリーPVを公開！ 新サバイバー出版編集者の限定UR衣装を含む新真髄は12月10日に登場！', 'jp', knownForNew) === null, 'costume announcements that only mention a new survivor are not release announcements');
  assert(formatNotice('May your wishes come true!', 'en').summary === 'May your wishes come true!', 'English words that look like months must not be translated');
  assert(summarizePost('기념일 안내~\n두 번째 내용~\n세 번째 내용~\n네 번째 내용') === '기념일 안내~\n두 번째 내용~\n세 번째 내용~', 'other posts should have at most three lines');
  assert(summarizePost('방문객 여러분은 이벤트 임무를 완료하고\n컬래버 스킨을 무료로 획득할 수 있다네~') === '이벤트 임무를 완료하면 컬래버 스킨을 무료로 획득할 수 있습니다.', 'event reward should be rewritten without losing meaning');
  assert(summarizePost('방문객님 안녕하신가~\n11월 19일 09시부터 업데이트가 시작된다네~') === '11월 19일 09시부터 업데이트가 시작됩니다.', 'maintenance greeting and ending should be rewritten');
  assert(summarizePost('방문객님 안녕하신가~') === '방문객님 안녕하신가~', 'greeting-only posts must not be empty');
  assert(summarizePost('눈 아이가 11월 26일 찾아온다네~ PV를 공개한다네~') === '눈 아이가 11월 26일 찾아옵니다.\nPV를 공개합니다.', 'known endings should be rewritten');
  assert(summarizePost('스킨을 무료로 획득할 수 없다네~') === '스킨을 무료로 획득할 수 없다네~', 'unknown and negative endings must not be changed');
  assert(summarizePost('무료로 획득할 수 있다네요~') === '무료로 획득할 수 있다네요~', 'ending conversion must not alter longer words');
  assert(summarizePost('업데이트 점검 내용입니다. 유지 보수는 없습니다.') === '업데이트 점검 내용입니다.\n유지 보수는 없습니다.', 'existing polite endings must be preserved');
  assert(summarizePost('짧은 이벤트입니다.') === '짧은 이벤트입니다.', 'short posts should not gain empty lines');
  assert(summarizePost('가'.repeat(300)).length === 240, 'long lines should be limited');
});

check('global command registration and invite URL', () => {
  const { registrationConfig } = require(path.join(root, 'src', 'register-commands.js'));
  const { inviteUrl } = require(path.join(root, 'src', 'invite.js'));
  assert(registrationConfig(['--global'], { DISCORD_TOKEN: 'token', CLIENT_ID: '12345678901234567' }).global, 'global registration mode missing');
  assert(registrationConfig(['--guild'], { DISCORD_TOKEN: 'token', CLIENT_ID: '12345678901234567', GUILD_ID: '98765432109876543' }).global === false, 'guild registration mode missing');
  const invite = new URL(inviteUrl('12345678901234567'));
  assert(invite.searchParams.get('scope') === 'bot applications.commands', 'invite scopes missing');
  assert(invite.searchParams.get('permissions') === '2251799813811216', 'invite permissions mismatch');
  const guildInvite = new URL(inviteUrl('12345678901234567', '98765432109876543'));
  assert(guildInvite.searchParams.get('disable_guild_select') === 'true' && guildInvite.searchParams.get('guild_id') === '98765432109876543', 'guild invite settings missing');
});

check('local secrets are not tracked', () => {
  const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  for (const entry of ['.env', 'node_modules/', 'bot.log', 'bot-error.log']) {
    assert(gitignore.split(/\r?\n/).includes(entry), `.gitignore should exclude ${entry}`);
  }
});

check('deployment configuration', () => {
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert(dockerfile.includes('FROM node:24-alpine'), 'Docker image should use Node 24');
  assert(dockerfile.includes('npm ci --omit=dev'), 'Docker build should install production dependencies reproducibly');
  assert(dockerfile.includes('CMD ["node", "src/index.js"]'), 'Docker image should run the bot process');
  assert(dockerfile.includes('COPY assets ./assets'), 'Docker image should include persona images');

  const render = fs.readFileSync(path.join(root, 'render.yaml'), 'utf8');
  assert(render.includes('type: worker'), 'Render service should be a background worker');
  assert(render.includes('runtime: docker'), 'Render should build the Dockerfile');
  for (const variable of ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID']) {
    assert(render.includes(`key: ${variable}`), `Render worker should request ${variable} as a secret environment variable`);
  }
  assert(!/DISCORD_TOKEN\s*:\s*[^\s{]/.test(render), 'Render config must not contain a literal Discord token');

  const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert(workflow.includes('node-version: [22, 24]') && workflow.includes('matrix.node-version'), 'CI should test Node 22 and 24');
  assert(workflow.includes('npm ci'), 'CI should use the lockfile');
  assert(workflow.includes('npm test'), 'CI should run the project harness');

  const deployScript = fs.readFileSync(path.join(root, 'scripts', 'deploy-vm.sh'), 'utf8');
  assert(['--dry-run', '--rollback', 'DEPLOY_HOST', 'DEPLOY_KEY', 'restore ', 'npm test'].every((word) => deployScript.includes(word)), 'deploy script must test first, support dry-run and rollback, and read connection settings from the environment');
  assert(!/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(deployScript), 'deploy script must not contain a server IP address');
  assert(/^\.deploy\.env$/m.test(fs.readFileSync(path.join(root, '.gitignore'), 'utf8')), '.deploy.env (connection settings) must be git-ignored');
  const scanService = fs.readFileSync(path.join(root, 'deploy', 'oracle', 'identity-v-translation-scan.service'), 'utf8');
  const scanTimer = fs.readFileSync(path.join(root, 'deploy', 'oracle', 'identity-v-translation-scan.timer'), 'utf8');
  assert(scanService.includes('EnvironmentFile=/etc/identity-v-translation-scan.env') && !scanService.includes('identity-v-random-bot.env'), 'translation scan service must use its own env file and not read the Discord env file');
  assert(!/GITHUB_TOKEN=\S/.test(scanService + scanTimer), 'translation scan units must not contain a GitHub token');
  assert(scanTimer.includes('OnCalendar=') && scanTimer.includes('Persistent=true'), 'translation scan timer must run daily and catch up after downtime');

  const systemd = fs.readFileSync(path.join(root, 'deploy', 'oracle', 'identity-v-random-bot.service'), 'utf8');
  assert(systemd.includes('Restart=always'), 'Oracle VM service should restart the bot after exit');
  assert(systemd.includes('EnvironmentFile=/etc/identity-v-random-bot.env'), 'systemd should read private env file');
  assert(!systemd.includes('DISCORD_TOKEN='), 'systemd unit must not contain a Discord token');

  for (const script of ['setup.sh', 'update.sh']) {
    const content = fs.readFileSync(path.join(root, 'deploy', 'oracle', script), 'utf8');
    assert(content.includes('#!/usr/bin/env bash') && content.includes('set -euo pipefail'), `${script} must fail on shell errors`);
    assert(!/DISCORD_TOKEN\s*=\s*[^\s$]/.test(content), `${script} must not contain a literal token`);
  }
});

for (const result of checks) {
  console.log(`${result.ok ? 'PASS' : 'FAIL'} ${result.name}${result.message ? `: ${result.message}` : ''}`);
}

const failed = checks.filter((result) => !result.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
if (failed) process.exitCode = 1;

// 전용 채널 상단에 고정해 두는 /업데이트 소식판 메시지를 찾고 판별합니다.

function newsButtons(message) {
  return (message?.components || [])
    .flatMap((row) => row?.components || [])
    .filter((component) => typeof component?.customId === 'string' && component.customId.startsWith('news:'));
}

function isNewsBoard(message, botId) {
  return Boolean(message && botId && message.author?.id === botId && newsButtons(message).length > 0);
}

// 현재 선택된 언어 버튼은 비활성화되어 있으므로 그 버튼으로 표시 중인 언어를 알 수 있습니다.
function boardLanguage(message, languages, fallback = 'kr') {
  const selected = newsButtons(message).find((component) => component.disabled);
  const language = selected?.customId.slice(5);
  return language && languages.includes(language) ? language : fallback;
}

async function findNewsBoard(channel, botId) {
  const messages = channel?.messages;
  if (!messages || !botId) return null;
  if (typeof messages.fetchPins === 'function') {
    try {
      const pins = await messages.fetchPins();
      const pinned = (pins?.items || []).map((item) => item?.message).find((message) => isNewsBoard(message, botId));
      if (pinned) return pinned;
    } catch {
      // 고정 메시지를 읽지 못하면 채널의 첫 메시지로 다시 확인합니다.
    }
  }
  const oldest = await messages.fetch({ after: '0', limit: 1 });
  const first = typeof oldest?.first === 'function' ? oldest.first() : [...(oldest?.values?.() || [])][0];
  return isNewsBoard(first, botId) ? first : null;
}

module.exports = { boardLanguage, findNewsBoard, isNewsBoard };

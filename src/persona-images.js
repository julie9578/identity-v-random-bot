const fs = require('node:fs');
const path = require('node:path');

const clocks = new Set(['3시', '6시', '9시', '12시']);

function personaImage(group, personas) {
  if (!['survivor', 'hunter'].includes(group) || !Array.isArray(personas) || personas.length !== 2) return null;

  const selected = personas.map((persona) => persona?.clock);
  if (selected.some((clock) => !clocks.has(clock)) || new Set(selected).size !== 2) return null;

  const numbers = selected.map((clock) => Number.parseInt(clock, 10)).sort((a, b) => a - b);
  const name = `${group}-${numbers.join('-')}.png`;
  const filePath = path.join(__dirname, '..', 'assets', 'personas', name);
  if (!fs.existsSync(filePath)) return null;

  return { attachment: filePath, name };
}

module.exports = { personaImage };
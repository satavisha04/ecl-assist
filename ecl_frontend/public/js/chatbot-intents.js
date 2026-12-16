// Decides what a message is about. Whole words only, so "hi" does not match
// "which". The first rule that matches wins: urgent topics come before greetings.
const RULES = [
  ['claim', /\b(claims?|compensation|form a-?1)\b/],
  ['emergency', /\b(emergency|emergencies|urgent|sos|accident|ambulance|fire|explosion|collapsed?|trapped|injured|hurt|bleeding|unconscious|breathing|chest pain|heart attack|stroke|burns?|burnt|poison\w*|snake\s?bite|contacts?|helpline|phone|numbers?)\b/],
  ['hospital', /\b(hospitals?|clinics?|doctors?|medical|nursing home|health cent(re|er)s?|dispensar(y|ies)|nearest|nearby|near me|closest|beds?|treatment)\b/],
  ['claim', /\b(injury|injuries)\b/],
  ['safety', /\b(safety|protocols?|ppe|protection|protective|helmet)\b/],
  ['greeting', /\b(hello|hi|hey|namaste|good (morning|afternoon|evening))\b/],
  ['help', /\b(help|what can you do)\b/]
];

export function findIntent(message) {
  const text = message.toLowerCase();
  const rule = RULES.find(([, pattern]) => pattern.test(text));
  return rule ? rule[0] : 'unknown';
}

// Picks the place out of "hospitals in Durgapur" or "doctor near Asansol please".
export function findPlace(message) {
  const match = /\b(?:in|near|at|around)\s+(?!me\b|my\b|here\b)(?:the\s+)?([a-z][a-z ]{2,40})/i.exec(message);
  return match ? match[1].replace(/\b(please|area|district|town|city|now|today)\b.*$/i, '').trim() || null : null;
}

export const wantsNearest = (message) => /\b(nearest|nearby|near me|closest|around me)\b/i.test(message);

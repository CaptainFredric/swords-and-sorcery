// What is written about TATTLE ON YOU, and how each board is lettered: [words, height down the board (0..1), size (of
// the board's height), and what differs]. The office means every word of it; nothing here winks, and nothing here is
// about anybody in particular.
const SERIF = 'Georgia, "Times New Roman", serif';
const CREAM = '#efe4c4', GREEN = '#24453a', RED = '#7d2b24', INK = '#2f2216', PAPER = '#efe7cf';

export const GREENER_SIGNS = Object.freeze({
  dependent: { width: 1.46, height: 1.94, ground: PAPER, band: RED, rule: ['#9a8a66', 0.36, 0.6], text: 'DEPENDENT? WE ARE HERE TO HELP',
    lines: [['DEPENDENT?', 0.23, 0.13, { color: RED }], ['WE ARE', 0.49, 0.11], ['HERE TO', 0.62, 0.11], ['HELP', 0.75, 0.11],
      ['Enquiries within', 0.9, 0.045, { color: '#5c4b36', weight: 'italic' }]] },
  walkIn: { width: 1.24, height: 1.08, ground: GREEN, border: '#e9ddbd', rule: ['#e9ddbd', 0.5, 0.4], color: CREAM, text: 'WALK IN / APPOINTMENTS ONLY',
    lines: [['WALK IN', 0.33, 0.24], ['APPOINTMENTS', 0.63, 0.13], ['ONLY', 0.79, 0.13]] },
  challenged: { width: 4.1, height: 1.9, ground: GREEN, border: '#e9ddbd', color: CREAM, text: 'FEELING CHALLENGED? GET HELP.',
    lines: [['FEELING CHALLENGED?', 0.35, 0.21], ['GET HELP.', 0.69, 0.29]] },
  tell: { width: 4.1, height: 1.9, ground: PAPER, border: RED, color: RED, text: 'TELL ON SOMEONE TODAY',
    lines: [['TELL ON SOMEONE', 0.36, 0.23], ['TODAY', 0.7, 0.31]] },
  thinSkins: { width: 1.7, height: 0.98, ground: PAPER, border: INK, text: 'THIN SKINS ONLY',
    lines: [['THIN SKINS', 0.36, 0.3], ['ONLY', 0.71, 0.27]] },
  thickSkins: { width: 1.02, height: 0.66, ground: '#d8b64a', border: INK, arrow: INK, text: 'THICK SKINS GO HERE',
    lines: [['THICK SKINS', 0.22, 0.2], ['GO HERE', 0.45, 0.2]] },
  behalf: { width: 5.4, height: 1.06, ground: GREEN, border: '#e9ddbd', color: CREAM, lit: true, text: 'GRIEVANCES TAKEN ON BEHALF OF OTHERS. The others need not be informed.',
    lines: [['GRIEVANCES TAKEN ON BEHALF OF OTHERS', 0.4, 0.26], ['The others need not be informed.', 0.73, 0.18, { weight: 'italic' }]] },
  letGo: { width: 1.1, height: 1.5, ground: '#e6d3a8', border: '#8a5a2c', hill: true, lit: true, text: "DON'T GIVE UP. NEVER MOVE ON.",
    lines: [["DON'T", 0.47, 0.1], ['GIVE UP.', 0.58, 0.1], ['NEVER', 0.75, 0.105, { color: RED }], ['MOVE ON.', 0.87, 0.105, { color: RED }]] },
  notOkay: { width: 1.5, height: 0.9, ground: PAPER, band: GREEN, lit: true, text: "'THAT'S NOT OKAY' IS OKAY.",
    lines: [["‘THAT’S NOT OKAY’", 0.42, 0.17, { color: RED }], ['IS OKAY.', 0.7, 0.2]] },
});

// And what is written elsewhere in the fields: at the way out, where the grass is; and over the sheepfold's wall, how the
// dead-end is doing (its page turns, and its slat with it, once somebody is over: GreenerPasturesRenderer.setDeadEnd).
export const FIELD_SIGNS = Object.freeze({
  greener: { width: 1.5, height: 0.94, ground: PAPER, border: '#3f6a2c', pointer: '#3f6a2c', color: '#2f5320', text: 'GRASS IS GREENER HERE',
    lines: [['GRASS IS', 0.24, 0.2], ['GREENER HERE', 0.47, 0.2]] },
  otherSide: { width: 0.88, height: 0.62, ground: '#e3d6ab', border: '#5b3925', text: 'OTHER SIDE',
    lines: [['OTHER', 0.34, 0.27], ['SIDE', 0.67, 0.27]] },
  theEnd: { width: 2, height: 2.2, ground: PAPER, border: INK, text: 'THE END',
    lines: [['THE', 0.36, 0.17, { weight: 'italic' }], ['END', 0.6, 0.28]] },
  morePages: { width: 2, height: 2.2, ground: PAPER, border: '#3f6a2c', color: '#2f5320', text: 'TO BE CONTINUED',
    lines: [['TO BE', 0.36, 0.17, { weight: 'italic' }], ['CONTINUED', 0.58, 0.2]] },
  deadEnd: { width: 2, height: 1.15, ground: GREEN, border: '#e9ddbd', color: CREAM, text: 'DEAD-END STATUS',
    lines: [['DEAD-END', 0.36, 0.3], ['STATUS:', 0.71, 0.2, { weight: 'italic' }]] },
  deceased: { width: 2, height: 0.72, ground: PAPER, border: RED, color: RED, text: 'DECEASED', lines: [['DECEASED', 0.52, 0.46]] },
  alive: { width: 2, height: 0.72, ground: PAPER, border: '#3f6a2c', color: '#2f7a26', text: 'ALIVE', lines: [['ALIVE', 0.52, 0.52]] },
  waterUnderBridge: { width: 1.95, height: 1.28, ground: PAPER, border: '#2a5f6f', arrow: '#2a5f6f', color: '#1d4652', text: 'WATER UNDER THE BRIDGE?',
    lines: [['WATER UNDER', 0.22, 0.18], ['THE BRIDGE?', 0.43, 0.185]] },
  getOverIt: { width: 1.95, height: 1.18, ground: PAPER, border: RED, pointerLeft: RED, color: RED, text: 'GET OVER IT!',
    lines: [['GET OVER', 0.27, 0.22], ['IT!', 0.52, 0.24]] },
});

export function letterSign(g, w, h, sign, lettering) {
  g.fillStyle = sign.ground;
  g.fillRect(0, 0, w, h);
  if (sign.band) { g.fillStyle = sign.band; g.fillRect(0, 0, w, h * 0.05); }
  if (sign.border) {
    const inset = Math.min(w, h) * 0.055;
    g.strokeStyle = sign.border;
    g.lineWidth = Math.min(w, h) * 0.022;
    g.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  }
  if (sign.rule) { const [color, y, wide] = sign.rule; g.fillStyle = color; g.fillRect(w * (1 - wide) / 2, h * y, w * wide, h * 0.01); }
  if (sign.arrow) {
    g.fillStyle = sign.arrow;
    g.fillRect(w * 0.47, h * 0.6, w * 0.06, h * 0.17);
    g.beginPath(); g.moveTo(w * 0.4, h * 0.74); g.lineTo(w * 0.6, h * 0.74); g.lineTo(w * 0.5, h * 0.91); g.closePath(); g.fill();
  }
  if (sign.pointer) {
    g.fillStyle = sign.pointer;
    g.fillRect(w * 0.24, h * 0.72, w * 0.36, h * 0.09);
    g.beginPath(); g.moveTo(w * 0.58, h * 0.64); g.lineTo(w * 0.78, h * 0.765); g.lineTo(w * 0.58, h * 0.89); g.closePath(); g.fill();
  }
  if (sign.pointerLeft) {
    g.fillStyle = sign.pointerLeft;
    g.fillRect(w * 0.4, h * 0.72, w * 0.36, h * 0.09);
    g.beginPath(); g.moveTo(w * 0.42, h * 0.64); g.lineTo(w * 0.22, h * 0.765); g.lineTo(w * 0.42, h * 0.89); g.closePath(); g.fill();
  }
  if (sign.hill) {
    // a hill, and somebody still holding their boulder at the top of it
    g.fillStyle = '#8f9a63';
    g.beginPath(); g.moveTo(w * 0.1, h * 0.38); g.quadraticCurveTo(w * 0.5, h * 0.1, w * 0.9, h * 0.38); g.closePath(); g.fill();
    g.fillStyle = '#6d5a45';
    g.beginPath(); g.arc(w * 0.56, h * 0.17, w * 0.085, 0, Math.PI * 2); g.fill();
    g.strokeStyle = INK; g.lineWidth = w * 0.018; g.lineCap = 'round';
    g.beginPath(); g.moveTo(w * 0.35, h * 0.265); g.lineTo(w * 0.4, h * 0.2); g.lineTo(w * 0.44, h * 0.26); g.moveTo(w * 0.4, h * 0.2); g.lineTo(w * 0.42, h * 0.14);
    g.lineTo(w * 0.49, h * 0.155); g.moveTo(w * 0.42, h * 0.145); g.lineTo(w * 0.48, h * 0.18); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.arc(w * 0.425, h * 0.112, w * 0.028, 0, Math.PI * 2); g.fill();
  }
  for (const [words, y, size, { color = sign.color ?? INK, weight = 'bold' } = {}] of sign.lines) {
    lettering(g, words, w / 2, h * y, h * size, { color, weight, family: SERIF, maxWidth: w * 0.86 });
  }
  return sign.text;
}

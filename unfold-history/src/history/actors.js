// Hand-drawn profiles, looking right. The rig's ground point is (90, 239).
// Each instance needs its own paint servers, even when two actors share a role.
let instance = 0;
const colors = {
  envoy:    ['#102430', '#20515b', '#518c8a', '#a22f22'],
  fisher:   ['#172e37', '#345c63', '#73a69c', '#bd5331'],
  keeper:   ['#9c4016', '#e99322', '#ffda65', '#1b4652'],
  traveler: ['#5b151e', '#ac3129', '#ed6950', '#0a3847'],
  king:     ['#111720', '#222832', '#525462', '#a12622'],
  scribe:   ['#25404a', '#598787', '#b0c8ac', '#4b3031'],
  elder:    ['#43302b', '#795742', '#c1976a', '#3b514d'],
};
const ink = '#141b22', glint = '#ffdf9a', red = '#ba3926';
const silk = 'url(#@silk)', gold = 'url(#@gold)', blue = 'url(#@blue)', skin = 'url(#@skin)', hair = 'url(#@hair)';
const path = (fill, d, color = 'none', width = 1.7) =>
  `<path fill="${fill}" d="${d}" stroke="${color}" stroke-width="${width}"/>`;
const line = (color, d, width = 1.2) => path('none', d, color, width);
const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const group = (name, shapes) => `<g class="ia-${name}">${shapes}</g>`;
const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
function paints(kind) {
  const gradient = (key, stops) => `<linearGradient id="@${key}" x1="0" y1="1" x2=".88" y2=".14">${stops.map((c, i) =>
    `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  return '<defs>' + gradient('silk', colors[kind].slice(0, 3)) +
    gradient('gold', ['#8d512a', '#d99b4d', '#ffe4a1', '#c68944']) +
    gradient('blue', ['#0d1821', '#172d38', '#284857']) +
    gradient('hair', kind === 'elder' ? ['#625d5b', '#c2b9a4', '#fff3d4'] : ['#0f141d', '#20242e', '#41404a']) +
    gradient('skin', ['#a0482b', '#e39763', '#ffdaa3', '#fff0cd']) +
    '<radialGradient id="@glow"><stop stop-color="#fff9a2"/><stop offset=".35" stop-color="#ffbd42" stop-opacity=".6"/><stop offset="1" stop-color="#ff9433" stop-opacity="0"/></radialGradient></defs>';
}

function leg(near, kind) {
  const sea = kind === 'keeper', wrapped = kind === 'fisher' || kind === 'traveler';
  const boot = path(ink, 'M78 215L95 214L98 225Q103 229 112 228Q118 226 116 233Q113 240 78 238L76 233Z', ink, 2)
    + path('#374651', 'M78 218L92 217L94 224Q91 224 87 228L78 229Z')
    + line(sea ? '#eab546' : '#b49365', 'M77 234Q109 237 115 231', 2)
    + line('#7e8987', 'M100 228Q106 231 113 229');
  const shin = path(blue, 'M74 178Q71 192 76 198L77 221L96 220L99 187L94 177Z', ink, 2)
    + (wrapped
      ? path('#c9b89c', 'M74 190L99 188L96 215L77 215Z', ink)
        + line('#796459', 'M76 194L98 198M76 203L98 195M77 209L96 202M78 203L96 209M78 213L96 207', 1.8)
      : path('#141d26', 'M75 196L97 194L95 219L78 221Z')
        + line('#475462', 'M78 200L79 214M94 199L91 209', 1.5))
    + line(sea ? '#e9b64b' : '#985d37', 'M74 194L98 191M77 216L96 215', 2)
    + group('foot', boot);
  const thigh = path(blue, 'M71 138L103 134L98 176L103 181L97 190L78 193L70 186L73 179Z', ink, 2)
    + path(ink, 'M70 185L94 188L75 189M76 163L81 174L99 168L81 180Z')
    + line('#557078', 'M96 164L93 178L100 181');
  return group(near ? 'near' : 'far', thigh + group('shin', shin));
}

function face(kind) {
  const woman = kind === 'keeper', old = kind === 'elder';
  const beard = old || kind === 'king' || kind === 'envoy';
  const profile = woman
    ? 'M84 56L85 72L77 79L103 90L104 69Q114 71 115 65L115 59L119 57Q116 53 115 49L116 36L95 25L78 33Z'
    : 'M84 56L85 72L77 79L103 91L105 72Q117 73 117 68L117 60L122 58L116 50L117 37L103 24L78 33Z';
  const cheek = path(skin, profile, ink, 1.9)
    + path('#b96645', woman ? 'M96 63L108 69L103 72Z' : 'M86 51L105 71L113 72L103 79L92 74Z')
    + path(woman ? '#f1a675' : '#d8835c', 'M105 56L112 54L110 58L100 60Z')
    + line('#934834', woman ? 'M114 62Q111 63 109 61' : 'M116 59L113 59M116 63L110 63', 1.3)
    + path(ink, woman ? 'M100 45Q108 40 113 45Q108 43 100 45Z' : 'M100 41L115 45L112 47L104 45Z')
    + group('blink', path(ink, woman ? 'M102 46Q105 48 109 47L113 49Q111 54 108 52L107 49Z'
      : 'M104 48Q109 47 114 49Q111 56 108 51Z') + oval(111, 50, .85, .8, '#fff4d4'));
  const locks = path(hair, 'M73 64Q69 52 69 41Q68 21 94 19Q113 18 118 36L111 32L115 38Q106 37 100 32Q103 41 96 48L94 60L88 57Q83 57 81 69Z', ink, 2)
    + path(hair, 'M89 32Q82 52 84 62L76 72L77 63L70 69Q77 49 72 44Z')
    + line(old ? '#f6e6c9' : '#616069', 'M72 42Q79 23 100 24M78 49Q82 36 91 33M74 54L72 60M107 30L115 34')
    + path(skin, 'M93 51Q87 44 85 50Q84 57 92 58', ink, 1.4)
    + line('#9d4b39', 'M91 52Q87 49 88 54');
  const whiskers = !beard ? '' :
    path(hair, old ? 'M95 54Q103 64 117 67Q127 84 113 102L114 91L108 97Q110 83 98 76Z'
      : 'M98 56Q108 68 117 67Q121 76 115 85L113 80L111 83Q110 71 98 66Z', ink, 1.5)
    + path(hair, 'M118 61Q111 60 104 65L104 68Q110 63 119 63Z')
    + line(old ? '#f9efde' : '#54545b', old ? 'M104 68Q116 78 113 90M117 76L118 85' : 'M103 65Q115 72 114 78');
  return group('head', cheek + locks + whiskers + headdress(kind));
}

function headdress(kind) {
  if (kind === 'keeper') return path(silk, 'M71 82Q51 69 63 39Q72 11 99 18Q118 20 126 37L112 35Q96 38 90 51Q88 71 103 76L90 83Z', ink, 2.4)
    + path('#ad4923', 'M70 73Q71 32 112 26Q93 30 83 52Q78 65 93 75Z')
    + line('#ffed85', 'M68 38Q86 9 113 27M124 36Q105 30 93 47', 2)
    + path(hair, 'M93 42L113 34Q105 38 102 48L102 42Q97 56 102 65L96 59Q95 74 105 77L97 76Q79 61 93 42Z')
    + line('#ffe092', 'M64 49Q61 65 75 71');
  if (kind === 'fisher') return line('#dbba74', 'M84 42Q92 90 109 71L116 42', 1.6)
    + path('#69412b', 'M27 49Q75 36 153 36Q141 46 114 43L67 51Z', ink, 2)
    + path(gold, 'M26 48Q57 37 84 12L96 11Q124 29 155 36Q108 35 26 48Z', ink, 2)
    + repeat(15, i => line('#79452b', `M${87 + i * .53} 15Q${71 + i * 3} 29 ${41 + i * 7} ${45 - i * .69}`, .9))
    + line('#704129', 'M51 38Q103 30 128 31M62 31Q87 25 118 26', 1.4)
    + line(glint, 'M32 47Q112 35 153 36', 2)
    + path(blue, 'M79 17L86 9L96 9L104 16Z', ink);
  if (kind === 'king') return path(blue, 'M78 28L77 10L106 10L112 30Z', ink, 2)
    + path('#b02b20', 'M86 26L86 10L97 10L101 26Z')
    + path(gold, 'M73 25L112 24L113 31L75 32Z', ink)
    + path(ink, 'M53 5L129 4L137 10L59 13Z', ink, 2)
    + line(glint, 'M58 11L135 9M70 14L106 13', 1.5)
    + repeat(7, i => {
      const x = [60, 66, 72, 121, 126, 131, 136][i];
      return line('#6f432b', `M${x} 11L${x} 48`, 1.2)
        + repeat(6, j => oval(x, 15 + j * 6.4, 1.65, 2, j % 2 ? glint : '#b0ded1'));
    });
  if (kind === 'scribe') return path(blue, 'M72 37L73 18Q77 8 96 10L113 17L116 32L80 37L58 29L36 35L33 30L58 23Z', ink, 2)
    + line('#7ca1a5', 'M77 29Q74 12 89 12M38 30L58 26L69 30')
    + path('#24333d', 'M72 31L115 27L117 35L73 38Z', ink)
    + oval(107, 31, 4.5, 3, gold);
  const cap = kind === 'envoy';
  return path(hair, 'M73 28Q56 22 68 10Q80 1 91 16L91 23Z', ink, 2)
    + line(kind === 'elder' ? '#fff1ce' : '#6b6362', 'M68 20Q67 10 81 11')
    + path(gold, 'M56 15L97 18L96 20L55 18Z', ink, 1.1)
    + path(cap ? blue : red, 'M71 22L85 14L92 23L74 31Z', ink)
    + (cap ? path(blue, 'M72 28L76 10L91 7L110 23L115 32Z', ink, 2)
      + line(gold, 'M76 27L81 13L90 11L105 25M74 29L112 30', 2)
      + oval(92, 23, 3, 4, gold) : '');
}

function trailing(kind) {
  const mantle = ['envoy', 'king', 'traveler'].includes(kind);
  if (kind === 'keeper') return group('tail', path(hair, 'M75 58Q52 60 48 76Q44 90 24 84Q33 97 49 91L43 99Q64 90 63 78L78 69Z', ink, 2)
    + line('#865341', 'M71 64Q55 66 51 78Q47 89 35 89') + line(red, 'M56 65L66 75', 4));
  if (!mantle) return '';
  return group('tail', path(kind === 'king' ? '#852326' : blue, 'M85 75Q61 83 52 117Q41 163 12 168L26 172L16 181Q50 184 68 161L83 143Z', ink, 2.4)
    + path(ink, 'M67 99Q47 163 24 168Q45 165 54 150L39 175L71 155Z')
    + line(gold, 'M25 179Q61 164 70 119M21 170L35 169', 2));
}

function coat(kind) {
  const trim = colors[kind][3], oilskin = kind === 'keeper', short = oilskin || kind === 'fisher';
  const long = kind === 'king' || kind === 'envoy' || kind === 'scribe' || kind === 'elder';
  const hem = long ? 212 : oilskin ? 177 : short ? 164 : 187;
  const edging = kind === 'king'
    ? line(gold, 'M52 189Q66 187 63 179T59 178Q55 172 67 173Q72 174 75 181Q81 193 90 181Q99 169 101 180Q97 187 93 181M106 171L117 185L112 188L105 179', 1.8)
    : oilskin ? path('#d7881d', 'M65 137L86 141L80 157L60 154Z', '#77442a', 1.4)
      + line('#fee69a', 'M65 142L84 146', 2) + oval(75, 146, 1.8, 1.8, ink) : '';
  const skirt = path(blue, `M65 120L102 122Q104 160 126 ${hem - 4}L94 ${hem - 2}L87 ${hem - 15}L73 ${hem + 3}L44 ${hem - 1}Z`, ink, 2.4)
    + group('hem', path(silk, `M65 119L105 114Q102 140 126 ${hem - 13}Q86 ${hem + 3} 34 ${hem - 9}Q59 147 65 119Z`, ink, 2.4)
      + path(ink, `M62 128L43 ${hem - 13}Q57 ${hem - 17} 76 129L66 ${hem - 17}L84 132L97 ${hem - 17}L88 126Z`)
      + path(trim, `M41 ${hem - 21}Q74 ${hem - 8} 122 ${hem - 23}L126 ${hem - 13}Q86 ${hem + 3} 34 ${hem - 9}Z`, ink, 1.2)
      + line(gold, `M42 ${hem - 21}Q76 ${hem - 8} 122 ${hem - 23}M38 ${hem - 11}Q79 ${hem} 125 ${hem - 15}`, 1.8)
      + line(oilskin ? '#ffdc6f' : gold, `M103 129Q107 150 119 ${hem - 25}`, 1.6)
      + edging);
  const body = path(silk, 'M64 126Q68 115 62 97Q58 79 78 71L105 75Q119 82 115 101L107 123L94 134Z', ink, 2.3)
    + path('#181e27', 'M65 95L93 100L108 89L104 102L83 110L107 109L103 116L65 123Z')
    + path('#f1dab0', 'M78 74L84 68L105 83L108 74L111 80L104 94Z', ink)
    + path(trim, 'M61 77L78 71L106 92L103 100L73 88Z', ink)
    + line(gold, 'M77 73L104 94M111 83L104 99L76 118', 2);
  const sash = path('#312022', 'M62 119Q86 122 107 114L108 127Q81 136 59 130Z', ink, 2)
    + line(gold, 'M65 121L87 122L107 117M61 128Q84 132 108 125', 1.5)
    + path(gold, 'M92 119L104 116L104 126L92 129Z', ink)
    + path('#248078', 'M95 122L101 120L101 124L96 126Z');
  const charm = group('charm', line('#be592d', 'M92 129L86 147L87 162', 2)
    + path(red, 'M87 156L92 173L81 172Z', ink, 1.3)
    + oval(86, 149, 7, 7, gold) + oval(86, 149, 5.3, 5.3, '#6ac2a4') + oval(86, 149, 2.1, 2.1, '#1d4042')
    + line(glint, 'M82 148L84 145', 2));
  return skirt + body + sash + (short ? '' : charm);
}

function pack(kind) {
  if (kind === 'fisher') return path(gold, 'M64 105L60 149L31 155L22 118Z', ink, 2.5)
    + repeat(6, i => line('#754327', `M${26 + i * 1.5} ${124 + i * 5}l30 -8`, 1.6))
    + repeat(5, i => line('#673a25', `M${27 + i * 6} 116l8 36`, 1.25))
    + path('#b88d52', 'M19 114L63 103L65 111L21 122Z', ink, 2.3)
    + line(glint, 'M23 116L61 106', 2) + line('#462929', 'M23 113Q36 89 69 90', 3);
  if (kind === 'traveler') return path('#80472a', 'M64 81L66 136L46 136L39 92Z', ink, 2)
    + path(gold, 'M27 91Q24 85 30 80L65 69L70 87L33 101Z', ink, 2)
    + oval(32, 91, 7, 10, '#8e4c2a') + oval(32, 91, 4, 6, gold)
    + line('#53271e', 'M42 78L49 98M54 73L61 91', 4);
  return '';
}

function scarf(kind) {
  if (!['traveler', 'envoy', 'keeper'].includes(kind)) return '';
  const color = kind === 'keeper' ? '#163e4a' : red;
  return group('ribbon', path(color, 'M79 71Q54 69 47 62Q34 50 10 57Q28 58 35 68Q44 78 80 82Z', ink, 1.5)
    + path(kind === 'keeper' ? blue : '#972523', 'M76 75Q50 90 15 70L21 81L10 83Q48 97 76 80Z', ink, 1.4)
    + line(kind === 'keeper' ? '#5c8892' : '#ff8555', 'M65 74Q47 71 42 63Q31 55 18 57', 1.8))
    + path(color, 'M71 67L106 74L112 83L102 89L67 78Z', ink, 2)
    + line(kind === 'keeper' ? '#6d9090' : '#fe9259', 'M74 70L105 77M82 79L102 85', 1.8);
}

function lantern() {
  return group('light', oval(119, 163, 47, 47, 'url(#@glow)')
    + line(ink, 'M110 147Q110 125 119 129Q127 126 128 147', 3)
    + path('#ffe387', 'M107 149L131 149L128 175L109 175Z', ink, 2.5)
    + oval(119, 162, 6, 10, '#fffedf')
    + line('#713a22', 'M113 152L114 174M125 152L124 174', 1.7)
    + path(blue, 'M105 151L111 143L126 143L133 151ZM109 173H129L132 179H106Z', ink, 2)
    + line(glint, 'M108 150L129 150M113 177L129 177', 1.4));
}

function prop(kind) {
  if (kind === 'keeper') return lantern();
  if (kind === 'envoy' || kind === 'scribe') {
    return path('#ebd3a0', 'M104 142L126 102L136 106L114 148Z', ink, 2)
      + line(gold, 'M125 101L138 107M104 141L115 148', 4)
      + line('#a93224', 'M116 119L126 124M128 122Q136 128 133 140', 3)
      + oval(129, 124, 3.4, 3.4, gold)
      + line('#fff0cb', 'M128 105L121 118', 2);
  }
  if (kind === 'elder') return path('#926038', 'M130 236L126 140L130 90L124 81Q127 68 140 74Q151 77 142 86L136 85L138 79L133 80L136 91L132 140L135 235Z', ink, 2)
    + line(gold, 'M128 120L131 94M127 101L136 102M127 106L135 107', 1.5);
  return '';
}

function arm(kind) {
  const broad = ['envoy', 'king', 'scribe', 'elder'].includes(kind);
  const king = kind === 'king', elder = kind === 'elder';
  const cuff = colors[kind][3];
  const sleeve = broad
    ? path(silk, 'M88 84Q70 71 58 94L43 143Q40 162 58 166Q83 167 112 145L108 111Q83 118 83 111Q97 92 88 84Z', ink, 2.3)
      + path('#15222c', 'M58 114Q80 98 82 88Q82 108 69 120L81 114Q81 126 60 131L86 129L48 152Q45 143 58 114Z')
      + path(cuff, 'M91 114L108 110Q118 120 115 145L99 155Q103 134 91 114Z', ink, 2)
      + line(gold, 'M91 115Q103 134 99 154M105 111Q114 127 111 145M52 112Q64 75 84 83', 2)
      + line(gold, 'M98 121L104 124L101 131L107 135L105 142L110 145', 1.6)
      + line('#7f8682', 'M58 150Q73 150 90 135M55 139L68 136')
    : path(silk, 'M88 88Q74 72 62 90L56 121L62 134Q66 142 105 141L110 121L82 115Q93 94 88 88Z', ink, 2.5)
      + path(colors[kind][0], 'M60 118L78 107L71 119L81 116L75 128L82 122L102 138L66 134Z')
      + path(cuff, 'M92 117L109 120L105 141L87 140Z', ink)
      + line(gold, 'M94 119L90 138M104 121L101 139M63 93Q76 77 86 89', 2)
      + line(kind === 'keeper' ? '#ffe48e' : gold, 'M60 103L84 110M59 108L84 114', 2);
  const hand = path(skin, 'M101 126L111 125L119 121L126 123L127 131L123 137L113 138L102 135Z', ink, 1.9)
    + line('#8b4429', 'M117 124L123 127L119 130L114 129M125 133L120 133', 1.2);
  const emblem = king ? oval(71, 107, 14, 15, ink)
    + oval(71, 107, 12, 13, gold) + oval(71, 107, 10.5, 11.5, '#7f1c22')
    + path(gold, 'M79 98L71 104L70 100L75 96L67 99L66 106Q58 111 68 116Q64 110 74 111L70 114L79 111Q80 106 71 107Z')
    + line(gold, 'M75 89Q60 90 54 105M60 130L71 126L78 128L87 119', 1.8) : '';
  return group('arm', prop(kind) + (king ? '' : `<g transform="translate(${elder ? 8 : 0} 0)">${hand}</g>`) + sleeve + emblem);
}

export function actor(kind = 'traveler') {
  if (!Object.hasOwn(colors, kind)) kind = 'traveler';
  const rear = group('rear', path(colors[kind][0], 'M99 80Q114 83 121 111L128 137L112 144L92 117Z', ink, 2)
    + line(gold, 'M111 139L126 133', 1.5)
    + path(skin, 'M116 142L126 138L131 146L130 151L123 153L119 150Z', ink, 1.8)
    + line('#894630', 'M125 152L125 148M128 151L128 147'));
  const upper = group('body', trailing(kind) + rear + coat(kind) + pack(kind) + face(kind) + scarf(kind) + arm(kind));
  const shadows = oval(90, 236, 52, 4, '#0c121e42') + oval(90, 237, 32, 2.8, '#090e1a77');
  const layers = group('stride', leg(false, kind) + leg(true, kind) + upper);
  return `<svg class="ink-actor ia-${kind}" viewBox="0 0 180 240" width="180" height="240" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${paints(kind)}${shadows}${layers}</svg>`
    .replaceAll('@', `ink${++instance}-`);
}

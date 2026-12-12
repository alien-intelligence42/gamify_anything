// Small hand-drawn stage props. All stand on y=115 of a 120-unit square.
// Paint servers are private to each instance, including repeated props.
const ink = '#35251f', gold = '#ffd68a', pine = '#263e34';
const path = (d, fill, stroke = ink, width = 1.5) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" fill-rule="evenodd"/>`;
const line = (d, color = ink, width = 1) => path(d, 'none', color, width);
const wash = (d, color) => path(d, color, 'none');
const oval = (x, y, rx, ry, fill, edge = 'none', width = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${edge}" stroke-width="${width}"/>`;
const dot = (x, y, r, ...paint) => oval(x, y, r, r, ...paint);
const turn = (angle, x, y, art) => `<g transform="rotate(${angle} ${x} ${y})">${art}</g>`;
const times = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const mirror = art => art + `<g transform="translate(120) scale(-1 1)">${art}</g>`;
const pulse = (art, duration = 3) => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? art :
  `<g>${art}<animate attributeName="opacity" values="1;.42;1" dur="${duration}s" repeatCount="indefinite"/></g>`;
const glow = (x, y, size, color = '@light') => pulse(dot(x, y, size, color));
const spark = (x, y, r) => pulse(wash(`M${x} ${y-r}q0 ${r} ${r} ${r}q-${r} 0 -${r} ${r}q0 -${r} -${r} -${r}q${r} 0 ${r} -${r}`, '#fffcef'), 2.6);

// Pigments are ordered from the lit edge at upper left to the dark underside.
const pigments = {
  wood: ['#b96d37', '#783c23', '#3f241d'],
  red: ['#f1975e', '#b73c23', '#6c1818'],
  brass: ['#fff1a7', '#dd9e45', '#794628'],
  silk: ['#fff7d8', '#efce8b', '#b67b41'],
  jade: ['#acfff1', '#36b391', '#07594f'],
  leaf: ['#c6cc62', '#52804d', '#1a4840'],
  blossom: ['#fff0dd', '#ffb6ac', '#ca5260'],
  slate: ['#c0c3a8', '#74877e', '#363f4e'],
  blue: ['#8ab6c2', '#356580', '#182f43'],
  steel: ['#6f8792', '#394956', '#162330'],
  shadow: ['#180e15ae', '#22182077', '#180e1500'],
  light: ['#fff6adfc', '#ffbe3960', '#ffaf1700'],
  aura: ['#ccfffaed', '#41eeff6f', '#53fcff00'],
};
const radial = ['shadow', 'light', 'aura'];

function jade() {
  return [
    mirror(path('M31 89L22 102 17 115H30L34 106 48 99Z', '@red') +
      line('M21 112H28L32 105', gold, 1.4)),
    path('M20 95H100L108 103 104 109H16L12 103Z', '@wood'),
    line('M15 103H105M25 99H95', '@brass', 2),
    path('M25 90Q60 80 95 90L91 97H29Z', '@red'),
    path('M60 7a43 43 0 1 0 .1 0ZM60 36a14 14 0 1 0 .1 0Z', '@jade', '#154844', 2.6),
    dot(60, 50, 39, 'none', '#f5fdc5', 1.5),
    dot(60, 50, 17, 'none', '#dffff3', 1.8),
    dot(60, 50, 36, 'none', '#136553', 1),
    times(12, i => turn(i * 30, 60, 50,
      line('M53 22Q55 15 61 17C69 20 63 30 58 25Q56 21 60 21', '#1f785d', 2) +
      line('M53 21Q55 14 61 16C69 19 63 29 58 24Q56 20 60 20', '#e9ffc1', 1.25) +
      dot(64, 29, 1.25, '#bdf8ca'))),
    wash('M20 52Q18 29 41 15L69 10 43 31 38 45Z', '#edfff534'),
    mirror(path('M27 74Q20 80 31 94L43 97 48 89Q42 76 35 85L39 90Q29 86 31 76Z', '@brass')),
    path('M51 100L60 94 69 100 60 105Z', '@brass'), dot(60, 100, 2.8, '@jade', pine),
    spark(34, 23, 7),
  ].join('');
}

function map() {
  return [
    mirror(path('M23 23L34 22 21 114H10Z', '@wood') + path('M26 36L33 33 43 107H34Z', '@wood') +
      line('M17 103L22 61M31 68L35 94', '#e1a766', 1.4)),
    path('M18 77L105 75 111 83 8 85Z', '@wood'),
    path('M23 17L96 14 111 81Q87 78 69 82T12 83Q23 47 23 17Z', '@silk'),
    line('M28 22L92 20 104 76 19 79Z', '#98592d', 1),
    line('M46 23L40 75M74 22L80 76M25 49L97 48', '#8c592243', 1.6),
    wash('M26 53L35 36 39 40 46 29 52 35 57 31 66 44 51 42 42 53Z M55 71L66 58 69 62 80 49 95 66Z', '#61816e'),
    line('M27 53L35 36 39 40 46 29 49 40M43 50L47 42M58 71L66 58 69 62 80 49 85 65', '#503f29'),
    line('M67 23Q77 31 64 41T52 55Q59 60 44 63T37 76', '#619ba1', 3),
    `<path d="M29 61Q49 68 59 49T87 32" fill="none" stroke="#a32f22" stroke-width="2" stroke-dasharray="3 4"/>`,
    dot(29, 61, 3, '#a53322'), dot(87, 32, 4, '@red', '#872019'), glow(87, 32, 11),
    path('M13 11L103 8 105 17 12 21Z', '@wood'),
    path('M17 10L99 7 99 17 18 20Z', '@silk'),
    line('M20 13L97 10', '#ffedb8', 2),
    path('M6 83L112 81 113 90 7 93Z', '@wood'),
    path('M14 81L105 79 105 91 14 94Z', '@silk'),
    line('M17 85L102 83', '#ffe6b0', 2),
    line('M27 82L27 93M92 80L92 90', '#af4020', 4),
  ].join('');
}

// A carved writing stand shared by the letter and the bound volume.
function desk() {
  return [
    mirror(path('M15 83L35 85Q21 100 31 110L27 115H13Q20 105 15 83Z', '@wood') +
      line('M18 111Q22 108 20 94', '#c38b4c', 1.8) +
      path('M25 85L50 90Q38 91 27 102L20 99Z', '@red')),
    path('M8 74L20 60H98L114 73 112 83Q60 88 9 83Z', '@wood'),
    path('M8 74L20 60H98L114 73Q66 78 8 74Z', '#ae6839'),
    line('M11 77Q62 81 111 76M27 84H89', '@brass', 1.8),
    dot(60, 81, 3, '@brass', ink),
  ].join('');
}

function letter() {
  return desk() + [
    path('M23 19Q23 7 39 10L89 13Q99 15 95 26L87 56Q84 64 94 70L40 73 16 65Z', '#af783e'),
    path('M22 21Q16 15 26 10L80 12Q94 17 90 27L83 56Q81 62 91 66L34 70Q13 69 15 60Z', '@silk'),
    line('M26 23L83 25 77 59 23 60Z M21 41L85 44', '#bb8e53'),
    line('M25 17Q86 20 88 23M24 35L81 38', '#fff1c4', 2),
    wash('M17 20L24 13 78 15Q87 15 88 22Q34 18 17 20', '#fff3cf'),
    path('M18 56Q29 58 24 65H79Q78 72 70 73L22 75Q9 69 18 56Z', '@silk'),
    oval(20, 65, 5, 8, '@silk', ink), oval(21, 66, 2.5, 4.5, '#ab703e'),
    path('M34 43L43 54 51 32 55 51 62 47 57 29Z', '@red', '#89321e'),
    dot(46, 38, 10, '@red', '#872721'), dot(46, 38, 7, 'none', '#ffaf63', 1.5),
    wash('M41 39L46 33 51 38 46 43Z', '#ffca78'),
    oval(95, 63, 11, 5, '@steel', ink),
    path('M89 48H103L105 61Q94 66 86 61Z', '@steel'),
    oval(96, 48, 8, 3, '#24242b', '@brass', 2),
    line('M95 47L109 17', ink, 5), line('M96 46L109 17', '@brass', 2.5),
    spark(42, 32, 4),
  ].join('');
}

function book() {
  return desk() + [
    path('M12 21Q32 11 60 23 84 13 109 19L114 69Q73 67 60 76 39 70 7 70Z', '@blue'),
    mirror(path('M60 27Q39 14 18 20L11 63 14 68Q39 64 60 74Z', '@silk') +
      path('M60 25Q41 8 19 16L14 59Q39 55 60 70Z', '@silk') +
      line('M14 63Q38 59 57 70M22 20Q43 15 55 27', '#ac7947', 1.2) +
      line('M28 27L25 52M35 26L32 54M42 28L40 54M49 31L48 58', '#a9763f66', 1.2)),
    wash('M58 26L63 24 61 70Z', '#7e552e88'),
    path('M73 19L81 16Q74 51 88 85L82 81 77 87Q67 58 73 19Z', '@red', '#7f331c', 1),
    line('M77 21Q72 55 82 75', '#ffca68', 1),
    pulse(wash('M18 51Q38 47 57 61L57 67Q33 54 14 60Z', '#fff9c4c9')),
  ].join('');
}

function boat() {
  return [
    path('M5 92Q51 96 113 84L108 95Q76 116 16 107Z', '@wood'),
    path('M6 90Q45 85 114 79L110 88Q42 99 11 96Z', '#49291c'),
    path('M42 89Q47 51 64 51L89 49Q103 56 102 87Z', '@wood'),
    times(5, i => line(`M${63+i*6} ${52-i*.5}q11 10 11 35`, '#edb360', 2)),
    path('M41 90Q44 53 58 52Q74 54 74 89Z', '#392921', '#261a15', 2),
    line('M41 90Q44 53 58 52Q74 54 74 89', '#dba354', 3),
    line('M44 88Q48 57 58 56Q69 60 70 87', '#94623a', 1.6),
    wash('M47 87Q51 73 57 76L64 87Z', '#b7602d'),
    path('M3 81Q11 99 114 77L106 94Q75 112 19 108L8 101Z', '@wood'),
    line('M5 84Q22 101 112 80', gold, 2.8),
    line('M11 96Q42 106 107 89M29 105Q79 106 98 95', '#e0954e', 1.5),
    line('M30 90L35 107M82 88L78 103M89 86L86 101', '#42281a', 3),
    line('M22 90L49 9M35 26L63 32', '#42281a', 4),
    line('M21 90L48 9M35 25L63 31', '#d79a51', 1.5),
    path('M47 12Q66 8 72 17L99 9Q94 19 78 24T45 20Z', '@red'),
    line('M46 16Q66 14 71 20', '#ed9a48', 1),
    line('M38 28L33 42', ink, 1.5), dot(32, 48, 7, '@red', ink), glow(32, 48, 13),
    line('M28 41L37 42M26 54L34 56', ink, 2),
    wash('M0 107Q46 113 118 99L104 108Q70 122 2 113Z', '#32666aca'),
    pulse(line('M8 110Q53 119 115 103M36 116Q65 119 93 111', '#c9e8d7', 2), 3.5),
  ].join('');
}

const leaf = (x, y, angle, color = '@leaf') => turn(angle, x, y,
  path(`M${x} ${y}q-9 -7 -2 -14q10 4 2 14Z`, color, pine, .7) +
  line(`M${x} ${y}q-2 -5 -1 -9`, '#ccd47ba0', .85));
const vine = (x, y) => `<g transform="translate(${x} ${y})">` +
  line('M0 0Q-5 11 3 15T-1 36Q-5 41 3 47', pine, 2.2) +
  line('M1 0Q-4 11 4 15T0 36', '#94b154', 1) +
  leaf(0, 11, -70) + leaf(3, 14, 68) + leaf(4, 26, 113) +
  leaf(0, 34, -79) + leaf(-1, 37, 149) + '</g>';

function coil() {
  const strand = d => line(d, pine, 9) + line(d, '#849647', 5) + line(d, '#e6ce76', 1.6);
  const sprig = (x, y, angle) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(2)">` +
    leaf(0, 0, 0) + line('M-1 -4L-3 -7M-1 -6L1 -9', '#c3d779', .7) + '</g>';
  return [
    strand('M24 74C-4 97 13 117 26 107S17 88 16 97'),
    strand('M92 64C91 110 38 128 22 91C3 50 76 23 92 64Z'),
    strand('M97 61C101 98 31 121 19 78C3 37 79 12 97 61Z'),
    strand('M101 55C111 96 37 107 19 69C6 29 89 13 101 55Z'),
    strand('M72 88C112 79 79 29 53 25Q41 23 38 34'),
    sprig(61, 29, 56), sprig(57, 28, -47),
    sprig(31, 79, -51), sprig(31, 80, -106),
    sprig(84, 91, 72), sprig(84, 93, 137),
    line('M64 86Q75 93 72 106M70 84L81 100', pine, 6),
    line('M64 86Q75 93 72 106M70 84L81 100', '#b7c75c', 3),
  ].join('');
}

function peachBough(x, y, scale) {
  const flower = (dx, dy, size) => `<g transform="translate(${dx} ${dy}) scale(${size})">` +
    path('M0 -4C-8 -11 -10 -2 -5 0C-12 5 -4 11 0 5C5 12 11 4 5 1C13 -4 5 -10 3 -5C4 -12 -5 -10 0 -4Z', '#ffe3ca', '#bd4851', .8) +
    dot(0, 0, 3, '#d95362') + dot(0, 0, 1.4, gold) + '</g>';
  return `<g transform="translate(${x} ${y}) scale(${scale})">` +
    path('M-23 5Q-29 -5 -17 -5Q-11 -14 -5 -10Q5 -17 13 -8Q22 -10 23 -4Q32 2 24 6Q22 12 12 9Q4 15 -3 10Q-13 14 -17 9Z', '@blossom', '#893845') +
    line('M-18 5Q-1 -3 8 6L21 -2M6 5L3 -6', '#7e3835', 1.6) +
    flower(-13, -1, .76) + flower(-3, 3, .53) + flower(3, -5, .67) + flower(18, -1, .72) +
    dot(9, 6, 2, '#ffb594') + dot(-20, 6, 2, '#e76065') + '</g>';
}

function tree(peach = false) {
  const bough = peach ? peachBough : (x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale})">` +
    path('M-25 2Q-26 -8 -14 -7Q-8 -19 4 -13Q17 -15 18 -6Q31 -4 29 4L24 6Q18 11 8 7Q-2 16 -14 10Q-21 11 -25 2Z', '@leaf', pine) +
    wash('M-25 5Q-16 -3 -7 3 2 -1 6 4 9 0 19 2L27 4Q18 11 9 7Q-2 14 -13 9L-22 8Z', '#133e32ba') +
    line('M-20 -4Q-16 -9 -10 -7M-9 -9Q-6 -14 1 -12M2 -8L6 -11 12 -9M-12 -2L-6 -4', '#e8d980', 1.4) +
    line('M-20 4L-13 2M-19 7L-13 3M-13 6L-10 3M-8 8L-5 4M-1 1L3 -3M4 1L9 -4M10 1L13 -1M16 4L21 0', '#9fae55', 1.2) +
    oval(-6, -5, 2, 2.5, '#ffcfaa') + dot(14, -4, 2.3, '#ea805d') + dot(10, -1, 1.7, '#fdb890') + '</g>';
  return [
    bough(23, 49, .8), bough(83, 50, .9),
    path('M14 114Q37 102 40 89T39 68L17 49 29 49 48 59Q67 54 59 39L44 25 54 24 66 32 84 10 90 14 71 39 72 54Q90 49 96 35L104 37Q99 58 68 68C48 83 55 103 88 111Q69 116 54 110L58 116H32L41 107Z', '@wood'),
    wash('M25 111Q47 96 45 78T30 58Q57 69 64 42 70 58 53 72Q42 87 50 101L42 95Z', '#d99551'),
    line('M43 111Q52 98 46 88M55 102Q44 86 66 66L87 55M49 70Q70 57 64 35L55 26M48 65L37 61', '#482820', 1.5),
    line('M33 96Q60 95 59 80Q29 72 51 65T63 39', pine, 5),
    line('M33 95Q60 94 59 79Q29 71 51 64T63 38', '#a1ab53', 2),
    leaf(44, 92, -81), leaf(49, 92, 97), leaf(46, 74, -80),
    peach ? leaf(92, 53, 123) + leaf(24, 49, -134) : vine(87, 35) + vine(23, 43),
    turn(-9, 83, 23, bough(83, 23, 1.15)), turn(16, 43, 24, bough(43, 24, 1.07)),
    turn(-10, 26, 35, bough(26, 35, .9)), turn(6, 64, 36, bough(64, 36, .97)),
    leaf(29, 111, -52), leaf(34, 109, 22), leaf(71, 111, 52),
    peach ? [[19,72], [86,85], [104,62], [17,110], [61,104], [81,111], [26,115], [92,113]]
      .map(([x, y], i) => turn(i * 47, x, y, oval(x, y, 4.2, 2.3, '@blossom', '#b94950', .5))).join('') : '',
  ].join('');
}

function grain() {
  const ear = turnAngle => turn(turnAngle, 67, 88,
    line('M67 91Q72 54 66 20', '#8a5622', 2.5) +
    times(5, i => {
      const y = 17 + 7*i, x = 65+i;
      return [-1, 1].map(sign => turn(sign*33, x, y,
        oval(x+sign*4, y, 3.3, 7, '@brass', '#854f20') +
        line(`M${x+sign*4} ${y-3}v-14`, '#ce8a34', 1))).join('');
    }));
  return [
    ear(-13), ear(8), ear(25),
    path('M38 45Q28 37 24 27L39 29 49 20 58 28 71 27 62 46Q94 56 92 101Q85 117 21 113Q5 109 12 91Q15 59 38 45Z', '@silk'),
    wash('M65 52Q84 64 85 88L82 97Q73 100 77 104Q43 117 15 103Q18 115 68 112L87 108 92 97Q91 62 65 52', '#ae6934'),
    line('M32 29L43 43M51 29L49 42M62 35L56 44M46 49Q20 64 25 88M55 48L62 77M69 63L80 93M21 99L34 102', '#aa7540', 1.6),
    times(7, i => line(`M28 ${68+4*i}l30 9M${31+4*i} 64l-6 35`, '#7c482924', 1.5)),
    path('M34 40L65 42 62 51 35 48Z', '@red'), line('M36 44L63 47', gold, 1.5),
    path('M59 45Q84 34 73 58L65 49 77 73 69 69 62 53 58 64 51 61Z', '@red'),
    path('M72 102Q79 94 89 95L109 90 115 111H76Z', '@silk'),
    times(19, i => {
      const x = 74+(i*11)%39, y = 94+(i*7)%19;
      return turn(32*i, x, y, oval(x, y, 3.5, 1.9, '@brass', '#91532a', .65));
    }),
    spark(53, 31, 5),
  ].join('');
}

function sign() {
  return [
    path('M50 12L56 5 66 10 70 115 53 114Z', '@wood'),
    line('M55 19L56 81 61 107M65 79L63 98', '#d79858', 1.8),
    path('M17 23L90 17 114 29 93 44 19 51 23 41Z', '@wood'),
    path('M17 23L91 17 114 29 93 40 19 47 23 41Z', '#c58d51'),
    line('M21 25L90 19 109 29M24 38L57 34M66 36L95 33M24 44L42 42', '#f4c883', 1.8),
    path('M5 68L26 51 99 57 95 69 99 82 28 84Z', '@wood'),
    path('M6 68L26 51 99 57 95 69 99 77 27 78Z', '#aa6b36'),
    line('M11 67L27 53 95 59M15 69L28 74 54 73M61 70L95 72', '#edb868', 1.8),
    path('M84 26L98 29 85 36 88 31Z M33 59L19 66 34 71 30 65Z', '@red'),
    dot(58, 30, 3, '@brass', ink), dot(59, 66, 3, '@brass', ink),
    line('M50 50Q59 55 69 48M52 88L69 86M52 84L69 90', gold, 2),
    vine(79, 51),
    path('M23 114L31 103 47 100 56 114Z M66 114L73 108 83 105 98 114Z', '@slate'),
    leaf(66, 113, 24), leaf(29, 111, -44),
  ].join('');
}

function radio() {
  return [
    line('M30 53L12 8M84 53L102 15', ink, 4),
    line('M30 52L12 8M84 53L102 15', '#dfd3af', 2),
    dot(12, 8, 3.6, '@brass', ink), dot(102, 15, 3.6, '@brass', ink),
    path('M36 53V29Q36 23 43 23H77Q84 23 84 29V53H78V32H42V53Z', '@wood'),
    mirror(path('M16 103L29 105V115H16Z', '@wood')),
    path('M6 48L18 37 101 36 114 46 115 104 104 111 9 110Z', '@wood'),
    path('M9 50L106 48 106 108 9 109Z', '@brass'),
    path('M13 53L102 51 102 105 13 105Z', '@wood'),
    line('M16 42H101L107 45M110 58V96', '#d88048', 2),
    dot(38, 78, 24, '@brass', ink, 1.5), dot(38, 78, 21, '#271d1e', ink),
    times(11, i => {
      const dy = (i-5)*3.5, half = Math.sqrt(383-dy*dy);
      return line(`M${38-half} ${78+dy}h${half*2}`, '#ab7551', 1.3);
    }),
    path('M66 58H99V77H66Z', '@brass'), path('M69 61H96V73H69Z', '#ffd995'),
    times(8, i => line(`M${72+i*3} 62v${i%3 ? 3 : 5}`)),
    line('M79 62V73', '#b62a1c', 2),
    [73, 92].map(x => dot(x, 91, 9, '@brass', ink) + dot(x, 91, 6, '@steel', ink) +
      line(`M${x} 90l2 -5`, '#ffe4ae', 1.6)).join(''),
    glow(76, 68, 14), dot(59, 57, 3, '@red', ink), glow(59, 57, 7),
  ].join('');
}

function shipRadio() {
  return [
    // A walnut desk set with a backlit tuning scale, brass dials and braided cord.
    path('M4 48Q4 40 11 37L23 30H75L86 38 86 100 76 110H8Z', '@wood', ink, 2),
    path('M5 47Q5 40 12 40L70 39Q76 39 76 46V109H6Z', '@wood'),
    line('M12 37L73 36 79 40V94M10 104H69', '#e09953', 2),
    path('M11 46L70 45V99H11Z', '@steel'),
    path('M16 54L65 53V70L16 71Z', '@brass'),
    path('M20 57L61 56V66L20 67Z', '#ffd68a'),
    times(12, i => line(`M${23+i*3.2} 57v${i%3 ? 3 : 5}`, '#793714')),
    line('M37 56V67', '#b41e15', 2), glow(37, 63, 16),
    [25,54].map(x => dot(x, 85, 11, '#182634', ink) + dot(x, 84, 8.5, '@brass', ink) +
      dot(x, 84, 5, 'none', '#724a22') + line(`M${x} 83l-1 -7`, '#4c321d', 1.8)).join(''),
    line('M69 92C88 100 49 110 59 114Q77 120 88 108', '#1a2023', 3.8),
    // Tilting grille on a brass yoke.
    oval(92, 109, 23, 7, '@steel', ink, 2),
    oval(92, 106, 17, 5, '@brass', ink),
    path('M86 48H98L96 93 102 105H81L88 93Z', '@steel'),
    line('M90 60V94', '#90a39d', 2),
    line('M86 72H98M86 92H98', gold, 4),
    line('M71 31V46Q71 61 92 61T114 46V31', ink, 7),
    line('M71 31V46Q71 61 92 61T114 46V31', '@brass', 4),
    turn(-8, 92, 29, path('M75 22Q75 5 92 5T109 22V39Q109 54 92 54T75 39Z', '@brass', ink, 2) +
      path('M79 24Q79 10 92 10T105 24V38Q105 49 92 49T79 38Z', '@steel') +
      times(6, i => line(`M80 ${17+i*5}H104`, '#f5ce88', 2)) + line('M92 10V49', '#e6b563', 4.5)),
    dot(71, 32, 4, '@brass', ink), dot(114, 32, 4, '@brass', ink), spark(81, 13, 4),
  ].join('');
}

function lamp() {
  return [
    line('M36 41C14 -4 101 -6 85 41', ink, 6),
    line('M35 38C19 -5 96 -3 85 38', '@brass', 2.6),
    path('M34 45H87L93 96 75 108H46L28 92Z', '@silk'),
    path('M34 45L43 48 48 103 28 92Z M78 47L87 45 93 95 73 101Z', '#e48332'),
    path('M38 33Q57 22 82 33L95 43Q78 51 25 44Z', '@steel'),
    path('M42 34L47 24 72 24 79 34Z', '@brass'),
    line('M49 30H70M35 40L82 41', '#ffcc62', 2),
    mirror(path('M28 44L35 45 32 92 24 98Z M40 46L45 47 48 101 42 99Z', '@steel') +
      line('M43 49L45 97M29 60L27 92', '#bc8540', 1.3)),
    path('M24 94Q61 103 96 94L86 105 92 112Q60 118 29 112L34 105Z', '@steel'),
    line('M32 110Q60 116 88 110M34 100Q60 105 86 100', '#e8b154', 2.2),
    glow(60, 69, 50),
    pulse(wash('M59 93C42 88 57 71 55 60Q64 64 62 78L66 70Q79 86 59 93Z', '#fffce0'), 1.7),
    dot(60, 107, 3.4, '@brass', ink),
  ].join('');
}

function box() {
  return [
    path('M15 66L8 24Q6 18 17 16L94 12Q103 13 102 20L110 62Z', '@blue'),
    path('M21 59L14 23 96 18 103 56Z', '#132c3f'),
    line('M20 25L94 21 99 51M17 17L93 13', '#9ec6cc', 1.5),
    path('M12 40L56 27 70 66 27 75Z', '@silk'),
    line('M15 42L42 51 56 29', '#a57348'), dot(42, 51, 5, '@red', ink),
    turn(-18, 79, 39, path('M61 20H98V67H61Z', '@silk') +
      path('M65 24H94V55H65Z', '@slate') + wash('M65 51L78 36 82 44 90 39 94 54H65Z', '#324347') +
      dot(85, 32, 4, gold)),
    path('M14 65L25 55 113 54 107 103 98 113 12 112 4 68Z', '@blue'),
    path('M9 67L96 63 98 110 14 109Z', '@blue'),
    line('M10 69L95 65 110 57M14 106L94 107M20 71V98', '#84bcca', 1.6),
    path('M5 67L22 66 22 72 13 73 14 82 8 83Z M81 64L99 63 111 54 111 69 96 78 91 78 91 70 82 70Z M13 96H20V105H28V112H13Z M88 98H98V113H81V106H88Z', '@brass'),
    path('M43 67H63V84L53 91 43 83Z', '@brass'),
    dot(53, 77, 3, ink), line('M53 77V83', ink, 3),
    line('M28 98L42 90M30 101L36 97M74 84L80 80', '#85b3c0', 1.3),
    spark(89, 67, 6),
  ].join('');
}

function gate() {
  return [
    path('M10 113V59A50 50 0 0 1 110 59V113Z', '#213331', pine, 2.3),
    wash('M25 111V58A35 35 0 0 1 95 58V111Z', '#0c2226'),
    glow(60, 86, 34, '@aura'),
    line('M28 112L92 112M38 105L81 105M46 99L74 99M52 94L69 94', '#a5d3ae', 2),
    mirror(path('M9 110L10 55 26 56 27 111Z', '@slate', pine) +
      path('M26 56L33 59V105L27 112Z', '#475557', pine) +
      path('M5 104L31 103 34 114H4Z M6 54H32V63H6Z', '@slate', pine) +
      line('M10 75L26 76 32 79M10 92L26 92 32 94', pine, 1.6) +
      line('M11 77L26 78M13 94H24M7 106H29M7 56H30', '#d9cba6', 1.7)),
    times(9, i => turn(-80+i*20, 60, 59,
      path('M51 10L69 10 65 28Q61 27 55 28Z', '@slate', '#233636', 1.3) +
      line('M52 11H67M53 13L56 26', '#ded4ae', 1.6))),
    path('M49 6H71L65 30H55Z', '@slate', pine),
    path('M54 14L60 8 66 14 60 22Z', '@brass', pine),
    vine(25, 26), vine(97, 35), leaf(36, 19, -61), leaf(43, 16, -83),
    leaf(101, 110, 26), leaf(103, 112, 70),
    spark(58, 59, 5), glow(58, 59, 12, '@aura'),
  ].join('');
}

function stone() {
  return [
    path('M8 111L14 92 25 88 35 73 29 63 37 43 25 31 38 15 67 9 82 20 77 39 91 48 94 63 83 77 89 92 101 98 109 113 72 115Z M51 34L60 23 68 25 63 35 55 41Z M49 65L67 52 79 57 74 69 59 74Z', '@slate', '#202e34', 2),
    wash('M28 29L46 22 62 11 39 16Z M31 61L47 46 40 70 36 72Z M17 92L47 84 59 76 31 82 26 89Z M36 93L72 84 56 101 14 108Z', '#c9d0ad'),
    wash('M41 32L57 25 50 35 55 42 65 37 57 49 43 42Z M44 56L54 51 67 52 48 65 59 74 49 70Z M82 24L70 40 84 55 88 69 78 78 89 92 84 77 93 63 91 48 77 39Z M62 86L74 75 70 91 83 102 49 107Z', '#314448'),
    line('M28 30L38 21 59 13M36 56L39 46 45 43M14 101L34 90M83 56L88 61 82 72M76 99L89 108', '#ffe8bd', 1.5),
    line('M38 29L50 26M37 60L41 56M71 20L76 26 71 33M67 77L55 91 47 93M30 108L45 104', pine, 1.2),
    path('M21 110Q14 101 23 100T35 95Q46 96 41 106Q29 103 21 110ZM26 28Q29 16 39 17Q45 10 55 13L62 8Q76 6 78 18Q46 16 26 28Z', '@leaf', pine),
    vine(39, 17), leaf(85, 113, 21), leaf(85, 111, 76), leaf(93, 112, 42),
    path('M61 88L66 79 72 86 67 94Z', '@jade', pine), glow(66, 86, 9, '@aura'), spark(67, 85, 4),
  ].join('');
}

function consoleProp() {
  const cyan = '#7ef4f6';
  return [
    path('M39 64H85L81 100 104 109 101 115H19L16 108 39 101Z', '@steel', '#152634', 2),
    path('M49 72H73V101H49Z', '#102a33', pine),
    line('M22 109H96M44 84V98M78 86V100', '#98afab', 1.6),
    times(4, i => line(`M53 ${82+4*i}h15`, i%2 ? '#315765' : cyan, 2)),
    path('M9 60L22 43 96 42 111 58 103 79H18Z', '@blue', '#182a36', 2),
    path('M9 60L22 43 96 42 111 58 102 63H16Z', '@steel'),
    oval(60, 53, 28, 6, '#102331', cyan, 1.4),
    line('M26 68H49M25 74H46M81 68H94', '#142834', 2),
    line('M26 68H35M82 68H94', cyan, 2),
    dot(63, 71, 3.5, '@brass', ink), dot(72, 71, 2.5, '@red', ink),
    wash('M34 54L42 20H78L87 54Z', '#72f9ff4a'),
    glow(60, 33, 33, '@aura'),
    turn(19, 60, 27,
      dot(60, 27, 21, '#1b5864ba', cyan, 2) +
      oval(60, 27, 11, 21, 'none', cyan) + oval(60, 27, 21, 7, 'none', cyan) +
      line('M60 6V48M44 14Q60 20 76 14M44 40Q60 34 76 40', cyan)),
    turn(-20, 60, 27, oval(60, 27, 35, 10, 'none', '#fff2af', 1.5)),
    spark(86, 12, 5), pulse(dot(51, 21, 3, 'white'), 1.7),
  ].join('');
}

const drawings = {
  jade, map, letter, boat, tree, peach: () => tree(true), vine: coil, grain, radio,
  'ship-radio': shipRadio, lamp, box, book, sign, gate, stone, console: consoleProp,
};
let serial = 0;

export function prop(kind) {
  const prefix = 'kj-prop-' + ++serial + '-';
  const used = new Set();
  const art = oval(60, 114, 59, 6, '@shadow') +
    (Object.hasOwn(drawings, kind) ? drawings[kind]() : book());
  const body = art.replace(/@(\w+)/g, (_, name) => {
    used.add(name);
    return `url(#${prefix}${name})`;
  });
  const defs = [...used].map(name => {
    const round = radial.includes(name);
    const tag = round ? 'radialGradient' : 'linearGradient';
    const stops = pigments[name].map((color, i) => `<stop offset="${i/2}" stop-color="${color}"/>`).join('');
    return `<${tag} id="${prefix}${name}" ${round ? '' : 'x2=".4" y2="1"'}>${stops}</${tag}>`;
  }).join('');
  return `<svg class="ink-prop" viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${body}</svg>`;
}

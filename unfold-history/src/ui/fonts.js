import xing from './fonts/Xing.woff2';
import song from './fonts/Song.woff2';
import xingLicense from './fonts/Xing-OFL.txt';
import songLicense from './fonts/Song-OFL.txt';

// esbuild embeds the subsets and notices in both the Pages and offline editions.
const sheet = document.createElement('style');
sheet.textContent = `/* Zhi Mang Xing
${xingLicense}
Noto Serif SC
${songLicense} */
@font-face{font-family:KaijuanXing;src:url("${xing}") format("woff2");font-display:swap}
@font-face{font-family:KaijuanSong;src:url("${song}") format("woff2");font-weight:525;font-display:swap}`;
document.head.append(sheet);

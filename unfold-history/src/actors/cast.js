// The people of Hongmen. Costume follows Qin–Han dress: cross-collared robes with dark borders,
// wide sleeves for officials, knee-length tunics, puttees and lamellar for soldiers.
// Shiji details used: 沛公「隆准而龙颜，美须髯」; 项籍「长八尺余」; 张良「状貌如妇人好女」;
// 范增 seventy years old; 樊哙 a dog-butcher turned bodyguard, huge and bearded.
export const CAST = {
  liubang: {
    id: 'liubang', name: '刘邦', title: '沛公',
    height: 1.76, robe: '#3d2b22', trim: '#0f0b09', belt: '#5a3b1c', skin: '#c08a6a', hair: '#1b1612',
    hat: 'liu', beard: 0.11, nose: 1.25, jaw: 0.55, age: 0.45, sleeve: 1.5, silk: true, geoKey: 'liubang',
  },
  zhangliang: {
    id: 'zhangliang', name: '张良', title: '子房',
    height: 1.72, robe: '#366176', trim: '#152638', belt: '#253141', skin: '#dca98c', hair: '#15111e',
    hat: 'jinxian', beard: 0, nose: 0.9, jaw: 0.3, age: 0.15, sleeve: 1.6, silk: true, browDark: 0.7, geoKey: 'zhangliang',
  },
  fankuai: {
    id: 'fankuai', name: '樊哙', title: '参乘',
    height: 1.86, girth: 1.18, belly: 0.03, robe: '#64362c', trim: '#211b17', belt: '#34261c', skin: '#b58669', hair: '#211b16',
    hat: 'ze', beard: 0.08, nose: 1.15, jaw: 0.85, age: 0.35, sleeve: 1.0, hem: 0.5, armour: true, stubble: true, geoKey: 'fankuai',
    trousers: '#33302b', puttee: '#79684f', plate: '#536068', cord: '#93422c', piping: '#d69958',
  },
  xiangyu: {
    id: 'xiangyu', name: '项羽', title: '项王',
    height: 1.92, girth: 1.12, robe: '#562a25', trim: '#191713', belt: '#806644', skin: '#c39a7c', hair: '#181715',
    hat: 'wuguan', plume: true, beard: 0.03, nose: 1.1, jaw: 0.8, age: 0.2, sleeve: 1.2, armour: true, plate: '#31393e', cord: '#ad7740', piping: '#e2bb70', geoKey: 'xiangyu',
  },
  xiangbo: {
    id: 'xiangbo', name: '项伯', title: '左尹',
    height: 1.74, robe: '#5a4630', trim: '#17110c', belt: '#3a2a18', skin: '#bf8c6e', hair: '#2a2420',
    hat: 'jinxian', beard: 0.07, nose: 1.05, jaw: 0.5, age: 0.6, sleeve: 1.5, silk: true, geoKey: 'xiangbo',
  },
  fanzeng: {
    id: 'fanzeng', name: '范增', title: '亚父',
    height: 1.68, robe: '#262a2c', trim: '#5c1410', belt: '#3a3020', skin: '#b88870', hair: '#d8d4cc',
    hat: 'jinxian', beard: 0.2, nose: 1.15, jaw: 0.35, age: 1, sleeve: 1.6, silk: true, browDark: 0.3, geoKey: 'fanzeng',
  },
  xiangzhuang: {
    id: 'xiangzhuang', name: '项庄', title: '项王从弟',
    height: 1.8, robe: '#6a1610', trim: '#120908', skin: '#c99878', hair: '#120e0b',
    hat: 'wuguan', beard: 0, nose: 1.0, jaw: 0.6, age: 0.05, sleeve: 1.0, hem: 0.5, armour: true, geoKey: 'xiangzhuang',
    trousers: '#2a1a16', puttee: '#3a2a22',
  },
  // rank and file
  guard: {
    id: 'guard', name: '楚卫士', height: 1.78, robe: '#51433a', trim: '#211c17', skin: '#b38b71', hair: '#201b16',
    hat: 'helmet', beard: 0, stubble: true, nose: 1.05, jaw: 0.6, age: 0.3, sleeve: 1.0, hem: 0.5, armour: true, geoKey: 'guard',
    trousers: '#35322b', puttee: '#5f5749', plate: '#4b5051', cord: '#44382b', base: 'holdJi',
  },
  soldier: {
    id: 'soldier', name: '楚兵', height: 1.74, robe: '#5a4636', trim: '#1a120c', skin: '#b5856a', hair: '#120e0b',
    hat: 'ze', beard: 0, stubble: true, nose: 1.0, jaw: 0.5, age: 0.25, sleeve: 1.0, hem: 0.5, geoKey: 'soldier',
    trousers: '#2a2420', puttee: '#4a4036',
  },
  escort: {
    id: 'escort', name: '汉骑从', height: 1.75, robe: '#2c2a26', trim: '#120f0c', skin: '#b5856a', hair: '#120e0b',
    hat: 'ze', beard: 0.04, nose: 1.0, jaw: 0.55, age: 0.3, sleeve: 1.0, hem: 0.5, armour: true, geoKey: 'escort',
    trousers: '#22201c', puttee: '#3a3630',
  },
};

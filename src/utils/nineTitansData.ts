export type NineTitanId =
  | 'founding'
  | 'attack'
  | 'colossal'
  | 'armored'
  | 'female'
  | 'beast'
  | 'jaw'
  | 'cart'
  | 'warhammer';

export interface NineTitanSpec {
  id: NineTitanId;
  nameTr: string;
  titleTr: string;
  /** Canonical anime height in meters (Colossal scaled slightly down to 34m in arena for camera framing). */
  canonicalHeightM: number;
  arenaHeightM: number;
  moveSpeed: number;
  skillNameTr: string;
  skillDescTr: string;
  primaryColorHex: number;
  accentColorHex: number;
  eyeColorHex: number;
  vfxColorHex: number;
  /** True for agile quadrupedal Titans (Jaw / Cart). */
  quadruped?: boolean;
}

export const NINE_TITANS: NineTitanSpec[] = [
  {
    id: 'founding',
    nameTr: 'Kurucu Titan',
    titleTr: 'Koordinatın Sahibi · Yıkım Formu',
    canonicalHeightM: 350,
    arenaHeightM: 48.0,
    moveSpeed: 0.9,
    skillNameTr: '10 Sur Devi Çağır & Koordinat Çığlığı',
    skillDescTr: 'Devasa iskelet formuyla 10 Sur Devi çağırır; Saldır, Dur, İleri ve Sıralan komutlarına uyar',
    primaryColorHex: 0xe6ddd0,
    accentColorHex: 0x9ef9ff,
    eyeColorHex: 0x99f2ff,
    vfxColorHex: 0x8ef5ff,
  },
  {
    id: 'attack',
    nameTr: 'Saldırı Titanı',
    titleTr: 'Özgürlük Avcısı',
    canonicalHeightM: 15,
    arenaHeightM: 15.0,
    moveSpeed: 3.1,
    skillNameTr: 'Öfke & Sertleşmiş Yumruk',
    skillDescTr: 'Alevli buhar aurası ve kristal yumruk şok darbesi',
    primaryColorHex: 0xe8b99e,
    accentColorHex: 0x62f2c8,
    eyeColorHex: 0x2df5a8,
    vfxColorHex: 0x3ef0b4,
  },
  {
    id: 'colossal',
    nameTr: 'Devasa Titan',
    titleTr: 'Yıkım Tanrısı',
    canonicalHeightM: 60,
    arenaHeightM: 32.0,
    moveSpeed: 1.2,
    skillNameTr: 'Yakıcı Buhar Patlaması',
    skillDescTr: 'Devasa kızgın buhar kubbesi ve itici şok dalgası',
    primaryColorHex: 0xb03a34,
    accentColorHex: 0xffa66b,
    eyeColorHex: 0xffe2ba,
    vfxColorHex: 0xff7f47,
  },
  {
    id: 'armored',
    nameTr: 'Zırhlı Titan',
    titleTr: 'Kırılmaz Kalkan',
    canonicalHeightM: 15,
    arenaHeightM: 15.2,
    moveSpeed: 3.4,
    skillNameTr: 'Sertleşmiş Hücum',
    skillDescTr: 'Toz ve kıvılcım duvarı kaldırarak omuz darbesi atar',
    primaryColorHex: 0xdcccb6,
    accentColorHex: 0x8f2424,
    eyeColorHex: 0xffd24a,
    vfxColorHex: 0xffb347,
  },
  {
    id: 'female',
    nameTr: 'Dişi Titan',
    titleTr: 'Kristal Savaşçı',
    canonicalHeightM: 14,
    arenaHeightM: 14.0,
    moveSpeed: 3.7,
    skillNameTr: 'Kristal Kalkan & Çağrı Çığlığı',
    skillDescTr: 'Mavi kristal sertleşme ve titreşimli çığlık halkaları',
    primaryColorHex: 0xc94a44,
    accentColorHex: 0x70ecff,
    eyeColorHex: 0x3ea8ff,
    vfxColorHex: 0x62d9ff,
  },
  {
    id: 'beast',
    nameTr: 'Canavar Titan',
    titleTr: 'Kaya Atıcısı',
    canonicalHeightM: 17,
    arenaHeightM: 17.0,
    moveSpeed: 2.3,
    skillNameTr: 'Kaya Yağmuru',
    skillDescTr: 'Parçalanmış dev kayaları ses hızında fırlatır',
    primaryColorHex: 0x5c3e2c,
    accentColorHex: 0x3b261b,
    eyeColorHex: 0xffa53b,
    vfxColorHex: 0xd9a066,
  },
  {
    id: 'jaw',
    nameTr: 'Çene Titanı',
    titleTr: 'Vahşi Pençe',
    canonicalHeightM: 5,
    arenaHeightM: 5.8,
    moveSpeed: 5.6,
    skillNameTr: 'Kristal Pençe Atılımı',
    skillDescTr: 'Yüksek hızda sıçrayarak beyaz pençe yarıkları açar',
    primaryColorHex: 0xd8c3a4,
    accentColorHex: 0xeadfb5,
    eyeColorHex: 0xffd95c,
    vfxColorHex: 0xfff0c2,
    quadruped: true,
  },
  {
    id: 'cart',
    nameTr: 'Taşıyıcı Titan',
    titleTr: 'Panzer Topçusu',
    canonicalHeightM: 4,
    arenaHeightM: 4.8,
    moveSpeed: 5.0,
    skillNameTr: 'Panzer Top Atışı',
    skillDescTr: 'Sırtındaki ikiz toplardan patlayıcı mermi salvosu atar',
    primaryColorHex: 0xc8a38d,
    accentColorHex: 0x454e56,
    eyeColorHex: 0x261d19,
    vfxColorHex: 0xff8c42,
    quadruped: true,
  },
  {
    id: 'warhammer',
    nameTr: 'Savaş Çekici Titanı',
    titleTr: 'Beyaz Çekiç',
    canonicalHeightM: 15,
    arenaHeightM: 15.4,
    moveSpeed: 2.6,
    skillNameTr: 'Kristal Mızrak Tarlası',
    skillDescTr: 'Yerden keskin beyaz-mavi kristal kazıklar yükseltir',
    primaryColorHex: 0xeaf0f5,
    accentColorHex: 0x73e8ff,
    eyeColorHex: 0x4ee8ff,
    vfxColorHex: 0x8df0ff,
  },
];

export const NINE_TITAN_MAP: Record<NineTitanId, NineTitanSpec> = NINE_TITANS.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<NineTitanId, NineTitanSpec>
);

export function getNineTitanSpec(id: NineTitanId): NineTitanSpec {
  return NINE_TITAN_MAP[id];
}

export function getNineTitanSkillBurstRadius(id: NineTitanId): number {
  switch (id) {
    case 'colossal':
      return 30;
    case 'founding':
      return 26;
    case 'warhammer':
      return 20;
    case 'female':
      return 18;
    case 'beast':
      return 28;
    case 'armored':
      return 16;
    case 'cart':
      return 24;
    case 'jaw':
      return 12;
    case 'attack':
    default:
      return 14;
  }
}

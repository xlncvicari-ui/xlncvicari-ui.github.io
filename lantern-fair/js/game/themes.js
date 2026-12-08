// The three fairs. Each theme is colors (every booth paints itself from `pal`), a sky, fog, light, the scenery style,
// and the music mood. Booths never hard-code colors: they use pal.* so one booth looks right in every fair.
export const THEMES = {
  boardwalk: {
    id: 'boardwalk', name: 'Seaside Boardwalk', style: 'boardwalk', tag: 'a seaside pier at golden hour',
    blurb: 'A late-afternoon pier: warm planks, gulls, the sea sparkling past the rail.',
    sky: { top: 0x6fa8dc, mid: 0xf6c9a0, bottom: 0xfbe3c4, sun: 0xfff1d6, sunDir: [-0.5, 0.32, -0.8] },
    fog: { color: 0xf3d6b8, near: 40, far: 160 },
    light: { hemiSky: 0xfff1de, hemiGround: 0x8a6b52, hemi: 1.15, sun: 0xffe2b8, sunI: 1.6 },
    ground: 0xc9a27a, groundAlt: 0xb88d63, water: 0x4f9fc4,
    music: 'boardwalk',
    night: { sky: { top: 0x0b1633, mid: 0x1f3561, bottom: 0x3a4f7a, sun: 0xe8eeff, sunDir: [-0.4, 0.45, -0.8], moon: true }, fog: { color: 0x1c2a4a, near: 30, far: 140 }, light: { hemiSky: 0x9aa8e0, hemiGround: 0x6a4a34, hemi: 1.15, sun: 0xbcd0ff, sunI: 0.8, lanterns: 0xffc46a }, water: 0x1a3050 },
    pal: {
      floor: 0xd9b48a, deck: 0xc89f74, wood: 0xe2bf93, wall: 0xf4ead8, trim: 0x2f7fa8, post: 0xf6efe3,
      cloth1: 0xe85d5d, cloth2: 0xfdf6ec, bulb: 0xffe7a8, bulb2: 0xfff6dc, metal: 0x9aa7b0, gold: 0xf2c14e,
      accent: 0xff8a5b, ball: 0xfafafa, red: 0xe5484d, blue: 0x3d8fd6, yellow: 0xf7c843, green: 0x5bbf7a, white: 0xfbf8f2,
      cream: 0xf5e6c8, dark: 0x3b4a59, glass: 0xbfe6e0, pink: 0xf59bb6, purple: 0x9b7fd1, teal: 0x3fb7a8,
    },
  },
  gothic: {
    id: 'gothic', name: 'Moonlit Hollow', style: 'gothic', tag: 'a cosy night fair under a big moon',
    blurb: 'A Victorian night fair under a huge moon: iron lace, candle lanterns, velvet and fog. Cosy, never scary.',
    sky: { top: 0x0e1230, mid: 0x2c2a5a, bottom: 0x5a4a78, sun: 0xdfe6ff, sunDir: [0.35, 0.42, -0.84], moon: true },
    fog: { color: 0x3a3558, near: 25, far: 120 },
    light: { hemiSky: 0x9aa8ff, hemiGround: 0x2a2036, hemi: 0.75, sun: 0xc8d2ff, sunI: 0.9, lanterns: 0xffb15c },
    ground: 0x3d3a44, groundAlt: 0x47434f, water: 0x23304f,
    music: 'gothic',
    night: { sky: { top: 0x05060f, mid: 0x15142e, bottom: 0x2a2244, sun: 0xffffff, sunDir: [0.3, 0.55, -0.78], moon: true }, fog: { color: 0x1a1830, near: 18, far: 100 }, light: { hemiSky: 0x7a86d0, hemiGround: 0x5a3a2a, hemi: 0.9, sun: 0xb0bcff, sunI: 0.7, lanterns: 0xffa040 } },
    pal: {
      floor: 0x4a3a3a, deck: 0x3e3236, wood: 0x6b4a3a, wall: 0x2f2638, trim: 0x6a2c4a, post: 0x2a2530,
      cloth1: 0x7a2f5a, cloth2: 0xe8d9b0, bulb: 0xffb15c, bulb2: 0xffd28a, metal: 0x4a4f5c, gold: 0xc9a14a,
      accent: 0xd8a24a, ball: 0xf1e6cf, red: 0xa83a4a, blue: 0x4a5fa8, yellow: 0xe0b04a, green: 0x4a8a6a, white: 0xeee6d6,
      cream: 0xe8dcc0, dark: 0x1e1a26, glass: 0x9fb4c8, pink: 0xc87aa0, purple: 0x6a4aa0, teal: 0x3a8a8a,
    },
  },
  clouds: {
    id: 'clouds', name: 'Cloud Isles', style: 'cloud', tag: 'floating islands above the clouds',
    blurb: 'Little floating islands above a sea of clouds, joined by rope bridges, with a slow golden sun.',
    sky: { top: 0x7cb8f0, mid: 0xcfe6ff, bottom: 0xfff4e6, sun: 0xfff8e0, sunDir: [0.6, 0.5, -0.6] },
    fog: { color: 0xeaf3ff, near: 50, far: 190 },
    light: { hemiSky: 0xffffff, hemiGround: 0xc9d6ef, hemi: 1.25, sun: 0xfff1cc, sunI: 1.4 },
    ground: 0x9fd07a, groundAlt: 0x8cc46a, water: 0xffffff,
    music: 'clouds',
    night: { sky: { top: 0x0e1a3a, mid: 0x3a3f7a, bottom: 0xb07aa8, sun: 0xfff2e0, sunDir: [0.5, 0.4, -0.75], moon: true }, fog: { color: 0x4a4a80, near: 40, far: 170 }, light: { hemiSky: 0xb8beff, hemiGround: 0x7a5a6a, hemi: 1.15, sun: 0xd0d8ff, sunI: 0.8, lanterns: 0xffd080 }, water: 0xcfc8ea },
    pal: {
      floor: 0xf4efe6, deck: 0xe6dccb, wood: 0xf0e2c6, wall: 0xffffff, trim: 0x8fb6e8, post: 0xffffff,
      cloth1: 0x9cc8f2, cloth2: 0xfff7e8, bulb: 0xfff2c2, bulb2: 0xffffff, metal: 0xc6ccd8, gold: 0xf2cf6a,
      accent: 0xf7a6c4, ball: 0xffffff, red: 0xf07a8a, blue: 0x7aa8f0, yellow: 0xf7d76a, green: 0x8fd48a, white: 0xffffff,
      cream: 0xfdf3dc, dark: 0x5a6680, glass: 0xd6f0ff, pink: 0xf7b6d2, purple: 0xb8a2f0, teal: 0x7ad6cc,
    },
  },
};
export const THEME_IDS = Object.keys(THEMES);

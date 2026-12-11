// Numbers that shape Lantern Fair. Tune here.
export const SAVE_KEY = 'lantern-fair-v1';     // this app's own storage key (shared site: never reuse another app's)

export const ROUND = {
  SIZES: [9, 18],                // a round is 9 or 18 booths, drawn at random from every booth in the fair
  MAX_PLAYERS: 6,                // pass-the-headset players in one round
  BETWEEN: 1.2,                  // seconds between turns (the fade)
};

// Tickets: earned by skill only, spent on cosmetics only. Never bought with money, never random.
export const TICKETS = {
  PER_10_POINTS: 1,              // 1 ticket per 10 booth points
  ACE: 10,                       // extra for an ACE
  ROUND_9: 10, ROUND_18: 25,     // finishing a round
  WIN: 10,                       // best total in a round with 2+ players
  FREE_PLAY_SHARE: 0.5,          // free play earns half (rounds are the main way)
};

// Comfort: nothing moves your view except you. Teleport and snap turn only, both behind a short fade.
// Wagers (2026-12-10, the owner: "a gambling aspect to all of the minigames"): before your first throw you can bet some
// of your tickets on yourself. Score PAR or more and you get the stake back doubled; an ACE pays five times; under par
// the stake is gone. Skill only: what you bet on is your own score, nothing random. Tickets are never bought with money.
export const WAGER = { CHIPS: [0, 5, 10, 25], PAR: 60, WIN_X: 2, ACE_X: 5 };
// The prize shop buys prizes back at half what they cost (found prizes and free ones can't be sold).
export const SELL_BACK = 0.5;
export const COMFORT = {
  SNAP_DEG: [30, 45, 90], SNAP_DEFAULT: 45,
  FADE_OUT: 0.12, FADE_IN: 0.16,
  TELEPORT_MAX: 9,               // metres
  HEIGHT_BOOST: [0, 0.2, 0.4],   // seated players and kids can raise their eye height
};

export const DEFAULT_SETTINGS = {
  line: 'regular',               // junior | regular | pro (where you stand)
  assist: 'off',                 // off | gentle | helper (aim helper; off by default since 2026-12-07: throws go where your hand sends them)
  hand: 'auto',                  // throwing hand: 'auto' (learns from the hand you throw with), 'left' or 'right'
  height: 'auto',                // 'auto' (short players and seated players are lifted to see over the counters) or an index into COMFORT.HEIGHT_BOOST
  move: 'walk',                  // 'walk' (left stick walks, right stick turns and teleports) or 'teleport' (teleport and snap turn only)
  snap: 45,
  motion: 'off',                 // 'on': thrill rides that move you (bull riding...) can be drawn into rounds
  wager: 'on',                   // the bet board beside your booth
};

export const GLOBAL_DEFAULTS = { music: 0.55, sfx: 0.9, theme: 'boardwalk', roundSize: 9 };

// Fun names for new players (they can type their own on the 2D page).
export const NAME_A = ['Sunny', 'Captain', 'Little', 'Lucky', 'Sleepy', 'Brave', 'Jolly', 'Breezy', 'Cosy', 'Mighty', 'Twinkle', 'Dizzy'];
export const NAME_B = ['Pickle', 'Biscuit', 'Comet', 'Pebble', 'Noodle', 'Maple', 'Puffin', 'Waffle', 'Clover', 'Button', 'Otter', 'Bean'];

// Titles are EARNED (never bought) and show on your title card.
export const TITLES = [
  { id: 'newcomer', name: 'Fair Newcomer', test: s => true },
  { id: 'first-ace', name: 'First Ace', test: s => s.aces >= 1 },
  { id: 'ace-10', name: 'Ace Collector', test: s => s.aces >= 10 },
  { id: 'ace-50', name: 'Ace of the Fair', test: s => s.aces >= 50 },
  { id: 'rounds-10', name: 'Regular', test: s => s.rounds >= 10 },
  { id: 'rounds-50', name: 'Lantern Lighter', test: s => s.rounds >= 50 },
  { id: 'big-9', name: 'Nine Star', test: s => s.best9 >= 700 },
  { id: 'big-18', name: 'Grand Fairgoer', test: s => s.best18 >= 1400 },
  { id: 'all-booths', name: 'Seen It All', test: s => Object.keys(s.booths || {}).length >= 20 },
  { id: 'aces-round', name: 'Golden Evening', test: s => s.mostAcesInRound >= 5 },
  { id: 'lantern-finder', name: 'Lantern Finder', test: () => false },   // given when you find every hidden lantern in a fair
];

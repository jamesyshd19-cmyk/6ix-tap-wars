// Player-facing copy for 6ix Tap Wars. Plain strings only, no HTML.
// Team ids and order match the contract in PLAN.md.

export const SOURCES = {
  amalgamation:
    'https://www.toronto.ca/city-government/accountability-operations-customer-service/access-city-information-or-records/city-of-toronto-archives/whats-in-the-archives/research-by-topic/resources-on-former-municipalities/',
};

// Brief, City-sourced facts. Each fact cites the City of Toronto archives page above.
export const AMALGAMATION_FACTS = [
  'On January 1, 1998, Metro Toronto ended and six municipalities became one City of Toronto.',
  'The six former municipalities were East York, Etobicoke, North York, Scarborough, Toronto and York.',
  'Each former municipality stopped being an individual municipality on that date.',
];

// Team order matches the contract. Rally cries are original game flavour, not official slogans.
export const TEAMS = [
  { id: 'etobicoke', name: 'Etobicoke', rally: 'Lakeshore loud, crown proud.' },
  { id: 'york', name: 'York', rally: 'Old town, fresh taps.' },
  { id: 'north-york', name: 'North York', rally: 'Big sky, bigger thumbs.' },
  { id: 'toronto', name: 'Toronto', rally: 'Downtown never sleeps. Neither do we.' },
  { id: 'east-york', name: 'East York', rally: 'Small streets, big taps.' },
  { id: 'scarborough', name: 'Scarborough', rally: 'Bluffs high, scores higher.' },
];

export const COPY = {
  title: '6ix Tap Wars · Megacity Royale',
  tagline: 'Toronto merged in 1998. Tonight it happens every battle.',
  join: {
    heading: 'Pick your borough',
    nicknameLabel: 'Nickname (optional)',
    nicknamePlaceholder: 'Anonymous',
    submit: 'Join',
  },
  tap: {
    button: 'Tap',
    hint: 'Tap the pad or press Space or Enter.',
  },
  bots: {
    label: 'Bot',
    note: 'Bots are labelled and slower than humans.',
  },
  screen: {
    heading: 'Scan to join',
    newGame: 'New game',
    phases: {
      battle: 'Battle',
      break: 'Break',
      crown: 'Crown',
    },
  },
  status: {
    connecting: 'Connecting to the arena…',
    live: 'Live',
    offline: 'Connection lost. Retrying…',
  },
};

export const AMALGAMATION_SOURCE_LABEL = 'City of Toronto Archives: resources on former municipalities';

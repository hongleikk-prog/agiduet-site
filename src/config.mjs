// ─────────────────────────────────────────────────────────────
//  Single source of truth for every external link and contact.
//  Edit here; the build picks it up everywhere.
//  Do NOT add phone numbers, addresses or ID information.
// ─────────────────────────────────────────────────────────────

export const site = {
  name: 'AgiDuet',
  url: 'https://www.agiduet.com', // canonical origin, no trailing slash
  email: 'hi@agiduet.com',
};

export const social = {
  xiaohongshu: {
    url: 'https://www.xiaohongshu.com/user/profile/635b5b04000000001802d9e1',
    handle: '没关系呀',
  },
};

// Product links. Set a value to null to show "Coming soon" instead of a button.
// The ruinsoul game is self-hosted at /play/ruinsoul/; no store buttons or download links.
export const products = {
  lingxi: {
    site: 'https://agents.agiduet.com',
    market: 'https://agents.agiduet.com/forum',
  },
  arrival: {
    tool: 'https://arrival-helper.honglei-1990-4b0nb1.workers.dev',
    xiaohongshu: social.xiaohongshu.url,
  },
  ruinsoul: {
    play: '/play/ruinsoul/',
  },
  wanli: {
    play: '/play/wanli/', // self-hosted on agiduet.com (Chinese only)
  },
};

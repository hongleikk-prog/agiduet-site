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
    // 1.3 web app (secretary home). The old web app at / stays as a fallback.
    app: 'https://agents.agiduet.com/v13/',
    market: 'https://agents.agiduet.com/forum',
    // iPhone app on the App Store (it trails the web version; 1.3 for iPhone is in testing).
    appStore: 'https://apps.apple.com/app/id6846719272',
    privacy: 'https://agents.agiduet.com/privacy',
    terms: 'https://agents.agiduet.com/terms',
  },
  arrival: {
    tool: '/tool/arrival/',
    xiaohongshu: social.xiaohongshu.url,
  },
  ruinsoul: {
    play: '/play/ruinsoul/',
  },
  wanli: {
    play: '/play/wanli/', // self-hosted on agiduet.com (Chinese only)
  },
};

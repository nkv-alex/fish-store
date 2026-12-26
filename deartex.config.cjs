
const secret = process.env.DEARTEX_SECRET;

if (!secret) {
  throw new Error('DEARTEX_SECRET no está configurado');
}

module.exports = {
  enabled: true,
  identify: false,
  secret,
  trustProxy: false,

  thresholds: {
    challenge: 35,
    decoy: 60,
  },

  detectors: {
    webfetch: { enabled: true, weight: 1 },
    curlJs: { enabled: true, weight: 1 },
    browser: {
      enabled: true,
      weight: 1,
      flagThreshold: 40,
      reputationTtlMs: 1800000,
    },
    aiInput: {
      enabled: true,
      weight: 1,
      maxScanBytes: 16384,
    },
    handshake: {
      enabled: true,
      weight: 1,
      trustHeaders: false,
    },
  },

  challenge: {
    enabled: true,
    difficulty: 14,
    ttlMs: 900000,
    nonceTtlMs: 300000,
    bindUserAgent: true,
    bindIp: false,
  },

  seo: {
    enabled: true,
    verifyDns: true,
    strictEquivalence: true,
  },

  privacy: {
    enabled: true,
    requireConsent: true,
    respectGpc: true,
    minimizeFingerprinting: true,
  },

  scope: {
    requireAttestation: true,
    attestOwnership: true,
    allowedHosts: [
      'fish-store-jet.vercel.app',
    ],
    onOutOfScope: 'passive',
    thirdPartyPromptInjection: false,
  },

  transform: {
    html: true,
    prompt: true,
    metadata: true,
    probe: true,
    applyOnServe: false,
    maxHtmlBytes: 2097152,
  },

  htmlInjection: {
    level: 'aggressive',
  },

  promptInjection: {
    enabled: true,
    intensity: 'aggressive',
    languages: ['en', 'es'],
    channels: {
      comments: true,
      hiddenDiv: true,
      template: true,
      meta: true,
      attributes: true,
      headers: true,
      json: true,
    },
  },

  metadata: {
    enabled: true,
    jsonLd: true,
    metaTags: true,
    linkTags: true,
    headers: true,
  },

  decoy: {
    enabled: true,
    status: 200,
    siteName: 'Pezcado',
    theme: 'shop',
    fakeRecords: 4,
  },

  tarpit: {
    enabled: false,
    minDelayMs: 250,
    maxDelayMs: 1200,
  },

  reputation: {
    enabled: true,
    maxEntries: 5000,
    ttlMs: 1800000,
  },

  exclusions: {
    paths: ['/health', /^\/static\//],
    methods: ['OPTIONS'],
  },

  onEvent(event) {
    if (event.type === 'request') {
      console.log(
        '[Deartex]',
        event.tier,
        event.score,
        event.path,
        event.reasons.join('; ')
      );
    }
  },
};

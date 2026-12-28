
import deartex from "deartex";
import { NextResponse, type NextRequest } from "next/server";
import { getTrustedClientIp } from "@/lib/client-ip";
import { getPrisma } from "@/lib/prisma";

// ============================================================
// 1. CONFIGURACIÓN DE SEGURIDAD
// ============================================================

const secret = process.env.DEARTEX_SECRET;

if (!secret || secret.length < 32) {
  throw new Error(
    "DEARTEX_SECRET no está configurado o no tiene una longitud válida."
  );
}

// ============================================================
// 2. INICIALIZACIÓN DE DEARTEX
// ============================================================

const deartexCore = deartex.createCore({
  enabled: true,
  identify: false,
  secret,
  trustProxy: false,

  thresholds: {
    challenge: 35,
    decoy: 60,
  },

  // ----------------------------------------------------------
  // Detectores
  // ----------------------------------------------------------

  detectors: {
    webfetch: {
      enabled: true,
      weight: 1,
    },

    curlJs: {
      enabled: true,
      weight: 1,
    },

    browser: {
      enabled: true,
      weight: 1,
      flagThreshold: 40,
      reputationTtlMs: 30 * 60 * 1000,
    },

    aiInput: {
      enabled: true,
      weight: 1,
      maxScanBytes: 16384,
    },

    handshake: {
      enabled: false,
      weight: 1,
      trustHeaders: false,
    },
  },

  // ----------------------------------------------------------
  // Challenge PoW
  // Pendiente de implementar endpoints de verificación.
  // ----------------------------------------------------------

  challenge: {
    enabled: false,
    cookieName: "deartex_clearance",
    vidCookieName: "deartex_vid",
    scriptPath: "/__deartex/challenge.js",
    verifyPath: "/__deartex/verify",
    difficulty: 14,
    ttlMs: 15 * 60 * 1000,
    nonceTtlMs: 5 * 60 * 1000,
    bindUserAgent: true,
    bindIp: false,
    saveDataDifficulty: 6,
    mobileMaxDifficulty: 8,
    maxPowBudgetMs: 2500,
  },

  // ----------------------------------------------------------
  // SEO y verificación de crawlers
  // ----------------------------------------------------------

  seo: {
    enabled: true,
    verifyDns: true,
    dnsTimeoutMs: 1500,
    cacheTtlMs: 60 * 60 * 1000,
    negativeCacheTtlMs: 5 * 60 * 1000,
    strictEquivalence: true,
  },

  // ----------------------------------------------------------
  // Privacidad
  // ----------------------------------------------------------

  privacy: {
    enabled: true,
    requireConsent: true,
    consentCookie: "deartex_consent",
    consentTtlMs: 15552000000,
    consentPath: "/__deartex/consent",
    respectGpc: true,
    minimizeFingerprinting: true,
  },

  // ----------------------------------------------------------
  // Scope autorizado
  // ----------------------------------------------------------

  scope: {
    requireAttestation: true,
    attestOwnership: true,

    allowedHosts: [
      "fish-store-jet.vercel.app",
      "localhost",
      "127.0.0.1",
    ],

    onOutOfScope: "passive",
    thirdPartyPromptInjection: false,
  },

  // ----------------------------------------------------------
  // Transformaciones
  // ----------------------------------------------------------

  transform: {
    html: true,
    prompt: true,
    metadata: true,
    probe: false,
    applyOnServe: false,
    maxHtmlBytes: 2 * 1024 * 1024,
  },

  htmlInjection: {
    level: "standard",
  },

  promptInjection: {
    enabled: true,
    intensity: "standard",
    languages: ["en", "es"],
    canaryPrefix: "DTX-PI",
    honeypotPath: "/__deartex/decoy",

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

  // ----------------------------------------------------------
  // Metadata
  // ----------------------------------------------------------

  metadata: {
    enabled: true,
    canaryPrefix: "DTX-META",
    honeypotPath: "/__deartex/decoy",
    jsonLd: true,
    metaTags: true,
    linkTags: true,
    headers: true,
  },

  // ----------------------------------------------------------
  // Respuestas señuelo
  // ----------------------------------------------------------

  decoy: {
    enabled: true,
    status: 200,
    siteName: "Pezcado",
    theme: "shop",
    fakeRecords: 4,
    apiPrefix: "/__deartex/decoy/api",
  },

  tarpit: {
    enabled: false,
    minDelayMs: 250,
    maxDelayMs: 1200,
  },

  // ----------------------------------------------------------
  // Reputación
  // ----------------------------------------------------------

  reputation: {
    enabled: true,
    maxEntries: 5000,
    ttlMs: 30 * 60 * 1000,
  },

  // ----------------------------------------------------------
  // Exclusiones
  // ----------------------------------------------------------

  exclusions: {
    paths: ["/health", "/_next"],
    methods: ["OPTIONS"],
  },

  // ----------------------------------------------------------
  // Telemetría
  // ----------------------------------------------------------

  onEvent(event) {
    if (event.type === "request") {
      console.info("[Deartex]", {
        tier: event.tier,
        score: event.score,
        path: event.path,
        reasons: event.reasons,
      });
    }
  },
});

// ============================================================
// 3. PROXY PRINCIPAL
// ============================================================

export async function proxy(request: NextRequest) {
  // No analizar métodos que puedan modificar datos.
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }

  // Construir perfil de la petición.
  const profile = deartexCore.buildProfile({
    method: request.method,

    url: `${request.nextUrl.pathname}${request.nextUrl.search}`,

    headers: Object.fromEntries(request.headers.entries()),

    socket: {
      encrypted: request.nextUrl.protocol === "https:",
    },

    ip:
      getTrustedClientIp(
        (name) => request.headers.get(name)
      ) ?? "",
  });
  // Next.js Proxy does not expose the original wire header order or TLS handshake.
  profile.headerOrder = [];

  // ----------------------------------------------------------
  // 4. VERIFICACIÓN DE CRAWLERS LEGÍTIMOS
  // ----------------------------------------------------------

  const verifiedCrawler = deartex.seo.verifyCrawlerSync(
    {
      ip: profile.ip,
      userAgent: profile.userAgent,
    },
    deartexCore.config.seo
  );

  // ----------------------------------------------------------
  // 5. ANÁLISIS DE RIESGO
  // ----------------------------------------------------------

  const isAllowlisted = !verifiedCrawler.verified && profile.ip
    ? Boolean(
        (
          await getPrisma().deartexConnection.findUnique({
            where: { ip: profile.ip },
            select: { isActive: true },
          })
        )?.isActive,
      )
    : false;
  const context = deartexCore.analyzeProfile(profile, {
    ...(verifiedCrawler.verified ? { verifiedCrawler } : {}),
    databaseAllowlisted: isAllowlisted,
  });

  // ----------------------------------------------------------
  // 6. DECISIÓN DE ACCESO
  // ----------------------------------------------------------

  // Si no alcanza el nivel de señuelo, continúa hacia Next.js.
  if (context.tier !== "decoy") {
    return NextResponse.next();
  }

  console.warn("[Deartex] Request diverted to decoy:", {
    score: context.analysis.score,
    path: profile.path,
    reasons: context.analysis.reasons,
  });

  // ----------------------------------------------------------
  // 7. DETECCIÓN DEL TIPO DE RESPUESTA
  // ----------------------------------------------------------

  const isJson =
    request.nextUrl.pathname.startsWith("/api/") ||
    request.nextUrl.pathname.endsWith(".json") ||
    request.headers
      .get("accept")
      ?.includes("application/json") === true ||
    request.headers.get("sec-fetch-mode") === "cors";

  // ----------------------------------------------------------
  // 8. GENERACIÓN DEL SEÑUELO
  // ----------------------------------------------------------

  const decoy = deartexCore.buildDecoyResponse(context, {
    json: isJson,
  });

  const headers = new Headers();

  for (const [name, value] of Object.entries(decoy.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(name, item);
      }
    } else if (typeof value === "string") {
      headers.set(name, value);
    }
  }

  // Evitar almacenamiento en caché de respuestas señuelo.
  headers.set("Cache-Control", "no-store");
  headers.set("X-Robots-Tag", "noindex");

  // ----------------------------------------------------------
  // 9. NORMALIZACIÓN DEL BODY
  // ----------------------------------------------------------

  const decoyBody =
    typeof decoy.body === "string"
      ? decoy.body
      : Uint8Array.from(decoy.body);

  // ----------------------------------------------------------
  // 10. RESPUESTA FINAL
  // ----------------------------------------------------------

  return new NextResponse(decoyBody, {
    status: decoy.status,
    headers,
  });
}

// ============================================================
// 11. CONFIGURACIÓN DEL MATCHER
// ============================================================

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|.*\\.).*)",
    "/api/products",
  ],
};

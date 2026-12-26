
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// El secreto debe existir antes de importar proxy.ts.
vi.stubEnv(
  "DEARTEX_SECRET",
  "test-secret-deartex-0123456789abcdef"
);

import { proxy } from "./proxy";

const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const GPTBOT_UA =
  "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";

function request(
  userAgent: string,
  path = "/",
  method = "GET"
): NextRequest {
  return new NextRequest(
    `https://fish-store-jet.vercel.app${path}`,
    {
      method,
      headers: {
        "user-agent": userAgent,
        accept: "text/html",
        "accept-language": "es",
        "sec-fetch-mode": "navigate",
        "sec-fetch-dest": "document",
      },
    }
  );
}

describe("Deartex proxy", () => {
  it("allows ordinary browsers to continue", () => {
    const response = proxy(request(BROWSER_UA));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not inspect non-read requests", () => {
    const response = proxy(request(GPTBOT_UA, "/", "POST"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not expose Deartex diagnostic headers", () => {
    const response = proxy(request(BROWSER_UA));

    expect(response.headers.has("x-deartex-tier")).toBe(false);
    expect(response.headers.has("x-deartex-score")).toBe(false);
  });

  it("does not return an invalid response for AI fetchers", () => {
    const response = proxy(request(GPTBOT_UA, "/privacy"));

    expect(response.status).toBeGreaterThanOrEqual(200);
    expect(response.status).toBeLessThan(600);

    if (response.headers.get("x-middleware-next") !== "1") {
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(response.headers.get("x-robots-tag")).toBe("noindex");
    }
  });

  it("handles HEAD requests", () => {
    const response = proxy(request(BROWSER_UA, "/", "HEAD"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

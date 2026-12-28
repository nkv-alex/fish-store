import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { findDeartexConnection } = vi.hoisted(() => {
  vi.stubEnv("DEARTEX_SECRET", "test-secret-deartex-0123456789abcdef");
  return { findDeartexConnection: vi.fn() };
});

vi.mock("@/lib/prisma", () => ({
  getPrisma: () => ({
    deartexConnection: { findUnique: findDeartexConnection },
  }),
}));

import { proxy } from "./proxy";

const BROWSER_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

const GPTBOT_UA =
  "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";

function request(
  userAgent: string,
  path = "/",
  method = "GET",
  extraHeaders: Record<string, string> = {},
) {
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
        ...extraHeaders,
      },
    }
  );
}

describe("Deartex proxy", () => {
  beforeEach(() => {
    vi.stubEnv("DEARTEX_SECRET", "test-secret-deartex-0123456789abcdef");
    findDeartexConnection.mockReset();
    findDeartexConnection.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows ordinary browsers to continue", async () => {
    const response = await proxy(request(BROWSER_UA));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not mistake normalized browser headers for a bad wire order", async () => {
    const response = await proxy(
      request(BROWSER_UA, "/", "GET", {
        "sec-ch-ua": '"Chromium";v="131", "Google Chrome";v="131", "Not_A Brand";v="24"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Linux"',
        "accept-encoding": "gzip, deflate, br",
        "sec-fetch-site": "none",
        "sec-fetch-user": "?1",
      }),
    );

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(findDeartexConnection).not.toHaveBeenCalled();
  });

  it("does not inspect non-read requests", async () => {
    const response = await proxy(request(GPTBOT_UA, "/", "POST"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("does not expose Deartex diagnostic headers", async () => {
    const response = await proxy(request(BROWSER_UA));

    expect(response.headers.has("x-deartex-tier")).toBe(false);
    expect(response.headers.has("x-deartex-score")).toBe(false);
  });

  it("handles HEAD requests", async () => {
    const response = await proxy(request(BROWSER_UA, "/", "HEAD"));
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets an active trusted client IP bypass Deartex analysis", async () => {
    vi.stubEnv("TRUST_PROXY_IP_HEADERS", "true");
    findDeartexConnection.mockResolvedValue({ isActive: true });

    const response = await proxy(
      request(GPTBOT_UA, "/", "GET", { "x-real-ip": "203.0.113.8" }),
    );

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(findDeartexConnection).toHaveBeenCalledWith({
      where: { ip: "203.0.113.8" },
      select: { isActive: true },
    });
  });
});
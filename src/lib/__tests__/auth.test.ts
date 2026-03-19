// @vitest-environment node
import { describe, test, expect, vi, beforeEach } from "vitest";

// Mock server-only so it doesn't throw in test environment
vi.mock("server-only", () => ({}));

// Mock next/headers cookies
const mockSet = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(() =>
    Promise.resolve({ set: mockSet })
  ),
}));

import { createSession } from "@/lib/auth";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createSession", () => {
  test("sets an httpOnly cookie named auth-token", async () => {
    await createSession("user-123", "test@example.com");

    expect(mockSet).toHaveBeenCalledOnce();
    const [cookieName, , options] = mockSet.mock.calls[0];
    expect(cookieName).toBe("auth-token");
    expect(options.httpOnly).toBe(true);
  });

  test("sets cookie with correct security options", async () => {
    await createSession("user-123", "test@example.com");

    const [, , options] = mockSet.mock.calls[0];
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
    expect(options.secure).toBe(false); // NODE_ENV is not 'production' in tests
  });

  test("sets a JWT token as cookie value", async () => {
    await createSession("user-123", "test@example.com");

    const [, tokenValue] = mockSet.mock.calls[0];
    expect(typeof tokenValue).toBe("string");
    // JWT format: three base64url parts separated by dots
    expect(tokenValue.split(".")).toHaveLength(3);
  });

  test("sets cookie expiry approximately 7 days from now", async () => {
    const before = Date.now();
    await createSession("user-123", "test@example.com");
    const after = Date.now();

    const [, , options] = mockSet.mock.calls[0];
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    expect(options.expires.getTime()).toBeGreaterThanOrEqual(before + sevenDaysMs - 1000);
    expect(options.expires.getTime()).toBeLessThanOrEqual(after + sevenDaysMs + 1000);
  });

  test("generates different tokens for different users", async () => {
    await createSession("user-1", "user1@example.com");
    const [, token1] = mockSet.mock.calls[0];

    vi.clearAllMocks();

    await createSession("user-2", "user2@example.com");
    const [, token2] = mockSet.mock.calls[0];

    expect(token1).not.toBe(token2);
  });
});

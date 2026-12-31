import "@testing-library/jest-dom/vitest";
import { vi, afterEach } from "vitest";

// Stub server-only (imported by dal.ts) — breaks in non-Next runtime
vi.mock("server-only", () => ({}));

// Stub next/headers (used by dal.ts for cookies)
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined, set: () => {} }),
  headers: () => Promise.resolve({ get: () => undefined }),
}));

// Stub next/navigation (used by client components)
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  notFound: vi.fn(),
  redirect: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
});

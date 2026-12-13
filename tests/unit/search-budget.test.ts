import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SearchBlockedError,
  reserveSearchRequest,
} from "../../src/shared/lib/google-places/search-budget";
import {
  createRegistrationApi,
  RegistrationApiError,
  isSearchBlocked,
} from "../../packages/registration/src/api";
import type { PrismaClient } from "@prisma/client";
test("database errors fail closed", async () => {
  const db = {
    $transaction: async () => {
      throw new Error("db unavailable");
    },
  } as unknown as PrismaClient;
  await assert.rejects(
    reserveSearchRequest(db),
    (error: unknown) =>
      error instanceof SearchBlockedError &&
      error.code === "SEARCH_BUDGET_UNAVAILABLE",
  );
});
test("clients preserve machine-readable limit code and reset time", async () => {
  const api = createRegistrationApi("", async () =>
    Response.json(
      {
        code: "SEARCH_LIMIT_REACHED",
        message: "한도",
        resetAt: "2026-12-01T08:00:00.000Z",
      },
      { status: 429 },
    ),
  );
  await assert.rejects(
    api.search("성수"),
    (e: unknown) =>
      e instanceof RegistrationApiError &&
      isSearchBlocked(e) &&
      e.status === 429 &&
      !!e.resetAt,
  );
});

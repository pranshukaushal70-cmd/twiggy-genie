import { expect, test } from "vitest";
import { assertNeonConnection, fieldDifferences } from "./production-db-check.ts";

test("production verifier rejects missing and non-Neon credentials before connecting", () => {
  expect(() => assertNeonConnection(undefined)).toThrow("DIRECT_URL is missing");
  expect(() => assertNeonConnection("postgresql://u:p@127.0.0.1:5432/db")).toThrow("non-Neon");
  expect(() => assertNeonConnection("https://example.neon.tech/db")).toThrow("non-Neon");
  expect(assertNeonConnection("postgresql://u:p@ep-test.neon.tech/db")).toContain("ep-test.neon.tech");
});

test("production verifier identifies changed source fields", () => {
  expect(fieldDifferences("dish D0001", [["name", "A", "B"], ["pricePaise", 100, 100], ["allergens", "[]", "[\"peanuts\"]"]]))
    .toEqual(["dish D0001.name", "dish D0001.allergens"]);
});

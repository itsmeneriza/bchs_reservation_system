import assert from "node:assert/strict";
import test from "node:test";
import { isVisitDateAtLeastFourDaysBeforeEvent } from "./visitDateValidation.js";

test("visit date must be at least four calendar days before the event", () => {
  assert.equal(isVisitDateAtLeastFourDaysBeforeEvent("2026-12-12", "2026-12-16"), true);
  assert.equal(isVisitDateAtLeastFourDaysBeforeEvent("2026-12-13", "2026-12-16"), false);
  assert.equal(isVisitDateAtLeastFourDaysBeforeEvent("2026-12-16", "2026-12-16"), false);
});

test("invalid visit or event dates are rejected", () => {
  assert.equal(isVisitDateAtLeastFourDaysBeforeEvent("2026-02-30", "2026-03-10"), false);
  assert.equal(isVisitDateAtLeastFourDaysBeforeEvent("2026-03-01", "invalid"), false);
});

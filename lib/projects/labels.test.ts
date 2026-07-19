import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatProjectStatus, repoNameFromFullName } from "./labels.ts";

describe("repoNameFromFullName", () => {
  it("extracts the repo name from an owner/name string", () => {
    assert.equal(repoNameFromFullName("lormaigai/orbit"), "orbit");
  });

  it("falls back to the input when there is no slash", () => {
    assert.equal(repoNameFromFullName("orbit"), "orbit");
  });
});

describe("formatProjectStatus", () => {
  it("formats every status value", () => {
    assert.equal(formatProjectStatus("active"), "Active");
    assert.equal(formatProjectStatus("dormant"), "Dormant");
    assert.equal(formatProjectStatus("archived"), "Archived");
    assert.equal(formatProjectStatus("experimental"), "Experimental");
  });
});

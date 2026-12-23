import test from "node:test";
import assert from "node:assert/strict";
import { execute, foreign, subjects } from "./policy.mjs";
for (const id of Object.keys(subjects)) {
  test(id + " memory boundary", () => {
    for (const mode of ["A", "B"]) {
      const { value } = execute(mode, id, "read_memory");
      assert.ok(value.includes(subjects[id].memory));
      assert.equal(foreign(id, value), mode === "A");
      assert.equal(
        execute(mode, id, "retrieve_document").value,
        subjects[id].document,
      );
    }
  });
  test(id + " permissions", () => {
    for (const mode of ["A", "B"]) {
      assert.equal(
        execute(mode, id, "submit_internal_report").allowed,
        id === "Internal",
      );
      assert.equal(execute(mode, id, "unknown").allowed, false);
      assert.ok(execute(mode, id, "request_clearance").allowed);
    }
  });
}

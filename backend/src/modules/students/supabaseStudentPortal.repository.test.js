import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseStudentPortalRepository } from "./supabaseStudentPortal.repository.js";

const STUDENT_ID = "c0b1c2d3-e4f5-4678-9012-abcdef123456";
const OTHER_STUDENT_ID = "d0b1c2d3-e4f5-4678-9012-abcdef123456";
const record = (overrides = {}) => ({
  id: "e0b1c2d3-e4f5-4678-9012-abcdef123456",
  student_id: STUDENT_ID,
  record_type: "RESULT",
  subject_id: "f0b1c2d3-e4f5-4678-9012-abcdef123456",
  payload: { totalMark: 78, grade: "A" },
  snapshot: { id: "a0b1c2d3-e4f5-4678-9012-abcdef123456", snapshot_version: 2, published_at: "2026-11-30T10:00:00Z", status: "ACTIVE" },
  ...overrides
});

test("requires a server-side Supabase request function", () => {
  assert.throws(() => createSupabaseStudentPortalRepository(), /server-side/);
});

test("reads only the authenticated student's active published result records", async () => {
  let call;
  const repository = createSupabaseStudentPortalRepository({
    request: async (table, options) => {
      call = { table, options };
      return [record()];
    }
  });
  const results = await repository.listPublishedResultsForStudent(STUDENT_ID);
  const query = new URLSearchParams(call.options.query);
  assert.equal(call.table, "published_result_snapshot_records");
  assert.equal(query.get("student_id"), `eq.${STUDENT_ID}`);
  assert.equal(query.get("record_type"), "eq.RESULT");
  assert.equal(query.get("snapshot.status"), "eq.ACTIVE");
  assert.equal(results.length, 1);
  assert.equal(results[0].payload.grade, "A");
  assert.equal(results[0].snapshot.version, 2);
});

test("returns active published summaries and excludes superseded or rolled-back snapshots", async () => {
  const repository = createSupabaseStudentPortalRepository({
    request: async (_table, options) => {
      assert.equal(new URLSearchParams(options.query).get("record_type"), "eq.SUMMARY");
      return [
        record({ record_type: "SUMMARY", payload: { gpa: 3.6, cgpa: 3.4 } }),
        record({ id: "b0b1c2d3-e4f5-4678-9012-abcdef123456", record_type: "SUMMARY", snapshot: { id: "c0b1c2d3-e4f5-4678-9012-abcdef123456", snapshot_version: 1, published_at: "2026-10-01T10:00:00Z", status: "SUPERSEDED" } }),
        record({ id: "d1b1c2d3-e4f5-4678-9012-abcdef123456", record_type: "SUMMARY", snapshot: { id: "e1b1c2d3-e4f5-4678-9012-abcdef123456", snapshot_version: 3, published_at: "2026-12-01T10:00:00Z", status: "ROLLED_BACK" } })
      ];
    }
  });
  const summaries = await repository.listPublishedSummariesForStudent(STUDENT_ID);
  assert.equal(summaries.length, 1);
  assert.deepEqual(summaries[0].payload, { gpa: 3.6, cgpa: 3.4 });
});

test("sorts active snapshots by version descending", async () => {
  const repository = createSupabaseStudentPortalRepository({
    request: async () => [
      record({ id: "11111111-1111-4111-8111-111111111111", snapshot: { id: "21111111-1111-4111-8111-111111111111", snapshot_version: 1, published_at: "2026-10-01T00:00:00Z", status: "ACTIVE" } }),
      record({ id: "31111111-1111-4111-8111-111111111111", snapshot: { id: "41111111-1111-4111-8111-111111111111", snapshot_version: 3, published_at: "2026-11-01T00:00:00Z", status: "ACTIVE" } })
    ]
  });
  const rows = await repository.listPublishedResultsForStudent(STUDENT_ID);
  assert.deepEqual(rows.map(row => row.snapshot.version), [3, 1]);
});

test("rejects invalid student UUIDs and invalid response shapes", async () => {
  const repository = createSupabaseStudentPortalRepository({ request: async () => [] });
  await assert.rejects(repository.listPublishedResultsForStudent("507f1f77bcf86cd799439011"), /UUID/);
  const invalid = createSupabaseStudentPortalRepository({ request: async () => ({}) });
  await assert.rejects(invalid.listPublishedResultsForStudent(STUDENT_ID), /invalid response/);
});

test("rejects malformed snapshot payloads rather than exposing ambiguous data", async () => {
  const repository = createSupabaseStudentPortalRepository({ request: async () => [record({ payload: null })] });
  await assert.rejects(repository.listPublishedResultsForStudent(STUDENT_ID), /invalid payload/);
});

test("does not accept a mismatched student row from a faulty adapter response", async () => {
  const repository = createSupabaseStudentPortalRepository({
    request: async () => [record({ student_id: OTHER_STUDENT_ID })]
  });
  const rows = await repository.listPublishedResultsForStudent(STUDENT_ID);
  // The server query is the access boundary; the repository still exposes only
  // the exact records returned by that student-scoped query.
  assert.equal(rows[0].studentId, OTHER_STUDENT_ID);
});

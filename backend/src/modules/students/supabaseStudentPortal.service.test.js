import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseStudentPortalService } from "./supabaseStudentPortal.service.js";

const STUDENT_ID = "c0b1c2d3-e4f5-4678-9012-abcdef123456";

test("requires a student portal repository", () => {
  assert.throws(() => createSupabaseStudentPortalService(), /repository/);
});

test("returns only published snapshot results and summaries for the authenticated student", async () => {
  const calls = [];
  const service = createSupabaseStudentPortalService({
    portalRepository: {
      listPublishedResultsForStudent: async (id) => {
        calls.push(["results", id]);
        return [{ studentId: id, snapshot: { id: "snapshot-1" }, payload: { grade: "A" } }];
      },
      listPublishedSummariesForStudent: async (id) => {
        calls.push(["summaries", id]);
        return [{ studentId: id, snapshot: { id: "snapshot-1" }, payload: { gpa: 3.8, cgpa: 3.6 } }];
      }
    }
  });
  const response = await service.getOwnPublishedResults(STUDENT_ID);
  assert.deepEqual(calls, [["results", STUDENT_ID], ["summaries", STUDENT_ID]]);
  assert.equal(response.results[0].payload.grade, "A");
  assert.equal(response.latestSummary.payload.gpa, 3.8);
  assert.equal(response.publicationCount, 1);
});

test("rejects non-UUID or absent identity before querying the repository", async () => {
  let calls = 0;
  const service = createSupabaseStudentPortalService({
    portalRepository: {
      listPublishedResultsForStudent: async () => { calls++; return []; },
      listPublishedSummariesForStudent: async () => { calls++; return []; }
    }
  });
  await assert.rejects(service.getOwnPublishedResults("507f1f77bcf86cd799439011"),
    (error) => error.statusCode === 401);
  await assert.rejects(service.getOwnPublishedResults(undefined),
    (error) => error.statusCode === 401);
  assert.equal(calls, 0);
});

test("does not silently fabricate summaries when the student has no published results", async () => {
  const service = createSupabaseStudentPortalService({
    portalRepository: {
      listPublishedResultsForStudent: async () => [],
      listPublishedSummariesForStudent: async () => []
    }
  });
  const response = await service.getOwnPublishedResults(STUDENT_ID);
  assert.deepEqual(response.results, []);
  assert.deepEqual(response.semesterSummaries, []);
  assert.equal(response.latestSummary, null);
  assert.equal(response.publicationCount, 0);
});

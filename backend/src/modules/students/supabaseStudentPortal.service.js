import { ApiError } from "../../utils/apiError.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Student-facing read model backed only by immutable ACTIVE publication snapshots.
 * The student UUID must come from a verified STUDENT access token, never request
 * body/query parameters. Route middleware must enforce role === STUDENT.
 */
export const createSupabaseStudentPortalService = ({ portalRepository } = {}) => {
  if (!portalRepository) throw new TypeError("A Supabase student portal repository is required");

  const getOwnPublishedResults = async (authenticatedStudentId) => {
    if (typeof authenticatedStudentId !== "string" || !UUID_PATTERN.test(authenticatedStudentId)) {
      throw new ApiError(401, "Unauthorized access");
    }

    const [results, summaries] = await Promise.all([
      portalRepository.listPublishedResultsForStudent(authenticatedStudentId),
      portalRepository.listPublishedSummariesForStudent(authenticatedStudentId)
    ]);

    return {
      results,
      semesterSummaries: summaries,
      latestSummary: summaries[0] ?? null,
      publicationCount: new Set(results.map((item) => item.snapshot.id)).size
    };
  };

  return Object.freeze({ getOwnPublishedResults });
};

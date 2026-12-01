const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SNAPSHOT_RELATION = "snapshot:publish_snapshots!published_result_snapshot_records_snapshot_id_fkey(id,snapshot_version,published_at,status)";
const SELECT = `id,student_id,record_type,subject_id,payload,${SNAPSHOT_RELATION}`;

const requireUuid = (value, field) => {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new TypeError(`A valid PostgreSQL UUID is required for ${field}`);
  }
  return value.toLowerCase();
};
const expectRows = (value, operation) => {
  if (!Array.isArray(value)) throw new TypeError(`Supabase ${operation} returned an invalid response`);
  return value;
};
const mapRecord = (row) => {
  if (!row || typeof row.payload !== "object" || row.payload === null || Array.isArray(row.payload)) {
    throw new TypeError("Published snapshot record has an invalid payload");
  }
  const snapshot = row.snapshot;
  if (!snapshot || snapshot.status !== "ACTIVE") return null;
  return {
    id: row.id,
    studentId: row.student_id,
    recordType: row.record_type,
    subjectId: row.subject_id,
    payload: row.payload,
    snapshot: {
      id: snapshot.id,
      version: Number(snapshot.snapshot_version),
      publishedAt: snapshot.published_at
    }
  };
};

/**
 * Read-only student portal adapter. Every query is scoped to the authenticated
 * student's UUID and the currently ACTIVE immutable publication snapshot.
 * Inject only a server-side Supabase request function; never use service_role
 * credentials in browser code.
 */
export const createSupabaseStudentPortalRepository = ({ request } = {}) => {
  if (typeof request !== "function") {
    throw new TypeError("A server-side Supabase request function is required");
  }

  const listActiveRecords = async (studentId, recordType) => {
    const id = requireUuid(studentId, "student ID");
    const query = new URLSearchParams({
      select: SELECT,
      student_id: `eq.${id}`,
      record_type: `eq.${recordType}`,
      "snapshot.status": "eq.ACTIVE"
    }).toString();
    const rows = expectRows(
      await request("published_result_snapshot_records", { query }),
      `active published student ${recordType.toLowerCase()} records`
    );
    return rows.map(mapRecord).filter((row) => row && row.studentId === id).sort((a, b) =>
      b.snapshot.version - a.snapshot.version ||
      new Date(b.snapshot.publishedAt).getTime() - new Date(a.snapshot.publishedAt).getTime()
    );
  };

  return Object.freeze({
    listPublishedResultsForStudent: (studentId) => listActiveRecords(studentId, "RESULT"),
    listPublishedSummariesForStudent: (studentId) => listActiveRecords(studentId, "SUMMARY")
  });
};

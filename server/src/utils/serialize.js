import { parseJsonArray } from "./jsonFields.js";

const renameId = (payload) => {
  if (Array.isArray(payload)) {
    return payload.map(renameId);
  }

  if (!payload || typeof payload !== "object" || payload instanceof Date) {
    return payload;
  }

  const next = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key === "id") {
      next._id = value;
    } else {
      next[key] = renameId(value);
    }
  }
  return next;
};

export const buildCaseTimeline = (caseRecord, fallbackCreatedAt) => {
  if (!caseRecord) return [];

  const status = caseRecord.status || "Pending";
  const submittedAt = caseRecord.submittedAt || caseRecord.createdAt || fallbackCreatedAt || null;
  const assignedAt =
    caseRecord.assignedAt || (caseRecord.assignedOfficer ? caseRecord.updatedAt : null) || null;
  const reviewedAt =
    caseRecord.reviewedAt || assignedAt || (status !== "Pending" ? caseRecord.updatedAt : null) || null;
  const investigationStartedAt =
    caseRecord.investigationStartedAt ||
    (status === "Under Investigation" || status === "Resolved"
      ? assignedAt || caseRecord.updatedAt
      : null);
  const resolvedAt =
    caseRecord.resolvedAt || (status === "Resolved" ? caseRecord.updatedAt : null) || null;

  return [
    {
      key: "submitted",
      label: "Submitted",
      description: "Complaint registered in OPSS",
      completed: Boolean(submittedAt),
      timestamp: submittedAt
    },
    {
      key: "reviewed",
      label: "Under Review",
      description: "Queued for command & station review",
      completed: Boolean(reviewedAt || assignedAt || status !== "Pending"),
      timestamp: reviewedAt
    },
    {
      key: "assigned",
      label: "Officer Assigned",
      description: "Investigating officer dispatched",
      completed: Boolean(caseRecord.assignedOfficer || assignedAt),
      timestamp: assignedAt
    },
    {
      key: "investigating",
      label: "Under Investigation",
      description: "Active officer inquiry in progress",
      completed: Boolean(investigationStartedAt || status === "Under Investigation" || status === "Resolved"),
      timestamp: investigationStartedAt
    },
    {
      key: "resolved",
      label: "Resolved",
      description: "Case closed and disposition recorded",
      completed: Boolean(resolvedAt || status === "Resolved"),
      timestamp: resolvedAt
    }
  ];
};

export const serializeUser = (user) => {
  if (!user) return user;
  const { password, ...safeUser } = user;
  return renameId(safeUser);
};

export const serializeComplaint = (complaint) => {
  if (!complaint) return complaint;
  const serialized = renameId(complaint);
  serialized.attachments = parseJsonArray(complaint.attachments);
  if (complaint.caseRecord) {
    serialized.caseRef = renameId({
      ...complaint.caseRecord,
      assignedOfficer: complaint.caseRecord.officer
    });
    serialized.caseRef.notes = parseJsonArray(complaint.caseRecord.notes);
    serialized.caseRef.citizenMessages = parseJsonArray(complaint.caseRecord.citizenMessages);
    serialized.caseRef.timeline = buildCaseTimeline(complaint.caseRecord, complaint.createdAt);
    serialized.status = serialized.caseRef.status || serialized.status;
  }
  delete serialized.caseRecord;
  return serialized;
};

export const serializeFir = (fir) => {
  if (!fir) return fir;
  const serialized = renameId(fir);
  serialized.attachments = parseJsonArray(fir.attachments);
  if (fir.caseRecord) {
    serialized.caseRef = renameId({
      ...fir.caseRecord,
      assignedOfficer: fir.caseRecord.officer
    });
    serialized.caseRef.notes = parseJsonArray(fir.caseRecord.notes);
    serialized.caseRef.citizenMessages = parseJsonArray(fir.caseRecord.citizenMessages);
    serialized.caseRef.timeline = buildCaseTimeline(fir.caseRecord, fir.createdAt);
    serialized.status = serialized.caseRef.status || serialized.status;
  }
  return serialized;
};

export const serializeCase = (caseRecord) => {
  if (!caseRecord) return caseRecord;
  const serialized = renameId({
    ...caseRecord,
    assignedOfficer: caseRecord.officer
  });
  serialized.notes = parseJsonArray(caseRecord.notes);
  serialized.citizenMessages = parseJsonArray(caseRecord.citizenMessages);
  serialized.timeline = buildCaseTimeline(caseRecord, caseRecord.createdAt);
  serialized.caseLabel =
    caseRecord.caseType === "fir"
      ? caseRecord.fir?.subject || caseRecord.fir?.firId
      : caseRecord.complaint?.title || caseRecord.complaint?.trackingId;
  serialized.caseIdentifier =
    caseRecord.caseType === "fir" ? caseRecord.fir?.firId : caseRecord.complaint?.trackingId;
  serialized.caseDescription =
    caseRecord.caseType === "fir" ? caseRecord.fir?.details : caseRecord.complaint?.description;
  return serialized;
};

export const serializeSosRequest = (sos) => {
  if (!sos) return sos;
  return renameId(sos);
};

export const serializeAuditLog = (log) => {
  if (!log) return log;
  const serialized = renameId(log);
  try {
    serialized.metadata = JSON.parse(log.metadata || "{}");
  } catch {
    serialized.metadata = {};
  }
  return serialized;
};

export const serializeNotification = (notification) => renameId(notification);
export const serializeCertificate = (certificate) => renameId(certificate);
export const serializeLostItem = (item) => renameId(item);

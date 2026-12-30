import prisma from "../config/prisma.js";

export const recordAuditLog = async ({
  actor,
  action,
  targetType,
  targetId,
  summary,
  metadata = {}
}) => {
  return prisma.auditLog.create({
    data: {
      actorId: actor?._id || actor?.id || null,
      actorName: actor?.fullName || "System",
      actorRole: actor?.role || "system",
      action,
      targetType,
      targetId: String(targetId),
      summary,
      metadata: JSON.stringify(metadata || {})
    }
  });
};

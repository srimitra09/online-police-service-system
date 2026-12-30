import prisma from "../config/prisma.js";
import { createNotification } from "../services/notificationService.js";
import { recordAuditLog } from "../services/auditService.js";
import { emitToRoles, emitToUser } from "../services/socketService.js";
import { parseJsonArray, stringifyJsonArray } from "../utils/jsonFields.js";
import { serializeCase, serializeNotification } from "../utils/serialize.js";

export const getOfficerDashboard = async (req, res) => {
  const assignedCases = await prisma.caseRecord.findMany({
    where: { assignedOfficer: req.user._id },
    include: {
      complaint: true,
      fir: true,
      citizen: {
        select: { id: true, fullName: true, phone: true }
      },
      officer: {
        select: { id: true, fullName: true, badgeNumber: true }
      }
    },
    orderBy: { updatedAt: "desc" }
  });

  const serializedCases = assignedCases.map(serializeCase);
  const stats = {
    total: serializedCases.length,
    pending: serializedCases.filter((item) => item.status === "Pending").length,
    investigating: serializedCases.filter((item) => item.status === "Under Investigation").length,
    resolved: serializedCases.filter((item) => item.status === "Resolved").length
  };

  res.json({ success: true, assignedCases: serializedCases, stats });
};

export const getCaseDetails = async (req, res) => {
  const caseRecord = await prisma.caseRecord.findUnique({
    where: { id: req.params.id },
    include: {
      complaint: true,
      fir: true,
      citizen: true,
      officer: true
    }
  });

  if (!caseRecord) {
    res.status(404);
    throw new Error("Case not found");
  }

  if (req.user.role === "police" && caseRecord.assignedOfficer !== req.user._id) {
    res.status(403);
    throw new Error("Case not assigned to this officer");
  }

  res.json({ success: true, caseRecord: serializeCase(caseRecord) });
};

export const updateCase = async (req, res) => {
  const existing = await prisma.caseRecord.findUnique({
    where: { id: req.params.id },
    include: { complaint: true, fir: true, citizen: true, officer: true }
  });

  if (!existing) {
    res.status(404);
    throw new Error("Case not found");
  }

  if (existing.assignedOfficer !== req.user._id) {
    res.status(403);
    throw new Error("Case not assigned to this officer");
  }

  const notes = parseJsonArray(existing.notes);
  const citizenMessages = parseJsonArray(existing.citizenMessages);

  if (req.body.note && String(req.body.note).trim()) {
    notes.push({
      officer: req.user._id,
      message: String(req.body.note).trim(),
      createdAt: new Date().toISOString()
    });
  }

  if (req.body.message && String(req.body.message).trim()) {
    citizenMessages.push({
      senderRole: "police",
      message: String(req.body.message).trim(),
      createdAt: new Date().toISOString()
    });
  }

  const nextStatus = req.body.status || existing.status;
  const now = new Date();
  const timelinePatch = {
    reviewedAt: existing.reviewedAt || now
  };
  if (nextStatus === "Under Investigation" && !existing.investigationStartedAt) {
    timelinePatch.investigationStartedAt = now;
  }
  if (nextStatus === "Resolved") {
    timelinePatch.investigationStartedAt = existing.investigationStartedAt || now;
    timelinePatch.resolvedAt = existing.resolvedAt || now;
  }

  const updatedCase = await prisma.$transaction(async (tx) => {
    if (existing.caseType === "complaint" && existing.complaintId) {
      await tx.complaint.update({
        where: { id: existing.complaintId },
        data: { status: nextStatus }
      });
    }

    if (existing.caseType === "fir" && existing.firId) {
      await tx.fir.update({
        where: { id: existing.firId },
        data: { status: nextStatus }
      });
    }

    return tx.caseRecord.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        notes: stringifyJsonArray(notes),
        citizenMessages: stringifyJsonArray(citizenMessages),
        ...timelinePatch
      },
      include: {
        complaint: true,
        fir: true,
        citizen: true,
        officer: true
      }
    });
  });

  const serialized = serializeCase(updatedCase);

  await Promise.all([
    createNotification({
      user: existing.citizenId,
      title: "Case status updated",
      message: `Your ${existing.caseType === "fir" ? "FIR" : "complaint"} ${serialized.caseIdentifier} status is now ${updatedCase.status}.`
    }),
    recordAuditLog({
      actor: req.user,
      action: "CASE_STATUS_UPDATED",
      targetType: "CaseRecord",
      targetId: serialized.caseIdentifier || existing.id,
      summary: `Updated case ${serialized.caseIdentifier || existing.id} status to ${updatedCase.status}`,
      metadata: { previousStatus: existing.status, newStatus: updatedCase.status }
    })
  ]);

  emitToUser(existing.citizenId, "case:updated", serialized);
  emitToRoles(["admin"], "case:updated", serialized);

  res.json({ success: true, caseRecord: serialized });
};

export const getPoliceNotifications = async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user._id },
    orderBy: { createdAt: "desc" }
  });
  res.json({ success: true, notifications: notifications.map(serializeNotification) });
};

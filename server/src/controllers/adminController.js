import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";
import { createNotification } from "../services/notificationService.js";
import { recordAuditLog } from "../services/auditService.js";
import { emitToUser } from "../services/socketService.js";
import { normalizeEmail } from "../utils/emailValidation.js";
import {
  serializeAuditLog,
  serializeCase,
  serializeCertificate,
  serializeComplaint,
  serializeFir,
  serializeUser
} from "../utils/serialize.js";

const groupCount = (items, field) =>
  Object.entries(
    items.reduce((acc, item) => {
      acc[item[field]] = (acc[item[field]] || 0) + 1;
      return acc;
    }, {})
  ).map(([key, total]) => ({ _id: key, total }));

export const getDashboard = async (_req, res) => {
  const [users, complaints, firs, certificates, cases, lostItems, sosRequests, complaintRows, userRows] =
    await Promise.all([
      prisma.user.count(),
      prisma.complaint.count(),
      prisma.fir.count(),
      prisma.certificate.count(),
      prisma.caseRecord.count(),
      prisma.lostItem.count(),
      prisma.sosRequest.count(),
      prisma.complaint.findMany({ select: { status: true } }),
      prisma.user.findMany({ select: { role: true } })
    ]);

  res.json({
    success: true,
    totals: { users, complaints, firs, certificates, cases, lostItems, sosRequests },
    charts: {
      complaintsByStatus: groupCount(complaintRows, "status"),
      usersByRole: groupCount(userRows, "role")
    }
  });
};

export const getUsers = async (_req, res) => {
  const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" } });
  res.json({ success: true, users: users.map(serializeUser) });
};

export const createUser = async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const phone = String(req.body.phone || "").trim();

  let user;
  try {
    user = await prisma.user.create({
      data: {
        ...req.body,
        email,
        phone,
        password: await bcrypt.hash(req.body.password, 10),
        isVerified: req.body.isVerified ?? true
      }
    });
  } catch (err) {
    if (err.code === "P2002") {
      res.status(409);
      throw new Error("A user with this email or phone already exists");
    }
    throw err;
  }

  await recordAuditLog({
    actor: req.user,
    action: "USER_CREATED",
    targetType: "User",
    targetId: user.email,
    summary: `Created ${user.role} account for ${user.fullName} (${user.email})`,
    metadata: { role: user.role }
  });

  res.status(201).json({ success: true, user: serializeUser(user) });
};

export const updateUser = async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404);
    throw new Error("User not found");
  }

  const updatePayload = { ...req.body };
  if (updatePayload.email) updatePayload.email = normalizeEmail(updatePayload.email);
  if (updatePayload.password) {
    updatePayload.password = await bcrypt.hash(updatePayload.password, 10);
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: updatePayload
  });

  const verificationChanged =
    typeof req.body.isVerified === "boolean" && req.body.isVerified !== existing.isVerified;

  await recordAuditLog({
    actor: req.user,
    action: verificationChanged ? "USER_VERIFICATION_CHANGED" : "USER_UPDATED",
    targetType: "User",
    targetId: user.email,
    summary: verificationChanged
      ? `Set verification status of ${user.email} to ${user.isVerified}`
      : `Updated account details for ${user.email}`,
    metadata: { isVerified: user.isVerified, role: user.role }
  });

  res.json({ success: true, user: serializeUser(user) });
};

export const deleteUser = async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404);
    throw new Error("User not found");
  }

  await prisma.user.delete({ where: { id: req.params.id } });

  await recordAuditLog({
    actor: req.user,
    action: "USER_DELETED",
    targetType: "User",
    targetId: existing.email,
    summary: `Deleted ${existing.role} account ${existing.fullName} (${existing.email})`,
    metadata: { deletedUserId: existing.id, role: existing.role }
  });

  res.json({ success: true, message: "User deleted" });
};

export const getOpenCases = async (_req, res) => {
  const cases = await prisma.caseRecord.findMany({
    include: {
      complaint: true,
      fir: true,
      citizen: {
        select: { id: true, fullName: true }
      },
      officer: {
        select: { id: true, fullName: true, badgeNumber: true }
      }
    },
    orderBy: { createdAt: "desc" }
  });

  res.json({ success: true, cases: cases.map(serializeCase) });
};

export const assignCase = async (req, res) => {
  const caseRecord = await prisma.caseRecord.findUnique({
    where: { id: req.params.id },
    include: { complaint: true, fir: true, citizen: true }
  });

  if (!caseRecord) {
    res.status(404);
    throw new Error("Case not found");
  }

  const officer = await prisma.user.findFirst({
    where: { id: req.body.officerId, role: "police" }
  });

  if (!officer) {
    res.status(404);
    throw new Error("Officer not found");
  }

  const now = new Date();
  const updatedCase = await prisma.$transaction(async (tx) => {
    if (caseRecord.caseType === "complaint" && caseRecord.complaintId) {
      await tx.complaint.update({
        where: { id: caseRecord.complaintId },
        data: { status: "Under Investigation" }
      });
    }

    if (caseRecord.caseType === "fir" && caseRecord.firId) {
      await tx.fir.update({
        where: { id: caseRecord.firId },
        data: { status: "Under Investigation" }
      });
    }

    return tx.caseRecord.update({
      where: { id: caseRecord.id },
      data: {
        assignedOfficer: officer.id,
        status: "Under Investigation",
        reviewedAt: caseRecord.reviewedAt || now,
        assignedAt: now,
        investigationStartedAt: caseRecord.investigationStartedAt || now
      },
      include: {
        complaint: true,
        fir: true,
        citizen: true,
        officer: true
      }
    });
  });

  const caseIdentifier = caseRecord.fir?.firId || caseRecord.complaint?.trackingId || caseRecord.id;
  const serialized = serializeCase(updatedCase);

  await Promise.all([
    createNotification({
      user: officer.id,
      title: "New case assigned",
      message: `${caseRecord.caseType === "fir" ? "FIR" : "Complaint"} ${caseIdentifier} has been assigned to you`
    }),
    createNotification({
      user: caseRecord.citizenId,
      title: "Officer assigned",
      message: `Officer ${officer.fullName} has been assigned to your ${
        caseRecord.caseType === "fir" ? "FIR" : "complaint"
      } ${caseIdentifier}`
    }),
    recordAuditLog({
      actor: req.user,
      action: "CASE_ASSIGNED",
      targetType: "CaseRecord",
      targetId: caseIdentifier,
      summary: `Assigned officer ${officer.fullName} to ${caseIdentifier}`,
      metadata: { officerId: officer.id, caseType: caseRecord.caseType }
    })
  ]);

  emitToUser(officer.id, "case:updated", serialized);
  emitToUser(caseRecord.citizenId, "case:updated", serialized);

  res.json({ success: true, caseRecord: serialized });
};

export const getReports = async (_req, res) => {
  const [complaints, firs, certificates] = await Promise.all([
    prisma.complaint.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { caseRecord: true } }),
    prisma.fir.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { caseRecord: true } }),
    prisma.certificate.findMany({ orderBy: { createdAt: "desc" }, take: 20 })
  ]);

  res.json({
    success: true,
    reports: {
      complaints: complaints.map(serializeComplaint),
      firs: firs.map(serializeFir),
      certificates: certificates.map(serializeCertificate)
    }
  });
};

export const getAuditLogs = async (req, res) => {
  const search = String(req.query.search || "").trim();
  const action = String(req.query.action || "").trim();

  const where = {
    ...(action && action !== "all" ? { action } : {}),
    ...(search
      ? {
          OR: [
            { actorName: { contains: search } },
            { action: { contains: search } },
            { targetId: { contains: search } },
            { summary: { contains: search } }
          ]
        }
      : {})
  };

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200
  });

  res.json({ success: true, auditLogs: logs.map(serializeAuditLog) });
};

export const updateSettings = async (req, res) => {
  await recordAuditLog({
    actor: req.user,
    action: "SYSTEM_SETTINGS_UPDATED",
    targetType: "Settings",
    targetId: "global",
    summary: "Updated system configuration settings",
    metadata: req.body
  });

  res.json({
    success: true,
    settings: {
      sessionTimeout: "15m",
      smsProvider: process.env.SMS_PROVIDER || "mock",
      database: "sqlite",
      ...req.body
    }
  });
};

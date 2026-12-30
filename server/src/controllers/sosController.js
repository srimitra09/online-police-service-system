import prisma from "../config/prisma.js";
import { createNotification, notifyAdmins } from "../services/notificationService.js";
import { recordAuditLog } from "../services/auditService.js";
import { emitToRoles, emitToUser } from "../services/socketService.js";
import { generateSequentialId } from "../utils/generateIds.js";
import { serializeSosRequest } from "../utils/serialize.js";

export const SOS_STATUSES = [
  "Pending",
  "Acknowledged",
  "Officer Assigned",
  "Responding",
  "Resolved",
  "Cancelled"
];

const officerSelect = {
  id: true,
  fullName: true,
  badgeNumber: true,
  stationName: true
};

const citizenSelect = {
  id: true,
  fullName: true,
  phone: true
};

export const createSosRequest = async (req, res) => {
  const description = String(req.body.description || "").trim();
  const locationLabel = req.body.locationLabel ? String(req.body.locationLabel).trim() : null;
  const hasLat = req.body.latitude !== undefined && req.body.latitude !== null && req.body.latitude !== "";
  const hasLng = req.body.longitude !== undefined && req.body.longitude !== null && req.body.longitude !== "";

  if (hasLat !== hasLng) {
    res.status(400);
    throw new Error("Both latitude and longitude are required when sending GPS coordinates");
  }

  const latitude = hasLat ? Number(req.body.latitude) : null;
  const longitude = hasLng ? Number(req.body.longitude) : null;

  const sos = await prisma.$transaction(async (tx) => {
    const sosId = await generateSequentialId("SOS", tx);
    return tx.sosRequest.create({
      data: {
        sosId,
        citizenId: req.user._id,
        description,
        locationLabel,
        latitude,
        longitude,
        status: "Pending"
      },
      include: {
        citizen: { select: citizenSelect },
        officer: { select: officerSelect }
      }
    });
  });

  const serialized = serializeSosRequest(sos);

  await Promise.all([
    createNotification({
      user: req.user._id,
      title: "Emergency SOS submitted",
      message: `SOS request ${sos.sosId} has been logged (College Project Demonstration — does not contact real emergency services).`,
      type: "warning"
    }),
    notifyAdmins({
      title: "New Emergency SOS Alert",
      message: `Citizen ${req.user.fullName} submitted SOS ${sos.sosId}.`,
      type: "warning"
    }),
    recordAuditLog({
      actor: req.user,
      action: "SOS_CREATED",
      targetType: "SosRequest",
      targetId: sos.sosId,
      summary: `SOS request ${sos.sosId} created by citizen`
    })
  ]);

  emitToRoles(["admin", "police"], "sos:updated", serialized);
  emitToUser(req.user._id, "sos:updated", serialized);

  res.status(201).json({ success: true, sosRequest: serialized });
};

export const getMySosRequests = async (req, res) => {
  const requests = await prisma.sosRequest.findMany({
    where: { citizenId: req.user._id },
    include: {
      officer: { select: officerSelect }
    },
    orderBy: { createdAt: "desc" }
  });

  res.json({ success: true, sosRequests: requests.map(serializeSosRequest) });
};

export const getAllSosRequests = async (req, res) => {
  const where =
    req.user.role === "admin"
      ? {}
      : {
          OR: [
            { assignedOfficerId: req.user._id },
            { assignedOfficerId: null, status: { in: ["Pending", "Acknowledged"] } }
          ]
        };

  const requests = await prisma.sosRequest.findMany({
    where,
    include: {
      citizen: { select: citizenSelect },
      officer: { select: officerSelect }
    },
    orderBy: { createdAt: "desc" }
  });

  res.json({ success: true, sosRequests: requests.map(serializeSosRequest) });
};

export const assignSosRequest = async (req, res) => {
  const existing = await prisma.sosRequest.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404);
    throw new Error("SOS request not found");
  }

  if (["Resolved", "Cancelled"].includes(existing.status)) {
    res.status(400);
    throw new Error("Cannot assign an officer to a resolved or cancelled SOS request");
  }

  const officer = await prisma.user.findFirst({
    where: { id: req.body.officerId, role: "police" }
  });

  if (!officer) {
    res.status(404);
    throw new Error("Police officer not found");
  }

  const now = new Date();
  const updated = await prisma.sosRequest.update({
    where: { id: existing.id },
    data: {
      assignedOfficerId: officer.id,
      status: "Officer Assigned",
      acknowledgedAt: existing.acknowledgedAt || now,
      assignedAt: now
    },
    include: {
      citizen: { select: citizenSelect },
      officer: { select: officerSelect }
    }
  });

  const serialized = serializeSosRequest(updated);

  await Promise.all([
    createNotification({
      user: officer.id,
      title: "SOS request assigned",
      message: `Emergency SOS ${updated.sosId} has been assigned to you.`,
      type: "warning"
    }),
    createNotification({
      user: existing.citizenId,
      title: "Officer assigned to SOS",
      message: `Officer ${officer.fullName} has been assigned to your SOS ${updated.sosId}.`,
      type: "info"
    }),
    recordAuditLog({
      actor: req.user,
      action: "SOS_ASSIGNED",
      targetType: "SosRequest",
      targetId: updated.sosId,
      summary: `Assigned officer ${officer.fullName} to SOS ${updated.sosId}`,
      metadata: { officerId: officer.id, status: updated.status }
    })
  ]);

  emitToRoles(["admin", "police"], "sos:updated", serialized);
  emitToUser(existing.citizenId, "sos:updated", serialized);

  res.json({ success: true, sosRequest: serialized });
};

export const updateSosStatus = async (req, res) => {
  const { status } = req.body;
  if (!SOS_STATUSES.includes(status)) {
    res.status(400);
    throw new Error("Invalid SOS status");
  }

  const existing = await prisma.sosRequest.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404);
    throw new Error("SOS request not found");
  }

  if (req.user.role === "police") {
    if (existing.assignedOfficerId && existing.assignedOfficerId !== req.user._id) {
      res.status(403);
      throw new Error("SOS request is assigned to another officer");
    }
    if (status === "Cancelled") {
      res.status(403);
      throw new Error("Only the requesting citizen or an administrator can cancel an SOS request");
    }
  }

  const now = new Date();
  const data = { status };

  if (req.user.role === "police" && !existing.assignedOfficerId) {
    data.assignedOfficerId = req.user._id;
    data.assignedAt = existing.assignedAt || now;
  }
  if (status === "Acknowledged" && !existing.acknowledgedAt) data.acknowledgedAt = now;
  if (status === "Officer Assigned") {
    data.acknowledgedAt = existing.acknowledgedAt || now;
    data.assignedAt = existing.assignedAt || now;
  }
  if (status === "Responding") {
    data.acknowledgedAt = existing.acknowledgedAt || now;
    data.respondingAt = existing.respondingAt || now;
  }
  if (status === "Resolved") {
    data.acknowledgedAt = existing.acknowledgedAt || now;
    data.resolvedAt = now;
  }
  if (status === "Cancelled") {
    data.cancelledAt = now;
  }

  const updated = await prisma.sosRequest.update({
    where: { id: existing.id },
    data,
    include: {
      citizen: { select: citizenSelect },
      officer: { select: officerSelect }
    }
  });

  const serialized = serializeSosRequest(updated);

  await Promise.all([
    createNotification({
      user: existing.citizenId,
      title: "SOS status updated",
      message: `Your SOS request ${updated.sosId} status is now ${updated.status}.`,
      type: updated.status === "Resolved" ? "info" : "warning"
    }),
    recordAuditLog({
      actor: req.user,
      action: "SOS_STATUS_UPDATED",
      targetType: "SosRequest",
      targetId: updated.sosId,
      summary: `Updated SOS ${updated.sosId} status from ${existing.status} to ${updated.status}`,
      metadata: { previousStatus: existing.status, newStatus: updated.status }
    })
  ]);

  emitToRoles(["admin", "police"], "sos:updated", serialized);
  emitToUser(existing.citizenId, "sos:updated", serialized);

  res.json({ success: true, sosRequest: serialized });
};

export const cancelSosRequest = async (req, res) => {
  const existing = await prisma.sosRequest.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404);
    throw new Error("SOS request not found");
  }

  if (existing.citizenId !== req.user._id) {
    res.status(403);
    throw new Error("Forbidden");
  }

  if (["Resolved", "Cancelled"].includes(existing.status)) {
    res.status(400);
    throw new Error("This SOS request can no longer be cancelled");
  }

  const updated = await prisma.sosRequest.update({
    where: { id: existing.id },
    data: {
      status: "Cancelled",
      cancelledAt: new Date()
    },
    include: {
      citizen: { select: citizenSelect },
      officer: { select: officerSelect }
    }
  });

  const serialized = serializeSosRequest(updated);

  const notifications = [
    notifyAdmins({
      title: "SOS request cancelled",
      message: `Citizen cancelled SOS ${updated.sosId}.`,
      type: "info"
    }),
    recordAuditLog({
      actor: req.user,
      action: "SOS_CANCELLED",
      targetType: "SosRequest",
      targetId: updated.sosId,
      summary: `Citizen cancelled SOS ${updated.sosId}`
    })
  ];

  if (existing.assignedOfficerId) {
    notifications.push(
      createNotification({
        user: existing.assignedOfficerId,
        title: "Assigned SOS cancelled",
        message: `SOS ${updated.sosId} was cancelled by the citizen.`,
        type: "info"
      })
    );
  }

  await Promise.all(notifications);
  emitToRoles(["admin", "police"], "sos:updated", serialized);
  emitToUser(req.user._id, "sos:updated", serialized);

  res.json({ success: true, sosRequest: serialized });
};

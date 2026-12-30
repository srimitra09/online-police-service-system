import prisma from "../config/prisma.js";
import { createNotification, notifyAdmins } from "../services/notificationService.js";
import { recordAuditLog } from "../services/auditService.js";
import { generateSequentialId, generateTrackingId } from "../utils/generateIds.js";
import { serializeComplaint } from "../utils/serialize.js";
import { stringifyJsonArray } from "../utils/jsonFields.js";

const officerSelect = {
  id: true,
  fullName: true,
  stationName: true,
  badgeNumber: true
};

export const createComplaint = async (req, res) => {
  const attachments = (req.files || []).map((file) => `/uploads/${file.filename}`);

  const complaint = await prisma.$transaction(async (tx) => {
    const trackingId = await generateSequentialId("OPSS", tx);
    const now = new Date();

    const createdComplaint = await tx.complaint.create({
      data: {
        citizenId: req.user._id,
        title: String(req.body.title).trim(),
        description: String(req.body.description).trim(),
        category: String(req.body.category).trim(),
        location: String(req.body.location).trim(),
        emergency: req.body.emergency === "true",
        trackingId,
        attachments: stringifyJsonArray(attachments)
      }
    });

    await tx.caseRecord.create({
      data: {
        caseType: "complaint",
        complaintId: createdComplaint.id,
        citizenId: req.user._id,
        submittedAt: now
      }
    });

    return tx.complaint.findUnique({
      where: { id: createdComplaint.id },
      include: {
        caseRecord: {
          include: { officer: { select: officerSelect } }
        }
      }
    });
  });

  await Promise.all([
    createNotification({
      user: req.user._id,
      title: "Complaint submitted",
      message: `Complaint ${complaint.trackingId} has been registered. Save this tracking ID to monitor progress.`
    }),
    notifyAdmins({
      title: "New complaint submitted",
      message: `Citizen ${req.user.fullName} submitted complaint ${complaint.trackingId} (${complaint.category}).`,
      type: complaint.emergency ? "warning" : "info"
    }),
    recordAuditLog({
      actor: req.user,
      action: "COMPLAINT_SUBMITTED",
      targetType: "Complaint",
      targetId: complaint.trackingId,
      summary: `Submitted complaint ${complaint.trackingId} (${complaint.category})`
    })
  ]);

  res.status(201).json({ success: true, complaint: serializeComplaint(complaint) });
};

export const getMyComplaints = async (req, res) => {
  const complaints = await prisma.complaint.findMany({
    where: { citizenId: req.user._id },
    orderBy: { createdAt: "desc" },
    include: {
      caseRecord: {
        include: { officer: { select: officerSelect } }
      }
    }
  });

  res.json({ success: true, complaints: complaints.map(serializeComplaint) });
};

export const trackComplaint = async (req, res) => {
  const rawId = String(req.params.trackingId || "").trim();
  const upperId = rawId.toUpperCase();

  let complaint = await prisma.complaint.findUnique({
    where: { trackingId: upperId },
    include: {
      caseRecord: {
        include: { officer: { select: officerSelect } }
      }
    }
  });

  if (!complaint && rawId !== upperId) {
    complaint = await prisma.complaint.findUnique({
      where: { trackingId: rawId },
      include: {
        caseRecord: {
          include: { officer: { select: officerSelect } }
        }
      }
    });
  }

  if (!complaint) {
    res.status(404);
    throw new Error("Complaint not found");
  }

  if (req.user.role === "citizen" && complaint.citizenId !== req.user._id) {
    res.status(403);
    throw new Error("Forbidden");
  }

  res.json({ success: true, complaint: serializeComplaint(complaint) });
};

export const createSos = async (req, res) => {
  const complaint = await prisma.$transaction(async (tx) => {
    const createdComplaint = await tx.complaint.create({
      data: {
        citizenId: req.user._id,
        title: "Emergency SOS",
        description: req.body.description || "Citizen triggered emergency assistance",
        category: "Emergency",
        location: req.body.location || "Unknown",
        emergency: true,
        trackingId: generateTrackingId("SOS")
      }
    });

    await tx.caseRecord.create({
      data: {
        caseType: "complaint",
        complaintId: createdComplaint.id,
        citizenId: req.user._id,
        status: "Pending",
        submittedAt: new Date()
      }
    });

    return tx.complaint.findUnique({
      where: { id: createdComplaint.id },
      include: {
        caseRecord: {
          include: { officer: { select: officerSelect } }
        }
      }
    });
  });

  await createNotification({
    user: req.user._id,
    title: "SOS received",
    message: `Emergency ticket ${complaint.trackingId} has been registered`,
    type: "warning"
  });

  res.status(201).json({ success: true, complaint: serializeComplaint(complaint) });
};

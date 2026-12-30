import prisma from "../config/prisma.js";
import { generateTrackingId } from "../utils/generateIds.js";
import { createNotification, notifyAdmins } from "../services/notificationService.js";
import { recordAuditLog } from "../services/auditService.js";
import { serializeFir } from "../utils/serialize.js";
import { stringifyJsonArray } from "../utils/jsonFields.js";

const officerSelect = {
  id: true,
  fullName: true,
  stationName: true,
  badgeNumber: true
};

export const createFir = async (req, res) => {
  const attachments = (req.files || []).map((file) => `/uploads/${file.filename}`);

  const fir = await prisma.$transaction(async (tx) => {
    const createdFir = await tx.fir.create({
      data: {
        citizenId: req.user._id,
        firId: generateTrackingId("FIR"),
        subject: String(req.body.subject).trim(),
        incidentDate: new Date(req.body.incidentDate),
        incidentLocation: String(req.body.incidentLocation).trim(),
        details: String(req.body.details).trim(),
        attachments: stringifyJsonArray(attachments)
      }
    });

    await tx.caseRecord.create({
      data: {
        caseType: "fir",
        firId: createdFir.id,
        citizenId: req.user._id,
        status: "Pending",
        submittedAt: new Date()
      }
    });

    return tx.fir.findUnique({
      where: { id: createdFir.id },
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
      title: "FIR registered",
      message: `FIR ${fir.firId} has been registered successfully.`
    }),
    notifyAdmins({
      title: "New FIR registered",
      message: `Citizen ${req.user.fullName} registered FIR ${fir.firId}: ${fir.subject}.`
    }),
    recordAuditLog({
      actor: req.user,
      action: "FIR_REGISTERED",
      targetType: "Fir",
      targetId: fir.firId,
      summary: `FIR ${fir.firId} registered`
    })
  ]);

  res.status(201).json({ success: true, fir: serializeFir(fir) });
};

export const getMyFirs = async (req, res) => {
  const firs = await prisma.fir.findMany({
    where: { citizenId: req.user._id },
    orderBy: { createdAt: "desc" },
    include: {
      caseRecord: {
        include: { officer: { select: officerSelect } }
      }
    }
  });

  res.json({ success: true, firs: firs.map(serializeFir) });
};

export const trackFir = async (req, res) => {
  const fir = await prisma.fir.findUnique({
    where: { firId: req.params.firId },
    include: {
      caseRecord: {
        include: { officer: { select: officerSelect } }
      }
    }
  });
  if (!fir) {
    res.status(404);
    throw new Error("FIR not found");
  }
  if (req.user.role === "citizen" && fir.citizenId !== req.user._id) {
    res.status(403);
    throw new Error("Forbidden");
  }
  res.json({ success: true, fir: serializeFir(fir) });
};

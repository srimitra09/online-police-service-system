import prisma from "../config/prisma.js";
import { generateTrackingId } from "../utils/generateIds.js";
import { generateCertificatePdf } from "../services/pdfService.js";
import { createNotification } from "../services/notificationService.js";
import { recordAuditLog } from "../services/auditService.js";
import { serializeCertificate } from "../utils/serialize.js";

export const applyCertificate = async (req, res) => {
  const certificate = await prisma.certificate.create({
    data: {
      citizenId: req.user._id,
      applicationId: generateTrackingId("PCC"),
      purpose: String(req.body.purpose).trim(),
      address: String(req.body.address).trim()
    }
  });

  await createNotification({
    user: req.user._id,
    title: "Certificate application received",
    message: `Application ${certificate.applicationId} is under review`
  });

  res.status(201).json({ success: true, certificate: serializeCertificate(certificate) });
};

export const getMyCertificates = async (req, res) => {
  const certificates = await prisma.certificate.findMany({
    where: { citizenId: req.user._id },
    orderBy: { createdAt: "desc" }
  });
  res.json({ success: true, certificates: certificates.map(serializeCertificate) });
};

export const approveCertificate = async (req, res) => {
  const certificate = await prisma.certificate.findUnique({
    where: { id: req.params.id },
    include: { citizen: true }
  });

  if (!certificate) {
    res.status(404);
    throw new Error("Certificate not found");
  }

  const pdfUrl = await generateCertificatePdf({
    citizenName: certificate.citizen.fullName,
    applicationId: certificate.applicationId,
    purpose: certificate.purpose
  });

  const updated = await prisma.certificate.update({
    where: { id: certificate.id },
    data: {
      status: "Approved",
      issuedAt: new Date(),
      pdfUrl
    }
  });

  await Promise.all([
    createNotification({
      user: certificate.citizenId,
      title: "Certificate approved",
      message: `Application ${certificate.applicationId} has been approved and is ready for download.`
    }),
    recordAuditLog({
      actor: req.user,
      action: "CERTIFICATE_APPROVED",
      targetType: "Certificate",
      targetId: certificate.applicationId,
      summary: `Approved clearance certificate ${certificate.applicationId}`
    })
  ]);

  res.json({ success: true, certificate: serializeCertificate(updated) });
};

export const rejectCertificate = async (req, res) => {
  const certificate = await prisma.certificate.findUnique({
    where: { id: req.params.id }
  });

  if (!certificate) {
    res.status(404);
    throw new Error("Certificate not found");
  }

  const updated = await prisma.certificate.update({
    where: { id: certificate.id },
    data: {
      status: "Rejected"
    }
  });

  await Promise.all([
    createNotification({
      user: certificate.citizenId,
      title: "Certificate rejected",
      message: `Application ${certificate.applicationId} was rejected.`,
      type: "warning"
    }),
    recordAuditLog({
      actor: req.user,
      action: "CERTIFICATE_REJECTED",
      targetType: "Certificate",
      targetId: certificate.applicationId,
      summary: `Rejected clearance certificate ${certificate.applicationId}`
    })
  ]);

  res.json({ success: true, certificate: serializeCertificate(updated) });
};

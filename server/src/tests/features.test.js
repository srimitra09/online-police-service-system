import { jest } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";

jest.unstable_mockModule("../services/mailService.js", () => ({
  sendEmail: jest.fn(async () => ({ messageId: "mock-mail-id" })),
  sendOtpEmail: jest.fn(async () => ({ messageId: "mock-otp-id" }))
}));

jest.unstable_mockModule("../services/smsService.js", () => ({
  sendSms: jest.fn(async () => ({ success: true, sid: "SM-mock" })),
  sendResetOtpSms: jest.fn(async () => ({ success: true, sid: "SM-mock" }))
}));

const { default: prisma } = await import("../config/prisma.js");
const { default: app } = await import("../app.js");

const clearDatabase = async () => {
  await prisma.auditLog.deleteMany();
  await prisma.sosRequest.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.caseRecord.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.fir.deleteMany();
  await prisma.certificate.deleteMany();
  await prisma.lostItem.deleteMany();
  await prisma.pendingRegistration.deleteMany();
  await prisma.idSequence.deleteMany();
  await prisma.user.deleteMany();
};

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: "1h" });

const createTestUsers = async () => {
  const passwordHash = await bcrypt.hash("Password@123", 10);
  const citizenA = await prisma.user.create({
    data: {
      fullName: "Citizen Alpha",
      email: "alpha@example.com",
      phone: "9111111111",
      password: passwordHash,
      role: "citizen",
      isVerified: true
    }
  });
  const citizenB = await prisma.user.create({
    data: {
      fullName: "Citizen Beta",
      email: "beta@example.com",
      phone: "9222222222",
      password: passwordHash,
      role: "citizen",
      isVerified: true
    }
  });
  const officer = await prisma.user.create({
    data: {
      fullName: "Inspector Vikram",
      email: "vikram.officer@example.com",
      phone: "9333333333",
      password: passwordHash,
      role: "police",
      isVerified: true,
      badgeNumber: "BADGE-101",
      stationName: "Central"
    }
  });
  const admin = await prisma.user.create({
    data: {
      fullName: "System Admin",
      email: "sysadmin@example.com",
      phone: "9444444444",
      password: passwordHash,
      role: "admin",
      isVerified: true
    }
  });

  return {
    citizenA,
    citizenB,
    officer,
    admin,
    tokens: {
      citizenA: signToken(citizenA),
      citizenB: signToken(citizenB),
      officer: signToken(officer),
      admin: signToken(admin)
    }
  };
};

beforeAll(async () => {
  process.env.JWT_SECRET = "testsecret";
  await prisma.$connect();
});

beforeEach(async () => {
  await clearDatabase();
});

afterAll(async () => {
  await clearDatabase();
  await prisma.$disconnect();
});

describe("OPSS Enhanced Features: Tracking IDs, Timeline, SOS, Notifications, Audit Logs", () => {
  test("Complaint tracking IDs follow OPSS-YYYY-000001 sequentially without duplicates and expose 5-stage timeline", async () => {
    const { tokens, officer } = await createTestUsers();
    const year = new Date().getFullYear();

    const createPayload = (idx) => ({
      title: `Theft Incident ${idx}`,
      description: `Detailed report for complaint number ${idx}`,
      category: "Theft",
      location: "MG Road"
    });

    const responses = await Promise.all([
      request(app)
        .post("/api/complaints")
        .set("Authorization", `Bearer ${tokens.citizenA}`)
        .send(createPayload(1)),
      request(app)
        .post("/api/complaints")
        .set("Authorization", `Bearer ${tokens.citizenA}`)
        .send(createPayload(2)),
      request(app)
        .post("/api/complaints")
        .set("Authorization", `Bearer ${tokens.citizenA}`)
        .send(createPayload(3))
    ]);

    responses.forEach((res) => expect(res.status).toBe(201));

    const trackingIds = responses.map((res) => res.body.complaint.trackingId).sort();
    expect(trackingIds).toEqual([
      `OPSS-${year}-000001`,
      `OPSS-${year}-000002`,
      `OPSS-${year}-000003`
    ]);

    const firstComplaint = responses[0].body.complaint;
    const caseRecord = await prisma.caseRecord.findFirst({
      where: { complaintId: firstComplaint._id }
    });
    expect(caseRecord).toBeTruthy();

    // Another citizen must not view someone else's complaint tracking details
    const forbiddenTrack = await request(app)
      .get(`/api/complaints/track/${firstComplaint.trackingId.toLowerCase()}`)
      .set("Authorization", `Bearer ${tokens.citizenB}`);
    expect(forbiddenTrack.status).toBe(403);

    // Owner citizen can track case-insensitively
    const initialTrack = await request(app)
      .get(`/api/complaints/track/${firstComplaint.trackingId.toLowerCase()}`)
      .set("Authorization", `Bearer ${tokens.citizenA}`);
    expect(initialTrack.status).toBe(200);
    expect(initialTrack.body.complaint.caseRef.timeline).toHaveLength(5);
    expect(initialTrack.body.complaint.caseRef.timeline[0]).toMatchObject({
      key: "submitted",
      label: "Submitted",
      completed: true
    });
    expect(initialTrack.body.complaint.caseRef.timeline[0].timestamp).toBeTruthy();

    // Admin assigns officer -> Officer Assigned & Under Review timestamps recorded
    const assignRes = await request(app)
      .patch(`/api/admin/cases/${caseRecord.id}/assign`)
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({ officerId: officer.id });
    expect(assignRes.status).toBe(200);

    // Police updates status to Under Investigation then Resolved
    const invRes = await request(app)
      .patch(`/api/police/cases/${caseRecord.id}`)
      .set("Authorization", `Bearer ${tokens.officer}`)
      .send({ status: "Under Investigation", note: "Field inspection started" });
    expect(invRes.status).toBe(200);

    const resolveRes = await request(app)
      .patch(`/api/police/cases/${caseRecord.id}`)
      .set("Authorization", `Bearer ${tokens.officer}`)
      .send({ status: "Resolved", note: "Property recovered and closed" });
    expect(resolveRes.status).toBe(200);

    const finalTrack = await request(app)
      .get(`/api/complaints/track/${firstComplaint.trackingId}`)
      .set("Authorization", `Bearer ${tokens.citizenA}`);
    expect(finalTrack.status).toBe(200);
    const { timeline } = finalTrack.body.complaint.caseRef;
    expect(timeline.map((stage) => stage.label)).toEqual([
      "Submitted",
      "Under Review",
      "Officer Assigned",
      "Under Investigation",
      "Resolved"
    ]);
    timeline.forEach((stage) => {
      expect(stage.completed).toBe(true);
      expect(stage.timestamp).toBeTruthy();
    });
  });

  test("Emergency SOS enforces RBAC, privacy, assignment, police status updates, and citizen cancellation", async () => {
    const { tokens, officer } = await createTestUsers();
    const year = new Date().getFullYear();

    // Reject invalid coordinates
    const badCoords = await request(app)
      .post("/api/sos")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({
        description: "Need help near railway station",
        latitude: 120,
        longitude: 78.48
      });
    expect(badCoords.status).toBe(400);

    // Citizen A submits SOS with GPS coordinates
    const sosRes = await request(app)
      .post("/api/sos")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({
        description: "Suspicious activity outside my apartment gate",
        locationLabel: "Secunderabad Station Road",
        latitude: 17.4399,
        longitude: 78.4983
      });
    expect(sosRes.status).toBe(201);
    expect(sosRes.body.sosRequest.sosId).toBe(`SOS-${year}-000001`);
    expect(sosRes.body.sosRequest.status).toBe("Pending");

    const sosDbId = sosRes.body.sosRequest._id;

    // Citizen B cannot see Citizen A's SOS or cancel it
    const citizenBMine = await request(app)
      .get("/api/sos/mine")
      .set("Authorization", `Bearer ${tokens.citizenB}`);
    expect(citizenBMine.status).toBe(200);
    expect(citizenBMine.body.sosRequests).toHaveLength(0);

    const citizenBCancel = await request(app)
      .patch(`/api/sos/${sosDbId}/cancel`)
      .set("Authorization", `Bearer ${tokens.citizenB}`);
    expect(citizenBCancel.status).toBe(403);

    // Citizen cannot list all SOS or update SOS status or assign officer
    const citizenListAll = await request(app)
      .get("/api/sos")
      .set("Authorization", `Bearer ${tokens.citizenB}`);
    expect(citizenListAll.status).toBe(403);

    const citizenStatusPatch = await request(app)
      .patch(`/api/sos/${sosDbId}/status`)
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({ status: "Resolved" });
    expect(citizenStatusPatch.status).toBe(403);

    // Police cannot assign officers (Admin only)
    const policeAssign = await request(app)
      .patch(`/api/sos/${sosDbId}/assign`)
      .set("Authorization", `Bearer ${tokens.officer}`)
      .send({ officerId: officer.id });
    expect(policeAssign.status).toBe(403);

    // Admin sees all SOS including coordinates and assigns Officer
    const adminList = await request(app)
      .get("/api/sos")
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.sosRequests[0]).toMatchObject({
      sosId: `SOS-${year}-000001`,
      latitude: 17.4399,
      longitude: 78.4983
    });

    const assignSos = await request(app)
      .patch(`/api/sos/${sosDbId}/assign`)
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({ officerId: officer.id });
    expect(assignSos.status).toBe(200);
    expect(assignSos.body.sosRequest.status).toBe("Officer Assigned");
    expect(assignSos.body.sosRequest.officer._id).toBe(officer.id);

    // Police moves SOS through Acknowledged -> Responding -> Resolved
    for (const status of ["Acknowledged", "Responding", "Resolved"]) {
      const updateRes = await request(app)
        .patch(`/api/sos/${sosDbId}/status`)
        .set("Authorization", `Bearer ${tokens.officer}`)
        .send({ status, note: `Officer update: ${status}` });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.sosRequest.status).toBe(status);
    }

    // Invalid status rejected
    const invalidStatus = await request(app)
      .patch(`/api/sos/${sosDbId}/status`)
      .set("Authorization", `Bearer ${tokens.officer}`)
      .send({ status: "Ignored" });
    expect(invalidStatus.status).toBe(400);

    // Citizen A creates second SOS and cancels it
    const secondSos = await request(app)
      .post("/api/sos")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({
        description: "Accidental tap test",
        locationLabel: "Home"
      });
    expect(secondSos.status).toBe(201);
    expect(secondSos.body.sosRequest.sosId).toBe(`SOS-${year}-000002`);

    const cancelRes = await request(app)
      .patch(`/api/sos/${secondSos.body.sosRequest._id}/cancel`)
      .set("Authorization", `Bearer ${tokens.citizenA}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.sosRequest.status).toBe("Cancelled");
  });

  test("Notifications and Admin Audit Logs record all lifecycle events and enforce immutability", async () => {
    const { admin, officer, tokens } = await createTestUsers();

    // 1. Complaint -> assignment -> update
    const compRes = await request(app)
      .post("/api/complaints")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({
        title: "Lost Wallet Near Bus Stop",
        description: "Leather wallet missing with transit card",
        category: "Lost Property",
        location: "Koti Bus Terminal"
      });
    expect(compRes.status).toBe(201);
    const caseRecord = await prisma.caseRecord.findFirst({
      where: { complaintId: compRes.body.complaint._id }
    });

    await request(app)
      .patch(`/api/admin/cases/${caseRecord.id}/assign`)
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({ officerId: officer.id });

    await request(app)
      .patch(`/api/police/cases/${caseRecord.id}`)
      .set("Authorization", `Bearer ${tokens.officer}`)
      .send({ status: "Under Investigation", note: "Checking CCTV" });

    // 2. FIR registration
    const firRes = await request(app)
      .post("/api/fir")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({
        subject: "Vehicle Theft Report",
        incidentDate: new Date().toISOString(),
        incidentLocation: "Banjara Hills",
        details: "Two-wheeler parked outside office missing"
      });
    expect(firRes.status).toBe(201);

    // 3. Certificate apply -> approve & second apply -> reject
    const cert1 = await request(app)
      .post("/api/certificate")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({ purpose: "Employment Verification", address: "Hyderabad" });
    expect(cert1.status).toBe(201);

    const certApprove = await request(app)
      .patch(`/api/certificate/${cert1.body.certificate._id}/approve`)
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(certApprove.status).toBe(200);

    const cert2 = await request(app)
      .post("/api/certificate")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({ purpose: "Visa Clearance", address: "Hyderabad" });
    expect(cert2.status).toBe(201);

    const certReject = await request(app)
      .patch(`/api/certificate/${cert2.body.certificate._id}/reject`)
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(certReject.status).toBe(200);

    // 4. Admin creates user, verifies/updates user, deletes user
    const createdUserRes = await request(app)
      .post("/api/admin/users")
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({
        fullName: "Temp Officer",
        email: "temp.officer@example.com",
        phone: "9555555555",
        password: "Password@123",
        role: "police",
        isVerified: false
      });
    expect(createdUserRes.status).toBe(201);
    const tempUserId = createdUserRes.body.user._id;

    const verifyUserRes = await request(app)
      .put(`/api/admin/users/${tempUserId}`)
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({ isVerified: true });
    expect(verifyUserRes.status).toBe(200);

    const deleteUserRes = await request(app)
      .delete(`/api/admin/users/${tempUserId}`)
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(deleteUserRes.status).toBe(200);

    // 5. SOS created & assigned
    const sosRes = await request(app)
      .post("/api/sos")
      .set("Authorization", `Bearer ${tokens.citizenA}`)
      .send({ description: "Emergency panic alert test" });
    expect(sosRes.status).toBe(201);

    await request(app)
      .patch(`/api/sos/${sosRes.body.sosRequest._id}/assign`)
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({ officerId: officer.id });

    // Check notifications per role
    const citizenNotifRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokens.citizenA}`);
    expect(citizenNotifRes.status).toBe(200);
    const citizenTitles = citizenNotifRes.body.notifications.map((n) => n.title);
    expect(citizenTitles).toEqual(
      expect.arrayContaining([
        "Complaint submitted",
        "Officer assigned",
        "Case status updated",
        "FIR registered",
        "Certificate approved",
        "Certificate rejected",
        "Emergency SOS submitted",
        "Officer assigned to SOS"
      ])
    );

    const officerNotifRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokens.officer}`);
    expect(officerNotifRes.status).toBe(200);
    const officerTitles = officerNotifRes.body.notifications.map((n) => n.title);
    expect(officerTitles).toEqual(
      expect.arrayContaining(["New case assigned", "SOS request assigned"])
    );

    const adminNotifRes = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(adminNotifRes.status).toBe(200);
    const adminTitles = adminNotifRes.body.notifications.map((n) => n.title);
    expect(adminTitles).toEqual(
      expect.arrayContaining([
        "New complaint submitted",
        "New FIR registered",
        "New Emergency SOS Alert"
      ])
    );

    // Ordinary users cannot access or tamper with audit logs
    const citizenLogs = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${tokens.citizenA}`);
    expect(citizenLogs.status).toBe(403);

    const officerLogs = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${tokens.officer}`);
    expect(officerLogs.status).toBe(403);

    const patchAudit = await request(app)
      .patch("/api/admin/audit-logs/fake-id")
      .set("Authorization", `Bearer ${tokens.admin}`)
      .send({ summary: "tampered" });
    expect(patchAudit.status).toBe(404);

    const deleteAudit = await request(app)
      .delete("/api/admin/audit-logs/fake-id")
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(deleteAudit.status).toBe(404);

    // Admin inspects and filters audit logs
    const adminLogs = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(adminLogs.status).toBe(200);
    const actions = adminLogs.body.auditLogs.map((log) => log.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "COMPLAINT_SUBMITTED",
        "CASE_ASSIGNED",
        "CASE_STATUS_UPDATED",
        "FIR_REGISTERED",
        "CERTIFICATE_APPROVED",
        "CERTIFICATE_REJECTED",
        "USER_CREATED",
        "USER_VERIFICATION_CHANGED",
        "USER_DELETED",
        "SOS_CREATED",
        "SOS_ASSIGNED"
      ])
    );
    expect(adminLogs.body.auditLogs[0]).toMatchObject({
      actorName: expect.any(String),
      actorRole: expect.any(String)
    });

    const filteredLogs = await request(app)
      .get("/api/admin/audit-logs?action=USER_VERIFICATION_CHANGED")
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(filteredLogs.status).toBe(200);
    expect(filteredLogs.body.auditLogs).toHaveLength(1);
    expect(filteredLogs.body.auditLogs[0].actorId).toBe(admin.id);

    const searchLogs = await request(app)
      .get("/api/admin/audit-logs?search=Temp%20Officer")
      .set("Authorization", `Bearer ${tokens.admin}`);
    expect(searchLogs.status).toBe(200);
    expect(searchLogs.body.auditLogs.length).toBeGreaterThanOrEqual(2);
  });
});

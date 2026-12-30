import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";

dotenv.config();

const seed = async () => {
  try {
    await prisma.notification.deleteMany();
    await prisma.caseRecord.deleteMany();
    await prisma.complaint.deleteMany();
    await prisma.fir.deleteMany();
    await prisma.certificate.deleteMany();
    await prisma.lostItem.deleteMany();
    await prisma.pendingRegistration.deleteMany();
    await prisma.user.deleteMany();

    const admin = await prisma.user.create({
      data: {
        fullName: "System Administrator",
        email: "admin@opss.local",
        phone: "9999999991",
        password: await bcrypt.hash("Admin@123", 10),
        role: "admin",
        idProofType: "pan",
        idProofNumber: "ADMINPAN001",
        address: "Headquarters",
        isVerified: true
      }
    });

    const officer = await prisma.user.create({
      data: {
        fullName: "Inspector Meera Singh",
        email: "officer@opss.local",
        phone: "9999999992",
        password: await bcrypt.hash("Officer@123", 10),
        role: "police",
        idProofType: "passport",
        idProofNumber: "OFFICERP1234",
        badgeNumber: "PS-2041",
        stationName: "Central Police Station",
        address: "Central Police Station Quarters",
        isVerified: true
      }
    });

    const citizen = await prisma.user.create({
      data: {
        fullName: "Arjun Sharma",
        email: "citizen@opss.local",
        phone: "9999999993",
        password: await bcrypt.hash("Citizen@123", 10),
        role: "citizen",
        idProofType: "aadhaar",
        idProofNumber: "123412341234",
        address: "21 Market Road",
        isVerified: true
      }
    });

    const complaint = await prisma.complaint.create({
      data: {
        citizenId: citizen.id,
        title: "Vehicle theft complaint",
        description: "Motorbike missing from apartment parking.",
        category: "Theft",
        location: "21 Market Road",
        status: "Under Investigation",
        trackingId: "CMP-20260409-1001"
      }
    });

    await prisma.caseRecord.create({
      data: {
        complaintId: complaint.id,
        caseType: "complaint",
        citizenId: citizen.id,
        assignedOfficer: officer.id,
        status: "Under Investigation",
        notes: JSON.stringify([
          {
            officer: officer.id,
            message: "Initial site inspection completed.",
            createdAt: new Date().toISOString()
          }
        ])
      }
    });

    const fir = await prisma.fir.create({
      data: {
        citizenId: citizen.id,
        firId: "FIR-20260409-1002",
        subject: "Burglary",
        incidentDate: new Date(),
        incidentLocation: "Green Avenue",
        details: "Break-in reported at residence."
      }
    });

    await prisma.caseRecord.create({
      data: {
        caseType: "fir",
        firId: fir.id,
        citizenId: citizen.id,
        assignedOfficer: officer.id,
        status: "Under Investigation",
        notes: JSON.stringify([
          {
            officer: officer.id,
            message: "FIR intake review started.",
            createdAt: new Date().toISOString()
          }
        ])
      }
    });

    await prisma.certificate.create({
      data: {
        citizenId: citizen.id,
        applicationId: "PCC-20260409-1003",
        purpose: "Employment verification",
        address: "21 Market Road",
        status: "Pending"
      }
    });

    await prisma.lostItem.create({
      data: {
        citizenId: citizen.id,
        itemName: "Brown wallet",
        description: "Leather wallet with identification cards.",
        itemType: "lost",
        location: "City Bus Depot",
        date: new Date()
      }
    });

    await prisma.notification.create({
      data: {
        userId: citizen.id,
        title: "Welcome to OPSS",
        message: "Your demo citizen account is ready."
      }
    });

    console.log(`Seed complete for ${admin.email}, ${officer.email}, ${citizen.email}`);
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
};

seed();

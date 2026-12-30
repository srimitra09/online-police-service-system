import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

export const generateCertificatePdf = async ({ citizenName, applicationId, purpose }) => {
  const fileName = `${applicationId}.pdf`;
  const outputPath = path.join("src", "uploads", fileName);

  await new Promise((resolve) => {
    const doc = new PDFDocument();
    doc.pipe(fs.createWriteStream(outputPath));
    doc.fontSize(22).text("Police Clearance Certificate", { align: "center" });
    doc.moveDown();
    doc.fontSize(12).text(`Application ID: ${applicationId}`);
    doc.text(`Citizen Name: ${citizenName}`);
    doc.text(`Purpose: ${purpose}`);
    doc.text(`Issued Date: ${new Date().toLocaleDateString()}`);
    doc.moveDown();
    doc.text("This document certifies that the applicant's request has been processed.");
    doc.end();
    doc.on("end", resolve);
  });

  return `/uploads/${fileName}`;
};

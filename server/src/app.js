import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/authRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import firRoutes from "./routes/firRoutes.js";
import certificateRoutes from "./routes/certificateRoutes.js";
import lostFoundRoutes from "./routes/lostFoundRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import policeRoutes from "./routes/policeRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import sosRoutes from "./routes/sosRoutes.js";
import prisma from "./config/prisma.js";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
  })
);
app.use(helmet());
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));
app.use("/uploads", express.static("src/uploads"));

app.get("/api/health", (_req, res) => {
  res.json({ success: true, message: "OPSS API is running" });
});

app.get("/api/public/stats", async (_req, res, next) => {
  try {
    const [complaints, firs, certificates, resolvedCases, lostFoundItems, sosRequests] = await Promise.all([
      prisma.complaint.count(),
      prisma.fir.count(),
      prisma.certificate.count(),
      prisma.caseRecord.count({ where: { status: "Resolved" } }),
      prisma.lostItem.count(),
      prisma.sosRequest.count()
    ]);

    res.json({
      success: true,
      stats: { complaints, firs, certificates, resolvedCases, lostFoundItems, sosRequests }
    });
  } catch (err) {
    next(err);
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/fir", firRoutes);
app.use("/api/certificate", certificateRoutes);
app.use("/api/lost-found", lostFoundRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/police", policeRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/sos", sosRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

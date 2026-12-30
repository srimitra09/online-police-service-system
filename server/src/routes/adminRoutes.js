import express from "express";
import {
  assignCase,
  createUser,
  deleteUser,
  getAuditLogs,
  getDashboard,
  getOpenCases,
  getReports,
  getUsers,
  updateSettings,
  updateUser
} from "../controllers/adminController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";

const router = express.Router();

router.use(protect, authorize("admin"));

router.get("/dashboard", asyncHandler(getDashboard));
router.get("/users", asyncHandler(getUsers));
router.post("/users", asyncHandler(createUser));
router.put("/users/:id", asyncHandler(updateUser));
router.delete("/users/:id", asyncHandler(deleteUser));
router.get("/cases", asyncHandler(getOpenCases));
router.patch("/cases/:id/assign", asyncHandler(assignCase));
router.get("/reports", asyncHandler(getReports));
router.get("/audit-logs", asyncHandler(getAuditLogs));
router.patch("/settings", asyncHandler(updateSettings));

export default router;

import express from "express";
import {
  getCaseDetails,
  getOfficerDashboard,
  getPoliceNotifications,
  updateCase
} from "../controllers/policeController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";

const router = express.Router();

router.use(protect, authorize("police"));

router.get("/dashboard", asyncHandler(getOfficerDashboard));
router.get("/cases/:id", asyncHandler(getCaseDetails));
router.patch("/cases/:id", asyncHandler(updateCase));
router.get("/notifications", asyncHandler(getPoliceNotifications));

export default router;

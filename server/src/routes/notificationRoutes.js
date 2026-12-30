import express from "express";
import { getMyNotifications, markAsRead } from "../controllers/notificationController.js";
import { protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";

const router = express.Router();

router.use(protect);
router.get("/", asyncHandler(getMyNotifications));
router.patch("/:id/read", asyncHandler(markAsRead));

export default router;

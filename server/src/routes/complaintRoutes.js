import express from "express";
import { body } from "express-validator";
import {
  createComplaint,
  createSos,
  getMyComplaints,
  trackComplaint
} from "../controllers/complaintController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";
import validateRequest from "../middleware/validateRequest.js";
import { upload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(protect);

router.post(
  "/",
  authorize("citizen"),
  upload.array("attachments", 4),
  [
    body("title").notEmpty(),
    body("description").notEmpty(),
    body("category").notEmpty(),
    body("location").notEmpty()
  ],
  validateRequest,
  asyncHandler(createComplaint)
);
router.post("/sos", authorize("citizen"), asyncHandler(createSos));
router.get("/mine", authorize("citizen"), asyncHandler(getMyComplaints));
router.get("/track/:trackingId", asyncHandler(trackComplaint));

export default router;

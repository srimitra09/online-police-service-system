import express from "express";
import { body } from "express-validator";
import { createFir, getMyFirs, trackFir } from "../controllers/firController.js";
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
    body("subject").notEmpty(),
    body("incidentDate").isISO8601(),
    body("incidentLocation").notEmpty(),
    body("details").notEmpty()
  ],
  validateRequest,
  asyncHandler(createFir)
);
router.get("/mine", authorize("citizen"), asyncHandler(getMyFirs));
router.get("/track/:firId", asyncHandler(trackFir));

export default router;

import express from "express";
import { body } from "express-validator";
import {
  applyCertificate,
  approveCertificate,
  getMyCertificates,
  rejectCertificate
} from "../controllers/certificateController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";
import validateRequest from "../middleware/validateRequest.js";

const router = express.Router();

router.use(protect);

router.post(
  "/",
  authorize("citizen"),
  [body("purpose").trim().notEmpty(), body("address").trim().notEmpty()],
  validateRequest,
  asyncHandler(applyCertificate)
);
router.get("/mine", authorize("citizen"), asyncHandler(getMyCertificates));
router.patch("/:id/approve", authorize("admin"), asyncHandler(approveCertificate));
router.patch("/:id/reject", authorize("admin"), asyncHandler(rejectCertificate));

export default router;

import express from "express";
import { body } from "express-validator";
import {
  SOS_STATUSES,
  assignSosRequest,
  cancelSosRequest,
  createSosRequest,
  getAllSosRequests,
  getMySosRequests,
  updateSosStatus
} from "../controllers/sosController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";
import validateRequest from "../middleware/validateRequest.js";

const router = express.Router();

router.use(protect);

router.post(
  "/",
  authorize("citizen"),
  [
    body("description")
      .trim()
      .isLength({ min: 5, max: 1000 })
      .withMessage("Emergency description must be between 5 and 1000 characters"),
    body("locationLabel")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 250 })
      .withMessage("Location description must be under 250 characters"),
    body("latitude")
      .optional({ values: "falsy" })
      .isFloat({ min: -90, max: 90 })
      .withMessage("Latitude must be between -90 and 90"),
    body("longitude")
      .optional({ values: "falsy" })
      .isFloat({ min: -180, max: 180 })
      .withMessage("Longitude must be between -180 and 180")
  ],
  validateRequest,
  asyncHandler(createSosRequest)
);

router.get("/mine", authorize("citizen"), asyncHandler(getMySosRequests));
router.patch("/:id/cancel", authorize("citizen"), asyncHandler(cancelSosRequest));

router.get("/", authorize("police", "admin"), asyncHandler(getAllSosRequests));
router.patch(
  "/:id/assign",
  authorize("admin"),
  [body("officerId").trim().notEmpty().withMessage("Officer ID is required")],
  validateRequest,
  asyncHandler(assignSosRequest)
);
router.patch(
  "/:id/status",
  authorize("police", "admin"),
  [body("status").isIn(SOS_STATUSES).withMessage("Invalid SOS status")],
  validateRequest,
  asyncHandler(updateSosStatus)
);

export default router;

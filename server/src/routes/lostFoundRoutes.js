import express from "express";
import { body } from "express-validator";
import { createItem, getMyItems, searchItems } from "../controllers/lostFoundController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";
import asyncHandler from "../middleware/asyncHandler.js";
import validateRequest from "../middleware/validateRequest.js";
import { upload } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.get("/search", asyncHandler(searchItems));
router.use(protect);
router.post(
  "/",
  authorize("citizen"),
  upload.single("image"),
  [
    body("itemName").notEmpty(),
    body("description").notEmpty(),
    body("itemType").isIn(["lost", "found"]),
    body("location").notEmpty(),
    body("date").isISO8601()
  ],
  validateRequest,
  asyncHandler(createItem)
);
router.get("/mine", authorize("citizen"), asyncHandler(getMyItems));

export default router;

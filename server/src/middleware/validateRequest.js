import { validationResult } from "express-validator";
import { cleanupRequestUploads } from "./uploadMiddleware.js";

const validateRequest = async (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    await cleanupRequestUploads(req);
    const list = errors.array();
    return res.status(400).json({
      success: false,
      message: list.map((item) => item.msg).join(", "),
      errors: list
    });
  }

  next();
};

export default validateRequest;

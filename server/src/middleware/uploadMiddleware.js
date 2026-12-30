import fs from "node:fs/promises";
import multer from "multer";
import path from "path";
import { v4 as uuidv4 } from "uuid";

const UPLOADS_DIR = path.resolve("src", "uploads");

const storage = multer.diskStorage({
  destination: "src/uploads",
  filename: (_req, file, cb) => {
    cb(null, `${uuidv4()}${path.extname(file.originalname)}`);
  }
});

const allowedMime = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "application/pdf"
];

const fileFilter = (_req, file, cb) => {
  if (allowedMime.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Unsupported file type"));
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 }
});

export const removeUploadedFileByUrl = async (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== "string") return;
  const filename = path.basename(fileUrl);
  if (!filename || filename === ".gitkeep") return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(`${UPLOADS_DIR}${path.sep}`)) return;
  await fs.unlink(targetPath).catch((err) => {
    if (err.code !== "ENOENT") {
      console.error("Failed to remove uploaded file:", err.message);
    }
  });
};

export const cleanupRequestUploads = async (req) => {
  const files = [];
  if (req.file?.path) files.push(req.file.path);
  if (Array.isArray(req.files)) {
    for (const file of req.files) {
      if (file?.path) files.push(file.path);
    }
  } else if (req.files && typeof req.files === "object") {
    for (const group of Object.values(req.files)) {
      for (const file of group || []) {
        if (file?.path) files.push(file.path);
      }
    }
  }

  await Promise.all(
    files.map((filePath) =>
      fs.unlink(filePath).catch((err) => {
        if (err.code !== "ENOENT") {
          console.error("Failed to clean up request upload:", err.message);
        }
      })
    )
  );
};

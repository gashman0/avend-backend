import multer from "multer";
import { fileTypeFromBuffer } from "file-type";

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB maximum
    files: 1,
  },

  fileFilter: (req, file, cb) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return cb(
        new Error("Only JPEG, PNG, and WebP images are allowed.")
      );
    }

    cb(null, true);
  },
});

// Receives one screenshot from the request.
export const uploadDepositScreenshot = upload.single("screenshot");

// Verifies the actual image format.
export const validateDepositScreenshot = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a deposit screenshot.",
      });
    }

    const fileType = await fileTypeFromBuffer(req.file.buffer);

    if (!fileType || !allowedMimeTypes.includes(fileType.mime)) {
      return res.status(400).json({
        success: false,
        message: "Invalid image file. Upload a JPEG, PNG, or WebP image.",
      });
    }

    req.file.mimetype = fileType.mime;

    next();
  } catch (error) {
    next(error);
  }
};
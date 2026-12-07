
import { randomUUID } from "crypto";
import cloudinary from "../config/cloudinary.js";

const uploadToCloudinary = (fileBuffer) => {
  return new Promise((resolve, reject) => {

    console.log("========== CLOUDINARY UPLOAD ==========");

    console.log("Upload configuration:", {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      folder: "avendcrest/deposits",
      resourceType: "image",
      fileSize: fileBuffer?.length,
    });

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "avendcrest/deposits",
        resource_type: "image",
        public_id: `deposit-${randomUUID()}`,
        allowed_formats: ["jpg", "jpeg", "png", "webp"],
      },
      (error, result) => {

        if (error) {
          console.error("========== CLOUDINARY UPLOAD FAILED ==========");

          console.error("Error details:", {
            name: error.name,
            message: error.message,
            http_code: error.http_code,
            error: error.error,
            stack: error.stack,
          });

          console.error("==============================================");

          return reject(error);
        }

        if (!result) {
          console.error("Cloudinary returned no upload result.");

          return reject(
            new Error("Cloudinary upload returned no result.")
          );
        }

        console.log("Cloudinary upload successful:", {
          publicId: result.public_id,
          format: result.format,
          resourceType: result.resource_type,
          bytes: result.bytes,
        });

        console.log("==========================================");

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    uploadStream.on("error", (error) => {
      console.error("Cloudinary stream error:", error.message);
      reject(error);
    });

    uploadStream.end(fileBuffer);
  });
};

export default uploadToCloudinary;

import { v2 as cloudinary } from "cloudinary";

const cloudinaryConfig = {
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
};

cloudinary.config(cloudinaryConfig);

// console.log("========== CLOUDINARY CONFIGURATION ==========");
// console.log({
//   cloudName: cloudinaryConfig.cloud_name,
//   apiKeyConfigured: !!cloudinaryConfig.api_key,
//   apiSecretConfigured: !!cloudinaryConfig.api_secret,
// });
// console.log("===============================================");

cloudinary.api
  .ping()
  .then((result) => {
    // console.log("Cloudinary authentication test:", result);
  })
  .catch((error) => {
    console.error("Cloudinary authentication test failed:", {
      message: error.message,
      http_code: error.http_code,
      name: error.name,
    });
  });

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  debug: true,
  hide_sensitive: true,
});

export default cloudinary;

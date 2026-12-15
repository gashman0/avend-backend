
import jwt from "jsonwebtoken";
import adminModel from "../models/admin-model.js";

export const protectAdmin = async (req, res, next) => {
  const token = req.cookies.adminAccessToken;

  if (!token) {
    return res.status(401).json({
      message: "Not authorized admin",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      message: "Admin token expired or invalid",
    });
  }

  try {
    const admin = await adminModel
      .findById(decoded.id)
      .select("tokenVersion");

    if (!admin) {
      return res.status(401).json({
        message: "Not authorized admin",
      });
    }

    const currentTokenVersion = admin.tokenVersion ?? 0;
    const tokenVersion = decoded.tokenVersion ?? 0;

    if (tokenVersion !== currentTokenVersion) {
      return res.status(401).json({
        message: "Admin session expired. Please log in again.",
      });
    }

    req.admin = decoded;
    next();

  } catch (error) {
    console.error("Protect admin middleware error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

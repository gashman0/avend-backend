
import jwt from "jsonwebtoken";
import adminModel from "../../models/admin-model.js";
import { cookieOptions } from "../../config/cookie-config.js";

export const adminRefresh = async (req, res) => {
  const adminRefreshToken = req.cookies.adminRefreshToken;

  if (!adminRefreshToken) {
    return res.status(401).json({
      message: "No admin refresh token",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(
      adminRefreshToken,
      process.env.REFRESH_SECRET
    );
  } catch (error) {
    return res.status(401).json({
      message: "Invalid admin refresh token",
    });
  }

  try {
    const admin = await adminModel
      .findById(decoded.id)
      .select("tokenVersion");

    if (!admin) {
      return res.status(401).json({
        message: "Invalid admin refresh token",
      });
    }

    const currentTokenVersion = admin.tokenVersion ?? 0;
    const tokenVersion = decoded.tokenVersion ?? 0;

    if (tokenVersion !== currentTokenVersion) {
      return res.status(401).json({
        message: "Admin session expired. Please log in again.",
      });
    }

    const newAdminAccessToken = jwt.sign(
      {
        id: decoded.id,
        tokenVersion: currentTokenVersion,
      },
      process.env.JWT_SECRET,
      { expiresIn: "30m" }
    );

    res.cookie("adminAccessToken", newAdminAccessToken, {
      ...cookieOptions,
      maxAge: 1000 * 60 * 30,
    });

    return res.status(200).json({
      message: "Admin token refreshed",
    });

  } catch (error) {
    console.error("Admin refresh token error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

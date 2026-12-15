
import jwt from "jsonwebtoken";
import userModel from "../../models/user-model.js";
import { cookieOptions } from "../../config/cookie-config.js";

export const refresh = async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if (!refreshToken) {
    return res.status(401).json({
      message: "No refresh token",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(
      refreshToken,
      process.env.REFRESH_SECRET
    );
  } catch (error) {
    return res.status(401).json({
      message: "Invalid refresh token",
    });
  }

  try {
    const user = await userModel
      .findById(decoded.id)
      .select("tokenVersion");

    if (!user) {
      return res.status(401).json({
        message: "Invalid refresh token",
      });
    }

    const currentTokenVersion = user.tokenVersion ?? 0;
    const tokenVersion = decoded.tokenVersion ?? 0;

    if (tokenVersion !== currentTokenVersion) {
      return res.status(401).json({
        message: "Session expired. Please log in again.",
      });
    }

    const newAccessToken = jwt.sign(
      {
        id: decoded.id,
        tokenVersion: currentTokenVersion,
      },
      process.env.JWT_SECRET,
      { expiresIn: "30m" }
    );

    res.cookie("accessToken", newAccessToken, {
      ...cookieOptions,
      maxAge: 1000 * 60 * 30,
    });

    return res.status(200).json({
      message: "Token refreshed",
    });
  } catch (error) {
    console.error("Refresh token error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

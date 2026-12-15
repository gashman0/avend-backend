
import jwt from "jsonwebtoken";
import userModel from "../models/user-model.js";

export const protectUser = async (req, res, next) => {
  const token = req.cookies.accessToken;

  if (!token) {
    return res.status(401).json({
      message: "Not authorized",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({
      message: "Token expired or invalid",
    });
  }

  try {
    const user = await userModel
      .findById(decoded.id)
      .select("tokenVersion");

    if (!user) {
      return res.status(401).json({
        message: "Not authorized",
      });
    }

    const currentTokenVersion = user.tokenVersion ?? 0;
    const tokenVersion = decoded.tokenVersion ?? 0;

    if (tokenVersion !== currentTokenVersion) {
      return res.status(401).json({
        message: "Session expired. Please log in again.",
      });
    }

    req.user = decoded;
    next();
  } catch (error) {
    console.error("Protect user middleware error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

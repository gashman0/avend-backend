
import adminModel from "../../models/admin-model.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { cookieOptions } from "../../config/cookie-config.js";

export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      return res.status(400).json({
        message: "Please provide your email and password",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const admin = await adminModel.findOne({
      email: normalizedEmail,
    });

    if (!admin) {
      return res.status(400).json({
        message: "Invalid credentials",
      });
    }

    const isMatch = await bcrypt.compare(password, admin.password);

    if (!isMatch) {
      return res.status(400).json({
        message: "Invalid credentials",
      });
    }

    const tokenVersion = admin.tokenVersion ?? 0;

    const adminAccessToken = jwt.sign(
      { id: admin._id, tokenVersion },
      process.env.JWT_SECRET,
      { expiresIn: "30m" }
    );

    const adminRefreshToken = jwt.sign(
      { id: admin._id, tokenVersion },
      process.env.REFRESH_SECRET,
      { expiresIn: "1d" }
    );

    res.cookie("adminAccessToken", adminAccessToken, {
      ...cookieOptions,
      maxAge: 1000 * 60 * 30,
    });

    res.cookie("adminRefreshToken", adminRefreshToken, {
      ...cookieOptions,
      maxAge: 1000 * 60 * 60 * 24,
    });

    return res.status(200).json({
      message: "Admin Login successful",
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
      },
    });

  } catch (error) {
    console.error("Admin login error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

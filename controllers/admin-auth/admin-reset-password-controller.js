import crypto from "crypto";
import bcrypt from "bcryptjs";
import adminModel from "../../models/admin-model.js";

export const adminResetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password, confirmPassword } = req.body;

    if (!token) {
      return res.status(400).json({
        message: "Invalid or missing password reset token",
      });
    }

    if (!password || !confirmPassword) {
      return res.status(400).json({
        message: "Please provide and confirm your new password",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must be at least 8 characters long",
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        message: "Passwords do not match",
      });
    }

    const hashedToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const admin = await adminModel.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!admin) {
      return res.status(400).json({
        message: "Password reset link is invalid or has expired",
      });
    }

    admin.password = await bcrypt.hash(password, 10);
    admin.tokenVersion = (admin.tokenVersion ?? 0) + 1;

    admin.resetPasswordToken = null;
    admin.resetPasswordExpires = null;

    await admin.save();

    return res.status(200).json({
      message: "Admin password reset successfully. Please log in again.",
    });
  } catch (error) {
    console.error("Admin reset password error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
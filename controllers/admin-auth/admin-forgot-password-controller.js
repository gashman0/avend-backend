import crypto from "crypto";
import adminModel from "../../models/admin-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";
import { forgotPasswordEmailTemplate } from "../../services/mail/templates/forgot-password-email.js";

export const adminForgotPassword = async (req, res) => {
  const response = {
    message:
      "If an admin account exists with that email, you will receive a password reset link shortly.",
  };

  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Please provide your email address",
      });
    }

    const admin = await adminModel.findOne({
      email: email.trim().toLowerCase(),
    });

    // Prevent email enumeration.
    if (!admin) {
      return res.status(200).json(response);
    }

    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      console.error("FRONTEND_URL is not configured");
      return res.status(200).json(response);
    }

    // Generate a secure reset token.
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Store only the SHA-256 hash.
    const hashedToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    admin.resetPasswordToken = hashedToken;
    admin.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);

    await admin.save();

    const savedAdmin = await adminModel
      .findById(admin._id)
      .select("resetPasswordToken resetPasswordExpires");

    console.log("ADMIN RESET TOKEN SAVED:", {
      tokenExists: Boolean(savedAdmin?.resetPasswordToken),
      tokenLength: savedAdmin?.resetPasswordToken?.length,
      expiresAt: savedAdmin?.resetPasswordExpires,
      currentTime: new Date(),
    });

    // Update this path if your frontend uses a different admin route.
    const resetUrl = `${frontendUrl.replace(/\/+$/, "")}/reset-password/${resetToken}`;

    const emailTemplate = forgotPasswordEmailTemplate(admin.name, resetUrl);

    const emailResult = await sendEmail({
      to: admin.email,
      subject: emailTemplate.subject,
      html: emailTemplate.html,
      text: emailTemplate.text,
    });

    // Clear the token if email delivery fails.
    if (!emailResult?.success) {
      console.error(
        "Admin password reset email failed:",
        emailResult?.error || "Unknown email error",
      );

      await adminModel.updateOne(
        {
          _id: admin._id,
          resetPasswordToken: hashedToken,
        },
        {
          $set: {
            resetPasswordToken: null,
            resetPasswordExpires: null,
          },
        },
      );
    }

    return res.status(200).json(response);
  } catch (error) {
    console.error("Admin forgot password error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

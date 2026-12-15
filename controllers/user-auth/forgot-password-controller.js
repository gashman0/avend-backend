
import crypto from "crypto";
import userModel from "../../models/user-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";
import { forgotPasswordEmailTemplate } from "../../services/mail/templates/forgot-password-email.js";

export const forgotPassword = async (req, res) => {
  const response = {
    message:
      "If an account exists with that email, you will receive a password reset link shortly.",
  };

  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        message: "Please provide your email address",
      });
    }

    const user = await userModel.findOne({
      email: email.trim().toLowerCase(),
    });

    // Do not reveal whether an account exists.
    if (!user) {
      return res.status(200).json(response);
    }

    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      console.error("FRONTEND_URL is not configured");
      return res.status(200).json(response);
    }

    // Generate a secure, unpredictable token.
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Store only its SHA-256 hash.
    const hashedToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);

    await user.save();

    const resetUrl = `${frontendUrl.replace(/\/+$/, "")}/reset-password/${resetToken}`;

    const emailTemplate = forgotPasswordEmailTemplate(
      user.name,
      resetUrl
    );

    const emailResult = await sendEmail({
      to: user.email,
      subject: emailTemplate.subject,
      html: emailTemplate.html,
      text: emailTemplate.text,
    });

    if (!emailResult?.success) {
      console.error(
        "Password reset email could not be sent:",
        emailResult?.error || "Unknown email error"
      );

      // Clear this token only if it is still the current token.
      await userModel.updateOne(
        {
          _id: user._id,
          resetPasswordToken: hashedToken,
        },
        {
          $set: {
            resetPasswordToken: null,
            resetPasswordExpires: null,
          },
        }
      );
    }

    return res.status(200).json(response);
  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

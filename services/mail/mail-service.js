
import resend from "../../config/resend.js";


export const sendEmail = async ({
  to,
  subject,
  html,
  text,
  replyTo = process.env.MAIL_REPLY_TO,
}) => {
  try {
    if (!process.env.MAIL_FROM) {
      throw new Error("MAIL_FROM is not configured.");
    }

    const { data, error } = await resend.emails.send({
      from: process.env.MAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
      replyTo,
    });

    if (error) {
      console.error("Resend email delivery error:", error);

      return {
        success: false,
        error,
      };
    }

    console.log("Email accepted by Resend:", data?.id);

    return {
      success: true,
      emailId: data?.id,
    };
  } catch (error) {
    console.error("Email service error:", error);

    return {
      success: false,
      error: error.message,
    };
  }
};

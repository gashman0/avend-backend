
const LOGO_URL = "https://www.avendcrest.com/Avend%20Creast%208.png";

export const forgotPasswordEmailTemplate = (name, resetUrl) => ({
  subject: "Reset Your AvendCrest Password",

  html: `
    <!DOCTYPE html>
    <html>
      <body style="
        margin: 0;
        padding: 30px 15px;
        background: #f4f5f7;
        font-family: Arial, sans-serif;
        color: #15181E;
      ">
        <div style="
          max-width: 560px;
          margin: auto;
          padding: 35px;
          background: #ffffff;
          border-radius: 12px;
        ">

          <!-- AvendCrest Branding -->
          <div style="
            text-align: left;
            margin-bottom: 30px;
          ">
            <img
              src="${LOGO_URL}"
              alt="AvendCrest Logo"
              width="42"
              height="42"
              style="
                display: inline-block;
                vertical-align: middle;
                margin-right: 9px;
              "
            />

            <span style="
              font-size: 25px;
              font-weight: 700;
              color: #E1161F;
              vertical-align: middle;
            ">
              AvendCrest
            </span>
          </div>

          <h2>Password Reset Request</h2>

          <p>Hello ${escapeHtml(name)},</p>

          <p>
            We received a request to reset the password associated
            with your AvendCrest account.
          </p>

          <p>
            Click the button below to create a new password:
          </p>

          <a
            href="${escapeHtml(resetUrl)}"
            style="
              display: inline-block;
              margin-top: 15px;
              padding: 13px 22px;
              background: #E1161F;
              color: #ffffff;
              text-decoration: none;
              border-radius: 7px;
              font-weight: bold;
            "
          >
            Reset My Password
          </a>

          <p style="
            margin-top: 25px;
            color: #555;
            font-size: 14px;
          ">
            This password reset link will expire in
            <strong>30 minutes</strong> and can only be used once.
          </p>

          <p style="
            color: #555;
            font-size: 14px;
          ">
            If you didn't request a password reset, you can safely
            ignore this email. Your password will remain unchanged.
          </p>

          <p style="
            margin-top: 25px;
            color: #777;
            font-size: 13px;
          ">
            If the button doesn't work, copy and paste this link
            into your browser:
          </p>

          <p style="
            color: #777;
            font-size: 12px;
            word-break: break-all;
          ">
            ${escapeHtml(resetUrl)}
          </p>

          <p style="
            margin-top: 35px;
            color: #777;
            font-size: 13px;
          ">
            Need help? Contact us at
            <a href="mailto:${escapeHtml(process.env.MAIL_REPLY_TO)}">
              ${escapeHtml(process.env.MAIL_REPLY_TO)}
            </a>.
          </p>

          <p style="color: #999; font-size: 12px;">
            © ${new Date().getFullYear()} AvendCrest. All rights reserved.
          </p>

        </div>
      </body>
    </html>
  `,

  text: `
Password Reset Request - AvendCrest

Hello ${name},

We received a request to reset the password associated with your AvendCrest account.

Use the link below to create a new password:

${resetUrl}

This link expires in 30 minutes and can only be used once.

If you didn't request this password reset, you can safely ignore this email.

Need help? Contact ${process.env.MAIL_REPLY_TO}.

© ${new Date().getFullYear()} AvendCrest. All rights reserved.
  `,
});

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

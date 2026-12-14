
const LOGO_URL = "https://www.avendcrest.com/Avend%20Creast%208.png";

export const welcomeEmailTemplate = (name) => ({
  subject: "Welcome to AvendCrest!",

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

          <h2>Welcome, ${escapeHtml(name)}!</h2>

          <p>
            Your AvendCrest account has been successfully created.
            We're delighted to have you with us.
          </p>

          <p>
            You can now access your dashboard, manage your wallet,
            explore investment opportunities and track your activities.
          </p>

          <a
            href="${process.env.FRONTEND_URL}/dashboard"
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
            Visit Dashboard
          </a>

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
Welcome to AvendCrest, ${name}!

Your account has been successfully created.

Visit your dashboard:
${process.env.FRONTEND_URL}/dashboard

Need help? Contact ${process.env.MAIL_REPLY_TO}.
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

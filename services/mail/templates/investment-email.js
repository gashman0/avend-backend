
const LOGO_URL = "https://www.avendcrest.com/Avend%20Creast%208.png";

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

const formatAmount = (amount, asset) =>
  `${Number(amount).toLocaleString("en-US")} ${asset}`;

const formatDate = (date) =>
  new Date(date).toLocaleString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });

const investmentDetails = (investment) => `
  <div style="background:#f4f5f7;padding:18px;border-radius:8px;margin-top:20px;">

    <p><strong>Investment ID:</strong> ${escapeHtml(investment.investmentId)}</p>

    <p><strong>Plan:</strong> ${escapeHtml(investment.planName)}</p>

    <p><strong>Investment Amount:</strong> ${escapeHtml(formatAmount(investment.amount, investment.asset))}</p>

    <p><strong>USD Value:</strong> $${Number(investment.amountUSD).toFixed(2)}</p>

    <p><strong>Daily ROI:</strong> ${Number(investment.roiRate).toFixed(2)}%</p>

    <p><strong>Projected Total ROI:</strong> $${Number(investment.projectedRoi).toFixed(2)}</p>

    <p><strong>Duration:</strong> ${Number(investment.durationDays)} days</p>

    <p><strong>Start Date:</strong> ${escapeHtml(formatDate(investment.startDate))}</p>

    <p><strong>Maturity Date:</strong> ${escapeHtml(formatDate(investment.maturityDate))}</p>

    <p><strong>Status:</strong> ${escapeHtml(investment.status)}</p>

  </div>
`;

const adminInvestmentDetails = (user, investment) => `
  <div style="background:#f4f5f7;padding:18px;border-radius:8px;margin-top:20px;">

    <h3 style="margin-top:0;color:#E1161F;">Investor Information</h3>

    <p><strong>Name:</strong> ${escapeHtml(user.name)}</p>

    <p><strong>Email:</strong> ${escapeHtml(user.email)}</p>

    <hr style="border:none;border-top:1px solid #ddd;margin:18px 0;" />

    <h3 style="color:#E1161F;">Investment Information</h3>

    ${investmentDetails(investment)}

  </div>
`;

const baseTemplate = ({ title, name, message, details = "" }) => `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:30px 15px;background:#f4f5f7;font-family:Arial,sans-serif;color:#15181E;">
      <div style="max-width:560px;margin:auto;padding:35px;background:#fff;border-radius:12px;">

        <div style="text-align:left;margin-bottom:30px;">
          <img
            src="${LOGO_URL}"
            alt="AvendCrest Logo"
            width="42"
            height="42"
            style="display:inline-block;vertical-align:middle;margin-right:9px;"
          />
          <span style="font-size:25px;font-weight:700;color:#E1161F;vertical-align:middle;">
            AvendCrest
          </span>
        </div>

        <h2>${escapeHtml(title)}</h2>

        <p>Hello ${escapeHtml(name)},</p>

        <p>${message}</p>

        ${details}

        <p style="margin-top:30px;color:#777;font-size:13px;">
          Questions? Contact
          <a href="mailto:${escapeHtml(process.env.MAIL_REPLY_TO)}">
            ${escapeHtml(process.env.MAIL_REPLY_TO)}
          </a>.
        </p>

        <p style="color:#999;font-size:12px;">
          © ${new Date().getFullYear()} AvendCrest. All rights reserved.
        </p>
      </div>
    </body>
  </html>
`;

export const investmentCreatedEmail = (name, investment) => ({
  subject: `Your ${investment.planName} investment is active`,

  html: baseTemplate({
    title: "Investment Created Successfully!",
    name,
    message:
      "Your investment has been created successfully. You can monitor its progress and returns from your AvendCrest dashboard.",
    details: investmentDetails(investment),
  }),

  text: `Hello ${name},

Your investment has been created successfully.

Investment ID: ${investment.investmentId}
Plan: ${investment.planName}
Investment Amount: ${formatAmount(investment.amount, investment.asset)}
USD Value: $${Number(investment.amountUSD).toFixed(2)}
Daily ROI: ${Number(investment.roiRate).toFixed(2)}%
Projected Total ROI: $${Number(investment.projectedRoi).toFixed(2)}
Duration: ${investment.durationDays} days
Start Date: ${formatDate(investment.startDate)}
Maturity Date: ${formatDate(investment.maturityDate)}
Status: ${investment.status}

Thank you for choosing AvendCrest.

Questions? Contact ${process.env.MAIL_REPLY_TO}.`,
});

export const adminNewInvestmentEmail = (user, investment) => ({
  subject: `New investment created - ${investment.investmentId}`,

  html: baseTemplate({
    title: "New Investment Created",
    name: "Administrator",
    message:
      "A user has successfully created a new investment on AvendCrest. The investment details are provided below.",
    details: adminInvestmentDetails(user, investment),
  }),

  text: `A new investment has been created.

INVESTOR INFORMATION
Name: ${user.name}
Email: ${user.email}

INVESTMENT INFORMATION
Investment ID: ${investment.investmentId}
Plan: ${investment.planName}
Investment Amount: ${formatAmount(investment.amount, investment.asset)}
USD Value: $${Number(investment.amountUSD).toFixed(2)}
Daily ROI: ${Number(investment.roiRate).toFixed(2)}%
Projected Total ROI: $${Number(investment.projectedRoi).toFixed(2)}
Duration: ${investment.durationDays} days
Start Date: ${formatDate(investment.startDate)}
Maturity Date: ${formatDate(investment.maturityDate)}
Status: ${investment.status}`,
});

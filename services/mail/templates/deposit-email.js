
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

const baseTemplate = ({ title, name, message, details = "" }) => `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:30px 15px;background:#f4f5f7;font-family:Arial,sans-serif;color:#15181E;">
      <div style="max-width:560px;margin:auto;padding:35px;background:#fff;border-radius:12px;">

        <!-- AvendCrest Branding -->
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

        <h2 style="color:#15181E;">${escapeHtml(title)}</h2>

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

const depositDetails = (deposit) => `
  <div style="background:#f4f5f7;padding:18px;border-radius:8px;margin-top:20px;">

    <p><strong>Deposit ID:</strong> ${escapeHtml(deposit.depositId)}</p>

    <p><strong>Amount:</strong> ${escapeHtml(formatAmount(deposit.amount, deposit.asset))}</p>

    <p><strong>USD Value:</strong> $${Number(deposit.amountUSD).toFixed(2)}</p>

    <p><strong>Network:</strong> ${escapeHtml(deposit.network)}</p>

    <p style="word-break:break-all;">
      <strong>Transaction ID (TXID):</strong><br />
      ${escapeHtml(deposit.txHash || "Not provided")}
    </p>

  </div>
`;

const adminDepositDetails = (user, deposit) => `
  <div style="background:#f4f5f7;padding:18px;border-radius:8px;margin-top:20px;">

    <h3 style="margin-top:0;color:#E1161F;">Depositor Information</h3>

    <p><strong>Name:</strong> ${escapeHtml(user.name)}</p>

    <p><strong>Email:</strong> ${escapeHtml(user.email)}</p>

    <hr style="border:none;border-top:1px solid #ddd;margin:18px 0;" />

    <h3 style="color:#E1161F;">Deposit Information</h3>

    <p><strong>Deposit ID:</strong> ${escapeHtml(deposit.depositId)}</p>

    <p><strong>Amount:</strong> ${escapeHtml(formatAmount(deposit.amount, deposit.asset))}</p>

    <p><strong>USD Value:</strong> $${Number(deposit.amountUSD).toFixed(2)}</p>

    <p><strong>Network:</strong> ${escapeHtml(deposit.network)}</p>

    <p><strong>Wallet Address:</strong><br />
      <span style="word-break:break-all;">${escapeHtml(deposit.walletAddress || "N/A")}</span>
    </p>

    <p><strong>Transaction ID (TXID):</strong><br />
      <span style="word-break:break-all;">${escapeHtml(deposit.txHash || "Not provided")}</span>
    </p>

  </div>
`;

export const depositSubmittedEmail = (name, deposit) => ({
  subject: "Your deposit confirmation has been received",

  html: baseTemplate({
    title: "Deposit Received",
    name,
    message:
      "We've successfully received your deposit confirmation. Our team will review your submission and update you once a decision has been made.",
    details: depositDetails(deposit),
  }),

  text: `Hello ${name},

Your deposit confirmation has been received and is awaiting review.

Deposit ID: ${deposit.depositId}
Amount: ${formatAmount(deposit.amount, deposit.asset)}
USD Value: $${Number(deposit.amountUSD).toFixed(2)}
Network: ${deposit.network}
Transaction ID (TXID): ${deposit.txHash || "Not provided"}

Thank you for using AvendCrest.`,
});

export const depositApprovedEmail = (name, deposit) => ({
  subject: "Your deposit has been approved",

  html: baseTemplate({
    title: "Deposit Approved!",
    name,
    message:
      "Your deposit has been successfully approved and the cryptocurrency has been credited to your wallet.",
    details: depositDetails(deposit),
  }),

  text: `Hello ${name},

Your deposit has been approved and credited to your wallet.

Deposit ID: ${deposit.depositId}
Amount: ${formatAmount(deposit.amount, deposit.asset)}
USD Value: $${Number(deposit.amountUSD).toFixed(2)}
Network: ${deposit.network}
Transaction ID (TXID): ${deposit.txHash || "Not provided"}

Thank you for using AvendCrest.`,
});

export const depositRejectedEmail = (name, deposit) => ({
  subject: "Update regarding your deposit",

  html: baseTemplate({
    title: "Deposit Not Approved",
    name,
    message:
      "Unfortunately, your deposit confirmation could not be approved. Please review the reason below and contact our support team if you need assistance.",
    details: `
      ${depositDetails(deposit)}

      <div style="background:#fff1f1;padding:18px;border-radius:8px;margin-top:15px;">
        <strong>Reason for rejection:</strong>
        <p>${escapeHtml(deposit.rejectionReason || "Please contact support for more information.")}</p>
      </div>
    `,
  }),

  text: `Hello ${name},

Your deposit confirmation was rejected.

Deposit ID: ${deposit.depositId}
Amount: ${formatAmount(deposit.amount, deposit.asset)}
Network: ${deposit.network}
Transaction ID (TXID): ${deposit.txHash || "Not provided"}
Reason: ${deposit.rejectionReason || "Please contact support for more information."}

Please contact ${process.env.MAIL_REPLY_TO} if you need assistance.`,
});

export const adminNewDepositEmail = (user, deposit) => ({
  subject: `New deposit submitted - ${deposit.depositId}`,

  html: baseTemplate({
    title: "New Deposit Submission",
    name: "Administrator",
    message:
      "A new deposit confirmation has been submitted and requires your review.",
    details: adminDepositDetails(user, deposit),
  }),

  text: `A new deposit requires review.

DEPOSITOR INFORMATION
Name: ${user.name}
Email: ${user.email}

DEPOSIT INFORMATION
Deposit ID: ${deposit.depositId}
Amount: ${formatAmount(deposit.amount, deposit.asset)}
USD Value: $${Number(deposit.amountUSD).toFixed(2)}
Network: ${deposit.network}
Wallet Address: ${deposit.walletAddress || "N/A"}
Transaction ID (TXID): ${deposit.txHash || "Not provided"}`,
});

const LOGO_URL = "https://www.avendcrest.com/Avend%20Creast%208.png";

const escapeHtml = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

const formatAmount = (amount, asset) =>
  `${Number(amount).toLocaleString("en-US")} ${asset}`;

const withdrawalDetails = (withdrawal) => `
  <div style="background:#f4f5f7;padding:18px;border-radius:8px;margin-top:20px;">

    <p><strong>Withdrawal ID:</strong> ${escapeHtml(withdrawal.withdrawalId)}</p>

    <p><strong>Asset:</strong> ${escapeHtml(withdrawal.asset)}</p>

    <p><strong>Network:</strong> ${escapeHtml(withdrawal.network)}</p>

    <p><strong>Withdrawal Amount:</strong> ${escapeHtml(formatAmount(withdrawal.amount, withdrawal.asset))}</p>

    <p><strong>Withdrawal Fee:</strong> ${escapeHtml(formatAmount(withdrawal.feeAmount, withdrawal.asset))}</p>

    <p><strong>Net Amount to Receive:</strong> ${escapeHtml(formatAmount(withdrawal.netAmount, withdrawal.asset))}</p>

    <p><strong>Gross USD Value:</strong> $${Number(withdrawal.amountUSD).toFixed(2)}</p>

    <p><strong>Fee USD Value:</strong> $${Number(withdrawal.feeAmountUSD).toFixed(2)}</p>

    <p><strong>Net USD Value:</strong> $${Number(withdrawal.netAmountUSD).toFixed(2)}</p>

    <p style="word-break:break-all;">
      <strong>Destination Address:</strong><br />
      ${escapeHtml(withdrawal.destinationAddress)}
    </p>

    <p><strong>Status:</strong> ${escapeHtml(withdrawal.status)}</p>

  </div>
`;

const adminWithdrawalDetails = (user, withdrawal) => `
  <div style="background:#f4f5f7;padding:18px;border-radius:8px;margin-top:20px;">

    <h3 style="margin-top:0;color:#E1161F;">User Information</h3>

    <p><strong>Name:</strong> ${escapeHtml(user?.name || "Unavailable")}</p>

    <p><strong>Email:</strong> ${escapeHtml(user?.email || "Unavailable")}</p>

    <hr style="border:none;border-top:1px solid #ddd;margin:18px 0;" />

    <h3 style="color:#E1161F;">Withdrawal Information</h3>

    ${withdrawalDetails(withdrawal)}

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

export const withdrawalRequestedEmail = (name, withdrawal) => ({
  subject: "Your withdrawal request has been received",

  html: baseTemplate({
    title: "Withdrawal Request Received",
    name,
    message:
      "We've successfully received your withdrawal request. Your request is now awaiting review by our team. We'll notify you when its status changes.",
    details: withdrawalDetails(withdrawal),
  }),

  text: `Hello ${name},

Your withdrawal request has been received and is awaiting review.

Withdrawal ID: ${withdrawal.withdrawalId}
Asset: ${withdrawal.asset}
Network: ${withdrawal.network}
Withdrawal Amount: ${formatAmount(withdrawal.amount, withdrawal.asset)}
Withdrawal Fee: ${formatAmount(withdrawal.feeAmount, withdrawal.asset)}
Net Amount to Receive: ${formatAmount(withdrawal.netAmount, withdrawal.asset)}
Gross USD Value: $${Number(withdrawal.amountUSD).toFixed(2)}
Fee USD Value: $${Number(withdrawal.feeAmountUSD).toFixed(2)}
Net USD Value: $${Number(withdrawal.netAmountUSD).toFixed(2)}
Destination Address: ${withdrawal.destinationAddress}
Status: ${withdrawal.status}

Your withdrawal request will be reviewed by our team.

Questions? Contact ${process.env.MAIL_REPLY_TO}.`,
});

export const adminNewWithdrawalEmail = (user, withdrawal) => ({
  subject: `New withdrawal request - ${withdrawal.withdrawalId}`,

  html: baseTemplate({
    title: "New Withdrawal Request",
    name: "Administrator",
    message:
      "A user has submitted a new withdrawal request that requires your review.",
    details: adminWithdrawalDetails(user, withdrawal),
  }),

  text: `A new withdrawal request requires review.

USER INFORMATION
Name: ${user?.name || "Unavailable"}
Email: ${user?.email || "Unavailable"}

WITHDRAWAL INFORMATION
Withdrawal ID: ${withdrawal.withdrawalId}
Asset: ${withdrawal.asset}
Network: ${withdrawal.network}
Withdrawal Amount: ${formatAmount(withdrawal.amount, withdrawal.asset)}
Withdrawal Fee: ${formatAmount(withdrawal.feeAmount, withdrawal.asset)}
Net Amount to Receive: ${formatAmount(withdrawal.netAmount, withdrawal.asset)}
Gross USD Value: $${Number(withdrawal.amountUSD).toFixed(2)}
Fee USD Value: $${Number(withdrawal.feeAmountUSD).toFixed(2)}
Net USD Value: $${Number(withdrawal.netAmountUSD).toFixed(2)}
Destination Address: ${withdrawal.destinationAddress}
Status: ${withdrawal.status}`,
});

const withdrawalStatusTemplate = ({
  title,
  name,
  message,
  withdrawal,
  extra = "",
}) => `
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

        ${withdrawalDetails(withdrawal)}
        ${extra}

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

const withdrawalStatusText = (name, withdrawal, message, extra = "") => `
Hello ${name},

${message}

Withdrawal ID: ${withdrawal.withdrawalId}
Asset: ${withdrawal.asset}
Network: ${withdrawal.network}
Withdrawal Amount: ${formatAmount(withdrawal.amount, withdrawal.asset)}
Withdrawal Fee: ${formatAmount(withdrawal.feeAmount, withdrawal.asset)}
Net Amount: ${formatAmount(withdrawal.netAmount, withdrawal.asset)}
Destination Address: ${withdrawal.destinationAddress}
Status: ${withdrawal.status}

${extra}

Questions? Contact ${process.env.MAIL_REPLY_TO}.
`;

export const withdrawalProcessingEmail = (name, withdrawal) => ({
  subject: "Your withdrawal has been approved",

  html: withdrawalStatusTemplate({
    title: "Withdrawal Approved",
    name,
    message:
      "Your withdrawal request has been approved and is now being processed. Our team is arranging the transfer to your destination wallet.",
    withdrawal,
  }),

  text: withdrawalStatusText(
    name,
    withdrawal,
    "Your withdrawal has been approved and is now being processed.",
  ),
});

export const withdrawalCompletedEmail = (name, withdrawal) => ({
  subject: "Your withdrawal has been completed",

  html: withdrawalStatusTemplate({
    title: "Withdrawal Completed!",
    name,
    message:
      "Your withdrawal has been successfully processed. The cryptocurrency has been sent to your destination wallet.",
    withdrawal,
    extra: `
      <div style="background:#eefaf1;padding:18px;border-radius:8px;margin-top:15px;">
        <strong>Blockchain Transaction ID (TXID):</strong>
        <p style="word-break:break-all;">${escapeHtml(withdrawal.txHash)}</p>
      </div>
    `,
  }),

  text: withdrawalStatusText(
    name,
    withdrawal,
    "Your withdrawal has been successfully completed.",
    `Blockchain Transaction ID (TXID): ${withdrawal.txHash || "Not available"}`,
  ),
});

export const withdrawalRejectedEmail = (name, withdrawal) => ({
  subject: "Your withdrawal request was rejected",

  html: withdrawalStatusTemplate({
    title: "Withdrawal Rejected",
    name,
    message:
      "Unfortunately, your withdrawal request could not be approved. The full withdrawal amount, including the fee, has been returned to your wallet.",
    withdrawal,
    extra: `
      <div style="background:#fff1f1;padding:18px;border-radius:8px;margin-top:15px;">
        <strong>Reason for rejection:</strong>
        <p>${escapeHtml(withdrawal.rejectionReason || "Please contact support for more information.")}</p>
      </div>
      <div style="background:#eefaf1;padding:18px;border-radius:8px;margin-top:15px;">
        <strong>Refund confirmation</strong>
        <p>${escapeHtml(formatAmount(withdrawal.amount, withdrawal.asset))} has been restored to your wallet.</p>
      </div>
    `,
  }),

  text: withdrawalStatusText(
    name,
    withdrawal,
    "Your withdrawal request was rejected. The full withdrawal amount, including the fee, has been returned to your wallet.",
    `Rejection reason: ${withdrawal.rejectionReason || "Please contact support."}
Refunded: ${formatAmount(withdrawal.amount, withdrawal.asset)}`,
  ),
});

export const withdrawalFailedEmail = (name, withdrawal) => ({
  subject: "Your withdrawal could not be completed",

  html: withdrawalStatusTemplate({
    title: "Withdrawal Failed",
    name,
    message:
      "Unfortunately, your withdrawal could not be completed. The full withdrawal amount, including the fee, has been returned to your wallet.",
    withdrawal,
    extra: `
      <div style="background:#fff1f1;padding:18px;border-radius:8px;margin-top:15px;">
        <strong>Reason:</strong>
        <p>${escapeHtml(withdrawal.failureReason || "Please contact support for more information.")}</p>
      </div>
      <div style="background:#eefaf1;padding:18px;border-radius:8px;margin-top:15px;">
        <strong>Refund confirmation</strong>
        <p>${escapeHtml(formatAmount(withdrawal.amount, withdrawal.asset))} has been restored to your wallet.</p>
      </div>
    `,
  }),

  text: withdrawalStatusText(
    name,
    withdrawal,
    "Your withdrawal could not be completed. The full withdrawal amount, including the fee, has been returned to your wallet.",
    `Failure reason: ${withdrawal.failureReason || "Please contact support."}
Refunded: ${formatAmount(withdrawal.amount, withdrawal.asset)}`,
  ),
});

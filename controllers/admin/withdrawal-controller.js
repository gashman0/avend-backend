import mongoose from "mongoose";
import Withdrawal from "../../models/withdrawal-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";
import userModel from "../../models/user-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";

import {
  withdrawalProcessingEmail,
  withdrawalCompletedEmail,
  withdrawalRejectedEmail,
  withdrawalFailedEmail,
} from "../../services/mail/templates/withdrawal-email.js";

const SUPPORTED_ASSETS = ["BTC", "ETH", "USDT", "BNB", "SOL"];

const NETWORK_LABELS = {
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
  solana: "Solana",
  bep20: "BNB Smart Chain (BEP20)",
  trc20: "TRC20",
  erc20: "ERC20",
};

const roundCrypto = (value) => Number(Number(value).toFixed(8));
const roundUSD = (value) => Number(Number(value).toFixed(2));

const getAdminId = (req) => req.admin?.id;

const sendWithdrawalStatusNotification = async (
  withdrawalId,
  emailTemplate,
) => {
  try {
    const withdrawal = await Withdrawal.findOne({
      withdrawalId,
    }).lean();

    if (!withdrawal) {
      console.error("Withdrawal notification: withdrawal not found.");
      return;
    }

    const user = await userModel
      .findById(withdrawal.user)
      .select("name email")
      .lean();

    if (!user?.email) {
      console.error("Withdrawal notification: user email not found.");
      return;
    }

    const emailData = {
      withdrawalId: withdrawal.withdrawalId,
      asset: withdrawal.asset,
      network: withdrawal.network,
      destinationAddress: withdrawal.destinationAddress,
      amount: withdrawal.amount,
      feeAmount: withdrawal.feeAmount,
      netAmount: withdrawal.netAmount,
      priceUSD: withdrawal.priceUSD,
      amountUSD: withdrawal.amountUSD,
      feeAmountUSD: withdrawal.feeAmountUSD,
      netAmountUSD: withdrawal.netAmountUSD,
      status: withdrawal.status,
      txHash: withdrawal.txHash,
      rejectionReason: withdrawal.rejectionReason,
      failureReason: withdrawal.failureReason,
    };

    const email = emailTemplate(user.name, emailData);

    void sendEmail({
      to: user.email,
      ...email,
    });
  } catch (error) {
    // Email failure must not undo an already completed financial operation.
    console.error("Withdrawal status email error:", error);
  }
};

const validatePrices = (prices) => {
  for (const asset of SUPPORTED_ASSETS) {
    const price = prices?.[asset];

    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
      throw new Error(`Invalid market price received for ${asset}.`);
    }
  }
};

const formatWithdrawal = (withdrawal) => ({
  id: withdrawal._id.toString(),
  withdrawalId: withdrawal.withdrawalId,

  user: withdrawal.user?.name || "Unknown User",
  email: withdrawal.user?.email || "",

  asset: withdrawal.asset,
  network: NETWORK_LABELS[withdrawal.network] || withdrawal.network,
  networkCode: withdrawal.network,

  destinationAddress: withdrawal.destinationAddress,

  amount: withdrawal.amount,
  feeAmount: withdrawal.feeAmount,
  netAmount: withdrawal.netAmount,

  priceUSD: withdrawal.priceUSD,
  amountUSD: withdrawal.amountUSD,
  feeAmountUSD: withdrawal.feeAmountUSD,
  netAmountUSD: withdrawal.netAmountUSD,

  status: withdrawal.status,

  txHash: withdrawal.txHash || null,

  rejectionReason: withdrawal.rejectionReason || "",
  failureReason: withdrawal.failureReason || "",

  reviewedBy: withdrawal.reviewedBy || null,
  reviewedAt: withdrawal.reviewedAt || null,
  completedAt: withdrawal.completedAt || null,

  date: withdrawal.createdAt,
  createdAt: withdrawal.createdAt,
  updatedAt: withdrawal.updatedAt,
});

// Get all withdrawals with search, filters and pagination.
export const getAllWithdrawals = async (req, res) => {
  try {
    const {
      search = "",
      asset = "All",
      status = "All",
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const pageLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);

    const filter = {};

    if (asset !== "All") {
      filter.asset = asset.toUpperCase();
    }

    if (status !== "All") {
      filter.status = status.toLowerCase();
    }

    if (search.trim()) {
      const searchTerm = search.trim();

      const matchingUsers = await mongoose
        .model("User")
        .find({
          $or: [
            { name: { $regex: searchTerm, $options: "i" } },
            { email: { $regex: searchTerm, $options: "i" } },
          ],
        })
        .distinct("_id");

      filter.$or = [
        {
          withdrawalId: {
            $regex: searchTerm,
            $options: "i",
          },
        },
        {
          destinationAddress: {
            $regex: searchTerm,
            $options: "i",
          },
        },
        { txHash: { $regex: searchTerm, $options: "i" } },
        { user: { $in: matchingUsers } },
      ];
    }

    const [
      withdrawals,
      total,
      pending,
      processing,
      completed,
      rejected,
      failed,
    ] = await Promise.all([
      Withdrawal.find(filter)
        .populate("user", "name email")
        .populate("reviewedBy", "name email")
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit)
        .lean(),

      Withdrawal.countDocuments(filter),
      Withdrawal.countDocuments({ ...filter, status: "pending" }),
      Withdrawal.countDocuments({ ...filter, status: "processing" }),
      Withdrawal.countDocuments({ ...filter, status: "completed" }),
      Withdrawal.countDocuments({ ...filter, status: "rejected" }),
      Withdrawal.countDocuments({ ...filter, status: "failed" }),
    ]);

    const pendingValue = await Withdrawal.aggregate([
      { $match: { ...filter, status: "pending" } },
      {
        $group: {
          _id: null,
          total: { $sum: "$amountUSD" },
        },
      },
    ]);

    return res.status(200).json({
      success: true,

      summary: {
        totalRequests: total,
        pending,
        processing,
        completed,
        rejected,
        failed,
        pendingValueUSD: pendingValue[0]?.total || 0,
      },

      pagination: {
        total,
        page: currentPage,
        limit: pageLimit,
        totalPages: Math.ceil(total / pageLimit),
      },

      withdrawals: withdrawals.map(formatWithdrawal),
    });
  } catch (error) {
    console.error("Get all withdrawals error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve withdrawals.",
    });
  }
};

// Get one withdrawal by its database ID.
export const getWithdrawalById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal ID.",
      });
    }

    const withdrawal = await Withdrawal.findById(id)
      .populate("user", "name email")
      .populate("reviewedBy", "name email")
      .lean();

    if (!withdrawal) {
      return res.status(404).json({
        success: false,
        message: "Withdrawal not found.",
      });
    }

    return res.status(200).json({
      success: true,
      withdrawal: {
        ...formatWithdrawal(withdrawal),
        userId: withdrawal.user?._id || null,
      },
    });
  } catch (error) {
    console.error("Get withdrawal details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve withdrawal details.",
    });
  }
};

// Move a pending withdrawal into processing.

export const processWithdrawal = async (req, res) => {
  let session;

  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal ID.",
      });
    }

    session = await mongoose.startSession();

    let processedWithdrawal;

    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findOneAndUpdate(
        {
          _id: id,
          status: "pending",
        },
        {
          $set: {
            status: "processing",
            reviewedBy: adminId,
            reviewedAt: new Date(),
          },
        },
        {
          new: true,
          session,
        },
      );

      if (!withdrawal) {
        const error = new Error(
          "Withdrawal not found or it is no longer pending.",
        );
        error.statusCode = 409;
        throw error;
      }

      const transaction = await Transaction.findOneAndUpdate(
        {
          transactionId: withdrawal.withdrawalId,
          type: "withdrawal",
          status: "pending",
        },
        {
          $set: {
            status: "processing",
            description:
              `Withdrawal is now being processed. ` +
              `${withdrawal.netAmount} ${withdrawal.asset} ` +
              `will be sent via ${withdrawal.network}.`,
          },
        },
        {
          new: true,
          session,
        },
      );

      if (!transaction) {
        const error = new Error(
          "Matching withdrawal transaction was not found or is no longer pending.",
        );
        error.statusCode = 409;
        throw error;
      }

      processedWithdrawal = withdrawal;
    });

    await sendWithdrawalStatusNotification(
      processedWithdrawal.withdrawalId,
      withdrawalProcessingEmail,
    );

    return res.status(200).json({
      success: true,
      message: "Withdrawal moved to processing successfully.",
      withdrawal: {
        id: processedWithdrawal._id,
        withdrawalId: processedWithdrawal.withdrawalId,
        status: processedWithdrawal.status,
        reviewedAt: processedWithdrawal.reviewedAt,
      },
    });
  } catch (error) {
    console.error("Process withdrawal error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to process withdrawal.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// Complete a processing withdrawal after the crypto has been sent.
export const completeWithdrawal = async (req, res) => {
  let session;

  try {
    const adminId = getAdminId(req);

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    const { id } = req.params;
    const txHash = req.body.txHash?.trim();

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal ID.",
      });
    }

    if (!txHash || txHash.length > 200) {
      return res.status(400).json({
        success: false,
        message: "A valid blockchain transaction hash is required.",
      });
    }

    session = await mongoose.startSession();

    let completedWithdrawal;

    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findOneAndUpdate(
        {
          _id: id,
          status: "processing",
          txHash: null,
        },
        {
          $set: {
            status: "completed",
            txHash,
            completedAt: new Date(),
            reviewedBy: adminId,
            reviewedAt: new Date(),
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );

      if (!withdrawal) {
        const error = new Error(
          "Withdrawal not found, not processing, or already completed.",
        );
        error.statusCode = 409;
        throw error;
      }

      const transaction = await Transaction.findOneAndUpdate(
        {
          transactionId: withdrawal.withdrawalId,
          type: "withdrawal",
          status: "processing",
        },
        {
          $set: {
            status: "completed",
            txHash,
            completedAt: withdrawal.completedAt,
            description:
              `Withdrawal completed. ${withdrawal.netAmount} ` +
              `${withdrawal.asset} sent via ${withdrawal.network}. ` +
              `Fee: ${withdrawal.feeAmount} ${withdrawal.asset}.`,
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );

      if (!transaction) {
        const error = new Error(
          "The matching withdrawal transaction could not be found or is no longer pending.",
        );
        error.statusCode = 409;
        throw error;
      }

      completedWithdrawal = withdrawal;
    });

    await sendWithdrawalStatusNotification(
      completedWithdrawal.withdrawalId,
      withdrawalCompletedEmail,
    );

    return res.status(200).json({
      success: true,
      message: "Withdrawal completed successfully.",
      withdrawal: {
        withdrawalId: completedWithdrawal.withdrawalId,
        status: completedWithdrawal.status,
        txHash: completedWithdrawal.txHash,
        completedAt: completedWithdrawal.completedAt,
      },
    });
  } catch (error) {
    console.error("Complete withdrawal error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This blockchain transaction hash has already been used.",
      });
    }

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to complete withdrawal.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// Shared refund logic for rejected and failed withdrawals.
const refundWithdrawal = async ({
  withdrawalId,
  adminId,
  allowedStatus,
  finalStatus,
  reason,
}) => {
  const { prices } = await getCryptoPrice();
  validatePrices(prices);

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findOneAndUpdate(
        {
          _id: withdrawalId,
          status: allowedStatus,
          txHash: null,
        },
        {
          $set: {
            status: finalStatus,
            reviewedBy: adminId,
            reviewedAt: new Date(),
            ...(finalStatus === "rejected"
              ? { rejectionReason: reason }
              : { failureReason: reason }),
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );

      if (!withdrawal) {
        const error = new Error(
          "Withdrawal not found or it is no longer eligible for a refund.",
        );
        error.statusCode = 409;
        throw error;
      }

      // Find the user's existing wallet.
      const wallet = await Wallet.findOne({
        user: withdrawal.user,
      }).session(session);

      if (!wallet) {
        const error = new Error(
          "The user's wallet could not be found. Refund was not completed.",
        );
        error.statusCode = 404;
        throw error;
      }

      // Restore the original gross amount, including the fee.
      const assetData = wallet.assets[withdrawal.asset];

      if (!assetData) {
        const error = new Error(
          `The user's ${withdrawal.asset} wallet is unavailable.`,
        );
        error.statusCode = 400;
        throw error;
      }

      assetData.balance = roundCrypto(
        (assetData.balance || 0) + withdrawal.amount,
      );

      // Recalculate the wallet's USD valuation.
      let totalBalanceUSD = 0;

      for (const asset of SUPPORTED_ASSETS) {
        const data = wallet.assets[asset];

        data.priceUSD = prices[asset];
        data.valueUSD = roundUSD((data.balance || 0) * prices[asset]);

        totalBalanceUSD += data.valueUSD;
      }

      wallet.totalBalanceUSD = roundUSD(totalBalanceUSD);

      await wallet.save({ session });

      // Update the original transaction. Do not create another one.

      const transaction = await Transaction.findOneAndUpdate(
        {
          transactionId: withdrawal.withdrawalId,
          type: "withdrawal",
          status: allowedStatus,
        },
        {
          $set: {
            status: finalStatus,
            description:
              finalStatus === "rejected"
                ? `Withdrawal rejected. Refund of ${withdrawal.amount} ${withdrawal.asset} returned to wallet. Reason: ${reason}`
                : `Withdrawal failed. Refund of ${withdrawal.amount} ${withdrawal.asset} returned to wallet. Reason: ${reason}`,
          },
          $unset: {
            txHash: 1,
            completedAt: 1,
          },
        },
        {
          new: true,
          session,
        },
      );

      if (!transaction) {
        const error = new Error(
          "The matching withdrawal transaction could not be found or is no longer eligible for this action.",
        );
        error.statusCode = 409;
        throw error;
      }

      if (!transaction) {
        const error = new Error(
          "The matching withdrawal transaction could not be found or is no longer pending.",
        );
        error.statusCode = 409;
        throw error;
      }

      result = {
        withdrawalId: withdrawal.withdrawalId,
        status: withdrawal.status,
        refundAmount: withdrawal.amount,
        asset: withdrawal.asset,
        walletBalance: assetData.balance,
        walletTotalBalanceUSD: wallet.totalBalanceUSD,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};

// Reject a pending withdrawal and refund the gross amount.
export const rejectWithdrawal = async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { id } = req.params;
    const reason = req.body.reason?.trim();

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal ID.",
      });
    }

    if (!reason || reason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "A rejection reason is required (maximum 1000 characters).",
      });
    }

    const result = await refundWithdrawal({
      withdrawalId: id,
      adminId,
      allowedStatus: "pending",
      finalStatus: "rejected",
      reason,
    });

    await sendWithdrawalStatusNotification(
      result.withdrawalId,
      withdrawalRejectedEmail,
    );

    return res.status(200).json({
      success: true,
      message: "Withdrawal rejected and funds refunded successfully.",
      withdrawal: result,
    });
  } catch (error) {
    console.error("Reject withdrawal error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to reject withdrawal.",
    });
  }
};

// Mark a processing withdrawal as failed and refund it.
// Only use this after confirming that the transfer was not sent.
export const failWithdrawal = async (req, res) => {
  try {
    const adminId = getAdminId(req);
    const { id } = req.params;
    const reason = req.body.reason?.trim();

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal ID.",
      });
    }

    if (!reason || reason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "A failure reason is required (maximum 1000 characters).",
      });
    }

    const result = await refundWithdrawal({
      withdrawalId: id,
      adminId,
      allowedStatus: "processing",
      finalStatus: "failed",
      reason,
    });

    await sendWithdrawalStatusNotification(
      result.withdrawalId,
      withdrawalFailedEmail,
    );

    return res.status(200).json({
      success: true,
      message: "Withdrawal marked as failed and funds refunded successfully.",
      withdrawal: result,
    });
  } catch (error) {
    console.error("Fail withdrawal error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to fail withdrawal.",
    });
  }
};

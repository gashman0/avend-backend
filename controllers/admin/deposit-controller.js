import mongoose from "mongoose";
import Deposit from "../../models/deposit-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";
import Referral from "../../models/referral-model.js";
import userModel from "../../models/user-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";
import {
  depositApprovedEmail,
  depositRejectedEmail,
} from "../../services/mail/templates/deposit-email.js";

const SUPPORTED_ASSETS = ["BTC", "ETH", "USDT", "BNB", "SOL"];

const networkLabels = {
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
  solana: "Solana",
  bep20: "BNB Smart Chain (BEP20)",
  trc20: "TRC20",
  erc20: "ERC20",
};

const formatDeposit = (deposit) => ({
  id: deposit._id.toString(),
  depositId: deposit.depositId,

  user: deposit.user?.name || "Unknown User",
  email: deposit.user?.email || "",

  asset: deposit.asset,
  network: networkLabels[deposit.network] || deposit.network,

  amount: `${deposit.amount} ${deposit.asset}`,

  usdValue: `$${(deposit.amountUSD || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`,

  txid: deposit.txHash,
  walletAddress: deposit.walletAddress,
  date: deposit.createdAt,

  status: deposit.status
    ? deposit.status.charAt(0).toUpperCase() + deposit.status.slice(1)
    : "Unknown",

  proofImage: deposit.screenshotUrl,
});

// Get all deposits with search, filters and pagination
export const getAllDeposits = async (req, res) => {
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
      const matchingUsers = await mongoose
        .model("User")
        .find({
          $or: [
            { name: { $regex: search.trim(), $options: "i" } },
            { email: { $regex: search.trim(), $options: "i" } },
          ],
        })
        .distinct("_id");

      filter.$or = [
        { depositId: { $regex: search.trim(), $options: "i" } },
        { txHash: { $regex: search.trim(), $options: "i" } },
        { user: { $in: matchingUsers } },
      ];
    }

    const [deposits, total, pending, approved, rejected] = await Promise.all([
      Deposit.find(filter)
        .populate("user", "name email")
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit)
        .lean(),

      Deposit.countDocuments(filter),
      Deposit.countDocuments({ ...filter, status: "pending" }),
      Deposit.countDocuments({ ...filter, status: "approved" }),
      Deposit.countDocuments({ ...filter, status: "rejected" }),
    ]);

    const pendingValue = await Deposit.aggregate([
      { $match: { ...filter, status: "pending" } },
      { $group: { _id: null, total: { $sum: "$amountUSD" } } },
    ]);

    return res.status(200).json({
      success: true,
      summary: {
        totalRequests: total,
        pending,
        approved,
        rejected,
        pendingValueUSD: pendingValue[0]?.total || 0,
      },
      pagination: {
        total,
        page: currentPage,
        limit: pageLimit,
        totalPages: Math.ceil(total / pageLimit),
      },
      deposits: deposits.map(formatDeposit),
    });
  } catch (error) {
    console.error("Get all deposits error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve deposits.",
    });
  }
};

// Get one deposit by its database ID
export const getDepositById = async (req, res) => {
  try {
    const { id } = req.params;

    console.log("Fetching deposit details:", id);

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid deposit ID.",
      });
    }

    const deposit = await Deposit.findById(id)
      .populate("user", "name email")
      .populate("reviewedBy", "name email")
      .lean();

    if (!deposit) {
      return res.status(404).json({
        success: false,
        message: "Deposit not found.",
      });
    }

    console.log("Deposit found:", deposit.depositId);

    return res.status(200).json({
      success: true,
      deposit: {
        ...formatDeposit(deposit),

        amountValue: deposit.amount,
        amountUSD: deposit.amountUSD,
        priceUSD: deposit.priceUSD,

        rejectionReason: deposit.rejectionReason,
        reviewedAt: deposit.reviewedAt,
        reviewedBy: deposit.reviewedBy,
      },
    });
  } catch (error) {
    console.error("========== GET DEPOSIT DETAILS ERROR ==========");
    console.error({
      message: error.message,
      name: error.name,
      code: error.code,
      stack: error.stack,
    });
    console.error("===============================================");

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve deposit details.",
    });
  }
};

// Approve a deposit and credit the user's wallet

const REFERRAL_REWARD_USDT = 80;

export const approveDeposit = async (req, res) => {
  let session;

  try {
    // 1. Validate admin authentication
    const adminId = req.admin?.id;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    // 2. Validate deposit ID
    const depositId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(depositId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid deposit ID.",
      });
    }

    // 3. Check deposit
    const existingDeposit = await Deposit.findById(depositId).lean();

    if (!existingDeposit) {
      return res.status(404).json({
        success: false,
        message: "Deposit not found.",
      });
    }

    if (existingDeposit.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "This deposit has already been reviewed.",
      });
    }

    // 4. Validate asset
    const asset = existingDeposit.asset;

    if (!SUPPORTED_ASSETS.includes(asset)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported deposit asset: ${asset}.`,
      });
    }

    // 5. Validate deposit quantity
    if (
      typeof existingDeposit.amount !== "number" ||
      !Number.isFinite(existingDeposit.amount) ||
      existingDeposit.amount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid deposit quantity.",
      });
    }

    // 6. Fetch market prices before starting the database transaction
    const { prices, fetchedAt } = await getCryptoPrice();

    for (const supportedAsset of SUPPORTED_ASSETS) {
      const price = prices[supportedAsset];

      if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        throw new Error(`Invalid market price received for ${supportedAsset}.`);
      }
    }

    // 7. Start MongoDB transaction
    session = await mongoose.startSession();

    let approvedDeposit;
    let walletSummary;
    let referralReward = null;

    await session.withTransaction(async () => {
      // 8. Atomically approve deposit
      const deposit = await Deposit.findOneAndUpdate(
        {
          _id: depositId,
          status: "pending",
        },
        {
          $set: {
            status: "approved",
            reviewedBy: adminId,
            reviewedAt: new Date(),
            rejectionReason: "",
          },
        },
        {
          returnDocument: "after",
          session,
        },
      );

      if (!deposit) {
        const error = new Error(
          "Deposit not found or it has already been reviewed.",
        );
        error.statusCode = 409;
        throw error;
      }

      // 9. Find or create depositing user's wallet
      let wallet = await Wallet.findOne({
        user: deposit.user,
      }).session(session);

      if (!wallet) {
        const [newWallet] = await Wallet.create([{ user: deposit.user }], {
          session,
        });

        wallet = newWallet;
      }

      // 10. Credit deposited cryptocurrency
      wallet.assets[asset].balance =
        (wallet.assets[asset].balance || 0) + deposit.amount;

      // 11. Recalculate depositing user's wallet
      let totalBalanceUSD = 0;

      for (const supportedAsset of SUPPORTED_ASSETS) {
        const assetData = wallet.assets[supportedAsset];
        const currentPrice = prices[supportedAsset];

        assetData.priceUSD = currentPrice;

        assetData.valueUSD = Number(
          (assetData.balance * currentPrice).toFixed(2),
        );

        totalBalanceUSD += assetData.valueUSD;
      }

      wallet.totalBalanceUSD = Number(totalBalanceUSD.toFixed(2));

      await wallet.save({ session });

      walletSummary = {
        asset,
        depositedAmount: deposit.amount,
        currentMarketPrice: prices[asset],
        assetBalance: wallet.assets[asset].balance,
        assetValueUSD: wallet.assets[asset].valueUSD,
        totalBalanceUSD: wallet.totalBalanceUSD,
      };

      // 12. Create deposit transaction
      await Transaction.create(
        [
          {
            user: deposit.user,
            transactionId: deposit.depositId,
            type: "deposit",
            asset: deposit.asset,
            amount: deposit.amount,
            amountUSD: deposit.amountUSD,
            status: "completed",
            network: deposit.network,
            txHash: deposit.txHash,
            description: "Deposit approved by admin.",
            completedAt: new Date(),
          },
        ],
        { session },
      );

      // 13. Look for a pending referral belonging to the depositor
      const pendingReferral = await Referral.findOne({
        referredUser: deposit.user,
        status: "pending",
      }).session(session);

      if (pendingReferral) {
        // Ensure this is the referred user's first approved deposit.
        const previousApprovedDeposits = await Deposit.countDocuments({
          user: deposit.user,
          status: "approved",
          _id: { $ne: deposit._id },
        }).session(session);

        if (previousApprovedDeposits === 0) {
          // The reward is exactly 80 USDT.
          const rewardAmount = REFERRAL_REWARD_USDT;

          // Record the actual USD equivalent at the current USDT price.
          const rewardAmountUSD = Number(
            (rewardAmount * prices.USDT).toFixed(2),
          );

          // 14. Atomically claim the referral reward.
          // This prevents two concurrent approvals from rewarding it twice.
          const claimedReferral = await Referral.findOneAndUpdate(
            {
              _id: pendingReferral._id,
              status: "pending",
              qualifyingDeposit: null,
              rewardTransaction: null,
            },
            {
              $set: {
                status: "rewarded",
                qualifyingDeposit: deposit._id,
                rewardAmount,
                rewardAsset: "USDT",
                rewardAmountUSD,
                rewardedAt: new Date(),
              },
            },
            {
              new: true,
              session,
            },
          );

          if (claimedReferral) {
            // 15. Find or create the referrer's wallet
            let referrerWallet = await Wallet.findOne({
              user: claimedReferral.referrer,
            }).session(session);

            if (!referrerWallet) {
              const [newReferrerWallet] = await Wallet.create(
                [{ user: claimedReferral.referrer }],
                { session },
              );

              referrerWallet = newReferrerWallet;
            }

            // 16. Credit exactly 80 USDT
            referrerWallet.assets.USDT.balance =
              (referrerWallet.assets.USDT.balance || 0) + rewardAmount;

            // 17. Recalculate the referrer's wallet valuation
            let referrerTotalBalanceUSD = 0;

            for (const supportedAsset of SUPPORTED_ASSETS) {
              const assetData = referrerWallet.assets[supportedAsset];

              const currentPrice = prices[supportedAsset];

              assetData.priceUSD = currentPrice;

              assetData.valueUSD = Number(
                (assetData.balance * currentPrice).toFixed(2),
              );

              referrerTotalBalanceUSD += assetData.valueUSD;
            }

            referrerWallet.totalBalanceUSD = Number(
              referrerTotalBalanceUSD.toFixed(2),
            );

            await referrerWallet.save({ session });

            // 18. Create referral reward transaction
            const [rewardTransaction] = await Transaction.create(
              [
                {
                  user: claimedReferral.referrer,

                  // Deterministic ID: one reward transaction per referral.
                  transactionId: `REF-${claimedReferral._id}`,

                  type: "referral_reward",
                  asset: "USDT",
                  amount: rewardAmount,
                  amountUSD: rewardAmountUSD,
                  status: "completed",
                  referral: claimedReferral._id,
                  description:
                    "Referral reward: 80 USDT for the referred user's first approved deposit.",
                  completedAt: new Date(),
                },
              ],
              { session },
            );

            // 19. Link the reward transaction to the referral
            claimedReferral.rewardTransaction = rewardTransaction._id;

            await claimedReferral.save({ session });

            referralReward = {
              rewarded: true,
              amount: rewardAmount,
              asset: "USDT",
              amountUSD: rewardAmountUSD,
              referrer: claimedReferral.referrer,
              transactionId: rewardTransaction.transactionId,
              walletBalanceUSD: referrerWallet.totalBalanceUSD,
            };
          }
        }
      }

      approvedDeposit = deposit;
    });

    // Send approval notification after the transaction commits.
    const depositUser = await userModel
      .findById(approvedDeposit.user)
      .select("name email")
      .lean();

    if (depositUser) {
      const email = depositApprovedEmail(depositUser.name, approvedDeposit);

      void sendEmail({
        to: depositUser.email,
        ...email,
      });
    }

    // 20. Successful response
    return res.status(200).json({
      success: true,
      message: referralReward
        ? "Deposit approved and referral reward credited successfully."
        : "Deposit approved and wallet credited successfully.",

      deposit: {
        id: approvedDeposit.depositId,
        status: approvedDeposit.status,
      },

      wallet: walletSummary,

      referralReward,

      marketPricesFetchedAt: fetchedAt,
    });
  } catch (error) {
    console.error("========== APPROVE DEPOSIT ERROR ==========");
    console.error({
      name: error.name,
      message: error.message,
      code: error.code,
      statusCode: error.statusCode,
      stack: error.stack,
    });

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to approve deposit.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// Reject a deposit
export const rejectDeposit = async (req, res) => {
  try {
    const adminId = req.admin?.id;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    const { reason } = req.body;

    if (!reason?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a reason for rejecting this deposit.",
      });
    }

    const deposit = await Deposit.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "pending",
      },
      {
        $set: {
          status: "rejected",
          reviewedBy: adminId,
          reviewedAt: new Date(),
          rejectionReason: reason.trim(),
        },
      },
      {
        returnDocument: "after",
      },
    );

    if (!deposit) {
      return res.status(409).json({
        success: false,
        message: "Deposit not found or it has already been reviewed.",
      });
    }

    // Send rejection notification after successful status update.
    const depositUser = await userModel
      .findById(deposit.user)
      .select("name email")
      .lean();

    if (depositUser) {
      const email = depositRejectedEmail(depositUser.name, deposit);

      void sendEmail({
        to: depositUser.email,
        ...email,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deposit rejected successfully.",
      deposit: {
        id: deposit.depositId,
        status: deposit.status,
        rejectionReason: deposit.rejectionReason,
      },
    });
  } catch (error) {
    console.error("Reject deposit error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reject deposit.",
    });
  }
};

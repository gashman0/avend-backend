
import mongoose from "mongoose";
import Deposit from "../../models/deposit-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js"

const networkLabels = {
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
  solana: "Solana",
  bep20: "BNB Smart Chain (BEP20)",
  trc20: "TRC20",
  erc20: "ERC20",
};

const formatDeposit = (deposit) => ({
  id: deposit.depositId,
  user: deposit.user?.name || "Unknown User",
  email: deposit.user?.email || "",
  asset: deposit.asset,
  network: networkLabels[deposit.network] || deposit.network,
  amount: `${deposit.amount} ${deposit.asset}`,
  usdValue: `$${deposit.amountUSD.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`,
  txid: deposit.txHash,
  walletAddress: deposit.walletAddress,
  date: deposit.createdAt,
  status:
    deposit.status.charAt(0).toUpperCase() + deposit.status.slice(1),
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

    const [deposits, total, pending, approved, rejected] =
      await Promise.all([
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
    const deposit = await Deposit.findById(req.params.id)
      .populate("user", "name email")
      .populate("reviewedBy", "name email")
      .lean();

    if (!deposit) {
      return res.status(404).json({
        success: false,
        message: "Deposit not found.",
      });
    }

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
    console.error("Get deposit details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve deposit details.",
    });
  }
};

// Approve a deposit and credit the user's wallet
export const approveDeposit = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    // Your admin authentication middleware should set req.admin.id.
    const adminId = req.admin?.id;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    let approvedDeposit;

    await session.withTransaction(async () => {
      const deposit = await Deposit.findOneAndUpdate(
        {
          _id: req.params.id,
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
          new: true,
          session,
        }
      );

      if (!deposit) {
        const error = new Error(
          "Deposit not found or it has already been reviewed."
        );
        error.statusCode = 409;
        throw error;
      }

      const asset = deposit.asset;

      const balancePath = `assets.${asset}.balance`;
      const valuePath = `assets.${asset}.valueUSD`;
      const pricePath = `assets.${asset}.priceUSD`;

      await Wallet.findOneAndUpdate(
        { user: deposit.user },
        {
          $inc: {
            [balancePath]: deposit.amount,
            [valuePath]: deposit.amountUSD,
            totalBalanceUSD: deposit.amountUSD,
          },
          $set: {
            [pricePath]: deposit.priceUSD,
          },
          $setOnInsert: {
            user: deposit.user,
          },
        },
        {
          new: true,
          upsert: true,
          setDefaultsOnInsert: true,
          session,
        }
      );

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
        { session }
      );

      approvedDeposit = deposit;
    });

    return res.status(200).json({
      success: true,
      message: "Deposit approved and wallet credited successfully.",
      deposit: {
        id: approvedDeposit.depositId,
        status: approvedDeposit.status,
      },
    });
  } catch (error) {
    console.error("Approve deposit error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message:
        error.statusCode === 409
          ? error.message
          : "Unable to approve deposit.",
    });
  } finally {
    await session.endSession();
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
      { new: true }
    );

    if (!deposit) {
      return res.status(409).json({
        success: false,
        message: "Deposit not found or it has already been reviewed.",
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

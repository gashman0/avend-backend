
import mongoose from "mongoose";
import Deposit from "../../models/deposit-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";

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
export const approveDeposit = async (req, res) => {
  let session;

  try {
    console.log("========== APPROVE CONTROLLER HIT ==========");
    console.log("Request URL:", req.originalUrl);
    console.log("Request method:", req.method);
    console.log("Received ID:", req.params.id);
    console.log("Admin:", req.admin?.id);

    // 1. Check admin authentication
    const adminId = req.admin?.id;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    // 2. Validate MongoDB ID
    const depositId = req.params.id;

    if (!mongoose.Types.ObjectId.isValid(depositId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid deposit ID.",
      });
    }

    // 3. Check whether deposit exists
    const existingDeposit = await Deposit.findById(depositId).lean();

    if (!existingDeposit) {
      return res.status(404).json({
        success: false,
        message: "Deposit not found.",
      });
    }

    // 4. Check whether deposit is still pending
    if (existingDeposit.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "This deposit has already been reviewed.",
      });
    }

    // 5. Validate deposited asset
    const asset = existingDeposit.asset;

    if (!SUPPORTED_ASSETS.includes(asset)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported deposit asset: ${asset}.`,
      });
    }

    // 6. Validate deposited quantity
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

    // 7. Retrieve the latest market prices before opening the transaction.
    // This avoids keeping a MongoDB transaction open during an API request.
    console.log("Fetching latest CoinGecko market prices...");

    const { prices, fetchedAt } = await getCryptoPrice();

    // Validate all five prices.
    for (const supportedAsset of SUPPORTED_ASSETS) {
      const price = prices[supportedAsset];

      if (
        typeof price !== "number" ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        throw new Error(
          `Invalid market price received for ${supportedAsset}.`
        );
      }
    }

    console.log("Market prices retrieved:", prices);
    console.log("Price snapshot time:", fetchedAt);

    // 8. Start MongoDB transaction
    session = await mongoose.startSession();

    let approvedDeposit;
    let walletSummary;

    await session.withTransaction(async () => {
      // Atomically approve the deposit.
      // This prevents the same deposit from being credited twice.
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
        }
      );

      if (!deposit) {
        const error = new Error(
          "Deposit not found or it has already been reviewed."
        );
        error.statusCode = 409;
        throw error;
      }

      // 9. Find or create the user's wallet.
      let wallet = await Wallet.findOne({
        user: deposit.user,
      }).session(session);

      if (!wallet) {
        const [newWallet] = await Wallet.create(
          [{ user: deposit.user }],
          { session }
        );

        wallet = newWallet;
      }

      // 10. Credit the deposited cryptocurrency quantity.
      if (!wallet.assets[asset]) {
        wallet.set(`assets.${asset}`, {
          balance: 0,
          valueUSD: 0,
          priceUSD: 0,
        });
      }

      wallet.assets[asset].balance =
        (wallet.assets[asset].balance || 0) + deposit.amount;

      // 11. Recalculate all asset valuations using the same price snapshot.
      let totalBalanceUSD = 0;

      for (const supportedAsset of SUPPORTED_ASSETS) {
        const assetData = wallet.assets[supportedAsset];

        const currentPrice = prices[supportedAsset];

        assetData.priceUSD = currentPrice;

        assetData.valueUSD = Number(
          (assetData.balance * currentPrice).toFixed(2)
        );

        totalBalanceUSD += assetData.valueUSD;
      }

      // 12. Update the combined available wallet balance.
      wallet.totalBalanceUSD = Number(
        totalBalanceUSD.toFixed(2)
      );

      await wallet.save({ session });

      walletSummary = {
        asset,
        depositedAmount: deposit.amount,
        currentMarketPrice: prices[asset],
        assetBalance: wallet.assets[asset].balance,
        assetValueUSD: wallet.assets[asset].valueUSD,
        totalBalanceUSD: wallet.totalBalanceUSD,
      };

      console.log("Wallet successfully updated:", walletSummary);

      // 13. Create transaction record.
      // Keep the original submitted USD value for historical accuracy.
      const transaction = await Transaction.create(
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

      console.log("Transaction created:", !!transaction.length);

      approvedDeposit = deposit;
    });

    console.log("========== APPROVE DEPOSIT SUCCESS ==========");

    return res.status(200).json({
      success: true,
      message: "Deposit approved and wallet credited successfully.",
      deposit: {
        id: approvedDeposit.depositId,
        status: approvedDeposit.status,
      },
      wallet: walletSummary,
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
      console.log("MongoDB session ended.");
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
      }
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

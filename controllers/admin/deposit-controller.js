import mongoose from "mongoose";
import Deposit from "../../models/deposit-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";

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

    // Validate MongoDB ObjectId.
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
console.log("========== APPROVE CONTROLLER HIT ==========");
console.log("Request URL:", req.originalUrl);
console.log("Request method:", req.method);
console.log("Received ID:", req.params.id);
console.log("Admin:", req.admin?.id);

  const session = await mongoose.startSession();

  try {
    // 1. Check admin authentication
    console.log("\nStep 1: Checking admin authentication");

    const adminId = req.admin?.id;

    console.log("Admin ID:", adminId);

    if (!adminId) {
      console.error("Admin authentication failed.");

      return res.status(401).json({
        success: false,
        message: "Admin authentication required.",
      });
    }

    // 2. Validate MongoDB ID
    const depositId = req.params.id;

    console.log("\nStep 2: Validating deposit ID");
    console.log("Received deposit ID:", depositId);

    const isValidId = mongoose.Types.ObjectId.isValid(depositId);

    console.log("Valid MongoDB ObjectId:", isValidId);

    if (!isValidId) {
      console.error("Invalid MongoDB deposit ID.");

      return res.status(400).json({
        success: false,
        message: "Invalid deposit ID.",
      });
    }

    // 3. Check whether deposit exists
    console.log("\nStep 3: Checking deposit in MongoDB");

    const existingDeposit = await Deposit.findById(depositId).lean();

    console.log("Deposit exists:", !!existingDeposit);

    if (existingDeposit) {
      console.log("Existing deposit details:", {
        mongoId: existingDeposit._id,
        depositId: existingDeposit.depositId,
        asset: existingDeposit.asset,
        amount: existingDeposit.amount,
        status: existingDeposit.status,
        user: existingDeposit.user,
      });
    }

    if (!existingDeposit) {
      console.error("Deposit not found in MongoDB.");

      return res.status(404).json({
        success: false,
        message: "Deposit not found.",
      });
    }

    // 4. Check deposit status
    console.log("\nStep 4: Checking deposit status");

    if (existingDeposit.status !== "pending") {
      console.error("Deposit is not pending:", existingDeposit.status);

      return res.status(409).json({
        success: false,
        message: "This deposit has already been reviewed.",
      });
    }

    let approvedDeposit;

    // 5. Start MongoDB transaction
    console.log("\nStep 5: Starting MongoDB transaction");

    await session.withTransaction(async () => {

      console.log("Updating deposit status...");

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

      console.log("Deposit update successful:", !!deposit);

      if (!deposit) {
        const error = new Error(
          "Deposit not found or it has already been reviewed.",
        );
        error.statusCode = 409;
        throw error;
      }

      // 6. Update wallet
      console.log("\nStep 6: Updating user's wallet");

      const asset = deposit.asset;

      const balancePath = `assets.${asset}.balance`;
      const valuePath = `assets.${asset}.valueUSD`;
      const pricePath = `assets.${asset}.priceUSD`;

      console.log("Wallet update details:", {
        user: deposit.user,
        asset,
        amount: deposit.amount,
        amountUSD: deposit.amountUSD,
        balancePath,
        valuePath,
        pricePath,
      });

      const updatedWallet = await Wallet.findOneAndUpdate(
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
          returnDocument: "after",
          upsert: true,
          setDefaultsOnInsert: true,
          session,
        },
      );

      console.log("Wallet update successful:", !!updatedWallet);

      // 7. Create transaction record
      console.log("\nStep 7: Creating transaction record");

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
        { session },
      );

      console.log("Transaction created:", !!transaction.length);

      approvedDeposit = deposit;

      console.log("Deposit approval transaction completed.");
    });

    console.log("\n========== APPROVE DEPOSIT SUCCESS ==========");

    return res.status(200).json({
      success: true,
      message: "Deposit approved and wallet credited successfully.",
      deposit: {
        id: approvedDeposit.depositId,
        status: approvedDeposit.status,
      },
    });

  } catch (error) {

    console.error("\n========== APPROVE DEPOSIT ERROR ==========");

    console.error("Error details:", {
      name: error.name,
      message: error.message,
      code: error.code,
      codeName: error.codeName,
      statusCode: error.statusCode,
      stack: error.stack,
    });

    console.error("============================================");

    return res.status(error.statusCode || 500).json({
      success: false,
      message:
        error.statusCode === 409
          ? error.message
          : "Unable to approve deposit.",
    });

  } finally {
    await session.endSession();

    console.log("MongoDB session ended.");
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
      { returnDocument: "after" },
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

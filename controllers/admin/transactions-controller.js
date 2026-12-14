
import Transaction from "../../models/transactions-model.js";
import User from "../../models/user-model.js";

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const transactionTypes = [
  "deposit",
  "withdrawal",
  "investment",
  "roi",
  "principal_return",
  "referral_reward",
];

const transactionStatuses = [
  "pending",
  "processing",
  "completed",
  "failed",
  "rejected",
];

const transactionAssets = ["BTC", "ETH", "USDT", "BNB", "SOL"];

export const getAllTransactions = async (req, res) => {
  try {
    // Pagination
    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    // Search and filters
    const search = req.query.search?.trim() || "";
    const type = req.query.type || "All";
    const status = req.query.status || "All";
    const asset = req.query.asset || "All";

    // Validate filters
    if (type !== "All" && !transactionTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction type",
      });
    }

    if (status !== "All" && !transactionStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction status",
      });
    }

    if (asset !== "All" && !transactionAssets.includes(asset)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction asset",
      });
    }

    const transactionFilter = {};

    if (type !== "All") {
      transactionFilter.type = type;
    }

    if (status !== "All") {
      transactionFilter.status = status;
    }

    if (asset !== "All") {
      transactionFilter.asset = asset;
    }

    // Search transaction fields and investor details
    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), "i");

      const matchingUsers = await User.find({
        $or: [
          { name: searchRegex },
          { email: searchRegex },
          { username: searchRegex },
        ],
      }).distinct("_id");

      const searchConditions = [
        { transactionId: searchRegex },
        { txHash: searchRegex },
        { description: searchRegex },
      ];

      if (matchingUsers.length > 0) {
        searchConditions.push({
          user: { $in: matchingUsers },
        });
      }

      transactionFilter.$or = searchConditions;
    }

    // Fetch transactions, counts and statistics
    const [
      transactions,
      filteredTotal,
      statisticsResult,
      totalTransactions,
    ] = await Promise.all([
      Transaction.find(transactionFilter)
        .populate("user", "name email username")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Transaction.countDocuments(transactionFilter),

      Transaction.aggregate([
        {
          $group: {
            _id: null,

            totalTransactions: {
              $sum: 1,
            },

            pendingTransactions: {
              $sum: {
                $cond: [
                  { $in: ["$status", ["pending", "processing"]] },
                  1,
                  0,
                ],
              },
            },

            completedDepositsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "deposit"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            completedWithdrawalsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "withdrawal"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            completedInternalCreditsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      {
                        $in: [
                          "$type",
                          ["roi", "principal_return", "referral_reward"],
                        ],
                      },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },
          },
        },
      ]),

      Transaction.countDocuments(),
    ]);

    const statistics = statisticsResult[0] || {
      totalTransactions: 0,
      pendingTransactions: 0,
      completedDepositsUSD: 0,
      completedWithdrawalsUSD: 0,
      completedInternalCreditsUSD: 0,
    };

    // Format transactions for the admin frontend
    const formattedTransactions = transactions.map((transaction) => ({
      id: transaction._id.toString(),
      transactionId: transaction.transactionId,

      user: transaction.user
        ? {
            id: transaction.user._id.toString(),
            name: transaction.user.name || "Unknown User",
            email: transaction.user.email || "",
            username: transaction.user.username || "",
          }
        : null,

      type: transaction.type,
      asset: transaction.asset || null,
      amount: transaction.amount ?? 0,
      amountUSD: transaction.amountUSD,

      network: transaction.network || "",
      txHash: transaction.txHash || "",

      status: transaction.status,
      description: transaction.description || "",

      completedAt: transaction.completedAt,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    }));

    return res.status(200).json({
      success: true,

      statistics: {
        totalTransactions: statistics.totalTransactions,
        pendingTransactions: statistics.pendingTransactions,
        completedDepositsUSD: statistics.completedDepositsUSD,
        completedWithdrawalsUSD: statistics.completedWithdrawalsUSD,
        completedInternalCreditsUSD:
          statistics.completedInternalCreditsUSD,
      },

      pagination: {
        page,
        limit,
        totalTransactions: filteredTotal,
        totalPages: Math.ceil(filteredTotal / limit),
        hasNextPage: page * limit < filteredTotal,
        hasPreviousPage: page > 1,
      },

      transactions: formattedTransactions,
    });
  } catch (error) {
    console.error("Get admin transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve transactions",
    });
  }
};


import mongoose from "mongoose";
import Referral from "../../models/referral-model.js";

// Get all referrals with search, filters, pagination, and statistics
export const getAllReferrals = async (req, res) => {
  try {
    const {
      search = "",
      status = "All",
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(Number(page) || 1, 1);
    const pageLimit = Math.min(
      Math.max(Number(limit) || 10, 1),
      100
    );

    const filter = {};

    if (status !== "All") {
      const normalizedStatus = status.toLowerCase();

      if (!["pending", "rewarded"].includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid referral status.",
        });
      }

      filter.status = normalizedStatus;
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
        { referralCode: { $regex: searchTerm, $options: "i" } },
        { referrer: { $in: matchingUsers } },
        { referredUser: { $in: matchingUsers } },
      ];
    }

    const [
      referrals,
      total,
      pending,
      rewarded,
      rewardTotals,
    ] = await Promise.all([
      Referral.find(filter)
        .populate("referrer", "name email")
        .populate("referredUser", "name email")
        .populate(
          "qualifyingDeposit",
          "depositId amount asset amountUSD status createdAt"
        )
        .populate(
          "rewardTransaction",
          "transactionId amount asset amountUSD status completedAt"
        )
        .sort({ createdAt: -1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit)
        .lean(),

      Referral.countDocuments(filter),

      Referral.countDocuments({
        ...filter,
        status: "pending",
      }),

      Referral.countDocuments({
        ...filter,
        status: "rewarded",
      }),

      Referral.aggregate([
        {
          $match: {
            ...filter,
            status: "rewarded",
          },
        },
        {
          $group: {
            _id: null,
            totalRewardsUSDT: { $sum: "$rewardAmount" },
            totalRewardsUSD: { $sum: "$rewardAmountUSD" },
          },
        },
      ]),
    ]);

    const totals = rewardTotals[0] || {
      totalRewardsUSDT: 0,
      totalRewardsUSD: 0,
    };

    return res.status(200).json({
      success: true,

      summary: {
        totalReferrals: total,
        pendingReferrals: pending,
        rewardedReferrals: rewarded,
        totalRewardsUSDT: totals.totalRewardsUSDT || 0,
        totalRewardsUSD: totals.totalRewardsUSD || 0,
      },

      pagination: {
        total,
        page: currentPage,
        limit: pageLimit,
        totalPages: Math.ceil(total / pageLimit),
      },

      referrals,
    });
  } catch (error) {
    console.error("Get all referrals error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve referrals.",
    });
  }
};

// Get one referral by its database ID
export const getReferralById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid referral ID.",
      });
    }

    const referral = await Referral.findById(id)
      .populate("referrer", "name email")
      .populate("referredUser", "name email")
      .populate(
        "qualifyingDeposit",
        "depositId amount asset amountUSD status network txHash createdAt reviewedAt"
      )
      .populate(
        "rewardTransaction",
        "transactionId type amount asset amountUSD status description completedAt createdAt"
      )
      .lean();

    if (!referral) {
      return res.status(404).json({
        success: false,
        message: "Referral not found.",
      });
    }

    return res.status(200).json({
      success: true,
      referral,
    });
  } catch (error) {
    console.error("Get referral details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve referral details.",
    });
  }
};

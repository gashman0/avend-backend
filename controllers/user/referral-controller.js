
import mongoose from "mongoose";
import crypto from "crypto";
import userModel from "../../models/user-model.js";
import Referral from "../../models/referral-model.js";

// Generate a unique referral code
const generateUniqueReferralCode = async () => {
  let referralCode;
  let codeExists = true;

  while (codeExists) {
    referralCode = `AVEN${crypto
      .randomBytes(4)
      .toString("hex")
      .toUpperCase()}`;

    codeExists = await userModel.exists({ referralCode });
  }

  return referralCode;
};

// Get referral dashboard and referral history
export const getReferralDashboard = async (req, res) => {
  try {
    // Get authenticated user ID
    const userId = req.user?.id || req.user?._id;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // Pagination
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      50
    );

    const skip = (page - 1) * limit;

    // Get user
    const user = await userModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Generate referral code for existing users who don't have one
    if (!user.referralCode) {
      user.referralCode = await generateUniqueReferralCode();
      await user.save();
    }

    const referralCode = user.referralCode;

    // Build referral link
    const frontendUrl = (
      process.env.FRONTEND_URL ||
      process.env.CLIENT_URL ||
      ""
    ).replace(/\/+$/, "");

    const referralLink = frontendUrl
      ? `${frontendUrl}/signup?ref=${encodeURIComponent(referralCode)}`
      : null;

    // Get referral statistics and history
    const [
      totalReferrals,
      pendingReferrals,
      successfulReferrals,
      rewardTotals,
      referrals,
    ] = await Promise.all([
      Referral.countDocuments({
        referrer: userId,
      }),

      Referral.countDocuments({
        referrer: userId,
        status: "pending",
      }),

      Referral.countDocuments({
        referrer: userId,
        status: "rewarded",
      }),

      Referral.aggregate([
        {
          $match: {
            referrer: new mongoose.Types.ObjectId(userId),
            status: "rewarded",
          },
        },
        {
          $group: {
            _id: null,
            totalUSDT: {
              $sum: "$rewardAmount",
            },
            totalUSD: {
              $sum: "$rewardAmountUSD",
            },
          },
        },
      ]),

      Referral.find({
        referrer: userId,
      })
        .populate(
          "referredUser",
          "name username email createdAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const totalRewardsUSDT = rewardTotals[0]?.totalUSDT || 0;
    const totalRewardsUSD = rewardTotals[0]?.totalUSD || 0;

    // Format referral history
    const referralHistory = referrals.map((referral) => ({
      id: referral._id,

      referredUser: referral.referredUser
        ? {
            id: referral.referredUser._id,
            name: referral.referredUser.name,
            username: referral.referredUser.username,
            email: referral.referredUser.email,
          }
        : null,

      referralCode: referral.referralCode,

      status: referral.status,

      reward: {
        amount: referral.rewardAmount,
        asset: referral.rewardAsset,
        amountUSD: referral.rewardAmountUSD,
      },

      joinedAt:
        referral.referredUser?.createdAt || referral.createdAt,

      rewardedAt: referral.rewardedAt,
    }));

    const totalPages = Math.ceil(totalReferrals / limit);

    return res.status(200).json({
      success: true,
      message: "Referral dashboard retrieved successfully.",

      referral: {
        code: referralCode,
        link: referralLink,
      },

      statistics: {
        totalReferrals,
        pendingReferrals,
        successfulReferrals,
        totalRewardsUSDT,
        totalRewardsUSD,
      },

      history: referralHistory,

      pagination: {
        total: totalReferrals,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Get referral dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve referral dashboard.",
    });
  }
};

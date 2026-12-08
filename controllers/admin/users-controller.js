
import User from "../../models/user-model.js";
import Wallet from "../../models/wallet-model.js";
import Investment from "../../models/investment-model.js";

export const getAdminUsers = async (req, res) => {
  try {
    // Pagination
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    // Search and status filters
    const search = req.query.search?.trim() || "";
    const status = req.query.status || "All";

    const userFilter = {};

    if (search) {
      userFilter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { username: { $regex: search, $options: "i" } },
      ];

      // Also allow searching by MongoDB user ID
      if (/^[0-9a-fA-F]{24}$/.test(search)) {
        userFilter.$or.push({ _id: search });
      }
    }

    if (status !== "All") {
      userFilter.status = status;
    }

    // Fetch users and overall statistics
    const [
      users,
      totalUsers,
      activeUsers,
      inactiveUsers,
      suspendedUsers,
    ] = await Promise.all([
      User.find(userFilter)
        .select("-password")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(),

      User.countDocuments({ status: "Active" }),

      User.countDocuments({ status: "Inactive" }),

      User.countDocuments({ status: "Suspended" }),
    ]);

    // Fetch wallet balances for the current page
    const userIds = users.map((user) => user._id);

    const [wallets, investments] = await Promise.all([
      Wallet.find({ user: { $in: userIds } })
        .select("user totalBalanceUSD")
        .lean(),

      Investment.aggregate([
        {
          $match: {
            user: { $in: userIds },
            status: { $in: ["active", "completed"] },
          },
        },
        {
          $group: {
            _id: "$user",
            totalInvested: { $sum: "$amountUSD" },
          },
        },
      ]),
    ]);

    // Convert related records into lookup maps
    const walletMap = new Map(
      wallets.map((wallet) => [
        wallet.user.toString(),
        wallet.totalBalanceUSD,
      ])
    );

    const investmentMap = new Map(
      investments.map((investment) => [
        investment._id.toString(),
        investment.totalInvested,
      ])
    );

    // Combine user information
    const formattedUsers = users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      username: user.username,
      country: user.country,
      phone: user.phone,
      joined: user.createdAt,
      balance: walletMap.get(user._id.toString()) || 0,
      invested: investmentMap.get(user._id.toString()) || 0,
      status: user.status,
    }));

    // Overall pagination count
    const filteredTotal = await User.countDocuments(userFilter);

    return res.status(200).json({
      success: true,

      statistics: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        suspendedUsers,
      },

      pagination: {
        page,
        limit,
        totalUsers: filteredTotal,
        totalPages: Math.ceil(filteredTotal / limit),
        hasNextPage: page * limit < filteredTotal,
        hasPreviousPage: page > 1,
      },

      users: formattedUsers,
    });
  } catch (error) {
    console.error("Get admin users error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve users",
    });
  }
};

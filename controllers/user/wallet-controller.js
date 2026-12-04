
import Wallet from "../../models/wallet-model.js";
import Deposit from "../../models/deposit-model.js";

export const getWallet = async (req, res) => {
  try {
    const wallet = await Wallet.findOneAndUpdate(
      { user: req.user.id },
      {
        $setOnInsert: {
          user: req.user.id,
        },
      },
      {
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    // Retrieve the user's five most recent deposit submissions.
    const deposits = await Deposit.find({
      user: req.user.id,
    })
      .sort({ createdAt: -1 })
      .limit(5)
      .select(
        "depositId asset amount amountUSD status createdAt txHash"
      )
      .lean();

    const recentDeposits = deposits.map((deposit) => ({
      _id: deposit._id,
      transactionId: deposit.depositId,
      asset: deposit.asset,
      amount: deposit.amount,
      amountUSD: deposit.amountUSD,
      status: deposit.status,
      createdAt: deposit.createdAt,
      txHash: deposit.txHash,
    }));

    return res.status(200).json({
      wallet,
      recentDeposits,
    });
  } catch (error) {
    console.error("Get wallet error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

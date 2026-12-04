import DepositWallet from "../../models/deposit-wallet-model.js";

export const getDepositWallets = async (req, res) => {
  try {
    const wallets = await DepositWallet.find({
      isActive: true,
    })
      .select("asset network address label")
      .sort({ asset: 1 });

    res.status(200).json({
      success: true,
      count: wallets.length,
      wallets,
    });
  } catch (error) {
    console.error("Get deposit wallets error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve deposit wallets.",
    });
  }
};

import mongoose from "mongoose";
import DepositWallet from "../../models/deposit-wallet-model.js";

const ASSETS = ["BTC", "ETH", "SOL", "BNB", "USDT"];

const NETWORKS = [
  "bitcoin",
  "ethereum",
  "solana",
  "bep20",
  "trc20",
  "erc20",
];

// GET ALL DEPOSIT WALLETS
export const getAllDepositWallets = async (req, res) => {
  try {
    const wallets = await DepositWallet.find()
      .sort({ asset: 1, network: 1 });

    return res.status(200).json({
      success: true,
      count: wallets.length,
      wallets,
    });
  } catch (error) {
    console.error("Get all deposit wallets error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve deposit wallets.",
    });
  }
};

// CREATE DEPOSIT WALLET
export const createDepositWallet = async (req, res) => {
  try {
    const { asset, network, address, label } = req.body;

    if (!asset || !network || !address?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Asset, network, and wallet address are required.",
      });
    }

    if (!ASSETS.includes(asset) || !NETWORKS.includes(network)) {
      return res.status(400).json({
        success: false,
        message: "Invalid asset or network.",
      });
    }

    const wallet = await DepositWallet.create({
      asset,
      network,
      address: address.trim(),
      label: label?.trim() || "",
    });

    return res.status(201).json({
      success: true,
      message: "Deposit wallet created successfully.",
      wallet,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A wallet already exists for this asset and network.",
      });
    }

    console.error("Create deposit wallet error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create deposit wallet.",
    });
  }
};

// UPDATE DEPOSIT WALLET
export const updateDepositWallet = async (req, res) => {
  try {
    const { id } = req.params;
    const { asset, network, address, label } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid wallet ID.",
      });
    }

    const updates = {};

    if (asset !== undefined) {
      if (!ASSETS.includes(asset)) {
        return res.status(400).json({
          success: false,
          message: "Invalid asset.",
        });
      }
      updates.asset = asset;
    }

    if (network !== undefined) {
      if (!NETWORKS.includes(network)) {
        return res.status(400).json({
          success: false,
          message: "Invalid network.",
        });
      }
      updates.network = network;
    }

    if (address !== undefined) {
      if (typeof address !== "string" || !address.trim()) {
        return res.status(400).json({
          success: false,
          message: "A valid wallet address is required.",
        });
      }
      updates.address = address.trim();
    }

    if (label !== undefined) {
      if (typeof label !== "string") {
        return res.status(400).json({
          success: false,
          message: "Invalid wallet label.",
        });
      }
      updates.label = label.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    const wallet = await DepositWallet.findByIdAndUpdate(
      id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!wallet) {
      return res.status(404).json({
        success: false,
        message: "Deposit wallet not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deposit wallet updated successfully.",
      wallet,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A wallet already exists for this asset and network.",
      });
    }

    console.error("Update deposit wallet error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update deposit wallet.",
    });
  }
};

// UPDATE WALLET STATUS
export const updateDepositWalletStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid wallet ID.",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean.",
      });
    }

    const wallet = await DepositWallet.findByIdAndUpdate(
      id,
      { $set: { isActive } },
      { new: true, runValidators: true }
    );

    if (!wallet) {
      return res.status(404).json({
        success: false,
        message: "Deposit wallet not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Deposit wallet ${isActive ? "activated" : "deactivated"} successfully.`,
      wallet,
    });
  } catch (error) {
    console.error("Update deposit wallet status error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update deposit wallet status.",
    });
  }
};

// DELETE DEPOSIT WALLET
export const deleteDepositWallet = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid wallet ID.",
      });
    }

    const wallet = await DepositWallet.findByIdAndDelete(id);

    if (!wallet) {
      return res.status(404).json({
        success: false,
        message: "Deposit wallet not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Deposit wallet deleted successfully.",
    });
  } catch (error) {
    console.error("Delete deposit wallet error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete deposit wallet.",
    });
  }
};

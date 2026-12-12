
import Transaction from "../../models/transactions-model.js";
import Deposit from "../../models/deposit-model.js";

const transactionTypeLabels = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  investment: "Investment",
  roi: "ROI Credit",
  principal_return: "Principal Return",
  referral_reward: "Referral Reward",
};

const transactionStatusLabels = {
  pending: "Pending",
  completed: "Completed",
  failed: "Failed",
  rejected: "Rejected",
};

const depositStatusLabels = {
  pending: "Pending",
  approved: "Completed",
  rejected: "Rejected",
};

export const getUserTransactions = async (req, res) => {
  try {
    const userId = req.user.id;

    const [transactions, deposits] = await Promise.all([
      Transaction.find({ user: userId })
        .sort({ createdAt: -1 })
        .select("-__v -user")
        .lean(),

      Deposit.find({ user: userId })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    // Prevent duplicate deposit entries.
    const depositHashes = new Set(
      deposits.map((deposit) => deposit.txHash).filter(Boolean)
    );

    // Format deposit submissions.
    const formattedDeposits = deposits.map((deposit) => ({
      id: deposit.depositId,
      type: "Deposit",
      asset: deposit.asset,
      amount: Number(deposit.amount ?? 0),
      usdValue: Number(deposit.amountUSD ?? 0),
      date: deposit.createdAt,
      status:
        depositStatusLabels[deposit.status] ||
        deposit.status,
      description:
        deposit.status === "approved"
          ? "Deposit successfully approved and credited."
          : deposit.status === "rejected"
          ? "Deposit submission was rejected."
          : "Deposit submitted and awaiting verification.",
      ...(deposit.txHash && {
        txid: deposit.txHash,
      }),
    }));

    // Format ordinary transactions.
    const formattedTransactions = transactions
      .filter((transaction) => {
        return !(
          transaction.type === "deposit" &&
          transaction.txHash &&
          depositHashes.has(transaction.txHash)
        );
      })
      .map((transaction) => ({
        id: transaction.transactionId,
        type:
          transactionTypeLabels[transaction.type] ||
          transaction.type,
        asset: transaction.asset || "USD",
        amount: Number(transaction.amount ?? 0),
        usdValue: Number(transaction.amountUSD ?? 0),
        date: transaction.createdAt,
        status:
          transactionStatusLabels[transaction.status] ||
          transaction.status,
        description:
          transaction.description || "Transaction recorded.",
        ...(transaction.txHash && {
          txid: transaction.txHash,
        }),
      }));

    // Combine and sort newest first.
    const allTransactions = [
      ...formattedDeposits,
      ...formattedTransactions,
    ].sort(
      (a, b) =>
        new Date(b.date).getTime() -
        new Date(a.date).getTime()
    );

    return res.status(200).json({
      success: true,
      count: allTransactions.length,
      transactions: allTransactions,
    });
  } catch (error) {
    console.error("Get user transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your transactions.",
    });
  }
};

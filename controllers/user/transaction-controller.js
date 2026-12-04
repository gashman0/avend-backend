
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
  approved: "Approved",
  rejected: "Rejected",
};

export const getUserTransactions = async (req, res) => {
  try {
    // Retrieve both ordinary transactions and deposit submissions.
    const [transactions, deposits] = await Promise.all([
      Transaction.find({
        user: req.user.id,
      })
        .sort({ createdAt: -1 })
        .select("-__v -user")
        .lean(),

      Deposit.find({
        user: req.user.id,
      })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    // Collect deposit hashes to prevent duplicate deposit entries.
    const depositHashes = new Set(
      deposits.map((deposit) => deposit.txHash).filter(Boolean)
    );

    // Format deposit submissions for the Transactions page.
    const formattedDeposits = deposits.map((deposit) => ({
      id: deposit.depositId,
      type: "Deposit",
      asset: deposit.asset,
      amount: deposit.amount,
      usdValue: deposit.amountUSD,
      date: deposit.createdAt,
      status:
        depositStatusLabels[deposit.status] || deposit.status,
      description: "Deposit submitted and awaiting verification.",
      ...(deposit.txHash && {
        txid: deposit.txHash,
      }),
    }));

    // Format other transactions.
    // Skip transaction deposits already represented by Deposit records.
    const formattedTransactions = transactions
      .filter((transaction) => {
        if (
          transaction.type === "deposit" &&
          transaction.txHash &&
          depositHashes.has(transaction.txHash)
        ) {
          return false;
        }

        return true;
      })
      .map((transaction) => ({
        id: transaction.transactionId,
        type:
          transactionTypeLabels[transaction.type] ||
          transaction.type,
        asset: transaction.asset,
        amount: transaction.amount,
        usdValue: transaction.amountUSD,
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

    // Combine and sort both collections by newest first.
    const allTransactions = [
      ...formattedDeposits,
      ...formattedTransactions,
    ].sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    return res.status(200).json({
      success: true,
      count: allTransactions.length,
      transactions: formattedTransactions,
    });
  } catch (error) {
    console.error("Get user transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your transactions.",
    });
  }
};

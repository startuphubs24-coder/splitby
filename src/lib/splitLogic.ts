// Debt Simplification Algorithm

export interface Balance {
  user_id: string;
  amount: number; // positive means they are owed, negative means they owe
}

export interface SimplifiedDebt {
  from: string;
  to: string;
  amount: number;
}

export function simplifyDebts(balances: Record<string, number>): SimplifiedDebt[] {
  // Separate into debtors (amount < 0) and creditors (amount > 0)
  const debtors: Balance[] = [];
  const creditors: Balance[] = [];

  for (const [user_id, amount] of Object.entries(balances)) {
    if (amount < -0.01) debtors.push({ user_id, amount });
    else if (amount > 0.01) creditors.push({ user_id, amount });
  }

  // Sort by amount desc to optimize the matches (greedy approach)
  debtors.sort((a, b) => a.amount - b.amount); // most negative first
  creditors.sort((a, b) => b.amount - a.amount); // most positive first

  const transactions: SimplifiedDebt[] = [];
  let i = 0; // debtors index
  let j = 0; // creditors index

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const amount = Math.min(-debtor.amount, creditor.amount);

    transactions.push({
      from: debtor.user_id,
      to: creditor.user_id,
      amount: parseFloat(amount.toFixed(2)),
    });

    debtor.amount += amount;
    creditor.amount -= amount;

    if (Math.abs(debtor.amount) < 0.01) i++;
    if (Math.abs(creditor.amount) < 0.01) j++;
  }

  return transactions;
}

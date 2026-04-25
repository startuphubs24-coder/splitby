import { useState, useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import { simplifyDebts, type SimplifiedDebt } from '@/lib/splitLogic';
import { Check, HandCoins } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function Settlements() {
  const { user } = useAuthStore();
  const [debts, setDebts] = useState<SimplifiedDebt[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAndCalculateDebts = async () => {
      if (!user) return;
      try {
        // In a real app we'd fetch all expenses and splits across all groups, or do this per group.
        // For simplicity, let's fetch all splits for groups the user is part of.
        const { data: groupsData } = await supabase.from('group_members').select('group_id').eq('user_id', user.id);
        const groupIds = groupsData?.map(g => g.group_id) || [];

        if (groupIds.length === 0) {
          setLoading(false);
          return;
        }

        const { data: expenses } = await supabase.from('expenses').select('*').in('group_id', groupIds);
        const expenseIds = expenses?.map(e => e.id) || [];

        if (expenseIds.length === 0) {
          setLoading(false);
          return;
        }

        const { data: splits } = await supabase.from('expense_splits').select('*').in('expense_id', expenseIds);
        
        // Fetch settlements to deduct already paid amounts
        // We fetch settlements involving the user
        const { data: settlements } = await supabase
          .from('settlements')
          .select('*')
          .or(`payer_id.eq.${user.id},receiver_id.eq.${user.id}`);

        // Calculate balances
        const balances: Record<string, number> = {};
        
        expenses?.forEach(exp => {
          if (!balances[exp.paid_by]) balances[exp.paid_by] = 0;
          balances[exp.paid_by] += Number(exp.amount);
        });

        splits?.forEach(split => {
          if (!balances[split.user_id]) balances[split.user_id] = 0;
          balances[split.user_id] -= Number(split.amount);
        });
        
        // Adjust balances based on settlements
        settlements?.forEach(settlement => {
          // Payer's balance goes up (they paid back what they owed)
          if (!balances[settlement.payer_id]) balances[settlement.payer_id] = 0;
          balances[settlement.payer_id] += Number(settlement.amount);
          
          // Receiver's balance goes down (they received what they were owed)
          if (!balances[settlement.receiver_id]) balances[settlement.receiver_id] = 0;
          balances[settlement.receiver_id] -= Number(settlement.amount);
        });

        const simplified = simplifyDebts(balances);
        
        // Only show debts involving the current user
        const userDebts = simplified.filter(d => d.from === user.id || d.to === user.id);
        setDebts(userDebts);

      } catch (error) {
        console.error('Error calculating debts:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchAndCalculateDebts();
  }, [user]);

  const handleSettle = async (debt: SimplifiedDebt) => {
    try {
      await supabase.from('settlements').insert({
        payer_id: debt.from,
        receiver_id: debt.to,
        amount: debt.amount,
      });

      // Optimistically remove from list
      setDebts(prev => prev.filter(d => d !== debt));
    } catch (error) {
      console.error('Error settling debt:', error);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl p-8 border border-gray-100 shadow-sm">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
            <HandCoins size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Your Settlements</h1>
            <p className="text-gray-500 text-sm mt-1">Optimized debts across all your groups.</p>
          </div>
        </div>

        {debts.length === 0 ? (
          <div className="text-center py-12 text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-300">
            <p className="text-lg font-medium text-gray-900 mb-1">All settled up!</p>
            <p>You have no pending debts to settle.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {debts.map((debt, index) => {
              const isOwed = debt.to === user?.id;
              const otherUser = isOwed ? debt.from : debt.to;
              
              return (
                <div key={index} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-white border border-gray-100 rounded-xl shadow-sm hover:shadow-md transition-shadow gap-4">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm",
                      isOwed ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                    )}>
                      {otherUser.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm text-gray-500">
                        {isOwed ? 'You are owed by' : 'You owe'} <span className="font-semibold text-gray-900">User {otherUser.substring(0,4)}</span>
                      </p>
                      <p className={cn("text-xl font-bold mt-1", isOwed ? "text-emerald-600" : "text-red-600")}>
                        ₹{debt.amount.toFixed(2)}
                      </p>
                    </div>
                  </div>
                  
                  {!isOwed && (
                    <button
                      onClick={() => handleSettle(debt)}
                      className="flex items-center justify-center gap-2 px-6 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors font-medium text-sm"
                    >
                      <Check size={16} /> Settle Up
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

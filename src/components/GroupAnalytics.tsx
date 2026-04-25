import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import type { Expense } from '@/types';

interface GroupAnalyticsProps {
  expenses: Expense[];
  members: any[];
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function GroupAnalytics({ expenses, members }: GroupAnalyticsProps) {
  const analytics = useMemo(() => {
    // 1. Total Expenses
    const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);

    // 2. Who spent most
    const spendByUser: Record<string, number> = {};
    expenses.forEach(exp => {
      spendByUser[exp.paid_by] = (spendByUser[exp.paid_by] || 0) + Number(exp.amount);
    });

    let topSpenderId = '';
    let topSpenderAmount = 0;
    Object.entries(spendByUser).forEach(([userId, amount]) => {
      if (amount > topSpenderAmount) {
        topSpenderAmount = amount;
        topSpenderId = userId;
      }
    });

    const topSpenderStr = topSpenderId ? `User (${topSpenderId.substring(0, 4)})` : 'No one yet';

    // 3. Monthly expenses (Bar Chart)
    const monthlyMap: Record<string, number> = {};
    expenses.forEach(exp => {
      const date = new Date(exp.custom_date || exp.created_at);
      const month = date.toLocaleString('default', { month: 'short' });
      monthlyMap[month] = (monthlyMap[month] || 0) + Number(exp.amount);
    });
    
    // Sort months roughly
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyData = Object.entries(monthlyMap)
      .map(([name, spent]) => ({ name, spent }))
      .sort((a, b) => months.indexOf(a.name) - months.indexOf(b.name));

    // 4. Categorical expenses (Pie Chart) - fallback to 'Other' if no category
    const categoryMap: Record<string, number> = {};
    expenses.forEach(exp => {
      const cat = exp.category || 'Other';
      categoryMap[cat] = (categoryMap[cat] || 0) + Number(exp.amount);
    });

    const categoryData = Object.entries(categoryMap).map(([name, value]) => ({ name, value }));

    return {
      totalExpenses,
      topSpenderStr,
      topSpenderAmount,
      monthlyData,
      categoryData
    };
  }, [expenses]);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100">
          <p className="text-sm font-medium text-emerald-800 mb-1">Total Group Expenses</p>
          <h3 className="text-2xl font-bold text-emerald-600">₹{analytics.totalExpenses.toFixed(2)}</h3>
        </div>
        <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
          <p className="text-sm font-medium text-blue-800 mb-1">Top Spender</p>
          <h3 className="text-lg font-bold text-blue-600 mb-1">{analytics.topSpenderStr}</h3>
          <p className="text-xs text-blue-500 font-medium">₹{analytics.topSpenderAmount.toFixed(2)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
        <h3 className="text-sm font-bold text-gray-900 mb-4">Monthly Spending</h3>
        <div className="h-[200px] w-full">
          {analytics.monthlyData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.monthlyData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6b7280', fontSize: 12}} dy={10} />
                <Tooltip cursor={{fill: '#f9fafb'}} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Bar dataKey="spent" fill="#10b981" radius={[4, 4, 0, 0]} barSize={30} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-gray-400 text-sm">No monthly data</div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
        <h3 className="text-sm font-bold text-gray-900 mb-4">Expenses by Category</h3>
        <div className="h-[200px] w-full flex items-center justify-center">
          {analytics.categoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {analytics.categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-gray-400 text-sm">No categorical data</div>
          )}
        </div>
        
        {/* Simple Legend */}
        {analytics.categoryData.length > 0 && (
          <div className="flex flex-wrap justify-center gap-3 mt-4">
            {analytics.categoryData.map((entry, index) => (
              <div key={`legend-${index}`} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                <span className="text-xs font-medium text-gray-600">{entry.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

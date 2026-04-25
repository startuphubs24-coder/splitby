import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { type Expense, type Message } from '@/types';
import { Send, Plus, Receipt, Users, BarChart3, List } from 'lucide-react';
import GroupAnalytics from '@/components/GroupAnalytics';
import { cn } from '@/lib/utils';

export default function GroupDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuthStore();
  const [group, setGroup] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [activeTab, setActiveTab] = useState<'expenses' | 'dashboard'>('expenses');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Form State
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Other');
  const [customDate, setCustomDate] = useState('');

  // Split State
  const [paidBy, setPaidBy] = useState('');
  const [splitType, setSplitType] = useState<'equal' | 'unequal'>('equal');
  const [selectedSplitMembers, setSelectedSplitMembers] = useState<string[]>([]);
  const [manualSplits, setManualSplits] = useState<Record<string, string>>({});
  const [splitError, setSplitError] = useState('');
  
  useEffect(() => {
    if (user && !paidBy) setPaidBy(user.id);
    if (members.length > 0 && selectedSplitMembers.length === 0) {
      setSelectedSplitMembers(members.map(m => m.user_id));
    }
  }, [user, members, showAddExpense]);

  useEffect(() => {
    if (!id) return;
    
    // Fetch group details
    const fetchGroupData = async () => {
      const [groupRes, membersRes, expensesRes, messagesRes] = await Promise.all([
        supabase.from('groups').select('*').eq('id', id).single(),
        supabase.from('group_members').select('*').eq('group_id', id),
        supabase.from('expenses').select('*').eq('group_id', id).order('created_at', { ascending: false }),
        supabase.from('messages').select('*').eq('group_id', id).order('created_at', { ascending: true })
      ]);

      let currentMembers = membersRes.data || [];
      if (groupRes.data) setGroup(groupRes.data);
      
      // Auto-join logic if not a member
      if (groupRes.data && user && membersRes.data) {
        const isMember = membersRes.data.some((m: any) => m.user_id === user.id);
        if (!isMember) {
          const { error: joinError } = await supabase
            .from('group_members')
            .insert({ group_id: id, user_id: user.id });
            
          if (!joinError) {
            currentMembers = [...currentMembers, { group_id: id, user_id: user.id }];
            // Send system message
            await supabase.from('messages').insert({
              group_id: id,
              sender_id: user.id,
              message: `system_msg:joined_group::`,
            });
          }
        }
      }
      
      setMembers(currentMembers);
      if (expensesRes.data) setExpenses(expensesRes.data);
      if (messagesRes.data) setMessages(messagesRes.data);
    };

    fetchGroupData();

    // Setup realtime subscription for messages
    const channel = supabase
      .channel(`group:${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${id}` }, (payload) => {
        setMessages((prev) => [...prev, payload.new as Message]);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'expenses', filter: `group_id=eq.${id}` }, (payload) => {
        setExpenses((prev) => [payload.new as Expense, ...prev]);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !id) return;

    try {
      await supabase.from('messages').insert({
        group_id: id,
        sender_id: user.id,
        message: newMessage.trim(),
      });
      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !id || !amount || !description) return;

    try {
      const expenseAmount = parseFloat(amount);
      const chosenDate = customDate || new Date().toISOString();
      
      // Validations
      if (splitType === 'equal' && selectedSplitMembers.length === 0) {
        setSplitError('You must select at least one member to split with.');
        return;
      }
      
      let finalSplits: { user_id: string; amount: number }[] = [];
      
      if (splitType === 'equal') {
        const splitAmount = expenseAmount / selectedSplitMembers.length;
        finalSplits = selectedSplitMembers.map(uid => ({
          user_id: uid,
          amount: splitAmount
        }));
      } else {
        // Unequal Validation
        let sum = 0;
        finalSplits = members.map(m => {
          const amt = parseFloat(manualSplits[m.user_id] || '0');
          sum += amt;
          return { user_id: m.user_id, amount: amt };
        }).filter(s => s.amount > 0);
        
        if (Math.abs(sum - expenseAmount) > 0.01) {
          setSplitError(`The manual split amounts (₹${sum.toFixed(2)}) must exactly equal the total expense amount (₹${expenseAmount.toFixed(2)}).`);
          return;
        }
        if (finalSplits.length === 0) {
          setSplitError('You must allocate amounts to at least one member.');
          return;
        }
      }
      
      setSplitError('');

      const { data: expenseData, error: expenseError } = await supabase
        .from('expenses')
        .insert({
          group_id: id,
          amount: expenseAmount,
          description,
          category,
          paid_by: paidBy,
          custom_date: chosenDate,
        })
        .select()
        .single();
        
      if (expenseError) throw expenseError;

      // Add Splits
      const splitsToInsert = finalSplits.map(s => ({
        expense_id: expenseData.id,
        user_id: s.user_id,
        amount: s.amount
      }));
      await supabase.from('expense_splits').insert(splitsToInsert);

      // Send chat notification
      await supabase.from('messages').insert({
        group_id: id,
        sender_id: user.id,
        message: `system_msg:added_expense:${expenseAmount}:${description}:${finalSplits.length}`,
      });

      setShowAddExpense(false);
      setAmount('');
      setDescription('');
      setCategory('Other');
      setCustomDate('');
      setSplitType('equal');
      setManualSplits({});
      setSelectedSplitMembers(members.map(m => m.user_id));
    } catch (error) {
      console.error('Error adding expense:', error);
    }
  };

  const renderMessage = (msg: Message) => {
    const isSystem = msg.message.startsWith('system_msg:');
    const isMe = msg.sender_id === user?.id;

    if (isSystem) {
      const parts = msg.message.split(':');
      const action = parts[1]; // added_expense or joined_group
      
      if (action === 'joined_group') {
        return (
          <div key={msg.id} className="flex justify-center my-4">
            <div className="bg-emerald-50 text-emerald-600 text-xs px-4 py-2 rounded-full font-medium border border-emerald-100">
              {isMe ? 'You' : `User (${msg.sender_id.substring(0, 4)})`} joined the group
            </div>
          </div>
        );
      }

      const amt = parts[2];
      const desc = parts[3];
      const numMembers = parts[4];
      
      return (
        <div key={msg.id} className="flex justify-center my-4">
          <div className="flex flex-col items-center bg-gray-100 text-gray-500 text-xs px-5 py-2.5 rounded-full font-medium border border-gray-200 shadow-sm text-center">
            <span>{isMe ? 'You' : `User (${msg.sender_id.substring(0, 4)})`} added <strong className="text-gray-700">₹{amt}</strong> for <strong className="text-gray-700">{desc}</strong></span>
            {numMembers && <span className="text-[10px] text-gray-400 mt-0.5">Split among {numMembers} members</span>}
          </div>
        </div>
      );
    }

    return (
      <div key={msg.id} className={cn("flex w-full mb-4", isMe ? "justify-end" : "justify-start")}>
        <div className={cn(
          "max-w-[70%] px-4 py-2 rounded-2xl relative",
          isMe ? "bg-primary text-white rounded-tr-sm" : "bg-white text-gray-800 border border-gray-100 rounded-tl-sm shadow-sm"
        )}>
          {!isMe && <div className="text-[10px] text-gray-400 mb-1 font-medium">{msg.sender_id.substring(0,6)}</div>}
          <div className="text-sm">{msg.message}</div>
          <div className={cn("text-[10px] mt-1 text-right", isMe ? "text-primary-foreground/70" : "text-gray-400")}>
            {new Date(msg.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
          </div>
        </div>
      </div>
    );
  };

  if (!group) return <div>Loading...</div>;

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col md:flex-row gap-6">
      {/* Left Panel - Group Expenses / Dashboard Toggle */}
      <div className="w-full md:w-1/2 flex flex-col bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden h-full">
        <div className="p-6 border-b border-gray-100 bg-white sticky top-0 z-10 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{group.name}</h1>
            <p className="text-sm text-gray-500 mt-1">{members.length} members</p>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                alert('Invite link copied to clipboard!');
              }}
              className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl transition-colors font-medium text-sm border border-gray-200"
            >
              <Users size={18} />
              <span className="hidden lg:inline">Invite Link</span>
            </button>
            <button 
              onClick={() => setShowAddExpense(true)}
              className="flex items-center gap-2 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-xl transition-colors font-medium text-sm shadow-md shadow-emerald-200"
            >
              <Plus size={18} />
              <span className="hidden sm:inline">Add Expense</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100 bg-gray-50/50 p-2 gap-2">
          <button
            onClick={() => setActiveTab('expenses')}
            className={cn(
              "flex-1 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2",
              activeTab === 'expenses' ? "bg-white text-primary shadow-sm border border-gray-200" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
            )}
          >
            <List size={16} /> Expenses
          </button>
          <button
            onClick={() => setActiveTab('dashboard')}
            className={cn(
              "flex-1 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2",
              activeTab === 'dashboard' ? "bg-white text-primary shadow-sm border border-gray-200" : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
            )}
          >
            <BarChart3 size={16} /> Dashboard
          </button>
        </div>

        {activeTab === 'expenses' ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-gray-50/30">
            {expenses.length === 0 ? (
               <div className="flex flex-col items-center justify-center h-full text-gray-500">
                 <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                   <Receipt size={24} className="text-gray-400" />
                 </div>
                 <p>No expenses yet.</p>
                 <button onClick={() => setShowAddExpense(true)} className="text-primary mt-2 text-sm font-medium">Add the first one!</button>
               </div>
            ) : (
              expenses.map(expense => (
                <div key={expense.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
                      <Receipt size={20} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{expense.description}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] uppercase font-bold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
                          {expense.category || 'Other'}
                        </span>
                        <p className="text-xs text-gray-500">
                          {expense.paid_by === user?.id ? 'You' : `User (${expense.paid_by.substring(0,4)})`} paid
                          <span className="mx-1">•</span>
                          {new Date(expense.custom_date || expense.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-bold text-gray-900">₹{expense.amount}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 bg-gray-50/30">
            <GroupAnalytics expenses={expenses} members={members} />
          </div>
        )}
      </div>

      {/* Right Panel - Chat */}
      <div className="w-full md:w-1/2 flex flex-col bg-gray-50 rounded-2xl border border-gray-200 overflow-hidden h-full">
        <div className="bg-white p-4 border-b border-gray-200 sticky top-0 z-10 shadow-sm">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2">Group Activity & Chat</h2>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 flex flex-col">
          {messages.map(renderMessage)}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-gray-200">
          <div className="flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Type a message..."
              className="flex-1 px-4 py-3 bg-gray-50 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary text-sm"
            />
            <button
              type="submit"
              disabled={!newMessage.trim()}
              className="p-3 bg-primary text-white rounded-xl hover:bg-primary-dark transition-colors disabled:opacity-50 shadow-md shadow-emerald-200"
            >
              <Send size={20} className="relative left-[1px]" />
            </button>
          </div>
        </form>
      </div>

      {/* Add Expense Modal */}
      {showAddExpense && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
              <h2 className="text-lg font-bold text-gray-900">Add an Expense</h2>
              <button 
                onClick={() => {
                  setShowAddExpense(false);
                  setSplitError('');
                  setSelectedSplitMembers(members.map(m => m.user_id));
                  setManualSplits({});
                  setSplitType('equal');
                }} 
                className="text-gray-400 hover:text-gray-600 font-bold text-xl"
              >&times;</button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              <form id="expense-form" onSubmit={handleAddExpense} className="space-y-5">
                {splitError && (
                  <div className="text-xs font-semibold text-red-600 bg-red-50 p-3 rounded-lg border border-red-200 shadow-sm">
                    {splitError}
                  </div>
                )}
                
                {/* Basic Details */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                    <input type="text" required value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g. Dinner at Mario's" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Amount (₹)</label>
                    <input type="number" required min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm font-bold" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                    <select value={category} onChange={e => setCategory(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm">
                      <option value="Food & Dining">Food & Dining</option><option value="Transportation">Transportation</option><option value="Entertainment">Entertainment</option><option value="Shopping">Shopping</option><option value="Utilities">Utilities</option><option value="Accommodation">Accommodation</option><option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                    <input type="date" value={customDate} onChange={e => setCustomDate(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Paid By</label>
                    <select value={paidBy} onChange={e => setPaidBy(e.target.value)} className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary text-sm">
                      {members.map(m => (
                        <option key={m.user_id} value={m.user_id}>
                          {m.user_id === user?.id ? 'You' : `User (${m.user_id.substring(0,4)})`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Splitting Section */}
                <div className="border-t border-gray-200 pt-5 mt-5">
                  <label className="block text-sm font-bold text-gray-900 mb-3">Split Options</label>
                  
                  <div className="flex bg-gray-100 p-1 rounded-lg mb-4">
                    <button type="button" onClick={() => setSplitType('equal')} className={cn("flex-1 text-sm py-1.5 rounded-md font-medium transition-colors", splitType === 'equal' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700')}>Split Equally</button>
                    <button type="button" onClick={() => setSplitType('unequal')} className={cn("flex-1 text-sm py-1.5 rounded-md font-medium transition-colors", splitType === 'unequal' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700')}>Split Unequally</button>
                  </div>

                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 max-h-[200px] overflow-y-auto">
                    {splitType === 'equal' ? (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center pb-2 border-b border-gray-200">
                          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Select Members</span>
                          <span className="text-xs font-bold text-primary">₹{amount && selectedSplitMembers.length > 0 ? (parseFloat(amount) / selectedSplitMembers.length).toFixed(2) : '0.00'} / person</span>
                        </div>
                        {members.map(m => (
                          <label key={m.user_id} className="flex items-center gap-3 cursor-pointer p-1 hover:bg-gray-100 rounded">
                            <input 
                              type="checkbox" 
                              checked={selectedSplitMembers.includes(m.user_id)} 
                              onChange={(e) => {
                                if (e.target.checked) setSelectedSplitMembers([...selectedSplitMembers, m.user_id]);
                                else setSelectedSplitMembers(selectedSplitMembers.filter(id => id !== m.user_id));
                              }}
                              className="w-4 h-4 text-primary rounded focus:ring-primary border-gray-300"
                            />
                            <span className="text-sm font-medium text-gray-700">{m.user_id === user?.id ? 'You' : `User (${m.user_id.substring(0,4)})`}</span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center pb-2 border-b border-gray-200">
                          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Exact Amounts</span>
                          <span className="text-xs font-bold text-gray-500">Total: ₹{Object.values(manualSplits).reduce((a, b) => a + (parseFloat(b) || 0), 0).toFixed(2)} / ₹{amount || '0.00'}</span>
                        </div>
                        {members.map(m => (
                          <div key={m.user_id} className="flex items-center justify-between gap-3 p-1">
                            <span className="text-sm font-medium text-gray-700">{m.user_id === user?.id ? 'You' : `User (${m.user_id.substring(0,4)})`}</span>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">₹</span>
                              <input 
                                type="number" 
                                min="0" step="0.01" 
                                value={manualSplits[m.user_id] || ''} 
                                onChange={e => setManualSplits({...manualSplits, [m.user_id]: e.target.value})} 
                                className="w-24 pl-7 pr-2 py-1.5 border border-gray-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary text-right"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </form>
            </div>
            
            <div className="p-4 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3 shrink-0">
              <button 
                type="button" 
                onClick={() => {
                  setShowAddExpense(false);
                  setSplitError('');
                  setSelectedSplitMembers(members.map(m => m.user_id));
                  setManualSplits({});
                  setSplitType('equal');
                }} 
                className="px-5 py-2.5 text-sm font-medium text-gray-700 hover:text-gray-900 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button form="expense-form" type="submit" className="px-5 py-2.5 text-sm font-medium text-white bg-primary rounded-xl hover:bg-primary-dark transition-colors shadow-md shadow-emerald-200">
                Add Expense
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

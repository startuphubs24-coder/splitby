import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { supabase } from '@/lib/supabase';
import type { Group } from '@/types';
import { Plus, Users } from 'lucide-react';

export default function Dashboard() {
  const { user } = useAuthStore();
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [newGroupName, setNewGroupName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchGroups = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('group_members')
        .select(`
          group_id,
          groups (
            id,
            name,
            created_at
          )
        `)
        .eq('user_id', user.id);
      
      if (error) throw error;
      
      const userGroups = data.map((item: any) => item.groups).filter(Boolean);
      setGroups(userGroups);
    } catch (error) {
      console.error('Error fetching groups:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, [user]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newGroupName.trim()) return;
    setCreateError(null);
    
    try {
      // Create group
      const { data: groupData, error: groupError } = await supabase
        .from('groups')
        .insert({ name: newGroupName, created_by: user.id })
        .select()
        .single();
        
      if (groupError) throw groupError;
      
      // Add creator as member
      const { error: memberError } = await supabase
        .from('group_members')
        .insert({ group_id: groupData.id, user_id: user.id });
        
      if (memberError) throw memberError;
      
      setNewGroupName('');
      fetchGroups();
    } catch (error: any) {
      console.error('Error creating group:', error);
      setCreateError(error.message || 'Failed to create group');
    }
  };

  if (loading) {
    return <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;
  }

  return (
    <div className="max-w-5xl mx-auto py-8">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight sm:text-4xl">Split Expenses Easily</h1>
        <p className="mt-4 text-lg text-gray-500">Create a new group or jump into an existing one.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Create Group Column */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 flex flex-col items-center justify-center text-center">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center text-primary mb-6">
            <Plus size={40} />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Create a New Group</h2>
          <p className="text-gray-500 mb-8 font-medium">Start splitting expenses with your friends, family, or trip mates.</p>
          
          <form onSubmit={handleCreateGroup} className="w-full max-w-sm">
            {createError && (
              <div className="mb-4 text-xs text-red-600 bg-red-50 p-3 rounded-lg border border-red-200">
                {createError}
              </div>
            )}
            <input
              type="text"
              placeholder="Enter group name..."
              required
              className="w-full px-4 py-4 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary text-base mb-4 bg-gray-50"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
            />
            <button 
              type="submit" 
              className="w-full py-4 bg-primary text-white font-bold rounded-xl hover:bg-primary-dark transition-colors shadow-lg shadow-emerald-200 flex items-center justify-center gap-2"
            >
              <Plus size={24} /> Create Group
            </button>
          </form>
        </div>

        {/* List of Groups Column */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 flex flex-col max-h-[600px]">
          <h2 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-3">
            <Users className="text-primary" size={32} />
            Your Groups
          </h2>
          
          <div className="flex-1 overflow-y-auto space-y-4 pr-2">
            {groups.length === 0 ? (
              <div className="text-center py-16 text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                <Users size={56} className="mx-auto mb-4 opacity-50" />
                <p className="font-semibold text-gray-600">You don't have any groups yet.</p>
                <p className="text-sm mt-2">Create one on the left to start!</p>
              </div>
            ) : (
              groups.map((group) => (
                <Link
                  key={group.id}
                  to={`/group/${group.id}`}
                  className="block p-5 rounded-xl border border-gray-100 hover:border-primary/40 hover:shadow-md transition-all bg-white hover:bg-primary/5 cursor-pointer relative overflow-hidden group-card shadow-sm"
                >
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-transparent group-hover:bg-primary transition-colors"></div>
                  <h3 className="font-bold text-lg text-gray-900 ml-1">{group.name}</h3>
                  <p className="text-sm text-gray-500 mt-1 ml-1">Created {new Date(group.created_at).toLocaleDateString()}</p>
                </Link>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

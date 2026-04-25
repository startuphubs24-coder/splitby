import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { LogOut, PieChart, Receipt } from 'lucide-react';

export default function Navbar() {
  const { user, signOut } = useAuthStore();

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex">
            <Link to="/" className="flex-shrink-0 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-emerald-400 flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-emerald-200">
                S
              </div>
              <span className="font-bold text-xl tracking-tight text-gray-900">Splitby</span>
            </Link>
            <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
              <Link to="/" className="border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium gap-2 transition-colors">
                <PieChart size={18} /> Dashboard
              </Link>
              <Link to="/settlements" className="border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium gap-2 transition-colors">
                <Receipt size={18} /> Settlements
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500 hidden sm:block">{user?.email}</span>
            <button
              onClick={signOut}
              className="p-2 text-gray-400 hover:text-red-500 transition-colors bg-gray-50 hover:bg-red-50 rounded-full"
              title="Sign out"
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>
      </div>
      
      {/* Mobile menu */}
      <div className="sm:hidden border-t border-gray-200 bg-gray-50 px-4 py-2 flex justify-around">
         <Link to="/" className="text-gray-500 hover:text-primary flex flex-col items-center gap-1 p-2">
            <PieChart size={20} />
            <span className="text-[10px] font-medium">Dashboard</span>
          </Link>
          <Link to="/settlements" className="text-gray-500 hover:text-primary flex flex-col items-center gap-1 p-2">
            <Receipt size={20} />
            <span className="text-[10px] font-medium">Settlements</span>
          </Link>
      </div>
    </nav>
  );
}

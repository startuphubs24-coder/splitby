export interface User {
  id: string;
  email: string;
  full_name?: string;
  avatar_url?: string;
}

export interface Group {
  id: string;
  name: string;
  description?: string;
  created_by: string;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  user?: User;
}

export interface Expense {
  id: string;
  group_id: string;
  amount: number;
  description: string;
  category?: string;
  paid_by: string;
  created_at: string;
  custom_date?: string;
  payer?: User;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  user_id: string;
  amount: number;
  user?: User;
}

export interface Settlement {
  id: string;
  payer_id: string;
  receiver_id: string;
  amount: number;
  created_at: string;
  payer?: User;
  receiver?: User;
}

export interface Message {
  id: string;
  group_id: string;
  sender_id: string;
  message: string;
  created_at: string;
  sender?: User;
}

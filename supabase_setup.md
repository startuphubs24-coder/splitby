-- Enable RLS on all tables
alter table groups enable row level security;
alter table group_members enable row level security;
alter table expenses enable row level security;
alter table expense_splits enable row level security;
alter table settlements enable row level security;
alter table messages enable row level security;

-- 3. Expenses Table
create table expenses (
  id uuid default uuid_generate_v4() primary key,
  group_id uuid references groups(id) on delete cascade not null,
  amount numeric(10,2) not null check (amount > 0),
  description text not null,
  category text default 'Other',
  paid_by uuid references auth.users(id) on delete cascade not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  custom_date timestamp with time zone
);

-- Create policies allowing any logged-in user to freely read/insert/update data
create policy "Allow all authenticated users" on groups for all to authenticated using (true) with check (true);
create policy "Allow all authenticated users" on group_members for all to authenticated using (true) with check (true);
create policy "Allow all authenticated users" on expenses for all to authenticated using (true) with check (true);
create policy "Allow all authenticated users" on expense_splits for all to authenticated using (true) with check (true);
create policy "Allow all authenticated users" on settlements for all to authenticated using (true) with check (true);
create policy "Allow all authenticated users" on messages for all to authenticated using (true) with check (true);
-- ============================================
-- TL Manager — Database Schema
-- Run this in your Supabase SQL Editor
-- ============================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ============================================
-- PROFILES
-- ============================================
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text not null default '',
  avatar_url text,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.email),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================
-- SERIES
-- ============================================
create table public.series (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  description text not null default '',
  cover_url text,
  status text not null default 'ongoing' check (status in ('ongoing', 'completed', 'hiatus')),
  total_chapters integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================
-- CHAPTERS
-- ============================================
create table public.chapters (
  id uuid primary key default uuid_generate_v4(),
  series_id uuid references public.series(id) on delete cascade not null,
  chapter_number integer not null,
  assigned_to uuid references public.profiles(id) on delete set null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'waiting_review', 'completed')),
  deadline timestamptz,
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(series_id, chapter_number)
);

-- ============================================
-- CHAPTER FILES
-- ============================================
create table public.chapter_files (
  id uuid primary key default uuid_generate_v4(),
  chapter_id uuid references public.chapters(id) on delete cascade not null,
  file_type text not null check (file_type in ('raw', 'cleaned', 'translation', 'final')),
  file_name text not null,
  file_path text not null,
  file_size bigint not null default 0,
  mime_type text not null default '',
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================
-- COMMENTS
-- ============================================
create table public.comments (
  id uuid primary key default uuid_generate_v4(),
  chapter_id uuid references public.chapters(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  content text not null,
  attachment_url text,
  attachment_name text,
  created_at timestamptz not null default now()
);

-- ============================================
-- NOTIFICATIONS
-- ============================================
create table public.notifications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text not null,
  message text not null,
  type text not null check (type in ('task_assigned', 'file_uploaded', 'status_changed', 'deadline_approaching', 'comment_added')),
  reference_id uuid,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================
-- ACTIVITY LOGS
-- ============================================
create table public.activity_logs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ============================================
-- INDEXES
-- ============================================
create index idx_chapters_series on public.chapters(series_id);
create index idx_chapters_assigned on public.chapters(assigned_to);
create index idx_chapters_status on public.chapters(status);
create index idx_chapter_files_chapter on public.chapter_files(chapter_id);
create index idx_comments_chapter on public.comments(chapter_id);
create index idx_notifications_user on public.notifications(user_id);
create index idx_notifications_unread on public.notifications(user_id, is_read) where is_read = false;
create index idx_activity_logs_user on public.activity_logs(user_id);
create index idx_activity_logs_entity on public.activity_logs(entity_type, entity_id);

-- ============================================
-- UPDATED_AT TRIGGER
-- ============================================
create or replace function public.handle_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger set_updated_at before update on public.profiles
  for each row execute function public.handle_updated_at();
create trigger set_updated_at before update on public.series
  for each row execute function public.handle_updated_at();
create trigger set_updated_at before update on public.chapters
  for each row execute function public.handle_updated_at();

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================
alter table public.profiles enable row level security;
alter table public.series enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_files enable row level security;
alter table public.comments enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;

-- Helper function to check admin role
create or replace function public.is_admin()
returns boolean as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$ language sql security definer;

-- PROFILES policies
create policy "Users can view all profiles" on public.profiles
  for select using (true);
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);
create policy "Admins can update any profile" on public.profiles
  for update using (public.is_admin());

-- SERIES policies
create policy "Anyone can view series" on public.series
  for select using (true);
create policy "Admins can insert series" on public.series
  for insert with check (public.is_admin());
create policy "Admins can update series" on public.series
  for update using (public.is_admin());
create policy "Admins can delete series" on public.series
  for delete using (public.is_admin());

-- CHAPTERS policies
create policy "Admins can view all chapters" on public.chapters
  for select using (public.is_admin());
create policy "Members can view assigned chapters" on public.chapters
  for select using (auth.uid() = assigned_to);
create policy "Admins can insert chapters" on public.chapters
  for insert with check (public.is_admin());
create policy "Admins can update chapters" on public.chapters
  for update using (public.is_admin());
create policy "Members can update assigned chapters" on public.chapters
  for update using (auth.uid() = assigned_to);
create policy "Admins can delete chapters" on public.chapters
  for delete using (public.is_admin());

-- CHAPTER FILES policies
create policy "Users can view files for accessible chapters" on public.chapter_files
  for select using (
    exists (
      select 1 from public.chapters
      where chapters.id = chapter_files.chapter_id
      and (public.is_admin() or chapters.assigned_to = auth.uid())
    )
  );
create policy "Admins can insert files" on public.chapter_files
  for insert with check (public.is_admin());
create policy "Members can insert files for assigned chapters" on public.chapter_files
  for insert with check (
    exists (
      select 1 from public.chapters
      where chapters.id = chapter_files.chapter_id
      and chapters.assigned_to = auth.uid()
    )
  );
create policy "Admins can delete files" on public.chapter_files
  for delete using (public.is_admin());

-- COMMENTS policies
create policy "Users can view comments for accessible chapters" on public.comments
  for select using (
    exists (
      select 1 from public.chapters
      where chapters.id = comments.chapter_id
      and (public.is_admin() or chapters.assigned_to = auth.uid())
    )
  );
create policy "Users can insert comments for accessible chapters" on public.comments
  for insert with check (
    exists (
      select 1 from public.chapters
      where chapters.id = comments.chapter_id
      and (public.is_admin() or chapters.assigned_to = auth.uid())
    )
  );

-- NOTIFICATIONS policies
create policy "Users can view own notifications" on public.notifications
  for select using (auth.uid() = user_id);
create policy "Users can update own notifications" on public.notifications
  for update using (auth.uid() = user_id);
create policy "System can insert notifications" on public.notifications
  for insert with check (true);

-- ACTIVITY LOGS policies
create policy "Admins can view all activity" on public.activity_logs
  for select using (public.is_admin());
create policy "Members can view own activity" on public.activity_logs
  for select using (auth.uid() = user_id);
create policy "System can insert activity" on public.activity_logs
  for insert with check (true);

-- ============================================
-- STORAGE BUCKETS
-- ============================================
insert into storage.buckets (id, name, public) values ('covers', 'covers', true);
insert into storage.buckets (id, name, public) values ('chapter-files', 'chapter-files', false);
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
insert into storage.buckets (id, name, public) values ('comment-attachments', 'comment-attachments', false);

-- Storage policies
create policy "Public cover access" on storage.objects
  for select using (bucket_id = 'covers');
create policy "Admin cover upload" on storage.objects
  for insert with check (bucket_id = 'covers' and public.is_admin());
create policy "Admin cover delete" on storage.objects
  for delete using (bucket_id = 'covers' and public.is_admin());

create policy "Authenticated file access" on storage.objects
  for select using (bucket_id = 'chapter-files' and auth.role() = 'authenticated');
create policy "Authenticated file upload" on storage.objects
  for insert with check (bucket_id = 'chapter-files' and auth.role() = 'authenticated');
create policy "Admin file delete" on storage.objects
  for delete using (bucket_id = 'chapter-files' and public.is_admin());

create policy "Public avatar access" on storage.objects
  for select using (bucket_id = 'avatars');
create policy "Users can upload own avatar" on storage.objects
  for insert with check (bucket_id = 'avatars' and auth.role() = 'authenticated');

create policy "Authenticated attachment access" on storage.objects
  for select using (bucket_id = 'comment-attachments' and auth.role() = 'authenticated');
create policy "Authenticated attachment upload" on storage.objects
  for insert with check (bucket_id = 'comment-attachments' and auth.role() = 'authenticated');

-- ============================================
-- REALTIME
-- ============================================
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.comments;
alter publication supabase_realtime add table public.chapters;

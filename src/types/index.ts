// ============================================
// TL Manager — Type Definitions
// ============================================

export type UserRole = 'admin' | 'member';

export type SeriesStatus = 'ongoing' | 'completed' | 'hiatus';

export type ChapterStatus = 'pending' | 'in_progress' | 'waiting_review' | 'completed';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type FileType = 'raw' | 'cleaned' | 'translation' | 'final';

export type NotificationType =
  | 'task_assigned'
  | 'file_uploaded'
  | 'status_changed'
  | 'deadline_approaching'
  | 'comment_added';

export type ActivityAction =
  | 'task_created'
  | 'task_assigned'
  | 'status_changed'
  | 'file_uploaded'
  | 'file_deleted'
  | 'comment_added'
  | 'series_created'
  | 'series_updated'
  | 'chapter_created'
  | 'chapter_updated';

export type EntityType = 'series' | 'chapter' | 'file' | 'comment';

// ---- Database row types ----

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Series {
  id: string;
  title: string;
  description: string;
  cover_url: string | null;
  status: SeriesStatus;
  total_chapters: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Chapter {
  id: string;
  series_id: string;
  chapter_number: number;
  assigned_to: string | null;
  priority: Priority;
  status: ChapterStatus;
  deadline: string | null;
  notes: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  // Joined fields
  series?: Series;
  assignee?: Profile;
}

export interface ChapterFile {
  id: string;
  chapter_id: string;
  file_type: FileType;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  uploaded_by: string;
  created_at: string;
  // Joined
  uploader?: Profile;
}

export interface Comment {
  id: string;
  chapter_id: string;
  user_id: string;
  content: string;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
  // Joined
  user?: Profile;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: NotificationType;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  action: ActivityAction;
  entity_type: EntityType;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
  // Joined
  user?: Profile;
}

// ---- Form / input types ----

export interface SeriesFormData {
  title: string;
  description: string;
  status: SeriesStatus;
  total_chapters: number;
  cover?: File;
}

export interface ChapterFormData {
  chapter_number: number;
  assigned_to: string | null;
  priority: Priority;
  status: ChapterStatus;
  deadline: string | null;
  notes: string;
}

// ---- Dashboard stats ----

export interface DashboardStats {
  totalChapters: number;
  pendingChapters: number;
  inProgressChapters: number;
  waitingReviewChapters: number;
  completedChapters: number;
  activeMembers: number;
  totalSeries: number;
}

// ---- Kanban ----

export interface KanbanColumn {
  id: ChapterStatus;
  title: string;
  chapters: Chapter[];
}

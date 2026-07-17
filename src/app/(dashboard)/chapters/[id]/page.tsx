'use client';

import { useEffect, useState, useCallback, use } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Tabs } from '@/components/ui/Tabs';
import { FileUpload } from '@/components/ui/FileUpload';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import {
  getStatusColor, getStatusLabel, getPriorityColor,
  formatDeadline, formatRelativeTime, formatFileSize,
  isImageFile, isDeadlineUrgent,
} from '@/lib/utils';
import type { Chapter, Series, Profile, ChapterFile, Comment, ActivityLog, FileType } from '@/types';
import {
  ArrowLeft, Download, Trash2, Eye, FileIcon, Image as ImageIcon,
  MessageSquare, Clock, Send, Paperclip, Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import Image from 'next/image';

const FILE_TABS = [
  { id: 'raw', label: 'RAW', icon: <FileIcon className="h-4 w-4" /> },
  { id: 'cleaned', label: 'Cleaned', icon: <ImageIcon className="h-4 w-4" /> },
  { id: 'translation', label: 'TL', icon: <FileIcon className="h-4 w-4" /> },
  { id: 'final', label: 'Final', icon: <FileIcon className="h-4 w-4" /> },
];

export default function ChapterDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { profile, isAdmin } = useAuth();
  const supabase = createClient();

  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [series, setSeries] = useState<Series | null>(null);
  const [assignee, setAssignee] = useState<Profile | null>(null);
  const [files, setFiles] = useState<ChapterFile[]>([]);
  const [comments, setComments] = useState<(Comment & { user?: Profile })[]>([]);
  const [activityLogs, setActivityLogs] = useState<(ActivityLog & { user?: Profile })[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFileTab, setActiveFileTab] = useState('raw');
  const [activeSection, setActiveSection] = useState('files');
  const [uploading, setUploading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data: ch } = await supabase.from('chapters').select('*').eq('id', id).single();
    if (ch) {
      setChapter(ch);
      const [{ data: s }, { data: a }, { data: f }, { data: c }, { data: logs }] = await Promise.all([
        supabase.from('series').select('*').eq('id', ch.series_id).single(),
        ch.assigned_to ? supabase.from('profiles').select('*').eq('id', ch.assigned_to).single() : { data: null },
        supabase.from('chapter_files').select('*, uploader:profiles!chapter_files_uploaded_by_fkey(*)').eq('chapter_id', id).order('created_at', { ascending: false }),
        supabase.from('comments').select('*, user:profiles!comments_user_id_fkey(*)').eq('chapter_id', id).order('created_at'),
        supabase.from('activity_logs').select('*, user:profiles!activity_logs_user_id_fkey(*)').eq('entity_id', id).order('created_at', { ascending: false }).limit(20),
      ]);
      setSeries(s);
      setAssignee(a);
      setFiles((f || []) as ChapterFile[]);
      setComments((c || []) as (Comment & { user?: Profile })[]);
      setActivityLogs((logs || []) as (ActivityLog & { user?: Profile })[]);
    }
    setLoading(false);
  }, [id, supabase]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Realtime comments
  useEffect(() => {
    const channel = supabase
      .channel(`comments-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments', filter: `chapter_id=eq.${id}` },
        async (payload) => {
          const { data: user } = await supabase.from('profiles').select('*').eq('id', (payload.new as Comment).user_id).single();
          setComments(prev => [...prev, { ...(payload.new as Comment), user: user || undefined }]);
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id, supabase]);

  const handleFileUpload = async (uploadedFiles: File[], fileType: FileType) => {
    if (uploadedFiles.length === 0) return;
    setUploading(true);
    try {
      for (const file of uploadedFiles) {
        const path = `${id}/${fileType}/${Date.now()}-${file.name}`;
        const { error: uploadErr } = await supabase.storage.from('chapter-files').upload(path, file);
        if (uploadErr) throw uploadErr;

        await supabase.from('chapter_files').insert({
          chapter_id: id,
          file_type: fileType,
          file_name: file.name,
          file_path: path,
          file_size: file.size,
          mime_type: file.type,
          uploaded_by: profile?.id,
        });

        await supabase.from('activity_logs').insert({
          user_id: profile?.id,
          action: 'file_uploaded',
          entity_type: 'file',
          entity_id: id,
          metadata: { file_name: file.name, file_type: fileType },
        });
      }

      // If member uploads TL, auto-update status
      if (fileType === 'translation' && !isAdmin && chapter?.status === 'in_progress') {
        await supabase.from('chapters').update({ status: 'waiting_review' }).eq('id', id);
        await supabase.from('notifications').insert({
          user_id: chapter.created_by,
          title: 'Translation Uploaded',
          message: `${profile?.full_name} uploaded TL for ${series?.title} Ch. ${chapter.chapter_number}`,
          type: 'file_uploaded',
          reference_id: id,
        });
      }

      toast.success('Files uploaded');
      fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally { setUploading(false); }
  };

  const handleDeleteFile = async (file: ChapterFile) => {
    if (!confirm(`Delete ${file.file_name}?`)) return;
    await supabase.storage.from('chapter-files').remove([file.file_path]);
    await supabase.from('chapter_files').delete().eq('id', file.id);
    await supabase.from('activity_logs').insert({
      user_id: profile?.id, action: 'file_deleted', entity_type: 'file', entity_id: id,
      metadata: { file_name: file.file_name },
    });
    toast.success('File deleted');
    fetchData();
  };

  const handleDownload = async (file: ChapterFile) => {
    const { data } = await supabase.storage.from('chapter-files').download(file.file_path);
    if (data) {
      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url; a.download = file.file_name; a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handlePreview = async (file: ChapterFile) => {
    if (isImageFile(file.file_name)) {
      const { data } = await supabase.storage.from('chapter-files').download(file.file_path);
      if (data) {
        setPreviewUrl(URL.createObjectURL(data));
        setPreviewName(file.file_name);
      }
    }
  };

  const handleSendComment = async () => {
    if (!commentText.trim()) return;
    setSendingComment(true);
    try {
      await supabase.from('comments').insert({
        chapter_id: id,
        user_id: profile?.id,
        content: commentText.trim(),
      });
      await supabase.from('activity_logs').insert({
        user_id: profile?.id, action: 'comment_added', entity_type: 'comment', entity_id: id,
        metadata: { content: commentText.trim().slice(0, 100) },
      });
      setCommentText('');
    } catch (err: unknown) {
      toast.error('Failed to send comment');
    } finally { setSendingComment(false); }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!chapter) return;
    await supabase.from('chapters').update({ status: newStatus }).eq('id', id);
    await supabase.from('activity_logs').insert({
      user_id: profile?.id, action: 'status_changed', entity_type: 'chapter', entity_id: id,
      metadata: { old_status: chapter.status, new_status: newStatus },
    });
    if (chapter.assigned_to && chapter.assigned_to !== profile?.id) {
      await supabase.from('notifications').insert({
        user_id: chapter.assigned_to,
        title: 'Status Changed',
        message: `${series?.title} Ch. ${chapter.chapter_number} status changed to ${getStatusLabel(newStatus)}`,
        type: 'status_changed', reference_id: id,
      });
    }
    toast.success(`Status updated to ${getStatusLabel(newStatus)}`);
    fetchData();
  };

  if (loading) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!chapter || !series) {
    return <div className="p-6"><EmptyState title="Chapter not found" /></div>;
  }

  const filteredFiles = files.filter(f => f.file_type === activeFileTab);
  const fileCounts = FILE_TABS.map(t => ({ ...t, count: files.filter(f => f.file_type === t.id).length }));

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <Link href={`/series/${series.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> {series.title}
      </Link>

      {/* Chapter Info Card */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card variant="default" padding="lg">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h1 className="text-xl lg:text-2xl font-bold">Chapter {chapter.chapter_number}</h1>
              <p className="text-sm text-muted-foreground mt-0.5">{series.title}</p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <Badge variant="status" className={getStatusColor(chapter.status)}>{getStatusLabel(chapter.status)}</Badge>
                <Badge variant="priority" className={getPriorityColor(chapter.priority)}>{chapter.priority}</Badge>
                {chapter.deadline && (
                  <span className={`flex items-center gap-1 text-xs ${isDeadlineUrgent(chapter.deadline) ? 'text-destructive' : 'text-muted-foreground'}`}>
                    <Clock className="h-3 w-3" /> {formatDeadline(chapter.deadline)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              {assignee && (
                <div className="flex items-center gap-2">
                  <Avatar src={assignee.avatar_url} name={assignee.full_name} size="sm" />
                  <div className="text-right">
                    <p className="text-sm font-medium">{assignee.full_name}</p>
                    <p className="text-xs text-muted-foreground">Assigned</p>
                  </div>
                </div>
              )}
              {(isAdmin || chapter.assigned_to === profile?.id) && (
                <select
                  value={chapter.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="text-xs rounded-lg border border-border bg-card px-2 py-1 focus:outline-none focus:ring-2 focus:ring-accent/50"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="waiting_review">Waiting Review</option>
                  <option value="completed">Completed</option>
                </select>
              )}
            </div>
          </div>
          {chapter.notes && (
            <div className="mt-4 p-3 rounded-lg bg-muted/50 border border-border">
              <p className="text-xs font-medium text-muted-foreground mb-1">Notes</p>
              <p className="text-sm">{chapter.notes}</p>
            </div>
          )}
        </Card>
      </motion.div>

      {/* Section Tabs */}
      <Tabs
        tabs={[
          { id: 'files', label: 'Files', count: files.length },
          { id: 'comments', label: 'Comments', count: comments.length },
          { id: 'activity', label: 'Activity', count: activityLogs.length },
        ]}
        activeTab={activeSection}
        onChange={setActiveSection}
      />

      {/* FILES SECTION */}
      {activeSection === 'files' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <Tabs tabs={fileCounts} activeTab={activeFileTab} onChange={setActiveFileTab} />

          {(isAdmin || (chapter.assigned_to === profile?.id && (activeFileTab === 'translation' || activeFileTab === 'final'))) && (
            <FileUpload
              accept="image/*,.pdf,.zip,.psd,.ai,.txt,.doc,.docx"
              onFilesSelected={(f) => handleFileUpload(f, activeFileTab as FileType)}
              disabled={uploading}
            />
          )}

          {filteredFiles.length === 0 ? (
            <EmptyState title="No files yet" description={`No ${activeFileTab} files uploaded for this chapter`} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredFiles.map((file) => (
                <Card key={file.id} variant="default" className="group">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-muted shrink-0">
                      {isImageFile(file.file_name) ? <ImageIcon className="h-5 w-5 text-accent" /> : <FileIcon className="h-5 w-5 text-muted-foreground" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{file.file_name}</p>
                      <p className="text-xs text-muted-foreground">{formatFileSize(file.file_size)}</p>
                      <p className="text-xs text-muted-foreground">{formatRelativeTime(file.created_at)}</p>
                    </div>
                  </div>
                  <div className="flex gap-1 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    {isImageFile(file.file_name) && (
                      <button onClick={() => handlePreview(file)} className="p-1.5 rounded-lg hover:bg-muted transition-colors" title="Preview">
                        <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                    )}
                    <button onClick={() => handleDownload(file)} className="p-1.5 rounded-lg hover:bg-muted transition-colors" title="Download">
                      <Download className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                    {isAdmin && (
                      <button onClick={() => handleDeleteFile(file)} className="p-1.5 rounded-lg hover:bg-destructive/10 transition-colors" title="Delete">
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* COMMENTS SECTION */}
      {activeSection === 'comments' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          <Card variant="default" padding="lg">
            {comments.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">No comments yet. Start the discussion.</div>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto mb-4">
                {comments.map((c) => (
                  <div key={c.id} className={`flex gap-3 ${c.user_id === profile?.id ? 'flex-row-reverse' : ''}`}>
                    <Avatar src={c.user?.avatar_url ?? null} name={c.user?.full_name || 'User'} size="sm" />
                    <div className={`max-w-[75%] ${c.user_id === profile?.id ? 'items-end' : ''}`}>
                      <div className={`rounded-2xl px-4 py-2.5 ${c.user_id === profile?.id ? 'gradient-primary text-white' : 'bg-muted'}`}>
                        <p className="text-sm">{c.content}</p>
                      </div>
                      <div className={`flex items-center gap-2 mt-1 ${c.user_id === profile?.id ? 'justify-end' : ''}`}>
                        <span className="text-[10px] text-muted-foreground">{c.user?.full_name}</span>
                        <span className="text-[10px] text-muted-foreground">{formatRelativeTime(c.created_at)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Comment Input */}
            <div className="flex items-center gap-2 pt-3 border-t border-border">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendComment(); } }}
                placeholder="Type a message..."
                className="flex-1 bg-muted rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-accent/50"
              />
              <Button size="icon" onClick={handleSendComment} isLoading={sendingComment} disabled={!commentText.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        </motion.div>
      )}

      {/* ACTIVITY SECTION */}
      {activeSection === 'activity' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          <Card variant="default" padding="lg">
            {activityLogs.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">No activity yet</div>
            ) : (
              <div className="space-y-4">
                {activityLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3">
                    <Avatar src={log.user?.avatar_url ?? null} name={log.user?.full_name || 'System'} size="xs" />
                    <div className="flex-1">
                      <p className="text-sm">
                        <span className="font-medium">{log.user?.full_name || 'System'}</span>{' '}
                        <span className="text-muted-foreground">{log.action.replace(/_/g, ' ')}</span>
                      </p>
                      {log.metadata && Object.keys(log.metadata).length > 0 && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {JSON.stringify(log.metadata).slice(0, 100)}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground mt-0.5">{formatRelativeTime(log.created_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </motion.div>
      )}

      {/* File Preview Modal */}
      <Modal isOpen={!!previewUrl} onClose={() => setPreviewUrl(null)} title={previewName} size="xl">
        {previewUrl && (
          <div className="relative w-full max-h-[70vh] overflow-auto rounded-lg">
            <img src={previewUrl} alt={previewName} className="w-full h-auto rounded-lg" />
          </div>
        )}
      </Modal>
    </div>
  );
}

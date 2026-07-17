'use client';

import { useEffect, useState, useCallback, use } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Modal } from '@/components/ui/Modal';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { getStatusColor, getStatusLabel, getPriorityColor, formatDeadline, isDeadlineUrgent } from '@/lib/utils';
import type { Series, Chapter, Profile, Priority, ChapterStatus } from '@/types';
import {
  Plus, ArrowLeft, BookOpen, Edit3, Trash2,
  Clock, AlertTriangle, CheckCircle2, ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.04 } } };
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

export default function SeriesDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { isAdmin } = useAuth();
  const [series, setSeries] = useState<Series | null>(null);
  const [chapters, setChapters] = useState<(Chapter & { assignee?: Profile })[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [showChapterModal, setShowChapterModal] = useState(false);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [chapterForm, setChapterForm] = useState({
    chapter_number: 1,
    assigned_to: '',
    priority: 'medium' as Priority,
    status: 'pending' as ChapterStatus,
    deadline: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const supabase = createClient();

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: s }, { data: ch }, { data: m }] = await Promise.all([
      supabase.from('series').select('*').eq('id', id).single(),
      supabase.from('chapters').select('*, assignee:profiles!chapters_assigned_to_fkey(*)').eq('series_id', id).order('chapter_number'),
      supabase.from('profiles').select('*'),
    ]);
    setSeries(s);
    setChapters((ch || []) as (Chapter & { assignee?: Profile })[]);
    setMembers(m || []);
    setLoading(false);
  }, [id, supabase]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSaveChapter = async () => {
    if (chapterForm.chapter_number <= 0) { toast.error('Invalid chapter number'); return; }
    setSaving(true);
    try {
      const payload = {
        series_id: id,
        chapter_number: chapterForm.chapter_number,
        assigned_to: chapterForm.assigned_to || null,
        priority: chapterForm.priority,
        status: chapterForm.status,
        deadline: chapterForm.deadline || null,
        notes: chapterForm.notes,
      };

      if (editingChapter) {
        const { error } = await supabase.from('chapters').update(payload).eq('id', editingChapter.id);
        if (error) throw error;

        if (chapterForm.assigned_to && chapterForm.assigned_to !== editingChapter.assigned_to) {
          await supabase.from('notifications').insert({
            user_id: chapterForm.assigned_to,
            title: 'New Task Assigned',
            message: `You have been assigned ${series?.title} Ch. ${chapterForm.chapter_number}`,
            type: 'task_assigned',
            reference_id: editingChapter.id,
          });
        }

        toast.success('Chapter updated');
      } else {
        const { data: newCh, error } = await supabase.from('chapters').insert(payload).select().single();
        if (error) throw error;

        await supabase.from('activity_logs').insert({
          action: 'chapter_created',
          entity_type: 'chapter',
          entity_id: newCh.id,
          metadata: { series_title: series?.title, chapter_number: chapterForm.chapter_number },
        });

        if (chapterForm.assigned_to) {
          await supabase.from('notifications').insert({
            user_id: chapterForm.assigned_to,
            title: 'New Task Assigned',
            message: `You have been assigned ${series?.title} Ch. ${chapterForm.chapter_number}`,
            type: 'task_assigned',
            reference_id: newCh.id,
          });
        }

        toast.success('Chapter created');
      }

      setShowChapterModal(false);
      setEditingChapter(null);
      resetForm();
      fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally { setSaving(false); }
  };

  const resetForm = () => {
    const nextNum = chapters.length > 0 ? Math.max(...chapters.map(c => c.chapter_number)) + 1 : 1;
    setChapterForm({ chapter_number: nextNum, assigned_to: '', priority: 'medium', status: 'pending', deadline: '', notes: '' });
  };

  const handleDeleteChapter = async (chId: string) => {
    if (!confirm('Delete this chapter?')) return;
    const { error } = await supabase.from('chapters').delete().eq('id', chId);
    if (error) { toast.error(error.message); return; }
    toast.success('Chapter deleted');
    fetchData();
  };

  const openEditChapter = (ch: Chapter) => {
    setEditingChapter(ch);
    setChapterForm({
      chapter_number: ch.chapter_number,
      assigned_to: ch.assigned_to || '',
      priority: ch.priority as Priority,
      status: ch.status as ChapterStatus,
      deadline: ch.deadline ? ch.deadline.split('T')[0] : '',
      notes: ch.notes,
    });
    setShowChapterModal(true);
  };

  if (loading) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!series) {
    return (
      <div className="p-6">
        <EmptyState title="Series not found" description="This series doesn't exist or has been deleted" />
      </div>
    );
  }

  const completedCount = chapters.filter(c => c.status === 'completed').length;

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Back */}
      <Link href="/series" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
        <ArrowLeft className="h-4 w-4" /> Back to Series
      </Link>

      {/* Series Header */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card variant="default" padding="none" className="overflow-hidden">
          <div className="flex flex-col sm:flex-row">
            <div className="relative w-full sm:w-48 h-48 sm:h-auto bg-muted shrink-0">
              {series.cover_url ? (
                <Image src={series.cover_url} alt={series.title} fill className="object-cover" />
              ) : (
                <div className="h-full flex items-center justify-center gradient-primary opacity-20">
                  <BookOpen className="h-16 w-16 text-white" />
                </div>
              )}
            </div>
            <div className="p-5 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold">{series.title}</h1>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="status" className={getStatusColor(series.status)}>
                      {getStatusLabel(series.status)}
                    </Badge>
                  </div>
                </div>
              </div>
              {series.description && (
                <p className="text-sm text-muted-foreground mt-3">{series.description}</p>
              )}
              <div className="mt-4">
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="text-muted-foreground">{completedCount} of {chapters.length} chapters completed</span>
                  <span className="font-medium">{chapters.length > 0 ? Math.round((completedCount / chapters.length) * 100) : 0}%</span>
                </div>
                <ProgressBar value={completedCount} max={chapters.length || 1} />
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Chapters Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Chapters ({chapters.length})</h2>
        {isAdmin && (
          <Button size="sm" onClick={() => { setEditingChapter(null); resetForm(); setShowChapterModal(true); }}>
            <Plus className="h-4 w-4" /> Add Chapter
          </Button>
        )}
      </div>

      {/* Chapters List */}
      {chapters.length === 0 ? (
        <EmptyState
          title="No chapters yet"
          description="Add your first chapter to this series"
          action={isAdmin ? (
            <Button onClick={() => { resetForm(); setShowChapterModal(true); }}>
              <Plus className="h-4 w-4" /> Add Chapter
            </Button>
          ) : undefined}
        />
      ) : (
        <motion.div variants={container} initial="hidden" animate="show" className="space-y-2">
          {chapters.map((ch) => (
            <motion.div key={ch.id} variants={item}>
              <Link href={`/chapters/${ch.id}`}>
                <Card variant="default" hover className="flex items-center gap-3 sm:gap-4 group">
                  <div className="flex items-center justify-center h-10 w-10 rounded-xl bg-muted text-sm font-bold shrink-0">
                    {ch.chapter_number}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">Chapter {ch.chapter_number}</span>
                      <Badge variant="status" className={getStatusColor(ch.status)}>
                        {getStatusLabel(ch.status)}
                      </Badge>
                      <Badge variant="priority" className={getPriorityColor(ch.priority)}>
                        {ch.priority}
                      </Badge>
                    </div>
                    {ch.assignee && (
                      <div className="flex items-center gap-1.5 mt-1">
                        <Avatar src={ch.assignee.avatar_url} name={ch.assignee.full_name} size="xs" />
                        <span className="text-xs text-muted-foreground">{ch.assignee.full_name}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {ch.deadline && (
                      <span className={`text-xs ${isDeadlineUrgent(ch.deadline) ? 'text-destructive font-medium' : 'text-muted-foreground'}`}>
                        {formatDeadline(ch.deadline)}
                      </span>
                    )}
                    {isAdmin && (
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEditChapter(ch); }} className="p-1.5 rounded-lg hover:bg-muted">
                          <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDeleteChapter(ch.id); }} className="p-1.5 rounded-lg hover:bg-destructive/10">
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </button>
                      </div>
                    )}
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Card>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Chapter Modal */}
      <Modal
        isOpen={showChapterModal}
        onClose={() => { setShowChapterModal(false); setEditingChapter(null); }}
        title={editingChapter ? 'Edit Chapter' : 'Add New Chapter'}
        size="md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              id="ch-number"
              label="Chapter Number"
              type="number"
              min={1}
              value={chapterForm.chapter_number}
              onChange={(e) => setChapterForm({ ...chapterForm, chapter_number: parseInt(e.target.value) || 1 })}
            />
            <Select
              id="ch-priority"
              label="Priority"
              value={chapterForm.priority}
              onChange={(e) => setChapterForm({ ...chapterForm, priority: e.target.value as Priority })}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Select
              id="ch-assignee"
              label="Assign To"
              value={chapterForm.assigned_to}
              onChange={(e) => setChapterForm({ ...chapterForm, assigned_to: e.target.value })}
              options={[
                { value: '', label: 'Unassigned' },
                ...members.map(m => ({ value: m.id, label: m.full_name })),
              ]}
            />
            <Select
              id="ch-status"
              label="Status"
              value={chapterForm.status}
              onChange={(e) => setChapterForm({ ...chapterForm, status: e.target.value as ChapterStatus })}
              options={[
                { value: 'pending', label: 'Pending' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'waiting_review', label: 'Waiting Review' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
          </div>
          <Input
            id="ch-deadline"
            label="Deadline"
            type="date"
            value={chapterForm.deadline}
            onChange={(e) => setChapterForm({ ...chapterForm, deadline: e.target.value })}
          />
          <Textarea
            id="ch-notes"
            label="Notes"
            placeholder="Any notes for this chapter..."
            value={chapterForm.notes}
            onChange={(e) => setChapterForm({ ...chapterForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => { setShowChapterModal(false); setEditingChapter(null); }}>Cancel</Button>
            <Button onClick={handleSaveChapter} isLoading={saving}>
              {editingChapter ? 'Update' : 'Create'} Chapter
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { FileUpload } from '@/components/ui/FileUpload';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { getStatusColor, getStatusLabel } from '@/lib/utils';
import type { Series, SeriesStatus } from '@/types';
import { Plus, Search, BookOpen, Filter, Trash2, Edit3 } from 'lucide-react';
import { toast } from 'sonner';

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05 } },
};
const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

function SeriesContent() {
  const { isAdmin } = useAuth();
  const searchParams = useSearchParams();
  const [seriesList, setSeriesList] = useState<(Series & { chapter_count?: number; completed_count?: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingSeries, setEditingSeries] = useState<Series | null>(null);
  const [formData, setFormData] = useState<{ title: string; description: string; status: SeriesStatus; total_chapters: number }>({ title: '', description: '', status: 'ongoing', total_chapters: 0 });
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const supabase = createClient();

  const fetchSeries = useCallback(async () => {
    setLoading(true);
    const { data: series } = await supabase
      .from('series')
      .select('*')
      .order('created_at', { ascending: false });

    if (series) {
      // Fetch chapter counts for each series
      const withCounts = await Promise.all(
        series.map(async (s) => {
          const { count: total } = await supabase.from('chapters').select('*', { count: 'exact', head: true }).eq('series_id', s.id);
          const { count: completed } = await supabase.from('chapters').select('*', { count: 'exact', head: true }).eq('series_id', s.id).eq('status', 'completed');
          return { ...s, chapter_count: total || 0, completed_count: completed || 0 };
        })
      );
      setSeriesList(withCounts);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => { fetchSeries(); }, [fetchSeries]);

  const filtered = seriesList.filter((s) => {
    const matchSearch = !search || s.title.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleSave = async () => {
    if (!formData.title.trim()) { toast.error('Title is required'); return; }
    setSaving(true);

    try {
      let cover_url = editingSeries?.cover_url || null;

      if (coverFile) {
        const ext = coverFile.name.split('.').pop();
        const path = `${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('covers').upload(path, coverFile);
        if (uploadErr) throw uploadErr;
        const { data: { publicUrl } } = supabase.storage.from('covers').getPublicUrl(path);
        cover_url = publicUrl;
      }

      if (editingSeries) {
        const { error } = await supabase.from('series').update({
          title: formData.title,
          description: formData.description,
          status: formData.status,
          total_chapters: formData.total_chapters,
          cover_url,
        }).eq('id', editingSeries.id);
        if (error) throw error;
        toast.success('Series updated');
      } else {
        const { error } = await supabase.from('series').insert({
          title: formData.title,
          description: formData.description,
          status: formData.status,
          total_chapters: formData.total_chapters,
          cover_url,
        });
        if (error) throw error;

        // Log activity
        await supabase.from('activity_logs').insert({
          action: 'series_created',
          entity_type: 'series',
          entity_id: crypto.randomUUID(),
          metadata: { title: formData.title },
        });

        toast.success('Series created');
      }

      setShowCreateModal(false);
      setEditingSeries(null);
      setFormData({ title: '', description: '', status: 'ongoing' as SeriesStatus, total_chapters: 0 });
      setCoverFile(null);
      fetchSeries();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this series and all its chapters?')) return;
    const { error } = await supabase.from('series').delete().eq('id', id);
    if (error) { toast.error(error.message); return; }
    toast.success('Series deleted');
    fetchSeries();
  };

  const openEdit = (s: Series) => {
    setEditingSeries(s);
    setFormData({ title: s.title, description: s.description, status: s.status, total_chapters: s.total_chapters });
    setShowCreateModal(true);
  };

  return (
    <div className="p-4 lg:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Series</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Manage your manga & manhwa series</p>
        </div>
        {isAdmin && (
          <Button onClick={() => { setEditingSeries(null); setFormData({ title: '', description: '', status: 'ongoing' as SeriesStatus, total_chapters: 0 }); setShowCreateModal(true); }}>
            <Plus className="h-4 w-4" /> New Series
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 max-w-md">
          <Input
            placeholder="Search series..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            icon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All Status' },
            { value: 'ongoing', label: 'Ongoing' },
            { value: 'completed', label: 'Completed' },
            { value: 'hiatus', label: 'Hiatus' },
          ]}
        />
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="rounded-xl border border-border bg-card overflow-hidden">
              <Skeleton className="h-48 w-full rounded-none" />
              <div className="p-4 space-y-3">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-10 w-10 text-muted-foreground" />}
          title="No series found"
          description={search ? 'Try adjusting your search or filters' : 'Create your first series to get started'}
          action={isAdmin ? (
            <Button onClick={() => setShowCreateModal(true)}>
              <Plus className="h-4 w-4" /> Create Series
            </Button>
          ) : undefined}
        />
      ) : (
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {filtered.map((s) => (
            <motion.div key={s.id} variants={item}>
              <Link href={`/series/${s.id}`}>
                <Card variant="default" padding="none" hover className="overflow-hidden group">
                  {/* Cover */}
                  <div className="relative h-48 bg-muted overflow-hidden">
                    {s.cover_url ? (
                      <Image
                        src={s.cover_url}
                        alt={s.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="h-full flex items-center justify-center gradient-primary opacity-20">
                        <BookOpen className="h-16 w-16 text-white" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3">
                      <Badge variant="status" className={getStatusColor(s.status)}>
                        {getStatusLabel(s.status)}
                      </Badge>
                    </div>
                  </div>
                  {/* Info */}
                  <div className="p-4">
                    <h3 className="font-semibold text-base truncate">{s.title}</h3>
                    {s.description && (
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
                    )}
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                        <span>{s.completed_count || 0} / {s.chapter_count || 0} chapters</span>
                        <span>{s.chapter_count ? Math.round(((s.completed_count || 0) / s.chapter_count) * 100) : 0}%</span>
                      </div>
                      <ProgressBar value={s.completed_count || 0} max={s.chapter_count || 1} size="sm" />
                    </div>
                    {isAdmin && (
                      <div className="flex gap-1 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEdit(s); }}
                          className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                        </button>
                        <button
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDelete(s.id); }}
                          className="p-1.5 rounded-lg hover:bg-destructive/10 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </button>
                      </div>
                    )}
                  </div>
                </Card>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => { setShowCreateModal(false); setEditingSeries(null); }}
        title={editingSeries ? 'Edit Series' : 'Create New Series'}
        description="Add a new manga or manhwa series to your workspace"
        size="md"
      >
        <div className="space-y-4">
          <Input
            id="series-title"
            label="Title"
            placeholder="e.g., Solo Leveling"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          />
          <Textarea
            id="series-desc"
            label="Description"
            placeholder="Brief description of the series..."
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-4">
            <Select
              id="series-status"
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as 'ongoing' | 'completed' | 'hiatus' })}
              options={[
                { value: 'ongoing', label: 'Ongoing' },
                { value: 'completed', label: 'Completed' },
                { value: 'hiatus', label: 'Hiatus' },
              ]}
            />
            <Input
              id="series-chapters"
              label="Total Chapters"
              type="number"
              min={0}
              value={formData.total_chapters}
              onChange={(e) => setFormData({ ...formData, total_chapters: parseInt(e.target.value) || 0 })}
            />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground">Cover Image</label>
            <div className="mt-1.5">
              <FileUpload
                accept="image/*"
                multiple={false}
                onFilesSelected={(files) => setCoverFile(files[0] || null)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => { setShowCreateModal(false); setEditingSeries(null); }}>Cancel</Button>
            <Button onClick={handleSave} isLoading={saving}>
              {editingSeries ? 'Update' : 'Create'} Series
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function SeriesPage() {
  return (
    <Suspense fallback={
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64 w-full" />)}
        </div>
      </div>
    }>
      <SeriesContent />
    </Suspense>
  );
}

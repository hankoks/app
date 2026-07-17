'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
  DndContext, closestCorners, KeyboardSensor, PointerSensor,
  useSensor, useSensors, DragEndEvent, DragOverlay, DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useDroppable } from '@dnd-kit/core';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { getStatusColor, getStatusLabel, getPriorityColor, formatDeadline, isDeadlineUrgent } from '@/lib/utils';
import type { Chapter, ChapterStatus, Profile, Series } from '@/types';
import { Clock, GripVertical } from 'lucide-react';
import { toast } from 'sonner';

const COLUMNS: { id: ChapterStatus; title: string; color: string }[] = [
  { id: 'pending', title: 'Pending', color: 'bg-amber-500' },
  { id: 'in_progress', title: 'In Progress', color: 'bg-blue-500' },
  { id: 'waiting_review', title: 'Waiting Review', color: 'bg-purple-500' },
  { id: 'completed', title: 'Completed', color: 'bg-emerald-500' },
];

interface KanbanCardData extends Chapter {
  series?: Series;
  assignee?: Profile;
}

function KanbanTaskCard({ chapter, isDragging }: { chapter: KanbanCardData; isDragging?: boolean }) {
  return (
    <Link href={`/chapters/${chapter.id}`}>
      <Card
        variant="default"
        padding="sm"
        hover
        className={`cursor-grab active:cursor-grabbing ${isDragging ? 'opacity-50 rotate-2 shadow-2xl' : ''}`}
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground truncate">{chapter.series?.title || 'Unknown'}</p>
              <p className="text-sm font-medium">Ch. {chapter.chapter_number}</p>
            </div>
            <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 opacity-0 group-hover:opacity-100" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="priority" className={getPriorityColor(chapter.priority)}>
              {chapter.priority}
            </Badge>
            {chapter.deadline && (
              <span className={`flex items-center gap-0.5 text-[10px] ${isDeadlineUrgent(chapter.deadline) ? 'text-destructive' : 'text-muted-foreground'}`}>
                <Clock className="h-3 w-3" />
                {formatDeadline(chapter.deadline)}
              </span>
            )}
          </div>
          {chapter.assignee && (
            <div className="flex items-center gap-1.5 pt-1 border-t border-border">
              <Avatar src={chapter.assignee.avatar_url} name={chapter.assignee.full_name} size="xs" />
              <span className="text-xs text-muted-foreground truncate">{chapter.assignee.full_name}</span>
            </div>
          )}
        </div>
      </Card>
    </Link>
  );
}

function SortableCard({ chapter }: { chapter: KanbanCardData }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: chapter.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} className="group">
      <KanbanTaskCard chapter={chapter} isDragging={isDragging} />
    </div>
  );
}

function DroppableColumn({ status, title, color, chapters }: {
  status: string; title: string; color: string; chapters: KanbanCardData[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col min-w-[280px] lg:min-w-0 rounded-2xl border border-border bg-muted/30 transition-colors ${isOver ? 'bg-accent/5 border-accent/30' : ''}`}
    >
      <div className="flex items-center gap-2 p-4 pb-2">
        <div className={`h-2.5 w-2.5 rounded-full ${color}`} />
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="ml-auto text-xs text-muted-foreground bg-muted rounded-full px-2 py-0.5">
          {chapters.length}
        </span>
      </div>
      <div className="flex-1 p-2 space-y-2 overflow-y-auto max-h-[calc(100vh-220px)]">
        <SortableContext items={chapters.map(c => c.id)} strategy={verticalListSortingStrategy}>
          {chapters.map((ch) => (
            <SortableCard key={ch.id} chapter={ch} />
          ))}
        </SortableContext>
        {chapters.length === 0 && (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No tasks
          </div>
        )}
      </div>
    </div>
  );
}

export default function KanbanPage() {
  const { isAdmin, profile } = useAuth();
  const [chapters, setChapters] = useState<KanbanCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [seriesFilter, setSeriesFilter] = useState('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const supabase = createClient();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor)
  );

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: ch }, { data: s }, { data: m }] = await Promise.all([
      supabase.from('chapters').select('*, series(*), assignee:profiles!chapters_assigned_to_fkey(*)').order('chapter_number'),
      supabase.from('series').select('*'),
      supabase.from('profiles').select('*'),
    ]);
    setChapters((ch || []) as KanbanCardData[]);
    setSeriesList(s || []);
    setMembers(m || []);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = chapters.filter((ch) => {
    const matchSeries = seriesFilter === 'all' || ch.series_id === seriesFilter;
    const matchMember = memberFilter === 'all' || ch.assigned_to === memberFilter;
    return matchSeries && matchMember;
  });

  const getColumnChapters = (status: ChapterStatus) => filtered.filter(c => c.status === status);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const chapterId = active.id as string;
    const newStatus = over.id as string;

    // Check if dropped on a column
    if (COLUMNS.some(c => c.id === newStatus)) {
      const chapter = chapters.find(c => c.id === chapterId);
      if (!chapter || chapter.status === newStatus) return;

      if (!isAdmin && chapter.assigned_to !== profile?.id) {
        toast.error("You can only update your own tasks");
        return;
      }

      // Optimistic update
      setChapters(prev => prev.map(c => c.id === chapterId ? { ...c, status: newStatus as ChapterStatus } : c));

      const { error } = await supabase.from('chapters').update({ status: newStatus }).eq('id', chapterId);
      if (error) {
        toast.error('Failed to update status');
        fetchData();
        return;
      }

      await supabase.from('activity_logs').insert({
        user_id: profile?.id, action: 'status_changed', entity_type: 'chapter', entity_id: chapterId,
        metadata: { old_status: chapter.status, new_status: newStatus },
      });

      toast.success(`Moved to ${getStatusLabel(newStatus)}`);
    }
  };

  const activeChapter = activeId ? chapters.find(c => c.id === activeId) : null;

  if (loading) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="space-y-3">
              <Skeleton className="h-8 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Kanban Board</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Drag tasks between columns to update status</p>
        </div>
        <div className="flex gap-2">
          <Select
            value={seriesFilter}
            onChange={(e) => setSeriesFilter(e.target.value)}
            options={[{ value: 'all', label: 'All Series' }, ...seriesList.map(s => ({ value: s.id, label: s.title }))]}
          />
          {isAdmin && (
            <Select
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              options={[{ value: 'all', label: 'All Members' }, ...members.map(m => ({ value: m.id, label: m.full_name }))]}
            />
          )}
        </div>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 overflow-x-auto">
          {COLUMNS.map((col) => (
            <DroppableColumn
              key={col.id}
              status={col.id}
              title={col.title}
              color={col.color}
              chapters={getColumnChapters(col.id)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeChapter && <KanbanTaskCard chapter={activeChapter} isDragging />}
        </DragOverlay>
      </DndContext>
    </div>
  );
}

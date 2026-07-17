'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Select } from '@/components/ui/Select';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { formatRelativeTime } from '@/lib/utils';
import type { ActivityLog, Profile } from '@/types';
import {
  Activity, FileText, Users, TrendingUp, Upload, Trash2,
  MessageSquare, BookOpen, Shield,
} from 'lucide-react';

const ICONS: Record<string, React.ReactNode> = {
  task_created: <FileText className="h-4 w-4 text-blue-400" />,
  task_assigned: <Users className="h-4 w-4 text-purple-400" />,
  status_changed: <TrendingUp className="h-4 w-4 text-emerald-400" />,
  file_uploaded: <Upload className="h-4 w-4 text-cyan-400" />,
  file_deleted: <Trash2 className="h-4 w-4 text-destructive" />,
  comment_added: <MessageSquare className="h-4 w-4 text-amber-400" />,
  series_created: <BookOpen className="h-4 w-4 text-indigo-400" />,
  series_updated: <BookOpen className="h-4 w-4 text-indigo-400" />,
  chapter_created: <FileText className="h-4 w-4 text-blue-400" />,
  chapter_updated: <FileText className="h-4 w-4 text-blue-400" />,
};

export default function ActivityPage() {
  const { isAdmin } = useAuth();
  const supabase = createClient();
  const [logs, setLogs] = useState<(ActivityLog & { user?: Profile })[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('activity_logs')
      .select('*, user:profiles!activity_logs_user_id_fkey(*)')
      .order('created_at', { ascending: false })
      .limit(100);
    setLogs((data || []) as (ActivityLog & { user?: Profile })[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  if (!isAdmin) {
    return (
      <div className="p-6">
        <EmptyState icon={<Shield className="h-10 w-10 text-muted-foreground" />} title="Admin Only" description="Activity log is available for admins only" />
      </div>
    );
  }

  const filtered = actionFilter === 'all' ? logs : logs.filter(l => l.action === actionFilter);

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Activity className="h-6 w-6 text-accent" /> Activity Log
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">Track everything that happens in your workspace</p>
        </div>
        <Select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All Actions' },
            { value: 'task_created', label: 'Task Created' },
            { value: 'task_assigned', label: 'Task Assigned' },
            { value: 'status_changed', label: 'Status Changed' },
            { value: 'file_uploaded', label: 'File Uploaded' },
            { value: 'file_deleted', label: 'File Deleted' },
            { value: 'comment_added', label: 'Comment Added' },
            { value: 'series_created', label: 'Series Created' },
            { value: 'chapter_created', label: 'Chapter Created' },
          ]}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1,2,3,4,5,6,7,8].map(i => (
            <div key={i} className="flex gap-3 p-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 space-y-1">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState title="No activity" description="No activity logs match your filter" />
      ) : (
        <Card variant="default" padding="none">
          <div className="divide-y divide-border">
            {filtered.map((log, i) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                className="flex items-start gap-3 p-4 hover:bg-muted/30 transition-colors"
              >
                <div className="p-2 rounded-lg bg-muted shrink-0">
                  {ICONS[log.action] || <Activity className="h-4 w-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {log.user && <Avatar src={log.user.avatar_url} name={log.user.full_name} size="xs" />}
                    <p className="text-sm">
                      <span className="font-medium">{log.user?.full_name || 'System'}</span>{' '}
                      <span className="text-muted-foreground">{log.action.replace(/_/g, ' ')}</span>
                    </p>
                  </div>
                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <div className="mt-1 text-xs text-muted-foreground bg-muted/50 rounded-lg p-2">
                      {Object.entries(log.metadata).map(([k, v]) => (
                        <span key={k} className="mr-3">{k}: <span className="font-medium text-foreground">{String(v)}</span></span>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-xs text-muted-foreground shrink-0">{formatRelativeTime(log.created_at)}</span>
              </motion.div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

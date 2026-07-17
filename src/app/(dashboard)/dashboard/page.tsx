'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { formatRelativeTime, formatDeadline, getStatusColor, getStatusLabel, getPriorityColor, isDeadlineUrgent } from '@/lib/utils';
import type { DashboardStats, Chapter, ActivityLog, Profile } from '@/types';
import {
  BookOpen,
  Clock,
  Loader,
  CheckCircle2,
  Users,
  TrendingUp,
  Calendar,
  ArrowUpRight,
  FileText,
  MessageSquare,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';

const CHART_COLORS = ['#f59e0b', '#3b82f6', '#8b5cf6', '#10b981'];

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

export default function DashboardPage() {
  const { profile, isAdmin } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [todayTasks, setTodayTasks] = useState<Chapter[]>([]);
  const [recentActivity, setRecentActivity] = useState<(ActivityLog & { user?: Profile })[]>([]);
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  useEffect(() => {
    async function fetchDashboard() {
      try {
        // Fetch chapters
        const { data: chapters } = await supabase
          .from('chapters')
          .select('*, series(title), assignee:profiles!chapters_assigned_to_fkey(*)');

        const allChapters = chapters || [];

        // Fetch members
        const { data: members } = await supabase
          .from('profiles')
          .select('id');

        // Fetch series
        const { data: series } = await supabase
          .from('series')
          .select('id');

        const dashStats: DashboardStats = {
          totalChapters: allChapters.length,
          pendingChapters: allChapters.filter((c) => c.status === 'pending').length,
          inProgressChapters: allChapters.filter((c) => c.status === 'in_progress').length,
          waitingReviewChapters: allChapters.filter((c) => c.status === 'waiting_review').length,
          completedChapters: allChapters.filter((c) => c.status === 'completed').length,
          activeMembers: members?.length || 0,
          totalSeries: series?.length || 0,
        };
        setStats(dashStats);

        // Today's tasks (upcoming deadlines)
        const upcoming = allChapters
          .filter((c) => c.deadline && c.status !== 'completed')
          .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
          .slice(0, 5);
        setTodayTasks(upcoming as Chapter[]);

        // Activity log
        const { data: activity } = await supabase
          .from('activity_logs')
          .select('*, user:profiles!activity_logs_user_id_fkey(*)')
          .order('created_at', { ascending: false })
          .limit(8);
        setRecentActivity((activity || []) as (ActivityLog & { user?: Profile })[]);

      } catch (err) {
        console.error('Dashboard fetch error:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchDashboard();
  }, [supabase]);

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border border-border bg-card p-5">
              <Skeleton className="h-4 w-20 mb-3" />
              <Skeleton className="h-8 w-16 mb-2" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-32 mb-4" />
            <Skeleton className="h-48 w-full" />
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-4 w-32 mb-4" />
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="flex-1 space-y-1">
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const statCards = [
    { label: 'Total Chapters', value: stats?.totalChapters || 0, icon: BookOpen, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
    { label: 'Pending', value: stats?.pendingChapters || 0, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/10' },
    { label: 'In Progress', value: stats?.inProgressChapters || 0, icon: Loader, color: 'text-blue-400', bg: 'bg-blue-500/10' },
    { label: 'Completed', value: stats?.completedChapters || 0, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  ];

  const pieData = [
    { name: 'Pending', value: stats?.pendingChapters || 0 },
    { name: 'In Progress', value: stats?.inProgressChapters || 0 },
    { name: 'Review', value: stats?.waitingReviewChapters || 0 },
    { name: 'Completed', value: stats?.completedChapters || 0 },
  ].filter((d) => d.value > 0);

  const completionRate = stats && stats.totalChapters > 0
    ? Math.round((stats.completedChapters / stats.totalChapters) * 100)
    : 0;

  const activityIcons: Record<string, React.ReactNode> = {
    task_created: <FileText className="h-4 w-4" />,
    task_assigned: <Users className="h-4 w-4" />,
    status_changed: <TrendingUp className="h-4 w-4" />,
    file_uploaded: <ArrowUpRight className="h-4 w-4" />,
    file_deleted: <AlertTriangle className="h-4 w-4" />,
    comment_added: <MessageSquare className="h-4 w-4" />,
    series_created: <BookOpen className="h-4 w-4" />,
    chapter_created: <FileText className="h-4 w-4" />,
  };

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="p-4 lg:p-6 space-y-6"
    >
      {/* Welcome */}
      <motion.div variants={item}>
        <h1 className="text-2xl lg:text-3xl font-bold">
          Welcome back, <span className="gradient-text">{profile?.full_name?.split(' ')[0] || 'User'}</span>
        </h1>
        <p className="text-muted-foreground mt-1">
          {isAdmin ? "Here's your team's progress overview." : "Here's your assigned work."}
        </p>
      </motion.div>

      {/* Stat Cards */}
      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        {statCards.map((stat) => (
          <Card key={stat.label} variant="default" hover className="relative overflow-hidden">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                <motion.p
                  className="text-2xl lg:text-3xl font-bold mt-1"
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', delay: 0.2 }}
                >
                  {stat.value}
                </motion.p>
              </div>
              <div className={`p-2.5 rounded-xl ${stat.bg}`}>
                <stat.icon className={`h-5 w-5 ${stat.color}`} />
              </div>
            </div>
            {/* Decorative gradient */}
            <div className={`absolute bottom-0 left-0 right-0 h-0.5 ${stat.bg}`} />
          </Card>
        ))}
      </motion.div>

      {/* Additional stats row */}
      {isAdmin && (
        <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-3 gap-3 lg:gap-4">
          <Card variant="default">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-purple-500/10">
                <Users className="h-5 w-5 text-purple-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Active Members</p>
                <p className="text-xl font-bold">{stats?.activeMembers || 0}</p>
              </div>
            </div>
          </Card>
          <Card variant="default">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-cyan-500/10">
                <BookOpen className="h-5 w-5 text-cyan-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total Series</p>
                <p className="text-xl font-bold">{stats?.totalSeries || 0}</p>
              </div>
            </div>
          </Card>
          <Card variant="default" className="col-span-2 lg:col-span-1">
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-muted-foreground">Completion Rate</p>
                <p className="text-sm font-bold text-accent">{completionRate}%</p>
              </div>
              <ProgressBar value={completionRate} size="md" />
            </div>
          </Card>
        </motion.div>
      )}

      {/* Charts + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart */}
        <motion.div variants={item} className="lg:col-span-2">
          <Card variant="default" padding="lg">
            <h3 className="text-base font-semibold mb-4">Chapter Status Overview</h3>
            {pieData.length > 0 ? (
              <div className="flex flex-col sm:flex-row items-center gap-6">
                <div className="w-48 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {pieData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgb(var(--card))',
                          border: '1px solid rgb(var(--border))',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-3 sm:flex-col">
                  {pieData.map((entry, i) => (
                    <div key={entry.name} className="flex items-center gap-2">
                      <div className="h-3 w-3 rounded-full" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      <span className="text-sm text-muted-foreground">{entry.name}</span>
                      <span className="text-sm font-semibold">{entry.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
                No chapter data yet. Create a series to get started.
              </div>
            )}
          </Card>
        </motion.div>

        {/* Activity Feed */}
        <motion.div variants={item}>
          <Card variant="default" padding="lg" className="h-full">
            <h3 className="text-base font-semibold mb-4">Recent Activity</h3>
            {recentActivity.length > 0 ? (
              <div className="space-y-4">
                {recentActivity.map((act) => (
                  <div key={act.id} className="flex items-start gap-3">
                    <div className="p-1.5 rounded-lg bg-muted shrink-0 mt-0.5">
                      {activityIcons[act.action] || <FileText className="h-4 w-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm leading-snug">
                        <span className="font-medium">{act.user?.full_name || 'System'}</span>
                        {' '}
                        <span className="text-muted-foreground">
                          {act.action.replace(/_/g, ' ')}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {formatRelativeTime(act.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-40 flex items-center justify-center text-muted-foreground text-sm">
                No activity yet
              </div>
            )}
          </Card>
        </motion.div>
      </div>

      {/* Today's Tasks / Upcoming Deadlines */}
      <motion.div variants={item}>
        <Card variant="default" padding="lg">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Calendar className="h-5 w-5 text-accent" />
              Upcoming Deadlines
            </h3>
            <Link href="/kanban" className="text-xs text-accent hover:underline">View all →</Link>
          </div>
          {todayTasks.length > 0 ? (
            <div className="space-y-2">
              {todayTasks.map((task) => (
                <Link
                  key={task.id}
                  href={`/chapters/${task.id}`}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/50 transition-colors group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">
                        {(task.series as unknown as { title: string })?.title} — Ch. {task.chapter_number}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="status" className={getStatusColor(task.status)}>
                        {getStatusLabel(task.status)}
                      </Badge>
                      <Badge variant="priority" className={getPriorityColor(task.priority)}>
                        {task.priority}
                      </Badge>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-medium ${isDeadlineUrgent(task.deadline) ? 'text-destructive' : 'text-muted-foreground'}`}>
                      {formatDeadline(task.deadline)}
                    </p>
                    {task.assignee && (
                      <div className="flex items-center gap-1.5 mt-1 justify-end">
                        <Avatar src={(task.assignee as Profile).avatar_url} name={(task.assignee as Profile).full_name} size="xs" />
                        <span className="text-xs text-muted-foreground">{(task.assignee as Profile).full_name}</span>
                      </div>
                    )}
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No upcoming deadlines. You&apos;re all caught up! 🎉
            </div>
          )}
        </Card>
      </motion.div>
    </motion.div>
  );
}

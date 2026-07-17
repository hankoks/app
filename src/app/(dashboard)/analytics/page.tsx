'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import type { Profile, Series } from '@/types';
import { BarChart3, BookOpen, CheckCircle2, Clock, TrendingUp, Users, Shield } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';

const COLORS = ['#6366f1', '#8b5cf6', '#a78bfa', '#c4b5fd', '#818cf8', '#6d28d9'];

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };

export default function AnalyticsPage() {
  const { isAdmin } = useAuth();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [totalChapters, setTotalChapters] = useState(0);
  const [completedChapters, setCompletedChapters] = useState(0);
  const [pendingChapters, setPendingChapters] = useState(0);
  const [inProgressChapters, setInProgressChapters] = useState(0);
  const [seriesData, setSeriesData] = useState<{ name: string; total: number; completed: number }[]>([]);
  const [memberData, setMemberData] = useState<{ name: string; assigned: number; completed: number }[]>([]);
  const [statusData, setStatusData] = useState<{ name: string; value: number }[]>([]);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    const [{ data: chapters }, { data: series }, { data: profiles }] = await Promise.all([
      supabase.from('chapters').select('*, series(title)'),
      supabase.from('series').select('*'),
      supabase.from('profiles').select('*'),
    ]);

    const allCh = chapters || [];
    const allS = series || [];
    const allP = profiles || [];

    setTotalChapters(allCh.length);
    setCompletedChapters(allCh.filter(c => c.status === 'completed').length);
    setPendingChapters(allCh.filter(c => c.status === 'pending').length);
    setInProgressChapters(allCh.filter(c => c.status === 'in_progress').length);

    setStatusData([
      { name: 'Pending', value: allCh.filter(c => c.status === 'pending').length },
      { name: 'In Progress', value: allCh.filter(c => c.status === 'in_progress').length },
      { name: 'Review', value: allCh.filter(c => c.status === 'waiting_review').length },
      { name: 'Completed', value: allCh.filter(c => c.status === 'completed').length },
    ].filter(d => d.value > 0));

    setSeriesData(
      allS.map(s => ({
        name: s.title.length > 15 ? s.title.slice(0, 15) + '…' : s.title,
        total: allCh.filter(c => c.series_id === s.id).length,
        completed: allCh.filter(c => c.series_id === s.id && c.status === 'completed').length,
      })).filter(d => d.total > 0)
    );

    setMemberData(
      allP.map(p => ({
        name: p.full_name.split(' ')[0],
        assigned: allCh.filter(c => c.assigned_to === p.id).length,
        completed: allCh.filter(c => c.assigned_to === p.id && c.status === 'completed').length,
      })).filter(d => d.assigned > 0)
    );

    setLoading(false);
  }, [supabase]);

  useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

  if (!isAdmin) {
    return (
      <div className="p-6">
        <EmptyState icon={<Shield className="h-10 w-10 text-muted-foreground" />} title="Admin Only" description="Analytics is available for admins only" />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  const completionRate = totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;

  const statCards = [
    { label: 'Total Chapters', value: totalChapters, icon: BookOpen, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
    { label: 'Completed', value: completedChapters, icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
    { label: 'Pending', value: pendingChapters, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/10' },
    { label: 'Completion Rate', value: `${completionRate}%`, icon: TrendingUp, color: 'text-purple-400', bg: 'bg-purple-500/10' },
  ];

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="p-4 lg:p-6 space-y-6">
      <motion.div variants={item}>
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Team performance and chapter statistics</p>
      </motion.div>

      <motion.div variants={item} className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        {statCards.map((stat) => (
          <Card key={stat.label} variant="default">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{stat.label}</p>
                <p className="text-2xl font-bold mt-1">{stat.value}</p>
              </div>
              <div className={`p-2 rounded-xl ${stat.bg}`}>
                <stat.icon className={`h-5 w-5 ${stat.color}`} />
              </div>
            </div>
          </Card>
        ))}
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <motion.div variants={item}>
          <Card variant="default" padding="lg">
            <h3 className="text-base font-semibold mb-4">Status Distribution</h3>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={statusData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={4} dataKey="value" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                    {statusData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'rgb(var(--card))', border: '1px solid rgb(var(--border))', borderRadius: '8px', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">No data</div>
            )}
          </Card>
        </motion.div>

        {/* Team Performance */}
        <motion.div variants={item}>
          <Card variant="default" padding="lg">
            <h3 className="text-base font-semibold mb-4">Team Performance</h3>
            {memberData.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={memberData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'rgb(var(--muted-foreground))' }} />
                  <YAxis tick={{ fontSize: 12, fill: 'rgb(var(--muted-foreground))' }} />
                  <Tooltip contentStyle={{ backgroundColor: 'rgb(var(--card))', border: '1px solid rgb(var(--border))', borderRadius: '8px', fontSize: '12px' }} />
                  <Bar dataKey="assigned" fill="#6366f1" radius={[4, 4, 0, 0]} name="Assigned" />
                  <Bar dataKey="completed" fill="#10b981" radius={[4, 4, 0, 0]} name="Completed" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">No data</div>
            )}
          </Card>
        </motion.div>
      </div>

      {/* Series Progress */}
      <motion.div variants={item}>
        <Card variant="default" padding="lg">
          <h3 className="text-base font-semibold mb-4">Series Progress</h3>
          {seriesData.length > 0 ? (
            <div className="space-y-4">
              {seriesData.map((s) => (
                <div key={s.name}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="font-medium">{s.name}</span>
                    <span className="text-muted-foreground">{s.completed}/{s.total}</span>
                  </div>
                  <ProgressBar value={s.completed} max={s.total || 1} size="md" />
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">No series data</div>
          )}
        </Card>
      </motion.div>
    </motion.div>
  );
}

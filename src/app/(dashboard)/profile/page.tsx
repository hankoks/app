'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import { getStatusColor, getStatusLabel } from '@/lib/utils';
import type { Chapter, Series } from '@/types';
import {
  User, Camera, Save, BookOpen, CheckCircle2,
  Clock, Shield, UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import Link from 'next/link';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };

export default function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const supabase = createClient();
  const [fullName, setFullName] = useState('');
  const [saving, setSaving] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [assignedChapters, setAssignedChapters] = useState<(Chapter & { series?: Series })[]>([]);
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    if (!profile) return;
    setFullName(profile.full_name);
    setLoading(true);

    const { data: chapters } = await supabase
      .from('chapters')
      .select('*, series(*)')
      .eq('assigned_to', profile.id)
      .order('created_at', { ascending: false });

    const ch = (chapters || []) as (Chapter & { series?: Series })[];
    setAssignedChapters(ch);
    setCompletedCount(ch.filter(c => c.status === 'completed').length);
    setLoading(false);
  }, [profile, supabase]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      let avatar_url = profile.avatar_url;

      if (avatarFile) {
        const ext = avatarFile.name.split('.').pop();
        const path = `${profile.id}.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('avatars').upload(path, avatarFile, { upsert: true });
        if (uploadErr) throw uploadErr;
        const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path);
        avatar_url = publicUrl;
      }

      const { error } = await supabase.from('profiles').update({
        full_name: fullName,
        avatar_url,
      }).eq('id', profile.id);

      if (error) throw error;
      await refreshProfile();
      toast.success('Profile updated');
      setAvatarFile(null);
      setAvatarPreview(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update');
    } finally { setSaving(false); }
  };

  if (!profile || loading) {
    return (
      <div className="p-4 lg:p-6 space-y-6">
        <div className="flex gap-6 items-start">
          <Skeleton className="h-24 w-24 rounded-full" />
          <div className="space-y-2 flex-1">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  const pendingTasks = assignedChapters.filter(c => c.status !== 'completed');

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="p-4 lg:p-6 space-y-6 max-w-4xl">
      <motion.div variants={item}>
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Manage your profile and view your tasks</p>
      </motion.div>

      {/* Profile Card */}
      <motion.div variants={item}>
        <Card variant="default" padding="lg">
          <div className="flex flex-col sm:flex-row gap-6">
            {/* Avatar */}
            <div className="relative group">
              <Avatar
                src={avatarPreview || profile.avatar_url}
                name={profile.full_name}
                size="xl"
                className="h-24 w-24 text-2xl"
              />
              <label className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 group-hover:opacity-100 cursor-pointer transition-opacity">
                <Camera className="h-6 w-6 text-white" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </label>
            </div>

            {/* Info */}
            <div className="flex-1 space-y-4">
              <div>
                <Input
                  id="profile-name"
                  label="Full Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Role</label>
                <div className="mt-1.5">
                  <Badge variant="status" className={profile.role === 'admin' ? 'bg-accent/20 text-accent border-accent/30' : 'bg-muted text-muted-foreground border-border'}>
                    {profile.role === 'admin' ? <Shield className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                    {profile.role}
                  </Badge>
                </div>
              </div>
              <Button onClick={handleSave} isLoading={saving}>
                <Save className="h-4 w-4" /> Save Changes
              </Button>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Stats */}
      <motion.div variants={item} className="grid grid-cols-3 gap-4">
        <Card variant="default">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/10">
              <BookOpen className="h-5 w-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Assigned</p>
              <p className="text-xl font-bold">{assignedChapters.length}</p>
            </div>
          </div>
        </Card>
        <Card variant="default">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Completed</p>
              <p className="text-xl font-bold">{completedCount}</p>
            </div>
          </div>
        </Card>
        <Card variant="default">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10">
              <Clock className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pending</p>
              <p className="text-xl font-bold">{pendingTasks.length}</p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Completion Rate */}
      <motion.div variants={item}>
        <Card variant="default">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Completion Rate</span>
            <span className="text-sm font-bold text-accent">
              {assignedChapters.length > 0 ? Math.round((completedCount / assignedChapters.length) * 100) : 0}%
            </span>
          </div>
          <ProgressBar value={completedCount} max={assignedChapters.length || 1} />
        </Card>
      </motion.div>

      {/* Assigned Tasks */}
      <motion.div variants={item}>
        <h2 className="text-lg font-semibold mb-3">My Tasks ({pendingTasks.length} pending)</h2>
        {pendingTasks.length === 0 ? (
          <Card variant="default">
            <div className="py-8 text-center text-sm text-muted-foreground">
              No pending tasks. You&apos;re all caught up! 🎉
            </div>
          </Card>
        ) : (
          <div className="space-y-2">
            {pendingTasks.map((ch) => (
              <Link key={ch.id} href={`/chapters/${ch.id}`}>
                <Card variant="default" hover className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center text-sm font-bold shrink-0">
                    {ch.chapter_number}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{ch.series?.title} — Ch. {ch.chapter_number}</p>
                    <div className="flex gap-1.5 mt-1">
                      <Badge variant="status" className={getStatusColor(ch.status)}>{getStatusLabel(ch.status)}</Badge>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

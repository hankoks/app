'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useAuth } from '@/providers/AuthProvider';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/types';
import { Users, Shield, UserCheck, Edit3, BookOpen, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };

interface MemberStats {
  profile: Profile;
  totalAssigned: number;
  completed: number;
}

export default function TeamPage() {
  const { isAdmin } = useAuth();
  const [members, setMembers] = useState<MemberStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [editMember, setEditMember] = useState<Profile | null>(null);
  const [editRole, setEditRole] = useState('member');
  const [editName, setEditName] = useState('');
  const [saving, setSaving] = useState(false);
  const supabase = createClient();

  const fetchMembers = useCallback(async () => {
    setLoading(true);
    const { data: profiles } = await supabase.from('profiles').select('*').order('created_at');
    if (profiles) {
      const withStats = await Promise.all(
        profiles.map(async (p) => {
          const { count: total } = await supabase.from('chapters').select('*', { count: 'exact', head: true }).eq('assigned_to', p.id);
          const { count: completed } = await supabase.from('chapters').select('*', { count: 'exact', head: true }).eq('assigned_to', p.id).eq('status', 'completed');
          return { profile: p, totalAssigned: total || 0, completed: completed || 0 };
        })
      );
      setMembers(withStats);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  const handleSave = async () => {
    if (!editMember) return;
    setSaving(true);
    const { error } = await supabase.from('profiles').update({
      role: editRole,
      full_name: editName,
    }).eq('id', editMember.id);
    if (error) { toast.error(error.message); }
    else { toast.success('Member updated'); }
    setSaving(false);
    setEditMember(null);
    fetchMembers();
  };

  if (!isAdmin) {
    return (
      <div className="p-6">
        <EmptyState icon={<Shield className="h-10 w-10 text-muted-foreground" />} title="Admin Only" description="Only admins can manage team members" />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Team Management</h1>
        <p className="text-muted-foreground text-sm mt-0.5">Manage your translation team members</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="space-y-2 flex-1"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>
              </div>
              <Skeleton className="h-16 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <motion.div variants={container} initial="hidden" animate="show" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {members.map((m) => (
            <motion.div key={m.profile.id} variants={item}>
              <Card variant="default" hover className="relative overflow-hidden group">
                <div className="flex items-center gap-3 mb-4">
                  <Avatar src={m.profile.avatar_url} name={m.profile.full_name} size="lg" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{m.profile.full_name}</p>
                    <Badge variant="status" className={m.profile.role === 'admin' ? 'bg-accent/20 text-accent border-accent/30' : 'bg-muted text-muted-foreground border-border'}>
                      {m.profile.role === 'admin' ? <Shield className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                      {m.profile.role}
                    </Badge>
                  </div>
                  <button
                    onClick={() => { setEditMember(m.profile); setEditRole(m.profile.role); setEditName(m.profile.full_name); }}
                    className="p-1.5 rounded-lg hover:bg-muted opacity-0 group-hover:opacity-100 transition-all"
                  >
                    <Edit3 className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-muted/50">
                    <div className="flex items-center gap-1.5 mb-1">
                      <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Assigned</span>
                    </div>
                    <p className="text-lg font-bold">{m.totalAssigned}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-muted/50">
                    <div className="flex items-center gap-1.5 mb-1">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-xs text-muted-foreground">Completed</span>
                    </div>
                    <p className="text-lg font-bold">{m.completed}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-muted-foreground mb-1">
                    <span>Completion</span>
                    <span>{m.totalAssigned > 0 ? Math.round((m.completed / m.totalAssigned) * 100) : 0}%</span>
                  </div>
                  <ProgressBar value={m.completed} max={m.totalAssigned || 1} size="sm" />
                </div>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}

      <Modal isOpen={!!editMember} onClose={() => setEditMember(null)} title="Edit Member" size="sm">
        <div className="space-y-4">
          <Input id="edit-name" label="Full Name" value={editName} onChange={(e) => setEditName(e.target.value)} />
          <Select
            id="edit-role"
            label="Role"
            value={editRole}
            onChange={(e) => setEditRole(e.target.value)}
            options={[{ value: 'member', label: 'Member' }, { value: 'admin', label: 'Admin' }]}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setEditMember(null)}>Cancel</Button>
            <Button onClick={handleSave} isLoading={saving}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

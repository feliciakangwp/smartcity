// Admin › User management: the people who use Port Nexus, their role and the system teams they are in.
import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { USER_ROLES, type AppUser, type UserRole } from '@/types/domain';
import { useLandscape, type NewUser } from '@/store/landscape';
import { useViewerStore } from '@/store/viewer';
import { Button, Chip, Empty } from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/components/ui/Toast';
import { PageHead } from './AdminLayout';
import { standalone } from '@/lib/datasource';

const ROLE_HELP: Record<UserRole, string> = {
  Admin: 'Sees and manages everything, including the Admin pages.',
  'Team mate': 'Sees the whole Port Nexus, but only the details and interfaces of the systems whose team they are in.',
};

export default function AdminUsers() {
  const users = useLandscape((s) => s.users);
  const systems = useLandscape((s) => s.systems);
  const addUser = useLandscape((s) => s.addUser);
  const updateUser = useLandscape((s) => s.updateUser);
  const removeUser = useLandscape((s) => s.removeUser);
  const viewAsId = useViewerStore((s) => s.viewAsId);
  const setViewAs = useViewerStore((s) => s.setViewAs);
  const [editing, setEditing] = useState<AppUser | 'new' | null>(null);
  const teamsOf = (id: string) => systems.filter((s) => !s.archived && s.teamUserIds?.includes(id)).sort((a, b) => a.acronym.localeCompare(b.acronym));

  return (
    <>
      <PageHead
        eyebrow="Admin"
        title="User management"
        actions={
          <Button variant="primary" icon={Plus} id="user-add" onClick={() => setEditing('new')}>
            Add user
          </Button>
        }
      >
        Add the people who use Port Nexus and choose their role. Put team mates in a system’s team from the system’s edit page (Project / Product Team).
      </PageHead>
      {!standalone && <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <b>Roles are a preview in Demo Mode.</b> Everyone signs in with the one site password and the data stays in this browser, so “View as” in the header shows what
        each user would see; it does not stop anyone. Per-person sign-in that enforces roles comes with the shared Supabase database.
      </div>}
      <div className="overflow-x-auto rounded-[10px] border border-ink-200 bg-surface">
        {users.length === 0 ? (
          <div className="p-4">
            <Empty>No users yet. Add the first one.</Empty>
          </div>
        ) : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="table-head whitespace-nowrap">
              <tr>
                <th className="px-4 py-2 text-left">Name</th>
                <th className="px-4 py-2 text-left">Email</th>
                <th className="px-4 py-2 text-left">Role</th>
                <th className="px-4 py-2 text-left">Teams</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const teams = teamsOf(u.id);
                return (
                  <tr key={u.id} className="border-t border-ink-100">
                    <td className="px-4 py-2.5 font-semibold">{u.name}</td>
                    <td className="px-4 py-2.5 text-ink-700">{u.email}</td>
                    <td className="px-4 py-2.5">
                      <Chip color={u.role === 'Admin' ? '#1d4ed8' : '#0d9488'}>{u.role}</Chip>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-ink-700">
                      {u.role === 'Admin' ? <span className="text-ink-500">All systems</span> : teams.length ? teams.map((s) => s.acronym).join(', ') : <span className="text-ink-500">Not in a team yet</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span className="inline-flex gap-1">
                        <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          aria-label={`Remove ${u.name}`}
                          onClick={() => {
                            if (!window.confirm(`Remove ${u.name}? They are also taken off every system team.`)) return;
                            if (viewAsId === u.id) setViewAs(null);
                            removeUser(u.id);
                            toast(`Removed ${u.name}.`);
                          }}
                        >
                          Remove
                        </Button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'Add user' : `Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <UserForm
            initial={editing === 'new' ? { name: '', email: '', role: 'Team mate' } : editing}
            selfId={editing === 'new' ? undefined : editing.id}
            users={users}
            onCancel={() => setEditing(null)}
            onSubmit={(v) => {
              if (editing === 'new') {
                addUser(v);
                toast(`Added ${v.name}.`);
              } else {
                updateUser(editing.id, v);
                toast(`Saved ${v.name}.`);
              }
              setEditing(null);
            }}
          />
        </Modal>
      )}
    </>
  );
}

function UserForm({
  initial,
  selfId,
  users,
  onSubmit,
  onCancel,
}: {
  initial: NewUser;
  selfId?: string;
  users: AppUser[];
  onSubmit: (v: NewUser) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState<NewUser>({ name: initial.name, email: initial.email, role: initial.role });
  const [errors, setErrors] = useState<Partial<Record<keyof NewUser, string>>>({});
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = v.name.trim();
    const email = v.email.trim().toLowerCase();
    const next: typeof errors = {};
    if (!name) next.name = 'Enter the name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = 'Enter a valid email address.';
    else if (users.some((u) => u.id !== selfId && u.email.toLowerCase() === email)) next.email = 'Another user already has this email.';
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({ name, email, role: v.role });
  };
  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <label className="flex flex-col gap-1">
        <span className="label">Name</span>
        <input id="user-name" className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoComplete="off" />
        {errors.name && <span className="text-xs font-medium text-red-700">{errors.name}</span>}
      </label>
      <label className="flex flex-col gap-1">
        <span className="label">Email</span>
        <input id="user-email" type="email" className="input" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} autoComplete="off" />
        {errors.email && <span className="text-xs font-medium text-red-700">{errors.email}</span>}
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="label mb-1">Role</legend>
        {USER_ROLES.map((r) => (
          <label key={r} className="flex items-start gap-2 text-sm">
            <input type="radio" name="user-role" id={`user-role-${r === 'Admin' ? 'admin' : 'teammate'}`} className="mt-1" checked={v.role === r} onChange={() => setV({ ...v, role: r })} />
            <span>
              <b>{r}</b>
              <span className="block text-xs text-ink-500">{ROLE_HELP[r]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex justify-end gap-2 border-t border-ink-200 pt-4">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" id="user-save">
          {selfId ? 'Save changes' : 'Add user'}
        </Button>
      </div>
    </form>
  );
}

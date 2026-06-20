import { useState, useEffect, useCallback } from 'react';
import {
  Users, Plus, LogIn, Copy, Check, MapPin, Navigation,
  NavigationOff, LogOut, Settings, Shield, Download
} from 'lucide-react';
import { localDb } from '../../lib/localDb';
import { useAuth } from '../../context/auth';
import { Family, FamilyMember, LocationUpdate, Profile } from '../../types';
import MapView from '../../components/map/MapView';
import MemberCard from '../../components/members/MemberCard';
import { Modal } from '../../components/ui/Modal';

type Tab = 'map' | 'members' | 'families';

export default function Dashboard() {
  const { user, profile, signOut } = useAuth();
// test
  const [families, setFamilies] = useState<Family[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string | null>(null);
  const [members, setMembers] = useState<(FamilyMember & { profiles: Profile })[]>([]);
  const [locations, setLocations] = useState<LocationUpdate[]>([]);
  const [isSharing, setIsSharing] = useState(false);
  const [tab, setTab] = useState<Tab>('map');
  const [loadingFamilies, setLoadingFamilies] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  const activeFamily = families.find((f) => f.id === activeFamilyId) ?? null;

  const loadFamilies = useCallback(() => {
    if (!user) return;
    setLoadingFamilies(true);
    const userFamilies = localDb.getUserFamilies(user.id);
    setFamilies(userFamilies);
    if (!activeFamilyId && userFamilies.length > 0) setActiveFamilyId(userFamilies[0].id);
    setLoadingFamilies(false);
  }, [user, activeFamilyId]);

  useEffect(() => { loadFamilies(); }, [loadFamilies]);
// test
  const loadMembers = useCallback(() => {
    if (!activeFamilyId) { setMembers([]); return; }
    const familyMembers = localDb.getFamilyMembersByFamily(activeFamilyId);
    const membersWithProfiles = familyMembers.map(m => ({
      ...m,
      profiles: localDb.getProfile(m.user_id)!,
    })).filter(m => m.profiles);
    setMembers(membersWithProfiles as any);

    const myMember = familyMembers.find(m => m.user_id === user?.id);
    if (myMember) setIsSharing(myMember.is_sharing);
  }, [activeFamilyId, user?.id]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  const loadLocations = useCallback(() => {
    if (!activeFamilyId) { setLocations([]); return; }
    const familyLocations = localDb.getLocationUpdatesByFamily(activeFamilyId);
    setLocations(familyLocations);
  }, [activeFamilyId]);

  useEffect(() => { loadLocations(); }, [loadLocations]);

  async function toggleSharing() {
    if (!user || !activeFamilyId) return;
    const newSharing = !isSharing;

    if (newSharing) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          localDb.upsertLocationUpdate(
            user.id,
            activeFamilyId,
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy
          );
          localDb.updateFamilyMemberSharing(user.id, activeFamilyId, true);
          setIsSharing(true);
          loadLocations();
          startWatching();
        },
        (err) => alert('Location permission denied: ' + err.message),
        { enableHighAccuracy: true }
      );
    } else {
      stopWatching();
      localDb.updateFamilyMemberSharing(user.id, activeFamilyId, false);
      localDb.deleteLocationUpdate(user.id, activeFamilyId);
      setIsSharing(false);
      loadLocations();
    }
  }

  const [watchId, setWatchId] = useState<number | null>(null);

  function startWatching() {
    if (!user || !activeFamilyId) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        localDb.upsertLocationUpdate(
          user.id,
          activeFamilyId,
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.accuracy
        );
        loadLocations();
      },
      undefined,
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
    setWatchId(id);
  }

  function stopWatching() {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }
  }

  useEffect(() => () => stopWatching(), []);

  const enrichedLocations = locations.map((loc) => {
    const member = members.find((m) => m.user_id === loc.user_id);
    return { ...loc, profile: member?.profiles };
  });

  const sharingCount = members.filter((m) => m.is_sharing).length;

  function exportData() {
    const data = localDb.exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `familytrace-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-white overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 bg-slate-900/80 backdrop-blur border-b border-white/5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-blue-400" />
            <span className="font-bold text-white tracking-tight">FamilyTrace</span>
          </div>
          {families.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 ml-2">
              {families.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setActiveFamilyId(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    activeFamilyId === f.id
                      ? 'bg-blue-500 text-white'
                      : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {f.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeFamily && (
            <button
              onClick={toggleSharing}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                isSharing
                  ? 'bg-green-500/20 text-green-400 border border-green-500/30 hover:bg-green-500/30'
                  : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white'
              }`}
            >
              {isSharing ? (
                <><Navigation className="w-3.5 h-3.5" /> Sharing</>
              ) : (
                <><NavigationOff className="w-3.5 h-3.5" /> Share Location</>
              )}
            </button>
          )}

          <button
            onClick={exportData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white transition-all"
            title="Export data"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <div className="relative group">
            <button
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white border-2 border-white/20 hover:border-white/40 transition-all"
              style={{ backgroundColor: profile?.avatar_color ?? '#3B82F6' }}
            >
              {profile?.display_name?.[0]?.toUpperCase() ?? '?'}
            </button>
            <div className="absolute right-0 top-10 bg-slate-800 border border-white/10 rounded-xl shadow-2xl min-w-[160px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all z-50 p-1">
              <div className="px-3 py-2 text-xs text-slate-400 border-b border-white/5 mb-1">
                {profile?.display_name}
              </div>
              <button
                onClick={signOut}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-300 hover:text-white hover:bg-white/5 rounded-lg transition-all"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-64 bg-slate-900/50 border-r border-white/5 flex flex-col shrink-0 overflow-y-auto hidden md:flex">
          <div className="p-4 space-y-2">
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setShowCreateModal(true)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 border border-blue-500/30 rounded-lg px-2 py-2 text-xs font-medium transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Create
              </button>
              <button
                onClick={() => setShowJoinModal(true)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/10 rounded-lg px-2 py-2 text-xs font-medium transition-all"
              >
                <LogIn className="w-3.5 h-3.5" /> Join
              </button>
            </div>

            {activeFamily && (
              <>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Members</p>
                  <span className="text-xs text-slate-500">{sharingCount} sharing</span>
                </div>
                {members.map((m) => (
                  <MemberCard
                    key={m.id}
                    member={m}
                    location={locations.find((l) => l.user_id === m.user_id)}
                    isCurrentUser={m.user_id === user?.id}
                  />
                ))}
              </>
            )}

            {!loadingFamilies && families.length === 0 && (
              <div className="text-center py-8 text-slate-500 text-sm space-y-3">
                <Shield className="w-8 h-8 mx-auto opacity-40" />
                <p>No families yet.</p>
                <p className="text-xs">Create a family or join one with an invite code.</p>
              </div>
            )}
          </div>
        </aside>

        <main className="flex-1 relative overflow-hidden">
          {activeFamily ? (
            <MapView
              locations={enrichedLocations}
              currentUserId={user?.id ?? ''}
              familyName={activeFamily.name}
            />
          ) : (
            <div className="h-full flex items-center justify-center">
              <div className="text-center space-y-4">
                <div className="w-20 h-20 rounded-full bg-blue-500/10 flex items-center justify-center mx-auto">
                  <MapPin className="w-10 h-10 text-blue-400/60" />
                </div>
                <h2 className="text-xl font-semibold text-white">No family selected</h2>
                <p className="text-slate-400 text-sm max-w-xs">
                  Create a family group or join one using an invite code to start sharing your location.
                </p>
                <div className="flex gap-3 justify-center">
                  <button
                    onClick={() => setShowCreateModal(true)}
                    className="flex items-center gap-2 bg-blue-500 hover:bg-blue-400 text-white px-4 py-2 rounded-xl text-sm font-medium transition-all"
                  >
                    <Plus className="w-4 h-4" /> Create Family
                  </button>
                  <button
                    onClick={() => setShowJoinModal(true)}
                    className="flex items-center gap-2 bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 px-4 py-2 rounded-xl text-sm font-medium transition-all"
                  >
                    <LogIn className="w-4 h-4" /> Join Family
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <nav className="md:hidden flex border-t border-white/5 bg-slate-900/80 backdrop-blur shrink-0">
        {([
          { id: 'map', icon: MapPin, label: 'Map' },
          { id: 'members', icon: Users, label: 'Members' },
          { id: 'families', icon: Settings, label: 'Groups' },
        ] as { id: Tab; icon: any; label: string }[]).map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex-1 flex flex-col items-center gap-1 py-3 text-xs font-medium transition-all ${
              tab === id ? 'text-blue-400' : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            <Icon className="w-5 h-5" />
            {label}
          </button>
        ))}
      </nav>

      {showCreateModal && (
        <CreateFamilyModal
          onClose={() => setShowCreateModal(false)}
          onCreated={(fam) => {
            setFamilies((prev) => [...prev, fam]);
            setActiveFamilyId(fam.id);
            setShowCreateModal(false);
          }}
          userId={user!.id}
        />
      )}

      {showJoinModal && (
        <JoinFamilyModal
          onClose={() => setShowJoinModal(false)}
          onJoined={() => { loadFamilies(); setShowJoinModal(false); }}
          userId={user!.id}
        />
      )}
    </div>
  );
}

function CreateFamilyModal({
  onClose, onCreated, userId,
}: {
  onClose: () => void;
  onCreated: (fam: Family) => void;
  userId: string;
}) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdFamily, setCreatedFamily] = useState<Family | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError('');

    const fam = localDb.createFamily(name.trim(), userId);
    localDb.addFamilyMember(fam.id, userId);

    setCreatedFamily(fam);
    setLoading(false);
  }

  function copyCode() {
    if (createdFamily) {
      navigator.clipboard.writeText(createdFamily.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <Modal title="Create Family" onClose={onClose}>
      {!createdFamily ? (
        <form onSubmit={handleCreate} className="space-y-4">
          <input
            type="text"
            placeholder="Family name (e.g. The Smiths)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-400/60 text-sm"
            required
          />
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition-all text-sm"
          >
            {loading ? 'Creating...' : 'Create Family'}
          </button>
        </form>
      ) : (
        <div className="space-y-4 text-center">
          <div className="w-14 h-14 rounded-full bg-green-500/20 flex items-center justify-center mx-auto">
            <Check className="w-7 h-7 text-green-400" />
          </div>
          <div>
            <p className="text-white font-semibold text-lg">{createdFamily.name}</p>
            <p className="text-slate-400 text-sm mt-1">Share this invite code with family members</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-4">
            <p className="text-3xl font-mono font-bold text-blue-400 tracking-widest">
              {createdFamily.invite_code}
            </p>
          </div>
          <button
            onClick={copyCode}
            className="flex items-center gap-2 mx-auto text-sm text-slate-400 hover:text-white transition-all"
          >
            {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied!' : 'Copy code'}
          </button>
          <button
            onClick={() => onCreated(createdFamily)}
            className="w-full bg-blue-500 hover:bg-blue-400 text-white font-semibold py-3 rounded-xl transition-all text-sm"
          >
            Go to Family
          </button>
        </div>
      )}
    </Modal>
  );
}

function JoinFamilyModal({
  onClose, onJoined, userId,
}: {
  onClose: () => void;
  onJoined: () => void;
  userId: string;
}) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const fam = localDb.getFamilyByInviteCode(code.trim());

    if (!fam) {
      setError('Invalid invite code. Please check and try again.');
      setLoading(false);
      return;
    }

    const existingMembers = localDb.getFamilyMembersByFamily(fam.id);
    const alreadyMember = existingMembers.some(m => m.user_id === userId);

    if (alreadyMember) {
      setError('You are already a member of this family.');
      setLoading(false);
      return;
    }

    localDb.addFamilyMember(fam.id, userId);
    onJoined();
    setLoading(false);
  }

  return (
    <Modal title="Join Family" onClose={onClose}>
      <form onSubmit={handleJoin} className="space-y-4">
        <p className="text-slate-400 text-sm">Enter the 6-character invite code shared by your family.</p>
        <input
          type="text"
          placeholder="e.g. ABC123"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={6}
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-blue-400/60 text-center font-mono text-xl tracking-widest uppercase"
          required
        />
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={loading || code.length !== 6}
          className="w-full bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition-all text-sm"
        >
          {loading ? 'Joining...' : 'Join Family'}
        </button>
      </form>
    </Modal>
  );
}

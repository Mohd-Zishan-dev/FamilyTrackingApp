import { Navigation, NavigationOff, Clock } from 'lucide-react';
import { FamilyMember, LocationUpdate, Profile } from '../../types';

interface Props {
  member: FamilyMember & { profiles: Profile };
  location?: LocationUpdate;
  isCurrentUser: boolean;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function MemberCard({ member, location, isCurrentUser }: Props) {
  const name = member.profiles?.display_name ?? 'Unknown';
  const color = member.profiles?.avatar_color ?? '#3B82F6';

  return (
    <div className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all ${
      isCurrentUser ? 'bg-blue-500/10 border border-blue-500/20' : 'bg-white/3 hover:bg-white/5'
    }`}>
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 relative"
        style={{ backgroundColor: color }}
      >
        {name[0]?.toUpperCase() ?? '?'}
        {member.is_sharing && (
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 border-2 border-slate-900 rounded-full" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white truncate">
          {name}{isCurrentUser ? ' (You)' : ''}
        </p>
        {member.is_sharing && location ? (
          <div className="flex items-center gap-1 text-xs text-green-400">
            <Clock className="w-3 h-3" />
            <span>{timeAgo(location.updated_at)}</span>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Location hidden</p>
        )}
      </div>
      <div className={`shrink-0 ${member.is_sharing ? 'text-green-400' : 'text-slate-600'}`}>
        {member.is_sharing
          ? <Navigation className="w-3.5 h-3.5" />
          : <NavigationOff className="w-3.5 h-3.5" />
        }
      </div>
    </div>
  );
}

import { Profile, Family, FamilyMember, LocationUpdate } from '../types';

const KEYS = {
  PROFILES: 'familytrace_profiles',
  FAMILIES: 'familytrace_families',
  FAMILY_MEMBERS: 'familytrace_family_members',
  LOCATION_UPDATES: 'familytrace_location_updates',
  CURRENT_USER: 'familytrace_current_user',
};

function generateId(): string {
  return crypto.randomUUID();
}

function generateInviteCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function getItem<T>(key: string, defaultValue: T): T {
  const item = localStorage.getItem(key);
  if (!item) return defaultValue;
  try {
    return JSON.parse(item) as T;
  } catch {
    return defaultValue;
  }
}

function setItem<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const AVATAR_COLORS = [
  '#EF4444', '#F97316', '#EAB308', '#22C55E',
  '#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6',
];

export const localDb = {
  // Auth
  getCurrentUser(): { id: string; email: string } | null {
    return getItem(KEYS.CURRENT_USER, null);
  },

  setCurrentUser(user: { id: string; email: string } | null): void {
    setItem(KEYS.CURRENT_USER, user);
  },

  // Profiles
  getProfiles(): Profile[] {
    return getItem(KEYS.PROFILES, []);
  },

  getProfile(id: string): Profile | undefined {
    return this.getProfiles().find(p => p.id === id);
  },

  createProfile(profile: Omit<Profile, 'id' | 'created_at'>): Profile {
    const profiles = this.getProfiles();
    const newProfile: Profile = {
      id: profile.id || generateId(),
      display_name: profile.display_name,
      avatar_color: profile.avatar_color || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      created_at: new Date().toISOString(),
    };
    profiles.push(newProfile);
    setItem(KEYS.PROFILES, profiles);
    return newProfile;
  },

  updateProfile(id: string, updates: Partial<Profile>): Profile | null {
    const profiles = this.getProfiles();
    const index = profiles.findIndex(p => p.id === id);
    if (index === -1) return null;
    profiles[index] = { ...profiles[index], ...updates };
    setItem(KEYS.PROFILES, profiles);
    return profiles[index];
  },

  // Families
  getFamilies(): Family[] {
    return getItem(KEYS.FAMILIES, []);
  },

  getFamily(id: string): Family | undefined {
    return this.getFamilies().find(f => f.id === id);
  },

  getFamilyByInviteCode(code: string): Family | undefined {
    return this.getFamilies().find(f => f.invite_code === code.toUpperCase());
  },

  createFamily(name: string, ownerId: string): Family {
    const families = this.getFamilies();
    const newFamily: Family = {
      id: generateId(),
      name,
      invite_code: generateInviteCode(),
      owner_id: ownerId,
      created_at: new Date().toISOString(),
    };
    families.push(newFamily);
    setItem(KEYS.FAMILIES, families);
    return newFamily;
  },

  // Family Members
  getFamilyMembers(): FamilyMember[] {
    return getItem(KEYS.FAMILY_MEMBERS, []);
  },

  getFamilyMembersByFamily(familyId: string): FamilyMember[] {
    return this.getFamilyMembers().filter(m => m.family_id === familyId);
  },

  getFamilyMembersByUser(userId: string): FamilyMember[] {
    return this.getFamilyMembers().filter(m => m.user_id === userId);
  },

  getUserFamilies(userId: string): Family[] {
    const memberEntries = this.getFamilyMembersByUser(userId);
    const families = this.getFamilies();
    return memberEntries
      .map(m => families.find(f => f.id === m.family_id))
      .filter((f): f is Family => f !== undefined);
  },

  addFamilyMember(familyId: string, userId: string): FamilyMember {
    const members = this.getFamilyMembers();
    const existing = members.find(m => m.family_id === familyId && m.user_id === userId);
    if (existing) return existing;

    const newMember: FamilyMember = {
      id: generateId(),
      family_id: familyId,
      user_id: userId,
      joined_at: new Date().toISOString(),
      is_sharing: false,
    };
    members.push(newMember);
    setItem(KEYS.FAMILY_MEMBERS, members);
    return newMember;
  },

  updateFamilyMemberSharing(userId: string, familyId: string, isSharing: boolean): void {
    const members = this.getFamilyMembers();
    const index = members.findIndex(m => m.user_id === userId && m.family_id === familyId);
    if (index !== -1) {
      members[index].is_sharing = isSharing;
      setItem(KEYS.FAMILY_MEMBERS, members);
    }
  },

  // Location Updates
  getLocationUpdates(): LocationUpdate[] {
    return getItem(KEYS.LOCATION_UPDATES, []);
  },

  getLocationUpdatesByFamily(familyId: string): LocationUpdate[] {
    return this.getLocationUpdates().filter(l => l.family_id === familyId);
  },

  upsertLocationUpdate(userId: string, familyId: string, lat: number, lng: number, accuracy: number | null): LocationUpdate {
    const locations = this.getLocationUpdates();
    const index = locations.findIndex(l => l.user_id === userId && l.family_id === familyId);

    const update: LocationUpdate = {
      id: index !== -1 ? locations[index].id : generateId(),
      user_id: userId,
      family_id: familyId,
      latitude: lat,
      longitude: lng,
      accuracy,
      updated_at: new Date().toISOString(),
    };

    if (index !== -1) {
      locations[index] = update;
    } else {
      locations.push(update);
    }

    setItem(KEYS.LOCATION_UPDATES, locations);
    return update;
  },

  deleteLocationUpdate(userId: string, familyId: string): void {
    const locations = this.getLocationUpdates().filter(
      l => !(l.user_id === userId && l.family_id === familyId)
    );
    setItem(KEYS.LOCATION_UPDATES, locations);
  },

  // Export all data
  exportAllData(): {
    profiles: Profile[];
    families: Family[];
    family_members: FamilyMember[];
    location_updates: LocationUpdate[];
  } {
    return {
      profiles: this.getProfiles(),
      families: this.getFamilies(),
      family_members: this.getFamilyMembers(),
      location_updates: this.getLocationUpdates(),
    };
  },

  // Import all data
  importAllData(data: {
    profiles?: Profile[];
    families?: Family[];
    family_members?: FamilyMember[];
    location_updates?: LocationUpdate[];
  }): void {
    if (data.profiles) setItem(KEYS.PROFILES, data.profiles);
    if (data.families) setItem(KEYS.FAMILIES, data.families);
    if (data.family_members) setItem(KEYS.FAMILY_MEMBERS, data.family_members);
    if (data.location_updates) setItem(KEYS.LOCATION_UPDATES, data.location_updates);
  },

  // Clear all data
  clearAllData(): void {
    localStorage.removeItem(KEYS.PROFILES);
    localStorage.removeItem(KEYS.FAMILIES);
    localStorage.removeItem(KEYS.FAMILY_MEMBERS);
    localStorage.removeItem(KEYS.LOCATION_UPDATES);
    localStorage.removeItem(KEYS.CURRENT_USER);
  },
};

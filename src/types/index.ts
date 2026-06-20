export interface Profile {
  id: string;
  display_name: string;
  avatar_color: string;
  created_at: string;
}

export interface Family {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
  created_at: string;
}

export interface FamilyMember {
  id: string;
  family_id: string;
  user_id: string;
  joined_at: string;
  is_sharing: boolean;
  profile?: Profile;
}

export interface LocationUpdate {
  id: string;
  user_id: string;
  family_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  updated_at: string;
  profile?: Profile;
}

export interface FamilyWithMembers extends Family {
  family_members: (FamilyMember & { profiles: Profile })[];
}

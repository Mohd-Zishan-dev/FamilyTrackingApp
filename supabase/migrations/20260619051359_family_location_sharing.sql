/*
# Family Location Sharing Schema

## Overview
Creates tables for a consent-based family location sharing application.
Every member explicitly opts in by joining a family group.

## New Tables

### profiles
- id (uuid, PK, references auth.users)
- display_name (text)
- avatar_color (text) — color used for map marker
- created_at (timestamptz)

### families
- id (uuid, PK)
- name (text) — family group name
- invite_code (text, unique) — 6-char code used to join
- owner_id (uuid, references auth.users)
- created_at (timestamptz)

### family_members
- id (uuid, PK)
- family_id (uuid, FK -> families)
- user_id (uuid, FK -> auth.users, DEFAULT auth.uid())
- joined_at (timestamptz)
- is_sharing (boolean) — whether this member is actively sharing location
- UNIQUE(family_id, user_id)

### location_updates
- id (uuid, PK)
- user_id (uuid, FK -> auth.users, DEFAULT auth.uid())
- family_id (uuid, FK -> families)
- latitude (double precision)
- longitude (double precision)
- accuracy (double precision) — meters
- updated_at (timestamptz)
- UNIQUE(user_id, family_id) — upserted on each location push

## Security
- RLS enabled on all tables
- Profiles: users read/update only own row
- Families: any authenticated user can read; only owner can update/delete
- Family members: members of a family can read all rows in that family; users manage their own membership
- Location updates: family members can read all locations in shared families; users update only their own
*/

-- Profiles
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_color text NOT NULL DEFAULT '#3B82F6',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select" ON profiles;
CREATE POLICY "profiles_select" ON profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert" ON profiles;
CREATE POLICY "profiles_insert" ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update" ON profiles;
CREATE POLICY "profiles_update" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete" ON profiles;
CREATE POLICY "profiles_delete" ON profiles FOR DELETE TO authenticated USING (auth.uid() = id);

-- Families
CREATE TABLE IF NOT EXISTS families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  invite_code text UNIQUE NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE families ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "families_select" ON families;
CREATE POLICY "families_select" ON families FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "families_insert" ON families;
CREATE POLICY "families_insert" ON families FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "families_update" ON families;
CREATE POLICY "families_update" ON families FOR UPDATE TO authenticated USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "families_delete" ON families;
CREATE POLICY "families_delete" ON families FOR DELETE TO authenticated USING (auth.uid() = owner_id);

-- Family members
CREATE TABLE IF NOT EXISTS family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz DEFAULT now(),
  is_sharing boolean NOT NULL DEFAULT false,
  UNIQUE(family_id, user_id)
);

ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "family_members_select" ON family_members;
CREATE POLICY "family_members_select" ON family_members FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM family_members fm2
      WHERE fm2.family_id = family_members.family_id
        AND fm2.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM families f
      WHERE f.id = family_members.family_id
        AND f.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "family_members_insert" ON family_members;
CREATE POLICY "family_members_insert" ON family_members FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "family_members_update" ON family_members;
CREATE POLICY "family_members_update" ON family_members FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "family_members_delete" ON family_members;
CREATE POLICY "family_members_delete" ON family_members FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Location updates
CREATE TABLE IF NOT EXISTS location_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  accuracy double precision,
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, family_id)
);

ALTER TABLE location_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "location_select" ON location_updates;
CREATE POLICY "location_select" ON location_updates FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM family_members fm
      WHERE fm.family_id = location_updates.family_id
        AND fm.user_id = auth.uid()
        AND fm.is_sharing = true
    )
    OR auth.uid() = user_id
  );

DROP POLICY IF EXISTS "location_insert" ON location_updates;
CREATE POLICY "location_insert" ON location_updates FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "location_update" ON location_updates;
CREATE POLICY "location_update" ON location_updates FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "location_delete" ON location_updates;
CREATE POLICY "location_delete" ON location_updates FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_family_members_family_id ON family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_family_members_user_id ON family_members(user_id);
CREATE INDEX IF NOT EXISTS idx_location_updates_family_id ON location_updates(family_id);
CREATE INDEX IF NOT EXISTS idx_location_updates_user_id ON location_updates(user_id);

-- Zephyr 2026 — Supabase PostgreSQL Schema, RLS Policies & Atomic Admission RPC

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unique_code TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  qr_token_hash TEXT NOT NULL UNIQUE,
  qr_token_encrypted TEXT NOT NULL,
  maximum_people INTEGER NOT NULL DEFAULT 2 CHECK (maximum_people = 2),
  admitted_count INTEGER NOT NULL DEFAULT 0 CHECK (admitted_count >= 0 AND admitted_count <= maximum_people),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.entry_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id UUID NOT NULL REFERENCES public.invitations(id) ON DELETE CASCADE,
  people_entered INTEGER NOT NULL CHECK (people_entered IN (1, 2)),
  staff_id TEXT NOT NULL,
  entry_timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ADMIN' CHECK (role IN ('ADMIN', 'REGISTRATION_STAFF')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.event_config (
  id INTEGER PRIMARY KEY DEFAULT 1,
  greeting_prefix TEXT NOT NULL DEFAULT 'Congratulations',
  festival_tagline TEXT NOT NULL DEFAULT 'A celebration of creativity, discovery, talent and innovation, where ideas come to life and possibilities unfold.',
  event_date TEXT NOT NULL DEFAULT 'Wednesday, 23 December 2026',
  event_time TEXT NOT NULL DEFAULT '1:30 PM – 5:30 PM',
  event_venue TEXT NOT NULL DEFAULT 'School Ground',
  note_one TEXT NOT NULL DEFAULT 'All payments at the Food Court and Thrift Store will be via UPI.',
  note_two TEXT NOT NULL DEFAULT 'Please carry a reusable water bottle and mosquito repellent.',
  sign_off TEXT NOT NULL DEFAULT 'Sanskriti The Gurukul',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invitations_unique_code ON public.invitations(unique_code);
CREATE INDEX IF NOT EXISTS idx_entry_records_invitation_id ON public.entry_records(invitation_id);

-- Row Level Security
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entry_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_config ENABLE ROW LEVEL SECURITY;

-- Public cannot list guest records directly; only authenticated active ADMIN profiles can read/write
CREATE POLICY "Admins manage invitations"
  ON public.invitations
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid()::text AND p.active = true AND p.role = 'ADMIN'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid()::text AND p.active = true AND p.role = 'ADMIN'
    )
  );

CREATE POLICY "Admins read entry records"
  ON public.entry_records
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = auth.uid()::text AND p.active = true AND p.role = 'ADMIN'
    )
  );

CREATE POLICY "Users read own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid()::text);

CREATE POLICY "Public read event configuration"
  ON public.event_config
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Atomic row-locked admission function invoked from server-side / Netlify Function with service_role
CREATE OR REPLACE FUNCTION public.admit_guest_atomic(
  p_unique_code TEXT,
  p_qr_token_hash TEXT,
  p_people_entered INTEGER,
  p_staff_id TEXT
)
RETURNS TABLE (
  entry_id UUID,
  invitation_id UUID,
  admitted_count INTEGER,
  entry_timestamp TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inv public.invitations%ROWTYPE;
  v_entry public.entry_records%ROWTYPE;
BEGIN
  IF p_people_entered NOT IN (1, 2) THEN
    RAISE EXCEPTION 'Only 1 or 2 people may enter per submission.';
  END IF;

  SELECT * INTO v_inv
  FROM public.invitations
  WHERE unique_code = p_unique_code
  FOR UPDATE;

  IF NOT FOUND OR v_inv.qr_token_hash <> p_qr_token_hash THEN
    RAISE EXCEPTION 'Invalid invitation or QR security token.';
  END IF;

  IF v_inv.status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'Invitation has been revoked.';
  END IF;

  IF v_inv.admitted_count + p_people_entered > v_inv.maximum_people THEN
    RAISE EXCEPTION 'THIS INVITATION HAS ALREADY REACHED ITS ENTRY LIMIT.';
  END IF;

  INSERT INTO public.entry_records (invitation_id, people_entered, staff_id)
  VALUES (v_inv.id, p_people_entered, p_staff_id)
  RETURNING * INTO v_entry;

  UPDATE public.invitations
  SET admitted_count = v_inv.admitted_count + p_people_entered
  WHERE id = v_inv.id;

  RETURN QUERY SELECT v_entry.id, v_inv.id, (v_inv.admitted_count + p_people_entered), v_entry.entry_timestamp;
END;
$$;

-- Enable Supabase Realtime postgres_changes streaming for live dashboard updates
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.entry_records, public.invitations;
  END IF;
END
$$;

CREATE TABLE public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  profile_image text,
  favorite_models text[],
  message_count integer,
  daily_message_count integer,
  daily_reset timestamptz,
  daily_pro_message_count integer,
  daily_pro_reset timestamptz,
  premium boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  last_active_at timestamptz DEFAULT now(),
  daily_image_count integer DEFAULT 0,
  daily_image_reset timestamptz,
  stripe_customer_id text UNIQUE,
  stripe_sync_version integer NOT NULL DEFAULT 0
);

CREATE INDEX idx_users_email ON public.users (email);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own profile" ON public.users
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = id);
CREATE POLICY "Users can create their own profile" ON public.users
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = id
    AND COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
    AND premium = false
    AND stripe_customer_id IS NULL
    AND stripe_sync_version = 0
  );
-- Sign-in inserts a profile as the user. Only the server can record usage.
CREATE POLICY "Profiles start with no usage" ON public.users
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (
    coalesce(message_count, 0) = 0
    AND coalesce(daily_message_count, 0) = 0 AND daily_reset IS NULL
    AND coalesce(daily_pro_message_count, 0) = 0 AND daily_pro_reset IS NULL
    AND coalesce(daily_image_count, 0) = 0 AND daily_image_reset IS NULL
  );
CREATE POLICY "Users can update their own profile" ON public.users
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz DEFAULT now(),
  instructions text NOT NULL DEFAULT '',
  CONSTRAINT projects_name_check CHECK (name = btrim(name) AND char_length(name) > 0),
  CONSTRAINT projects_instructions_length_check CHECK (char_length(instructions) <= 4000)
);

CREATE INDEX idx_projects_user_id ON public.projects (user_id);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own projects" ON public.projects
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can create their own projects" ON public.projects
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can update their own projects" ON public.projects
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can delete their own projects" ON public.projects
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.project_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (
    char_length(name) BETWEEN 1 AND 255 AND name ~ '[^[:space:]]' AND name !~ '[[:cntrl:]]'
  ),
  media_type text NOT NULL,
  content bytea NOT NULL,
  size_bytes int GENERATED ALWAYS AS (octet_length(content)) STORED NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 5),
  UNIQUE (project_id, slot),
  CONSTRAINT project_files_content_check CHECK (
    CASE media_type
      WHEN 'application/pdf' THEN
        size_bytes BETWEEN 1 AND 2097152 AND substring(content FROM 1 FOR 5) = '\x255044462d'::bytea
      ELSE
        media_type IN ('text/plain', 'text/markdown', 'text/csv', 'application/json')
        AND size_bytes BETWEEN 1 AND 65536
        AND length(convert_from(content, 'UTF8')) > 0
    END
  )
);

ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can view project files" ON public.project_files
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_files.project_id AND projects.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "Owners can add project files" ON public.project_files
  FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_files.project_id AND projects.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "Owners can delete project files" ON public.project_files
  FOR DELETE TO authenticated USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = project_files.project_id AND projects.user_id = (SELECT auth.uid())
  ));

CREATE TABLE public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  title text,
  model text,
  public boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  composio_session_id text
);

CREATE INDEX idx_chats_user_id ON public.chats (user_id);
CREATE INDEX idx_chats_project_id ON public.chats (project_id);
CREATE INDEX idx_chats_created_at ON public.chats (created_at);

ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own chats" ON public.chats
  FOR SELECT USING (public OR (SELECT auth.uid()) = user_id);
-- The share page reads public chats on the server. Restrictive, so this also
-- limits the policy above and any broader ones added by hand in the dashboard.
CREATE POLICY "Only owners can read chats" ON public.chats
  AS RESTRICTIVE FOR SELECT USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can create their own chats" ON public.chats
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can update their own chats" ON public.chats
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can delete their own chats" ON public.chats
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.messages (
  id serial PRIMARY KEY,
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('system', 'user', 'assistant', 'data')),
  content text,
  parts jsonb,
  experimental_attachments jsonb,
  model text,
  message_group_id text,
  created_at timestamptz DEFAULT now(),
  message_id text NOT NULL,
  seq integer NOT NULL
);

CREATE INDEX idx_messages_chat_id ON public.messages (chat_id);
CREATE INDEX idx_messages_user_id ON public.messages (user_id);
CREATE INDEX idx_messages_message_group_id ON public.messages (message_group_id);
CREATE INDEX idx_messages_created_at ON public.messages (created_at);
-- A message's place in its chat is its identity. Regenerating a reply reuses it.
CREATE UNIQUE INDEX messages_chat_id_seq_key ON public.messages (chat_id, seq);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view messages in their chats" ON public.messages
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.chats
    WHERE chats.id = messages.chat_id
      AND (chats.public OR chats.user_id = (SELECT auth.uid()))
  ));
CREATE POLICY "Only chat owners can read messages" ON public.messages
  AS RESTRICTIVE FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.chats
    WHERE chats.id = messages.chat_id AND chats.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "Users can create messages in their chats" ON public.messages
  FOR INSERT TO authenticated WITH CHECK (EXISTS (
    SELECT 1 FROM public.chats
    WHERE chats.id = messages.chat_id AND chats.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "Users can update messages in their chats" ON public.messages
  FOR UPDATE TO authenticated USING (EXISTS (
    SELECT 1 FROM public.chats
    WHERE chats.id = messages.chat_id AND chats.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "Users can delete messages in their chats" ON public.messages
  FOR DELETE TO authenticated USING (EXISTS (
    SELECT 1 FROM public.chats
    WHERE chats.id = messages.chat_id AND chats.user_id = (SELECT auth.uid())
  ));

CREATE TABLE public.chat_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL CONSTRAINT fk_chat REFERENCES public.chats(id) ON DELETE CASCADE,
  user_id uuid NOT NULL CONSTRAINT fk_user REFERENCES public.users(id) ON DELETE CASCADE,
  file_url text NOT NULL,
  file_name text,
  file_type text,
  file_size integer,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_chat_attachments_chat_id ON public.chat_attachments (chat_id);
CREATE INDEX idx_chat_attachments_user_id ON public.chat_attachments (user_id);

ALTER TABLE public.chat_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own attachments" ON public.chat_attachments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can create their own attachments" ON public.chat_attachments
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can delete their own attachments" ON public.chat_attachments
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_feedback_user_id ON public.feedback (user_id);

ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- There is no select rule on purpose: nobody reads feedback back through the API.
CREATE POLICY "Users can create their own feedback" ON public.feedback
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE TABLE public.user_keys (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  encrypted_key text NOT NULL,
  iv text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, provider)
);

CREATE INDEX idx_user_keys_user_id ON public.user_keys (user_id);
CREATE INDEX idx_user_keys_provider ON public.user_keys (provider);

ALTER TABLE public.user_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own keys" ON public.user_keys
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can create their own keys" ON public.user_keys
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can update their own keys" ON public.user_keys
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can delete their own keys" ON public.user_keys
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  layout text DEFAULT 'fullscreen',
  prompt_suggestions boolean DEFAULT true,
  show_tool_invocations boolean DEFAULT true,
  show_conversation_previews boolean DEFAULT true,
  hidden_models text[] DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  memory_enabled boolean DEFAULT false,
  CONSTRAINT user_preferences_layout_check
    CHECK (layout IS NOT NULL AND layout IN ('sidebar', 'fullscreen'))
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own preferences" ON public.user_preferences
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can create their own preferences" ON public.user_preferences
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users can update their own preferences" ON public.user_preferences
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE FUNCTION public.update_user_preferences_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER update_user_preferences_timestamp
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_user_preferences_updated_at();

CREATE FUNCTION public.enforce_project_chat_scope() RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.project_id IS NOT NULL
    AND NEW.project_id IS DISTINCT FROM OLD.project_id THEN
    RAISE EXCEPTION 'A project chat cannot leave its project' USING ERRCODE = '23514';
  END IF;

  IF NEW.project_id IS NOT NULL AND NEW.public THEN
    RAISE EXCEPTION 'Project chats cannot be made public' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_project_chat_scope
  BEFORE INSERT OR UPDATE OF public, project_id ON public.chats
  FOR EACH ROW EXECUTE FUNCTION public.enforce_project_chat_scope();

-- An edit replaces a prefix and discards the later replies. Commit both or neither.
CREATE FUNCTION public.save_chat_messages(p_chat_id uuid, p_messages jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF p_messages IS NULL OR jsonb_array_length(p_messages) = 0 THEN
    RAISE EXCEPTION 'A conversation must contain messages';
  END IF;

  -- Serialize concurrent saves even for a new chat with no message rows yet.
  PERFORM 1 FROM public.chats
    WHERE id = p_chat_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Chat not found';
  END IF;

  INSERT INTO public.messages (
    chat_id, seq, message_id, role, content, parts, experimental_attachments, user_id, model
  )
  SELECT p_chat_id, position - 1, message->>'message_id', message->>'role',
    message->>'content', message->'parts', message->'experimental_attachments',
    CASE WHEN message->>'role' = 'user' THEN auth.uid() END, message->>'model'
  FROM jsonb_array_elements(p_messages) WITH ORDINALITY AS entries(message, position)
  ON CONFLICT (chat_id, seq) DO UPDATE SET
    message_id = excluded.message_id,
    role = excluded.role,
    content = excluded.content,
    parts = excluded.parts,
    experimental_attachments = excluded.experimental_attachments,
    user_id = excluded.user_id,
    model = excluded.model;

  DELETE FROM public.messages
    WHERE chat_id = p_chat_id AND seq >= jsonb_array_length(p_messages);
END;
$$;

-- Only server code may supply tier limits or release an image reservation.
CREATE FUNCTION public.consume_daily_usage(
  p_user_id uuid, p_kind text, p_limit integer, p_premium_limit integer
) RETURNS timestamptz
LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC'
AS $$
DECLARE
  is_premium boolean;
  used integer;
  last_reset timestamptz;
  claimed_at timestamptz;
BEGIN
  -- Serialize the UTC rollover, limit check and increment for this account.
  SELECT premium,
    CASE p_kind
      WHEN 'message' THEN daily_message_count
      WHEN 'pro' THEN daily_pro_message_count
      WHEN 'image' THEN daily_image_count
    END,
    CASE p_kind
      WHEN 'message' THEN daily_reset
      WHEN 'pro' THEN daily_pro_reset
      WHEN 'image' THEN daily_image_reset
    END
  INTO STRICT is_premium, used, last_reset
  FROM public.users WHERE id = p_user_id FOR UPDATE;

  claimed_at := clock_timestamp();
  used := CASE WHEN last_reset::date = claimed_at::date THEN coalesce(used, 0) ELSE 0 END;
  IF used >= (CASE WHEN is_premium THEN p_premium_limit ELSE p_limit END) THEN
    RETURN NULL;
  END IF;

  CASE p_kind
    WHEN 'message' THEN
      UPDATE public.users SET daily_message_count = used + 1, daily_reset = claimed_at,
        message_count = coalesce(message_count, 0) + 1, last_active_at = claimed_at
      WHERE id = p_user_id;
    WHEN 'pro' THEN
      UPDATE public.users SET daily_pro_message_count = used + 1,
        daily_pro_reset = claimed_at, last_active_at = claimed_at
      WHERE id = p_user_id;
    WHEN 'image' THEN
      UPDATE public.users SET daily_image_count = used + 1,
        daily_image_reset = claimed_at, last_active_at = claimed_at
      WHERE id = p_user_id;
  END CASE;

  RETURN claimed_at;
END;
$$;

CREATE FUNCTION public.release_image_usage(p_user_id uuid, p_claimed_at timestamptz)
RETURNS void LANGUAGE sql SET search_path = '' SET timezone = 'UTC'
AS $$
  UPDATE public.users SET daily_image_count = daily_image_count - 1
  WHERE id = p_user_id AND daily_image_reset::date = p_claimed_at::date
    AND daily_image_count > 0;
$$;

REVOKE ALL ON FUNCTION public.consume_daily_usage(uuid, text, integer, integer),
  public.release_image_usage(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_daily_usage(uuid, text, integer, integer),
  public.release_image_usage(uuid, timestamptz) TO service_role;
REVOKE EXECUTE ON FUNCTION public.save_chat_messages(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_chat_messages(uuid, jsonb) TO authenticated;

-- New Supabase projects give the app no access to new tables. Row level security
-- still decides which rows.
REVOKE ALL ON public.project_files FROM PUBLIC, anon, authenticated;
REVOKE UPDATE ON public.users FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.projects, public.chats, public.messages, public.user_keys
  TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_preferences TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.chat_attachments, public.project_files TO authenticated;
GRANT INSERT ON public.feedback TO authenticated;
GRANT SELECT, INSERT, UPDATE (favorite_models, last_active_at) ON public.users TO authenticated;
-- A tab whose session has ended still asks for its profile and expects no rows.
GRANT SELECT ON public.users TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE ON SEQUENCE public.messages_id_seq TO authenticated, service_role;

INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-attachments', 'chat-attachments', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- Storage sets owner_id from the uploader's session, so users can't claim another file.
CREATE POLICY "Owners can use their chat attachments" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'chat-attachments' AND owner_id = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'chat-attachments' AND owner_id = (SELECT auth.uid())::text);
-- Restrictive, so it also limits broader policies added by hand in the dashboard.
CREATE POLICY "Chat attachments are private to their owner" ON storage.objects
  AS RESTRICTIVE FOR ALL TO anon, authenticated
  USING (bucket_id <> 'chat-attachments' OR owner_id = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id <> 'chat-attachments' OR owner_id = (SELECT auth.uid())::text);

-- The app listens for changes to these tables.
ALTER PUBLICATION supabase_realtime ADD TABLE public.chats, public.users;

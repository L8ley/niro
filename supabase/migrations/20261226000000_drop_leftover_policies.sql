-- Production was set up before these migrations and has older policies that repeat the
-- ones here. Projects made from the migrations have none of them.
DROP POLICY IF EXISTS chat_attachments_delete_owner ON public.chat_attachments;
DROP POLICY IF EXISTS chat_attachments_insert_owner ON public.chat_attachments;
DROP POLICY IF EXISTS chat_attachments_select_owner ON public.chat_attachments;
DROP POLICY IF EXISTS chat_attachments_update_owner ON public.chat_attachments;

DROP POLICY IF EXISTS chats_delete_own ON public.chats;
DROP POLICY IF EXISTS chats_insert_own ON public.chats;
DROP POLICY IF EXISTS chats_select_owner_or_public ON public.chats;
DROP POLICY IF EXISTS chats_update_own ON public.chats;

DROP POLICY IF EXISTS feedback_insert_own ON public.feedback;
DROP POLICY IF EXISTS feedback_select_own ON public.feedback;

DROP POLICY IF EXISTS messages_delete_owner ON public.messages;
DROP POLICY IF EXISTS messages_insert_owner ON public.messages;
DROP POLICY IF EXISTS messages_select_owner_or_public ON public.messages;
DROP POLICY IF EXISTS messages_update_owner ON public.messages;

DROP POLICY IF EXISTS projects_delete_own ON public.projects;
DROP POLICY IF EXISTS projects_insert_own ON public.projects;
DROP POLICY IF EXISTS projects_select_own ON public.projects;
DROP POLICY IF EXISTS projects_update_own ON public.projects;

DROP POLICY IF EXISTS user_keys_delete_own ON public.user_keys;
DROP POLICY IF EXISTS user_keys_insert_own ON public.user_keys;
DROP POLICY IF EXISTS user_keys_select_own ON public.user_keys;
DROP POLICY IF EXISTS user_keys_update_own ON public.user_keys;

DROP POLICY IF EXISTS user_prefs_insert_own ON public.user_preferences;
DROP POLICY IF EXISTS user_prefs_select_own ON public.user_preferences;
DROP POLICY IF EXISTS user_prefs_update_own ON public.user_preferences;

DROP POLICY IF EXISTS users_select_own ON public.users;
DROP POLICY IF EXISTS users_update_own ON public.users;

DROP POLICY IF EXISTS "Allow authenticated users to download files 14tobej_0" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated users to upload files 14tobej_0" ON storage.objects;

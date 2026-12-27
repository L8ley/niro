-- Apply after the matching web release. Older releases record files as the user
-- and only after storing them, so their uploads would fail.
DROP FUNCTION public.release_image_usage(uuid, timestamptz);

DROP POLICY "Users can create their own attachments" ON public.chat_attachments;
REVOKE INSERT, UPDATE ON public.chat_attachments FROM authenticated;
-- Until now, people could write these records themselves.
UPDATE public.chat_attachments SET accepts_file = false WHERE accepts_file;

-- The server opens a record once a file passes the daily limit and type checks, and
-- closes it once the file is stored. Owners can't see an open record, because its
-- path would let them store another file there first.
CREATE POLICY "Open attachments are hidden" ON public.chat_attachments
  AS RESTRICTIVE FOR SELECT USING (NOT accepts_file);

CREATE FUNCTION public.accepts_chat_file(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_attachments
    WHERE accepts_file
      AND user_id = (SELECT auth.uid())
      AND split_part(file_url, '/object/public/chat-attachments/', 2) = p_name
  );
$$;
REVOKE ALL ON FUNCTION public.accepts_chat_file(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accepts_chat_file(text) TO authenticated;

CREATE POLICY "Chat attachments need a server record" ON storage.objects
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id <> 'chat-attachments' OR public.accepts_chat_file(name));
CREATE POLICY "Chat attachments can't be replaced" ON storage.objects
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (bucket_id <> 'chat-attachments');

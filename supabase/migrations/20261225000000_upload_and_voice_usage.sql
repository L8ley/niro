-- Apply before the matching web release, which counts uploads and recordings here.
ALTER TABLE public.users
  ADD COLUMN daily_upload_count integer NOT NULL DEFAULT 0,
  ADD COLUMN daily_upload_reset timestamptz,
  ADD COLUMN daily_voice_count integer NOT NULL DEFAULT 0,
  ADD COLUMN daily_voice_reset timestamptz;

-- True only while the server is storing the file, so each record admits one file.
ALTER TABLE public.chat_attachments
  ADD COLUMN accepts_file boolean NOT NULL DEFAULT false;

ALTER POLICY "Profiles start with no usage" ON public.users
  WITH CHECK (
    coalesce(message_count, 0) = 0
    AND coalesce(daily_message_count, 0) = 0 AND daily_reset IS NULL
    AND coalesce(daily_pro_message_count, 0) = 0 AND daily_pro_reset IS NULL
    AND coalesce(daily_image_count, 0) = 0 AND daily_image_reset IS NULL
    AND daily_upload_count = 0 AND daily_upload_reset IS NULL
    AND daily_voice_count = 0 AND daily_voice_reset IS NULL
  );

CREATE OR REPLACE FUNCTION public.consume_daily_usage(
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
      WHEN 'upload' THEN daily_upload_count
      WHEN 'voice' THEN daily_voice_count
    END,
    CASE p_kind
      WHEN 'message' THEN daily_reset
      WHEN 'pro' THEN daily_pro_reset
      WHEN 'image' THEN daily_image_reset
      WHEN 'upload' THEN daily_upload_reset
      WHEN 'voice' THEN daily_voice_reset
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
    WHEN 'upload' THEN
      UPDATE public.users SET daily_upload_count = used + 1,
        daily_upload_reset = claimed_at, last_active_at = claimed_at
      WHERE id = p_user_id;
    WHEN 'voice' THEN
      UPDATE public.users SET daily_voice_count = used + 1,
        daily_voice_reset = claimed_at, last_active_at = claimed_at
      WHERE id = p_user_id;
  END CASE;

  RETURN claimed_at;
END;
$$;

-- Returns a slot whose work failed, unless a new day has already cleared it.
CREATE FUNCTION public.release_daily_usage(
  p_user_id uuid, p_kind text, p_claimed_at timestamptz
) RETURNS void
LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC'
AS $$
BEGIN
  CASE p_kind
    WHEN 'image' THEN
      UPDATE public.users SET daily_image_count = daily_image_count - 1
      WHERE id = p_user_id AND daily_image_reset::date = p_claimed_at::date
        AND daily_image_count > 0;
    WHEN 'upload' THEN
      UPDATE public.users SET daily_upload_count = daily_upload_count - 1
      WHERE id = p_user_id AND daily_upload_reset::date = p_claimed_at::date
        AND daily_upload_count > 0;
    WHEN 'voice' THEN
      UPDATE public.users SET daily_voice_count = daily_voice_count - 1
      WHERE id = p_user_id AND daily_voice_reset::date = p_claimed_at::date
        AND daily_voice_count > 0;
  END CASE;
END;
$$;

REVOKE ALL ON FUNCTION public.release_daily_usage(uuid, text, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_daily_usage(uuid, text, timestamptz) TO service_role;

-- Matches packages/shared/src/uploads, plus WebP for generated images.
UPDATE storage.buckets SET
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf',
    'text/plain', 'text/markdown', 'application/json', 'text/csv'
  ]
WHERE id = 'chat-attachments';

#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/setup.sh"

owner=11111111-1111-4111-8111-111111111111
stranger=22222222-2222-4222-8222-222222222222
shared=33333333-3333-4333-8333-333333333333
sql <<SQL
-- Imitate policies added by hand in the dashboard.
create policy "Anyone can read shared chats" on public.chats for select using (public);
create policy "Anyone can read messages" on public.messages for select using (true);
create policy "Chat owners can change attachments" on public.chat_attachments
  using (exists (select 1 from public.chats where id = chat_id and user_id = auth.uid()));
insert into auth.users values ('$owner'), ('$stranger');
insert into public.users(id,email) values ('$owner','owner@example.test'), ('$stranger','stranger@example.test');
insert into public.chats(id,user_id,title,public) values ('$shared','$owner','Shared',true);
insert into public.messages(chat_id,message_id,seq,role,content) values ('$shared','m1',0,'user','Hello');
insert into storage.objects values ('chat-attachments','uploads/photo.png','$owner'), ('avatars','face.png',null);
SQL

chats='select count(*) from public.chats'
messages='select count(*) from public.messages'
files="select count(*) from storage.objects where bucket_id = 'chat-attachments'"
upload="insert into storage.objects values ('chat-attachments','uploads/new.png','$owner')"
record="insert into public.chat_attachments(chat_id,user_id,accepts_file,file_url) values
  ('$shared','$owner',true,'https://project.test/storage/v1/object/public/chat-attachments/uploads/new.png')"
remove="with removed as (delete from storage.objects where bucket_id = 'chat-attachments' returning 1) select count(*) from removed"

[[ $(sql -c "select public from storage.buckets where id = 'chat-attachments'") == f ]]

for reader in "anon " "authenticated $stranger"; do
  read -r role id <<<"$reader"
  if [[ $role == anon && ${is_new_project:-false} == true ]]; then
    denied "$role" "$id" "$chats"
    denied "$role" "$id" "$messages"
  else
    [[ $(as "$role" "$id" "$chats") == 0 ]]
    [[ $(as "$role" "$id" "$messages") == 0 ]]
  fi
  [[ $(as "$role" "$id" "$files") == 0 ]]
  [[ $(as "$role" "$id" "$remove") == 0 ]]
  denied "$role" "$id" "$upload"
done

[[ $(as authenticated "$owner" "$chats") == 1 ]]
[[ $(as authenticated "$owner" "$messages") == 1 ]]
[[ $(as anon '' "select count(*) from storage.objects where bucket_id = 'avatars'") == 1 ]]

# Owners must not depend on the broad policy that setup.sh adds.
sql -c 'drop policy "Public access" on storage.objects'
[[ $(as authenticated "$owner" "$files") == 1 ]]

# Only the server can approve a file. An approval covers one name, one owner and one file.
denied authenticated "$owner" "$upload"
denied authenticated "$owner" "$record"
as service_role '' "$record"
[[ $(as authenticated "$owner" 'select count(*) from public.chat_attachments') == 0 ]]
denied authenticated "$owner" "insert into storage.objects values ('chat-attachments','uploads/other.png','$owner')"
denied authenticated "$stranger" "insert into storage.objects values ('chat-attachments','uploads/new.png','$stranger')"
as authenticated "$owner" "$upload"
replace="with replaced as (update storage.objects set name = 'uploads/moved.png' where bucket_id = 'chat-attachments' returning 1) select count(*) from replaced"
[[ $(as authenticated "$owner" "$replace") == 0 ]]
as service_role '' "update public.chat_attachments set accepts_file = false"
[[ $(as authenticated "$owner" 'select count(*) from public.chat_attachments') == 1 ]]
[[ $(as authenticated "$stranger" 'select count(*) from public.chat_attachments') == 0 ]]
[[ $(as authenticated "$owner" "$remove") == 2 ]]
denied authenticated "$owner" "$upload"
denied authenticated "$owner" 'update public.chat_attachments set accepts_file = true'

# The rules leave other buckets alone.
sql -c "create policy \"Avatars\" on storage.objects using (bucket_id = 'avatars') with check (bucket_id = 'avatars')"
as authenticated "$owner" "insert into storage.objects values ('avatars','me.png','$owner')"
as anon '' "insert into storage.objects values ('avatars','guest.png',null)"

# A failed prune must roll back the edit that preceded it.
sql <<SQL
insert into public.messages(chat_id,message_id,seq,role,content) values
  ('$shared','m2',1,'assistant','Old reply'), ('$shared','m3',2,'user','Later question');
create function reject_prune() returns trigger language plpgsql as
  \$\$ begin raise exception 'pruning failed'; end; \$\$;
create trigger fail_prune before delete on public.messages for each row execute function reject_prune();
SQL
save="select public.save_chat_messages('$shared', '[
  {\"message_id\":\"m1\",\"role\":\"user\",\"content\":\"Edited\",\"parts\":[{\"type\":\"text\",\"text\":\"Edited\"}]},
  {\"message_id\":\"m4\",\"role\":\"assistant\",\"content\":\"New reply\",\"model\":\"test-model\"}
]')"
history="select string_agg(content, ',' order by seq) from public.messages where chat_id = '$shared'"
if failure=$(as authenticated "$owner" "$save" 2>&1); then
  echo 'The edit succeeded despite the failed prune' >&2
  exit 1
fi
[[ $failure == *"pruning failed"* ]] || { echo "$failure" >&2; exit 1; }
[[ $(as authenticated "$owner" "$history") == "Hello,Old reply,Later question" ]]
sql -c 'drop trigger fail_prune on public.messages'
denied anon '' "$save"
denied authenticated "$stranger" "$save"
denied authenticated "$owner" "select public.save_chat_messages('$shared', '[]')"
as authenticated "$owner" "$save"
as authenticated "$owner" "$save"
[[ $(as authenticated "$owner" "$history") == "Edited,New reply" ]]
[[ $(as authenticated "$owner" "select user_id, parts->0->>'text' from public.messages where seq = 0") == "$owner|Edited" ]]
[[ $(as authenticated "$owner" "select message_id, model, user_id is null from public.messages where seq = 1") == "m4|test-model|t" ]]

#!/usr/bin/env bash
set -euo pipefail

is_new_project=true
source "$(dirname "$0")/setup.sh"

user_id=11111111-1111-4111-8111-111111111111
project_id=22222222-2222-4222-8222-222222222222
chat_id=33333333-3333-4333-8333-333333333333
sql -c "insert into auth.users values ('$user_id')"

as authenticated "$user_id" "
insert into public.users(id,email) values ('$user_id','new@example.test');
update public.users set favorite_models = '{a}';
insert into public.user_preferences(user_id) values ('$user_id');
update public.user_preferences set memory_enabled = true;
insert into public.user_keys(user_id,provider,encrypted_key,iv) values ('$user_id','openrouter','key','iv');
update public.user_keys set iv = 'new';
insert into public.feedback(user_id,message) values ('$user_id','Hello');
insert into public.projects(id,user_id,name) values ('$project_id','$user_id','Project');
update public.projects set name = 'Renamed';
insert into public.project_files(project_id,name,media_type,content,slot) values ('$project_id','a.txt','text/plain','a',1);
insert into public.chats(id,user_id,project_id) values ('$chat_id','$user_id','$project_id');
update public.chats set title = 'Renamed';
insert into public.messages(chat_id,message_id,seq,role,content) values ('$chat_id','m1',0,'user','Hello')
  on conflict (chat_id,seq) do update set content = excluded.content;
"
as service_role '' "insert into public.chat_attachments(chat_id,user_id,file_url) values ('$chat_id','$user_id','a.png')"
[[ $(as authenticated "$user_id" "select (select count(*) from public.users u join public.user_preferences p on p.user_id = u.id), (select count(*) from public.user_keys), (select count(*) from public.project_files), (select count(*) from public.messages), (select count(*) from public.chat_attachments)") == '1|1|1|1|1' ]]

[[ $(as service_role '' "select public.consume_daily_usage('$user_id','message',1,2) is not null") == t ]]
as service_role '' "update public.users set premium = true"
[[ $(as service_role '' "select count(*) from public.messages m join public.chats c on c.id = m.chat_id") == 1 ]]

# A tab whose session has ended still asks for its profile and must get no rows, not an error.
[[ $(as anon '' 'select count(*) from public.users') == 0 ]]
denied anon '' 'select count(*) from public.chats'
denied authenticated "$user_id" 'update public.users set premium = true'
for column in daily_message_count daily_upload_count daily_voice_count; do
  denied authenticated "$user_id" "update public.users set $column = 0"
done

as authenticated "$user_id" "
delete from public.messages;
delete from public.chats;
delete from public.project_files;
delete from public.projects;
delete from public.user_keys;
"

[[ $(sql -c "select string_agg(tablename, ',' order by tablename) from pg_publication_tables where pubname = 'supabase_realtime'") == chats,users ]]

# New tables need explicit grants.
[[ -z $(sql -c "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
  and not (has_table_privilege('authenticated',oid,'select,insert') and has_table_privilege('service_role',oid,'select'))") ]]

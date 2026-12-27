#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/setup.sh"

user_id=11111111-1111-4111-8111-111111111111
sql <<SQL
insert into auth.users values ('$user_id');
insert into public.users(id,email,daily_message_count,daily_reset,daily_pro_message_count,daily_pro_reset)
values ('$user_id','quota@example.test',99,now()-interval '1 day',99,now()-interval '1 day');
SQL

for kind in message pro image upload voice; do
  accepted=$(
    for request in {1..4}; do
      sql -c "set role service_role; select public.consume_daily_usage('$user_id','$kind',1,2) is not null" &
    done
    wait
  )
  [[ $(grep -cx t <<<"$accepted") == 1 && $(grep -cx f <<<"$accepted") == 3 ]]
done

counts() {
  sql -c 'select daily_message_count,daily_pro_message_count,daily_image_count,daily_upload_count,daily_voice_count,message_count from public.users'
}

[[ $(counts) == '1|1|1|1|1|1' ]]
for kind in image upload voice; do
  as service_role '' "select public.release_daily_usage('$user_id','$kind',now()-interval '1 day')"
done
[[ $(counts) == '1|1|1|1|1|1' ]]
for kind in image upload voice; do
  as service_role '' "select public.release_daily_usage('$user_id','$kind',now())"
  as service_role '' "select public.release_daily_usage('$user_id','$kind',now())"
done
[[ $(counts) == '1|1|0|0|0|1' ]]
denied authenticated "$user_id" "select public.release_daily_usage('$user_id','upload',now())"
sql -c "update public.users set premium = true"
[[ $(sql -c "select public.consume_daily_usage('$user_id','message',1,2) is not null") == t ]]
[[ $(counts) == '2|1|0|0|0|2' ]]
[[ $(sql -c "select has_function_privilege('authenticated','public.consume_daily_usage(uuid,text,integer,integer)','execute')") == f ]]
[[ $(sql -c "select has_column_privilege('authenticated','public.users','daily_message_count','update')") == f ]]

new_user=22222222-2222-4222-8222-222222222222
sql -c "insert into auth.users values ('$new_user')"
for column in message_count daily_message_count daily_pro_message_count daily_image_count daily_upload_count daily_voice_count; do
  denied authenticated "$new_user" "insert into public.users(id,email,$column) values ('$new_user','new@example.test',1)"
done
for column in daily_reset daily_pro_reset daily_image_reset daily_upload_reset daily_voice_reset; do
  denied authenticated "$new_user" "insert into public.users(id,email,$column) values ('$new_user','new@example.test',now())"
done
as authenticated "$new_user" "insert into public.users(id,email,created_at,message_count,premium,favorite_models)
  values ('$new_user','new@example.test',now(),0,false,'{model}')"
[[ $(as service_role '' "select public.consume_daily_usage('$new_user','message',1,2) is not null") == t ]]
[[ $(as service_role '' "select public.consume_daily_usage('$new_user','message',1,2) is null") == t ]]

# Deleting a chat removes its files but must not hand back the day's uploads.
chat=33333333-3333-4333-8333-333333333333
as authenticated "$new_user" "insert into public.chats(id,user_id) values ('$chat','$new_user')"
[[ $(as service_role '' "select public.consume_daily_usage('$new_user','upload',1,2) is not null") == t ]]
as service_role '' "insert into public.chat_attachments(chat_id,user_id,file_url) values ('$chat','$new_user','a.png')"
as authenticated "$new_user" "delete from public.chats"
[[ $(as service_role '' "select public.consume_daily_usage('$new_user','upload',1,2) is null") == t ]]

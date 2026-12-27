#!/usr/bin/env bash
set -euo pipefail

source "$(dirname "$0")/setup.sh"

buyer=11111111-1111-4111-8111-111111111111
other=22222222-2222-4222-8222-222222222222
sql -c "insert into auth.users values ('$buyer'), ('$other')"
denied authenticated "$buyer" "insert into public.users(id,email,premium) values ('$buyer','buyer@example.test',true)"
denied authenticated "$buyer" "insert into public.users(id,email,stripe_customer_id) values ('$buyer','buyer@example.test','cus_other')"
denied authenticated "$buyer" "insert into public.users(id,email,stripe_sync_version) values ('$buyer','buyer@example.test',1)"

as authenticated "$buyer" "insert into public.users(id,email) values ('$buyer','buyer@example.test')"
as authenticated "$other" "insert into public.users(id,email) values ('$other','other@example.test')"
profile="select premium, stripe_customer_id, stripe_sync_version from public.users"
[[ $(as authenticated "$buyer" "$profile") == 'f||0' ]]
denied authenticated "$buyer" "update public.users set stripe_customer_id = 'cus_other'"
denied authenticated "$buyer" "update public.users set stripe_sync_version = 1"
denied authenticated "$buyer" "update public.users set premium = true"

as service_role '' "update public.users set stripe_customer_id = 'cus_buyer' where id = '$buyer'"
denied service_role '' "update public.users set stripe_customer_id = 'cus_buyer' where id = '$other'"
as service_role '' "update public.users set premium = true, stripe_sync_version = 1 where stripe_customer_id = 'cus_buyer'"
[[ $(as authenticated "$buyer" "$profile") == 't|cus_buyer|1' ]]
[[ $(as authenticated "$other" "$profile") == 'f||0' ]]


-- ======== supabase.sql ========
-- الصق هذا الملف كامل في Supabase > SQL Editor ثم اضغطي Run

create table shops(
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  type text not null check (type in ('exchange','gold','both')),
  city text not null check (char_length(city) between 2 and 40),
  address text check (char_length(address) <= 200),
  phone text check (char_length(phone) <= 30),
  whatsapp text check (char_length(whatsapp) <= 30),
  open_time time default '09:00',
  close_time time default '21:00',
  force_closed boolean default false,
  approved boolean default false,
  created_at timestamptz default now()
);

create table prices(
  shop_id uuid primary key references shops(id) on delete cascade,
  usd_buy numeric check (usd_buy between 1 and 100),
  usd_sell numeric check (usd_sell between 1 and 100),
  eur_buy numeric check (eur_buy between 1 and 150),
  eur_sell numeric check (eur_sell between 1 and 150),
  gold18 numeric check (gold18 between 10 and 100000),
  gold21 numeric check (gold21 between 10 and 100000),
  gold24 numeric check (gold24 between 10 and 100000),
  updated_at timestamptz default now()
);

create table admins(user_id uuid primary key references auth.users(id) on delete cascade);

alter table shops enable row level security;
alter table prices enable row level security;
alter table admins enable row level security;

create function is_admin() returns boolean
language sql security definer stable set search_path=public as
$$ select exists(select 1 from admins where user_id = auth.uid()) $$;

-- المحلات
create policy shops_read on shops for select using (approved or id = auth.uid() or is_admin());
create policy shops_insert on shops for insert to authenticated with check (id = auth.uid());
create policy shops_update on shops for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- الأسعار
create policy prices_read on prices for select using (
  exists(select 1 from shops s where s.id = shop_id and (s.approved or s.id = auth.uid())) or is_admin());
create policy prices_insert on prices for insert to authenticated with check (shop_id = auth.uid());
create policy prices_update on prices for update to authenticated using (shop_id = auth.uid()) with check (shop_id = auth.uid());

-- صلاحيات الأعمدة: المحل ما يقدر يوافق على نفسه
revoke insert, update on shops from anon, authenticated;
grant select on shops to anon, authenticated;
grant insert (id,name,type,city,address,phone,whatsapp,open_time,close_time,force_closed) on shops to authenticated;
grant update (name,type,city,address,phone,whatsapp,open_time,close_time,force_closed) on shops to authenticated;
revoke insert, update on prices from anon;
grant select on prices to anon, authenticated;
grant insert, update on prices to authenticated;

-- وقت التحديث يحطه السيرفر (ما يتزورش)
create function touch_prices() returns trigger language plpgsql as
$$ begin new.updated_at = now(); return new; end $$;
create trigger prices_touch before insert or update on prices
for each row execute function touch_prices();

-- دوال الإدارة
create function set_approved(shop uuid, val boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update shops set approved = val where id = shop;
end $$;

create function delete_shop(shop uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not is_admin() then raise exception 'not allowed'; end if;
  delete from shops where id = shop;
end $$;

revoke execute on function set_approved(uuid,boolean) from public, anon;
revoke execute on function delete_shop(uuid) from public, anon;
grant execute on function set_approved(uuid,boolean) to authenticated;
grant execute on function delete_shop(uuid) to authenticated;

-- ======== supabase-upgrade.sql ========
-- شغّله بعد supabase.sql (مرة وحدة) من SQL Editor

-- 1) علامة "موثّق" (يحطها الأدمن فقط، المحل ما يقدر)
alter table shops add column verified boolean default false;
alter table shops add column verified_at timestamptz;

-- 2) مستندات التوثيق (خاصة: صاحب المحل والأدمن فقط يشوفوها)
create table shop_docs(
  shop_id uuid primary key references shops(id) on delete cascade,
  license_no text check (char_length(license_no) between 3 and 60),
  license_path text,
  submitted_at timestamptz default now()
);
alter table shop_docs enable row level security;
revoke all on shop_docs from anon, authenticated;
grant select, insert, update on shop_docs to authenticated;
create policy docs_read on shop_docs for select to authenticated using (shop_id = auth.uid() or is_admin());
create policy docs_ins  on shop_docs for insert to authenticated with check (shop_id = auth.uid());
create policy docs_upd  on shop_docs for update to authenticated using (shop_id = auth.uid()) with check (shop_id = auth.uid());

-- 3) تخزين صور الرخصة (خاص، 5MB، صور/PDF فقط)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('licenses','licenses',false,5242880,array['image/jpeg','image/png','application/pdf'])
on conflict (id) do nothing;
create policy lic_ins on storage.objects for insert to authenticated
  with check (bucket_id='licenses' and (storage.foldername(name))[1] = auth.uid()::text);
create policy lic_upd on storage.objects for update to authenticated
  using (bucket_id='licenses' and (storage.foldername(name))[1] = auth.uid()::text);
create policy lic_sel on storage.objects for select to authenticated
  using (bucket_id='licenses' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- 4) لو المحل غيّر اسمه/رقمه/مدينته بعد الموافقة -> يرجع ينتظر مراجعة (يمنع التبديل بعد الاعتماد)
create function shops_guard() returns trigger language plpgsql security definer set search_path=public as
$$ begin
  if not is_admin() and (new.name is distinct from old.name or new.city is distinct from old.city
     or new.phone is distinct from old.phone or new.whatsapp is distinct from old.whatsapp
     or new.address is distinct from old.address) then
    new.approved := false; new.verified := false;
  end if;
  return new;
end $$;
create trigger shops_guard_t before update on shops for each row execute function shops_guard();

-- 5) دالة التوثيق للأدمن
create function set_verified(shop uuid, val boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update shops set verified = val, verified_at = case when val then now() else null end,
         approved = approved or val where id = shop;
end $$;
revoke execute on function set_verified(uuid,boolean) from public, anon;
grant execute on function set_verified(uuid,boolean) to authenticated;

-- 6) منطق الأسعار: الشراء لازم <= البيع
alter table prices add constraint usd_spread check (usd_buy is null or usd_sell is null or usd_buy <= usd_sell);
alter table prices add constraint eur_spread check (eur_buy is null or eur_sell is null or eur_buy <= eur_sell);

-- 7) بلاغات الزوار على المحلات
create table reports(
  id bigint generated always as identity primary key,
  shop_id uuid not null references shops(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 300),
  created_at timestamptz default now()
);
alter table reports enable row level security;
revoke all on reports from anon, authenticated;
grant insert (shop_id, reason) on reports to anon, authenticated;
grant select on reports to authenticated;
create policy rep_ins on reports for insert to anon, authenticated with check (true);
create policy rep_read on reports for select to authenticated using (is_admin());

-- 8) تشديد: شيل صلاحيات ما نحتاجوهاش
revoke delete, truncate, references, trigger on shops, prices from anon, authenticated;

-- ======== supabase-upgrade2.sql ========
-- شغّله بعد supabase-upgrade.sql
-- منع تكرار نفس رقم الهاتف أو نفس الرخصة في محلين
create unique index shops_phone_u on shops ((regexp_replace(phone,'\D','','g'))) where phone is not null and phone <> '';
create unique index docs_lic_u on shop_docs (lower(license_no));
-- حد للبلاغات: 10 في الساعة لكل محل (ضد السبام)
create function reports_limit() returns trigger language plpgsql security definer set search_path=public as
$$ begin
  if (select count(*) from reports where shop_id = new.shop_id and created_at > now() - interval '1 hour') >= 10
  then raise exception 'too many reports'; end if;
  return new;
end $$;
create trigger reports_limit_t before insert on reports for each row execute function reports_limit();

-- ======== supabase-upgrade3.sql ========
-- شغّله بعد supabase-upgrade2.sql

-- ===== 1) سجل الأسعار (يتسجل تلقائياً عند كل تغيير) =====
create table price_history(
  id bigint generated always as identity primary key,
  shop_id uuid not null references shops(id) on delete cascade,
  usd_buy numeric, usd_sell numeric, eur_buy numeric, eur_sell numeric,
  gold18 numeric, gold21 numeric, gold24 numeric,
  recorded_at timestamptz default now()
);
create index price_history_idx on price_history (shop_id, recorded_at);
alter table price_history enable row level security;
revoke all on price_history from anon, authenticated;
grant select on price_history to anon, authenticated;
create policy hist_read on price_history for select to anon, authenticated using (
  exists(select 1 from shops s where s.id = shop_id and (s.approved or s.id = auth.uid())) or is_admin());

create function log_prices() returns trigger language plpgsql security definer set search_path=public as
$$ begin
  if tg_op = 'UPDATE' and (old.usd_buy,old.usd_sell,old.eur_buy,old.eur_sell,old.gold18,old.gold21,old.gold24)
     is not distinct from (new.usd_buy,new.usd_sell,new.eur_buy,new.eur_sell,new.gold18,new.gold21,new.gold24)
  then return new; end if;
  insert into price_history(shop_id,usd_buy,usd_sell,eur_buy,eur_sell,gold18,gold21,gold24)
  values(new.shop_id,new.usd_buy,new.usd_sell,new.eur_buy,new.eur_sell,new.gold18,new.gold21,new.gold24);
  return new;
end $$;
create trigger prices_log after insert or update on prices for each row execute function log_prices();

-- ===== 2) تقييمات الزوار =====
create table reviews(
  id bigint generated always as identity primary key,
  shop_id uuid not null references shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 300),
  created_at timestamptz default now(),
  unique (shop_id, user_id)
);
alter table reviews enable row level security;
revoke all on reviews from anon, authenticated;
grant select (id, shop_id, stars, comment, created_at) on reviews to anon, authenticated;  -- بدون user_id
create policy rev_read on reviews for select to anon, authenticated using (
  exists(select 1 from shops s where s.id = shop_id and s.approved) or is_admin());

-- التقييم عبر دالة فقط: لازم حساب، تقييم واحد لكل محل، وحسابات المحلات ما تقيّم
create function rate_shop(p_shop uuid, p_stars int, p_comment text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if auth.uid() is null then raise exception 'login required'; end if;
  if p_stars not between 1 and 5 then raise exception 'bad stars'; end if;
  if exists(select 1 from shops where id = auth.uid()) then raise exception 'shops cannot rate'; end if;
  if not exists(select 1 from shops where id = p_shop and approved) then raise exception 'no shop'; end if;
  insert into reviews(shop_id,user_id,stars,comment)
  values(p_shop, auth.uid(), p_stars, nullif(left(trim(coalesce(p_comment,'')),300),''))
  on conflict (shop_id,user_id) do update set stars = excluded.stars, comment = excluded.comment, created_at = now();
end $$;
revoke execute on function rate_shop(uuid,int,text) from public, anon;
grant execute on function rate_shop(uuid,int,text) to authenticated;

create function delete_review(rid bigint) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not is_admin() then raise exception 'not allowed'; end if;
  delete from reviews where id = rid;
end $$;
revoke execute on function delete_review(bigint) from public, anon;
grant execute on function delete_review(bigint) to authenticated;

-- MY PERFORMANCE · esquema completo para un proyecto de Supabase SIN estas tablas.
-- SQL Editor > New query > pegar todo > Run. Si algo falla, no se crea nada.
-- Todo es privado por defecto: cada tabla tiene Row Level Security (RLS).
begin;
do $$ begin
  if to_regclass('public.profiles') is not null then raise exception 'Ya existe una tabla "profiles": no se ha cambiado nada. Avisa antes de continuar.'; end if;
end $$;

-- Datos privados. Cada fila pertenece a un usuario y solo él puede verla.
create table exercises (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, name text not null, muscle text not null default '', data jsonb not null,
  primary key (user_id, id)
);
create table routines (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, name text not null, position int not null default 0, data jsonb not null,
  primary key (user_id, id)
);
create table workouts (  -- gimnasio, ciclismo y asistencias
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, date date not null, data jsonb not null check (pg_column_size(data) < 500000),
  primary key (user_id, id)
);
create table runs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null, date date not null, km numeric not null, duration_s numeric not null, data jsonb not null check (pg_column_size(data) < 500000),
  primary key (user_id, id)
);
create table user_data (  -- ajustes, semana, objetivos, medidas, favoritos y borrador
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  key text not null, data jsonb not null check (pg_column_size(data) < 500000),
  primary key (user_id, key)
);
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  sports text[] not null default '{}', goal text not null default '',
  stats jsonb not null default '{}',
  stats_visibility text not null default 'private' check (stats_visibility in ('private','friends'))
);
create table friendships (
  requester uuid not null references profiles on delete cascade,
  addressee uuid not null references profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  primary key (requester, addressee), check (requester <> addressee)
);
create unique index one_pair on friendships (least(requester,addressee), greatest(requester,addressee));
create table blocks (
  blocker uuid not null references profiles on delete cascade,
  blocked uuid not null references profiles on delete cascade,
  primary key (blocker, blocked), check (blocker <> blocked)
);
create table groups (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references profiles on delete cascade,
  name text not null check (length(name) between 1 and 60)
);
create table group_members (
  group_id uuid references groups on delete cascade,
  user_id uuid references profiles on delete cascade,
  primary key (group_id, user_id)
);
create table posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references profiles on delete cascade,
  group_id uuid references groups on delete cascade,
  kind text not null check (kind in ('workout','routine')),
  data jsonb not null check (pg_column_size(data) < 400000),
  created_at timestamptz not null default now()
);
create table likes (
  post_id uuid references posts on delete cascade,
  user_id uuid default auth.uid() references profiles on delete cascade,
  primary key (post_id, user_id)
);
create table comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  author uuid not null default auth.uid() references profiles on delete cascade,
  body text not null check (length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create table challenges (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references profiles on delete cascade,
  title text not null check (length(title) between 1 and 80),
  metric text not null check (metric in ('days','workouts','km')),
  starts date not null, ends date not null check (ends >= starts), target numeric not null check (target > 0)
);
create table challenge_members (
  challenge_id uuid references challenges on delete cascade,
  user_id uuid references profiles on delete cascade,
  accepted boolean not null default false,
  score numeric not null default 0 check (score >= 0),  -- la declara la app de cada participante
  primary key (challenge_id, user_id)
);
create table notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles on delete cascade,
  actor uuid not null references profiles on delete cascade,
  kind text not null, created_at timestamptz not null default now()
);

-- Ayudantes (security definer: evitan políticas que se llaman entre sí)
create function blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from blocks where (blocker=a and blocked=b) or (blocker=b and blocked=a)) $$;
create function is_friend(other uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from friendships where status='accepted' and ((requester=auth.uid() and addressee=other) or (addressee=auth.uid() and requester=other))) and not blocked_between(auth.uid(), other) $$;
create function in_group(g uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from group_members where group_id=g and user_id=auth.uid()) $$;
create function owns_group(g uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from groups where id=g and owner=auth.uid()) $$;
create function sees(a uuid, g uuid) returns boolean language sql stable security definer set search_path = public as
$$ select a = auth.uid() or case when g is null then is_friend(a) else in_group(g) and not blocked_between(auth.uid(), a) end $$;
create function can_see_post(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from posts where id=p and sees(author, group_id)) $$;
create function in_challenge(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from challenge_members where challenge_id=c and user_id=auth.uid()) $$;
create function owns_challenge(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from challenges where id=c and owner=auth.uid()) $$;

-- Guardar y leer los datos privados (security invoker: se aplican las políticas de cada tabla)
create function save_doc(p_path text, p_data jsonb default null) returns void language plpgsql security invoker set search_path = public as
$$ declare me uuid := auth.uid(); k text := substring(p_path from 3); wid text; begin
  if me is null then raise exception 'Sin sesión'; end if;
  if p_data = 'null'::jsonb then p_data := null; end if;
  if p_path like 'u/lists/workouts/%' then
    wid := split_part(p_path, '/', 4);
    delete from workouts where user_id = me and id = wid;
    delete from runs where user_id = me and id = wid;
    if p_data is null then return; end if;
    if p_data->>'sport' = 'running' then
      insert into runs values (me, wid, (p_data->>'date')::date, (p_data->>'km')::numeric, (p_data->>'duration')::numeric, p_data);
    else insert into workouts values (me, wid, (p_data->>'date')::date, p_data);
    end if;
    return;
  end if;
  if k = 'plan' then
    delete from routines where user_id = me;
    insert into routines select me, r->>'id', coalesce(r->>'name',''), n, r
      from jsonb_array_elements(coalesce(p_data->'routines','[]')) with ordinality t(r, n) on conflict do nothing;
    p_data := p_data - 'routines';
  elsif k = 'library' then
    delete from exercises where user_id = me;
    insert into exercises select me, e->>'id', coalesce(e->>'name',''), coalesce(e->>'muscle',''), e
      from jsonb_array_elements(coalesce(p_data->'custom','[]')) e on conflict do nothing;
    p_data := p_data - 'custom';
  end if;
  if p_data is null then delete from user_data where user_id = me and key = k;
  else insert into user_data values (me, k, p_data) on conflict (user_id, key) do update set data = excluded.data;
  end if;
end $$;
create function load_docs() returns table(path text, data jsonb) language sql stable security invoker set search_path = public as
$$ select 'u/' || d.key, case d.key
       when 'plan' then d.data || jsonb_build_object('routines', coalesce((select jsonb_agg(r.data order by r.position) from routines r where r.user_id = auth.uid()), '[]'))
       when 'library' then d.data || jsonb_build_object('custom', coalesce((select jsonb_agg(e.data order by e.id) from exercises e where e.user_id = auth.uid()), '[]'))
       else d.data end
     from user_data d where d.user_id = auth.uid()
   union all select 'u/lists/workouts/' || w.id, w.data from workouts w where w.user_id = auth.uid()
   union all select 'u/lists/workouts/' || r.id, r.data from runs r where r.user_id = auth.uid() $$;

-- Funciones que usa la app
create function find_user(name text) returns table(id uuid, username text) language sql stable security definer set search_path = public as
$$ select p.id, p.username from profiles p where p.username = lower(name) and auth.uid() is not null and not blocked_between(auth.uid(), p.id) $$;
create function my_links() returns table(id uuid, username text, status text, incoming boolean, stats jsonb) language sql stable security definer set search_path = public as
$$ select p.id, p.username, f.status, f.addressee = auth.uid(),
     case when f.status='accepted' and p.stats_visibility='friends' and p.stats <> '{}' then p.stats end
   from friendships f join profiles p on p.id = case when f.requester=auth.uid() then f.addressee else f.requester end
   where auth.uid() in (f.requester, f.addressee) and not blocked_between(auth.uid(), p.id) order by p.username $$;
create function remove_friend(other uuid) returns void language sql security definer set search_path = public as
$$ delete from friendships where (requester=auth.uid() and addressee=other) or (addressee=auth.uid() and requester=other) $$;
create function my_blocks() returns table(id uuid, username text) language sql stable security definer set search_path = public as
$$ select p.id, p.username from blocks b join profiles p on p.id=b.blocked where b.blocker=auth.uid() $$;
create function feed() returns table(id uuid, author uuid, username text, data jsonb, created_at timestamptz, group_name text, likes bigint, liked boolean, comments jsonb)
language sql stable security definer set search_path = public as
$$ select p.id, p.author, u.username, p.data, p.created_at, g.name,
     (select count(*) from likes l where l.post_id=p.id),
     exists(select 1 from likes l where l.post_id=p.id and l.user_id=auth.uid()),
     coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'author',c.author,'username',cu.username,'body',c.body) order by c.created_at)
       from comments c join profiles cu on cu.id=c.author where c.post_id=p.id and not blocked_between(auth.uid(), c.author)), '[]')
   from posts p join profiles u on u.id=p.author left join groups g on g.id=p.group_id
   where sees(p.author, p.group_id) order by p.created_at desc limit 50 $$;
create function my_notifications() returns table(kind text, username text, created_at timestamptz) language sql stable security definer set search_path = public as
$$ select n.kind, p.username, n.created_at from notifications n join profiles p on p.id=n.actor
   where n.user_id=auth.uid() and not blocked_between(auth.uid(), n.actor) order by n.id desc limit 50 $$;
create function create_group(group_name text) returns uuid language plpgsql security definer set search_path = public as
$$ declare g uuid; begin
  insert into groups(owner,name) values (auth.uid(), group_name) returning id into g;
  insert into group_members values (g, auth.uid()); return g; end $$;
create function create_challenge(p_title text, p_metric text, p_starts date, p_ends date, p_target numeric) returns uuid language plpgsql security definer set search_path = public as
$$ declare c uuid; begin
  insert into challenges(owner,title,metric,starts,ends,target) values (auth.uid(),p_title,p_metric,p_starts,p_ends,p_target) returning id into c;
  insert into challenge_members(challenge_id,user_id,accepted) values (c, auth.uid(), true); return c; end $$;
create function challenge_board(c uuid) returns table(user_id uuid, username text, accepted boolean, score numeric) language sql stable security definer set search_path = public as
$$ select m.user_id, p.username, m.accepted, m.score from challenge_members m join profiles p on p.id=m.user_id
   where m.challenge_id=c and in_challenge(c) and not blocked_between(auth.uid(), m.user_id) order by m.score desc, p.username $$;
create function delete_my_account() returns void language sql security definer set search_path = public as
$$ delete from auth.users where id = auth.uid() $$;

-- Avisos automáticos
create function notify() returns trigger language plpgsql security definer set search_path = public as
$$ declare target uuid; who uuid; what text; begin
  if tg_table_name = 'friendships' then
    if tg_op = 'INSERT' then target := new.addressee; who := new.requester; what := 'request';
    else target := new.requester; who := new.addressee; what := 'accept'; end if;
  elsif tg_table_name = 'likes' then select author into target from posts where id=new.post_id; who := new.user_id; what := 'like';
  elsif tg_table_name = 'comments' then select author into target from posts where id=new.post_id; who := new.author; what := 'comment';
  elsif tg_table_name = 'challenge_members' then select owner into who from challenges where id=new.challenge_id; target := new.user_id; what := 'challenge';
  else select owner into who from groups where id=new.group_id; target := new.user_id; what := 'group';
  end if;
  if target <> who then insert into notifications(user_id,actor,kind) values (target,who,what); end if;
  return new; end $$;
create trigger n1 after insert or update on friendships for each row execute function notify();
create trigger n2 after insert on likes for each row execute function notify();
create trigger n3 after insert on comments for each row execute function notify();
create trigger n4 after insert on challenge_members for each row execute function notify();
create trigger n5 after insert on group_members for each row execute function notify();

alter table exercises enable row level security;
alter table routines enable row level security;
alter table workouts enable row level security;
alter table runs enable row level security;
alter table user_data enable row level security;
alter table profiles enable row level security;
alter table friendships enable row level security;
alter table blocks enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table posts enable row level security;
alter table likes enable row level security;
alter table comments enable row level security;
alter table challenges enable row level security;
alter table challenge_members enable row level security;
alter table notifications enable row level security;

create policy own_exercises on exercises for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_routines on routines for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_workouts on workouts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_runs on runs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_user_data on user_data for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy p_read on profiles for select using (id = auth.uid() or is_friend(id));
create policy p_insert on profiles for insert with check (id = auth.uid());
create policy p_update on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy f_read on friendships for select using (auth.uid() in (requester, addressee));
create policy f_send on friendships for insert with check (requester = auth.uid() and status = 'pending' and not blocked_between(requester, addressee));
create policy f_accept on friendships for update using (addressee = auth.uid() and status='pending') with check (addressee = auth.uid() and status = 'accepted');
create policy f_delete on friendships for delete using (auth.uid() in (requester, addressee));
create policy b_own on blocks for all using (blocker = auth.uid()) with check (blocker = auth.uid());
create policy g_read on groups for select using (owner = auth.uid() or in_group(id));
create policy g_delete on groups for delete using (owner = auth.uid());
create policy gm_read on group_members for select using (in_group(group_id));
create policy gm_add on group_members for insert with check (owns_group(group_id) and is_friend(user_id));
create policy gm_leave on group_members for delete using (user_id = auth.uid() or owns_group(group_id));
create policy po_read on posts for select using (sees(author, group_id));
create policy po_insert on posts for insert with check (author = auth.uid() and (group_id is null or in_group(group_id)));
create policy po_delete on posts for delete using (author = auth.uid());
create policy l_read on likes for select using (can_see_post(post_id));
create policy l_insert on likes for insert with check (user_id = auth.uid() and can_see_post(post_id));
create policy l_delete on likes for delete using (user_id = auth.uid());
create policy c_read on comments for select using (can_see_post(post_id) and not blocked_between(auth.uid(), author));
create policy c_insert on comments for insert with check (author = auth.uid() and can_see_post(post_id));
create policy c_delete on comments for delete using (author = auth.uid() or exists(select 1 from posts where id=post_id and posts.author=auth.uid()));
create policy ch_read on challenges for select using (owner = auth.uid() or in_challenge(id));
create policy ch_delete on challenges for delete using (owner = auth.uid());
create policy cm_read on challenge_members for select using (in_challenge(challenge_id));
create policy cm_invite on challenge_members for insert with check (owns_challenge(challenge_id) and is_friend(user_id) and not accepted and score = 0);
create policy cm_update on challenge_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cm_leave on challenge_members for delete using (user_id = auth.uid() or owns_challenge(challenge_id));

-- Permisos mínimos (las estadísticas no se leen directamente de la tabla)
revoke all on exercises, routines, workouts, runs, user_data, profiles, friendships, blocks, groups, group_members, posts, likes, comments, challenges, challenge_members, notifications from anon, authenticated;
grant select, insert, update, delete on exercises, routines, workouts, runs, user_data to authenticated;
grant select (id, username, sports, goal, stats_visibility) on profiles to authenticated;
grant insert, update on profiles to authenticated;
grant select, insert, delete on friendships, blocks, group_members, posts, likes, comments, challenge_members to authenticated;
grant select, delete on groups, challenges to authenticated;
grant update (status) on friendships to authenticated;
grant update (accepted, score) on challenge_members to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
commit;

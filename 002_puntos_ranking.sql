-- MY PERFORMANCE 2.0 · Fase 1: ranking de puntos entre amigos.
-- PARA REVISAR antes de ejecutar: Supabase > SQL Editor > pegar todo > Run.
-- Solo AÑADE una columna y dos funciones. No borra ni modifica datos. Repetirlo no hace daño.
begin;

do $$ begin
  if to_regclass('public.profiles') is null or to_regclass('public.workouts') is null or to_regclass('public.runs') is null then
    raise exception 'Primero hay que ejecutar supabase/schema.sql. No se ha cambiado nada.';
  end if;
end $$;

-- ===== Ranking: cada persona decide si aparece (por defecto, no) =====
alter table profiles add column if not exists ranking boolean not null default false;
grant select (ranking) on profiles to authenticated;

-- Los puntos no se guardan: se calculan a partir de las sesiones, así no pueden duplicarse.
-- REGLA ÚNICA DE PUNTOS, copia exacta de pointsFor() en js/rewards.js:
--  · Gimnasio (sesión sin deporte): 10 por día. 20 más si una sesión del día tiene 3 series o más
--    con done = true y repeticiones >= 1. Una asistencia sin series también es un día de gimnasio.
--  · Cardio (sport = running o cycling) de 1 km o más: 20 por día. Running está en la tabla runs
--    y ciclismo en workouts, que es donde los guarda save_doc.
--  · No cuentan la papelera, las fechas futuras ni otros deportes. "Hoy" es el día de España.
create or replace function points_between(u uuid, d_from date, d_to date)
returns table(points int, gym_days int, workout_days int, activity_days int)
language sql stable security definer set search_path = public set timezone = 'Europe/Madrid' as
$$
  with gym as (
    select w.date,
      bool_or((select count(*)
        from jsonb_array_elements(case when jsonb_typeof(w.data->'exercises') = 'array' then w.data->'exercises' else '[]'::jsonb end) e,
             jsonb_array_elements(case when jsonb_typeof(e->'sets') = 'array' then e->'sets' else '[]'::jsonb end) s
        where s->>'done' = 'true'
          and case when s->>'r' ~ '^[0-9]+(\.[0-9]+)?$' then (s->>'r')::numeric >= 1 else false end) >= 3) as complete
    from workouts w
    where w.user_id = u and w.date between d_from and least(d_to, current_date)
      and coalesce(w.data->>'deleted','') <> 'true' and coalesce(w.data->>'sport','') = ''
    group by w.date
  ), act as (
    select r.date from runs r
      where r.user_id = u and r.data->>'sport' = 'running' and r.km >= 1 and r.date between d_from and least(d_to, current_date) and coalesce(r.data->>'deleted','') <> 'true'
    union
    select w.date from workouts w
      where w.user_id = u and w.data->>'sport' = 'cycling'
        and case when w.data->>'km' ~ '^[0-9]+(\.[0-9]+)?$' then (w.data->>'km')::numeric >= 1 else false end
        and w.date between d_from and least(d_to, current_date) and coalesce(w.data->>'deleted','') <> 'true'
  )
  select (10 * (select count(*) from gym) + 20 * (select count(*) from gym where complete) + 20 * (select count(*) from act))::int,
         (select count(*) from gym)::int, (select count(*) from gym where complete)::int, (select count(*) from act)::int
$$;

-- Yo y mis amigos que han decidido participar, de la semana o el mes en curso. Solo totales, nunca las sesiones.
create or replace function ranking(p_period text)
returns table(id uuid, username text, points int, gym_days int, workout_days int, activity_days int, is_me boolean, visible boolean)
language plpgsql stable security definer set search_path = public set timezone = 'Europe/Madrid' as
$$
declare d date := current_date; d_from date; d_to date;
begin
  if auth.uid() is null then return; end if;
  if p_period = 'month' then d_from := date_trunc('month', d)::date; d_to := (date_trunc('month', d) + interval '1 month - 1 day')::date;
  else d_from := date_trunc('week', d)::date; d_to := d_from + 6; end if;
  return query
    select p.id, p.username, s.points, s.gym_days, s.workout_days, s.activity_days, p.id = auth.uid(), p.ranking
    from profiles p cross join lateral points_between(p.id, d_from, d_to) s
    where p.id = auth.uid() or (p.ranking and is_friend(p.id))
    order by s.points desc, p.username;
end $$;

-- Permisos: nada para visitantes; el cálculo interno no se puede llamar desde fuera.
revoke execute on function points_between(uuid, date, date) from public, anon, authenticated;
revoke execute on function ranking(text) from public, anon;
grant execute on function ranking(text) to authenticated;

commit;

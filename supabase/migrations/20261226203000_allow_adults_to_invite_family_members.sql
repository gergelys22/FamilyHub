begin;

create or replace function public.create_family_invite(
  target_family_id uuid,
  invited_email text,
  intended_role text
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  normalized_email text;
  current_profile_id uuid;
  created_invite_id uuid;
  invite_role public.family_access_role;
begin
  if (select auth.uid()) is null then
    raise exception 'Bejelentkezés szükséges.' using errcode = '42501';
  end if;

  current_profile_id := private.current_profile_id();

  if current_profile_id is null then
    raise exception 'A felhasználóhoz nem tartozik profil.' using errcode = 'P0001';
  end if;

  if not exists (
    select 1
    from public.family_members fm
    where fm.family_id = target_family_id
      and fm.profile_id = current_profile_id
      and fm.access_role in (
        'owner'::public.family_access_role,
        'admin'::public.family_access_role,
        'adult'::public.family_access_role
      )
  ) then
    raise exception 'Nincs jogosultságod tagot meghívni ebbe a családba.'
      using errcode = '42501';
  end if;

  normalized_email := lower(btrim(invited_email));

  if normalized_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Adj meg egy érvényes e-mail-címet.' using errcode = '22023';
  end if;

  if normalized_email = lower(coalesce((select auth.jwt() ->> 'email'), '')) then
    raise exception 'Saját magadat nem hívhatod meg.' using errcode = '22023';
  end if;

  if intended_role not in ('adult', 'dependent', 'viewer') then
    raise exception 'Nem engedélyezett családi szerepkör.' using errcode = '22023';
  end if;

  invite_role := intended_role::public.family_access_role;

  insert into public.family_invites (
    family_id,
    invited_email,
    invited_by_profile_id,
    token_hash,
    intended_role,
    status,
    expires_at
  )
  values (
    target_family_id,
    normalized_email,
    current_profile_id,
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    invite_role,
    'pending'::public.invite_status,
    now() + interval '7 days'
  )
  returning id into created_invite_id;

  return created_invite_id;
exception
  when unique_violation then
    raise exception 'Ehhez az e-mail-címhez már tartozik függő meghívás.'
      using errcode = '23505';
end;
$function$;

drop policy if exists family_invites_insert_admin on public.family_invites;
drop policy if exists family_invites_insert_adult on public.family_invites;
create policy family_invites_insert_adult on public.family_invites
for insert to authenticated
with check (
  invited_by_profile_id = (select private.current_profile_id())
  and intended_role in (
    'adult'::public.family_access_role,
    'dependent'::public.family_access_role,
    'viewer'::public.family_access_role
  )
  and exists (
    select 1
    from public.family_members fm
    where fm.family_id = family_invites.family_id
      and fm.profile_id = (select private.current_profile_id())
      and fm.access_role in (
        'owner'::public.family_access_role,
        'admin'::public.family_access_role,
        'adult'::public.family_access_role
      )
  )
);

commit;

-- ==========================================
-- NATAL DOS DEVESAS
-- Tabelas e funcoes com prefixo natal_ (mesmo projeto Supabase, mas sem nenhuma ligacao com o Chase Tracker
-- e sem Supabase Auth). Tabelas travadas (RLS sem policies): todo acesso passa pelas funcoes.
-- Admin: usuario + senha guardados (hash) em natal_admin. O hash NAO esta neste arquivo:
--   insert into natal_admin (usuario, senha_hash) values ('admin', crypt('<senha>', gen_salt('bf', 10)));
-- Participante: link /a/<nome>-<3 digitos> + senha propria.
-- ==========================================

-- limpa a primeira versao (amigo_*), que ainda estava vazia
drop table if exists public.amigo_sessoes, public.amigo_desejos, public.amigo_participantes, public.amigo_eventos cascade;
do $$ declare r regprocedure; begin
  for r in select p.oid::regprocedure from pg_proc p where p.proname like 'amigo\_%' and p.pronamespace = 'public'::regnamespace loop
    execute 'drop function ' || r;
  end loop;
end $$;

create table public.natal_admin (
  usuario text primary key,
  senha_hash text not null,
  tentativas int not null default 0,
  bloqueado_ate timestamptz
);
create table public.natal_admin_sessoes (
  token_hash text primary key,
  expira_em timestamptz not null
);
create table public.natal_eventos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 80),
  descricao text check (char_length(descricao) <= 500),
  sorteado_em timestamptz,
  criado_em timestamptz not null default now()
);
create table public.natal_participantes (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.natal_eventos(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 60),
  slug text not null unique,
  senha_hash text,
  tentativas int not null default 0,
  bloqueado_ate timestamptz,
  tirou_id uuid references public.natal_participantes(id) on delete set null,
  criado_em timestamptz not null default now()
);
create unique index natal_participantes_nome_uq on public.natal_participantes (evento_id, lower(nome));
create table public.natal_desejos (
  id uuid primary key default gen_random_uuid(),
  participante_id uuid not null references public.natal_participantes(id) on delete cascade,
  titulo text not null check (char_length(titulo) between 1 and 120),
  link text check (link is null or (char_length(link) <= 500 and link ~* '^https?://')),
  observacao text check (char_length(observacao) <= 300),
  criado_em timestamptz not null default now()
);
create index on public.natal_desejos (participante_id);
create table public.natal_sessoes (
  token_hash text primary key,
  participante_id uuid not null references public.natal_participantes(id) on delete cascade,
  expira_em timestamptz not null
);

alter table public.natal_admin enable row level security;
alter table public.natal_admin_sessoes enable row level security;
alter table public.natal_eventos enable row level security;
alter table public.natal_participantes enable row level security;
alter table public.natal_desejos enable row level security;
alter table public.natal_sessoes enable row level security;
revoke all on public.natal_admin, public.natal_admin_sessoes, public.natal_eventos, public.natal_participantes,
  public.natal_desejos, public.natal_sessoes from anon, authenticated;

-- ---------- helpers internos ----------

create function public.natal_token() returns text language sql as
$$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;

create function public.natal_slug(p_nome text) returns text
language plpgsql set search_path = public, pg_temp as $$
declare base text; s text; i int := 0;
begin
  base := lower(translate(btrim(p_nome), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'));
  base := trim(both '-' from regexp_replace(base, '[^a-z0-9]+', '-', 'g'));
  base := left(coalesce(nullif(base, ''), 'convidado'), 30);
  loop
    s := base || '-' || (100 + floor(random() * 900))::int;
    exit when not exists (select 1 from natal_participantes where slug = s);
    i := i + 1;
    if i > 200 then raise exception 'sem_slug'; end if;
  end loop;
  return s;
end $$;

create function public.natal_nova_sessao(p_participante uuid) returns text
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare t text := natal_token();
begin
  delete from natal_sessoes where expira_em < now();
  insert into natal_sessoes (token_hash, participante_id, expira_em)
  values (encode(digest(t, 'sha256'), 'hex'), p_participante, now() + interval '60 days');
  return t;
end $$;

create function public.natal_quem(p_sessao text) returns uuid
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare pid uuid;
begin
  select participante_id into pid from natal_sessoes
   where token_hash = encode(digest(coalesce(p_sessao, ''), 'sha256'), 'hex') and expira_em > now();
  if pid is null then raise exception 'sessao_invalida'; end if;
  return pid;
end $$;

create function public.natal_admin_ok(p_sessao text) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  if not exists (select 1 from natal_admin_sessoes
                  where token_hash = encode(digest(coalesce(p_sessao, ''), 'sha256'), 'hex') and expira_em > now()) then
    raise exception 'sessao_invalida';
  end if;
end $$;

-- ---------- admin ----------

create function public.natal_admin_entrar(p_usuario text, p_senha text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare a natal_admin%rowtype; t text;
begin
  select * into a from natal_admin where usuario = lower(btrim(coalesce(p_usuario, ''))) for update;
  if a.usuario is null then
    perform crypt(coalesce(p_senha, ''), gen_salt('bf', 10));  -- mesmo custo, nao revela se o usuario existe
    return jsonb_build_object('ok', false, 'erro', 'credenciais');
  end if;
  if a.bloqueado_ate is not null and a.bloqueado_ate > now() then
    return jsonb_build_object('ok', false, 'erro', 'bloqueado');
  end if;
  if crypt(coalesce(p_senha, ''), a.senha_hash) = a.senha_hash then
    update natal_admin set tentativas = 0, bloqueado_ate = null where usuario = a.usuario;
    delete from natal_admin_sessoes where expira_em < now();
    t := natal_token();
    insert into natal_admin_sessoes (token_hash, expira_em)
    values (encode(digest(t, 'sha256'), 'hex'), now() + interval '30 days');
    return jsonb_build_object('ok', true, 'sessao', t);
  end if;
  if a.tentativas + 1 >= 5 then
    update natal_admin set tentativas = 0, bloqueado_ate = now() + interval '15 minutes' where usuario = a.usuario;
    return jsonb_build_object('ok', false, 'erro', 'bloqueado');
  end if;
  update natal_admin set tentativas = tentativas + 1 where usuario = a.usuario;
  return jsonb_build_object('ok', false, 'erro', 'credenciais');
end $$;

create function public.natal_admin_sair(p_sessao text) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  delete from natal_admin_sessoes where token_hash = encode(digest(coalesce(p_sessao, ''), 'sha256'), 'hex');
end $$;

create function public.natal_admin_listar(p_sessao text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform natal_admin_ok(p_sessao);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'nome', e.nome, 'sorteado_em', e.sorteado_em,
      'total', (select count(*) from natal_participantes p where p.evento_id = e.id),
      'com_senha', (select count(*) from natal_participantes p where p.evento_id = e.id and p.senha_hash is not null)
    ) order by e.criado_em desc) from natal_eventos e), '[]'::jsonb);
end $$;

create function public.natal_admin_criar_evento(p_sessao text, p_nome text, p_descricao text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare novo uuid;
begin
  perform natal_admin_ok(p_sessao);
  insert into natal_eventos (nome, descricao) values (btrim(p_nome), nullif(btrim(coalesce(p_descricao, '')), ''))
  returning id into novo;
  return novo;
end $$;

create function public.natal_admin_evento(p_sessao text, p_evento uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  perform natal_admin_ok(p_sessao);
  select jsonb_build_object(
    'id', e.id, 'nome', e.nome, 'descricao', e.descricao, 'sorteado_em', e.sorteado_em,
    'participantes', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'nome', p.nome, 'slug', p.slug, 'tem_senha', p.senha_hash is not null)
                       order by lower(p.nome))
      from natal_participantes p where p.evento_id = e.id), '[]'::jsonb))
    into r from natal_eventos e where e.id = p_evento;
  if r is null then raise exception 'evento_nao_encontrado'; end if;
  return r;
end $$;

create function public.natal_admin_excluir_evento(p_sessao text, p_evento uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform natal_admin_ok(p_sessao);
  delete from natal_eventos where id = p_evento;
end $$;

create function public.natal_admin_adicionar(p_sessao text, p_evento uuid, p_nomes text[]) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int := 0; x text;
begin
  perform natal_admin_ok(p_sessao);
  if not exists (select 1 from natal_eventos where id = p_evento) then raise exception 'evento_nao_encontrado'; end if;
  if exists (select 1 from natal_eventos where id = p_evento and sorteado_em is not null) then
    raise exception 'sorteio_ja_feito';
  end if;
  foreach x in array p_nomes loop
    x := left(btrim(x), 60);
    continue when x = '';
    continue when exists (select 1 from natal_participantes where evento_id = p_evento and lower(nome) = lower(x));
    insert into natal_participantes (evento_id, nome, slug) values (p_evento, x, natal_slug(x));
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.natal_admin_remover(p_sessao text, p_participante uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare ev uuid;
begin
  perform natal_admin_ok(p_sessao);
  select evento_id into ev from natal_participantes where id = p_participante;
  if ev is null then raise exception 'participante_nao_encontrado'; end if;
  if exists (select 1 from natal_eventos where id = ev and sorteado_em is not null) then
    raise exception 'sorteio_ja_feito';
  end if;
  delete from natal_participantes where id = p_participante;
end $$;

create function public.natal_admin_resetar_senha(p_sessao text, p_participante uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform natal_admin_ok(p_sessao);
  update natal_participantes set senha_hash = null, tentativas = 0, bloqueado_ate = null where id = p_participante;
  delete from natal_sessoes where participante_id = p_participante;
end $$;

-- sorteio em um unico ciclo embaralhado: ninguem tira a si mesmo
create function public.natal_admin_sortear(p_sessao text, p_evento uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform natal_admin_ok(p_sessao);
  perform 1 from natal_eventos where id = p_evento for update;
  if not found then raise exception 'evento_nao_encontrado'; end if;
  if exists (select 1 from natal_eventos where id = p_evento and sorteado_em is not null) then
    raise exception 'sorteio_ja_feito';
  end if;
  if (select count(*) from natal_participantes where evento_id = p_evento) < 3 then
    raise exception 'minimo_3_participantes';
  end if;
  with emb as (
    select id, row_number() over (order by random()) rn, count(*) over () n
    from natal_participantes where evento_id = p_evento),
  par as (select a.id, b.id as prox from emb a join emb b on b.rn = (a.rn % a.n) + 1)
  update natal_participantes p set tirou_id = par.prox from par where p.id = par.id;
  update natal_eventos set sorteado_em = now() where id = p_evento;
end $$;

create function public.natal_admin_desfazer_sorteio(p_sessao text, p_evento uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform natal_admin_ok(p_sessao);
  update natal_participantes set tirou_id = null where evento_id = p_evento;
  update natal_eventos set sorteado_em = null where id = p_evento;
end $$;

-- ---------- participante ----------

create function public.natal_info(p_slug text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  select jsonb_build_object('nome', p.nome, 'evento', e.nome, 'tem_senha', p.senha_hash is not null)
    into r from natal_participantes p join natal_eventos e on e.id = p.evento_id where p.slug = lower(coalesce(p_slug, ''));
  if r is null then raise exception 'link_invalido'; end if;
  return r;
end $$;

create function public.natal_registrar(p_slug text, p_senha text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare pid uuid; hash text;
begin
  if char_length(coalesce(p_senha, '')) < 4 or char_length(p_senha) > 72 then
    return jsonb_build_object('ok', false, 'erro', 'senha_curta');
  end if;
  select id, senha_hash into pid, hash from natal_participantes where slug = lower(coalesce(p_slug, '')) for update;
  if pid is null then raise exception 'link_invalido'; end if;
  if hash is not null then return jsonb_build_object('ok', false, 'erro', 'ja_cadastrada'); end if;
  update natal_participantes set senha_hash = crypt(p_senha, gen_salt('bf', 8)), tentativas = 0 where id = pid;
  return jsonb_build_object('ok', true, 'sessao', natal_nova_sessao(pid));
end $$;

-- erros voltam como retorno (nao excecao) para o contador de tentativas ser gravado
create function public.natal_entrar(p_slug text, p_senha text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare p natal_participantes%rowtype;
begin
  select * into p from natal_participantes where slug = lower(coalesce(p_slug, '')) for update;
  if p.id is null then raise exception 'link_invalido'; end if;
  if p.senha_hash is null then return jsonb_build_object('ok', false, 'erro', 'sem_senha'); end if;
  if p.bloqueado_ate is not null and p.bloqueado_ate > now() then
    return jsonb_build_object('ok', false, 'erro', 'bloqueado');
  end if;
  if crypt(coalesce(p_senha, ''), p.senha_hash) = p.senha_hash then
    update natal_participantes set tentativas = 0, bloqueado_ate = null where id = p.id;
    return jsonb_build_object('ok', true, 'sessao', natal_nova_sessao(p.id));
  end if;
  if p.tentativas + 1 >= 5 then
    update natal_participantes set tentativas = 0, bloqueado_ate = now() + interval '15 minutes' where id = p.id;
    return jsonb_build_object('ok', false, 'erro', 'bloqueado');
  end if;
  update natal_participantes set tentativas = tentativas + 1 where id = p.id;
  return jsonb_build_object('ok', false, 'erro', 'senha_incorreta', 'restantes', 4 - p.tentativas);
end $$;

create function public.natal_sair(p_sessao text) returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
begin
  delete from natal_sessoes where token_hash = encode(digest(coalesce(p_sessao, ''), 'sha256'), 'hex');
end $$;

create function public.natal_eu(p_sessao text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid uuid; p natal_participantes%rowtype; e natal_eventos%rowtype; tirou jsonb := null;
begin
  pid := natal_quem(p_sessao);
  select * into p from natal_participantes where id = pid;
  select * into e from natal_eventos where id = p.evento_id;
  if p.tirou_id is not null then
    select jsonb_build_object('nome', t.nome, 'desejos', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'titulo', d.titulo, 'link', d.link, 'observacao', d.observacao)
                       order by d.criado_em) from natal_desejos d where d.participante_id = t.id), '[]'::jsonb))
      into tirou from natal_participantes t where t.id = p.tirou_id;
  end if;
  return jsonb_build_object(
    'nome', p.nome, 'evento', e.nome, 'descricao', e.descricao, 'sorteado', e.sorteado_em is not null,
    'tirou', tirou,
    'desejos', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'titulo', d.titulo, 'link', d.link, 'observacao', d.observacao)
                       order by d.criado_em) from natal_desejos d where d.participante_id = pid), '[]'::jsonb));
end $$;

create function public.natal_desejo_salvar(p_sessao text, p_id uuid, p_titulo text, p_link text, p_obs text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid uuid := natal_quem(p_sessao);
begin
  if p_id is null then
    if (select count(*) from natal_desejos where participante_id = pid) >= 30 then raise exception 'limite_desejos'; end if;
    insert into natal_desejos (participante_id, titulo, link, observacao)
    values (pid, btrim(p_titulo), nullif(btrim(coalesce(p_link, '')), ''), nullif(btrim(coalesce(p_obs, '')), ''));
  else
    update natal_desejos set titulo = btrim(p_titulo), link = nullif(btrim(coalesce(p_link, '')), ''),
           observacao = nullif(btrim(coalesce(p_obs, '')), '')
     where id = p_id and participante_id = pid;
  end if;
end $$;

create function public.natal_desejo_excluir(p_sessao text, p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid uuid := natal_quem(p_sessao);
begin
  delete from natal_desejos where id = p_id and participante_id = pid;
end $$;

-- ---------- permissoes ----------
-- so mexe em funcoes natal_*; as funcoes do resto do projeto nao sao tocadas.
-- Fecha todas e abre so as que o navegador chama (admin_* validam a sessao de admin dentro da funcao).
do $$ declare r regprocedure; begin
  for r in select p.oid::regprocedure from pg_proc p where p.proname like 'natal\_%' and p.pronamespace = 'public'::regnamespace loop
    execute 'revoke execute on function ' || r || ' from public, anon, authenticated';
  end loop;
  for r in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and (p.proname like 'natal\_admin\_%' and p.proname <> 'natal_admin_ok'
                  or p.proname in ('natal_info','natal_registrar','natal_entrar','natal_sair','natal_eu','natal_desejo_salvar','natal_desejo_excluir')) loop
    execute 'grant execute on function ' || r || ' to anon, authenticated';
  end loop;
end $$;

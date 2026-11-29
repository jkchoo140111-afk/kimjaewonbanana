-- Supabase SQL Editor에서 전체 실행하세요.
create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  nick text not null,
  nick_key text not null unique,
  password_hash text not null,
  best integer not null default 0 check (best >= 0),
  ch text not null default '',
  cb integer not null default 0,
  st integer not null default 0,
  sec integer not null default 0,
  by_char jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists players_best_rank_idx
  on public.players (best desc, updated_at asc);

-- 서비스 역할 키는 서버 환경변수에만 저장합니다. 브라우저에 절대 넣지 마세요.
alter table public.players enable row level security;
-- 브라우저 직접 접근 정책은 만들지 않습니다. 서버가 service role로 접근합니다.

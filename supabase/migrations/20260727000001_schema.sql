-- Étape 0 — Schéma de base (chiche-plan.md §6)
--
-- owner_id n'est jamais nul : signInAnonymously() crée une vraie ligne dans
-- auth.users, et la conversion en compte réel conserve le même UUID.
-- owner_token existe en plus pour franchir la frontière de stockage
-- Safari <-> PWA installée sur iOS.

-- Un chiche
create table challenges (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  owner_token text not null,                      -- récupération hors session
  slug        text not null unique,
  type        text not null check (type in ('group', 'one_to_one')),
  title       text not null,
  config      jsonb not null default '{}',        -- options, créneaux, emoji
  status      text not null default 'open' check (status in ('open', 'closed')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz
);

create index on challenges (owner_id, created_at desc);

-- Une réponse (anonyme par construction)
create table responses (
  id           uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references challenges(id) on delete cascade,
  display_name text not null,                     -- prénom saisi, obligatoire
  answer       text not null,
  created_at   timestamptz not null default now()
);

create index on responses (challenge_id, created_at);

-- Abonnements push (utilisés à l'étape 4, la table existe dès maintenant)
create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

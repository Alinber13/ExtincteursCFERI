# Portail CFERI Extincteurs

Application web React (Vite) connectée à Supabase pour digitaliser la gestion des extincteurs, interventions et stocks du CFERI.

## Fonctionnalités clés
- Authentification Supabase (email + mot de passe) et gestion des rôles `admin` / `user` via la table `profiles`.
- Tableau de bord synthétique (extincteurs totaux, à recharger, hors service, stock disponible).
- Module Extincteurs : filtre multi-critères, tri, pagination, création / modification rapide.
- Module Interventions : journal chronologique, filtrage par type ou extincteur, saisie guidée.
- Module Stock : suivi des références, alertes seuil, enregistrement d’entrées et sorties, création de nouvelles références.
- Module Utilisateurs (admin) : consultation, changement de rôle, suppression du profil.
- Interface responsive (desktop/tablette/mobile), messages d’erreur et de succès localisés en français.

## Prérequis
- Node.js 18+
- Un projet Supabase configuré avec : Auth activée, base PostgreSQL accessible, RLS (Row Level Security) activée.

## Installation & démarrage
```bash
npm install
cp .env.example .env.local # créer le fichier d’environnement (à compléter)
npm run dev
```

Variables attendues dans `.env.local` :
```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

## Schéma Supabase recommandé
Activez RLS sur toutes les tables applicatives et créez un helper de rôle :
```sql
create function auth_role() returns text as $$
  select role from public.profiles where id = auth.uid();
$$ language sql stable;
```

### Table `profiles`
```sql
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique,
  role text check (role in ('admin', 'user')) default 'user',
  full_name text,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

create policy "Admins see every profile"
  on public.profiles for select
  using (auth_role() = 'admin');
```

### Table `extincteurs`
```sql
create table if not exists public.extincteurs (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  type text not null,
  capacite numeric,
  localisation text not null,
  statut text not null check (statut in ('operationnel','a_recharger','hors_service')) default 'operationnel',
  date_prochain_controle date,
  commentaires text,
  derniere_intervention timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.extincteurs enable row level security;

create policy "Users read extincteurs"
  on public.extincteurs for select
  using (auth_role() in ('user','admin'));

create policy "Admins manage extincteurs"
  on public.extincteurs for all
  using (auth_role() = 'admin')
  with check (auth_role() = 'admin');
```

### Table `interventions`
```sql
create table if not exists public.interventions (
  id uuid primary key default gen_random_uuid(),
  extincteur_id uuid not null references public.extincteurs(id) on delete cascade,
  date_intervention date not null,
  type_operation text not null check (type_operation in ('controle','recharge','remplacement','mise_au_rebut')),
  technicien text,
  observations text,
  created_at timestamptz default now()
);

alter table public.interventions enable row level security;

create policy "Users read interventions"
  on public.interventions for select
  using (auth_role() in ('user','admin'));

create policy "Admins manage interventions"
  on public.interventions for all
  using (auth_role() = 'admin')
  with check (auth_role() = 'admin');
```

### Table `stocks` & `stock_mouvements`
```sql
create table if not exists public.stocks (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  volume numeric,
  quantite integer default 0,
  stock_min integer default 0,
  updated_at timestamptz default now()
);

create table if not exists public.stock_mouvements (
  id uuid primary key default gen_random_uuid(),
  stock_id uuid not null references public.stocks(id) on delete cascade,
  mouvement_type text not null check (mouvement_type in ('entree','sortie')),
  quantite integer not null check (quantite > 0),
  commentaire text,
  created_at timestamptz default now()
);

alter table public.stocks enable row level security;
alter table public.stock_mouvements enable row level security;

create policy "Users read stocks" on public.stocks for select using (auth_role() in ('user','admin'));
create policy "Users read stock mouvements" on public.stock_mouvements for select using (auth_role() in ('user','admin'));
create policy "Admins manage stocks" on public.stocks for all using (auth_role() = 'admin') with check (auth_role() = 'admin');
create policy "Admins manage mouvements" on public.stock_mouvements for all using (auth_role() = 'admin') with check (auth_role() = 'admin');
```

### Suppression d’un utilisateur
Pour supprimer complètement un utilisateur (profil + compte Auth), créez une fonction sécurisée côté Supabase (Edge Function ou RPC utilisant la clé de service) et appelez-la depuis l’interface admin lors du clic sur « Supprimer ».

## Tests & vérifications
- `npm run build` : vérifie la compilation.
- Tester les parcours principaux : inscription, connexion, création d’un extincteur, ajout d’intervention, mouvement de stock.
- Vérifier les accès avec un compte `user` (lecture seule) vs `admin` (création / édition).

## Evolutions possibles
1. Notifications email/push (Webhook Supabase + Expo ou OneSignal).
2. Génération / lecture de QR codes pour identifier rapidement un extincteur.
3. Gestion multi-sites (table `sites` + affectation dans `extincteurs`).
4. Suivi des coûts, facturation et export comptable (tables `factures`, `prestations`).

-- Yu Ngopi: tabel transaksi untuk sync write-behind dari tablet/web.
-- Jalankan sekali di Supabase Dashboard -> SQL Editor (atau `supabase db push`).

create table if not exists public.transactions (
  -- UUID dibuat di perangkat, jadi pengiriman ulang tidak membuat data ganda.
  id          uuid primary key,
  device_id   text        not null check (char_length(device_id) between 1 and 64),
  -- Jam perangkat (bisa meleset); received_at = jam server, tidak bisa dipalsukan.
  created_at  timestamptz not null,
  received_at timestamptz not null default now(),
  preset      text        not null check (char_length(preset) between 1 and 60),
  levels      jsonb       not null check (jsonb_typeof(levels) = 'object'),
  items       jsonb       not null check (jsonb_typeof(items) = 'array'),
  total       integer     not null check (total >= 0)
);

create index if not exists transactions_created_at_idx
  on public.transactions (created_at desc);
create index if not exists transactions_device_idx
  on public.transactions (device_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Validasi di server: klien tidak dipercaya. Harga dihitung ulang dari ml bahan.
-- HARUS disamakan dengan aturan di app (src/data/menu.js & src/utils/coffee.js):
--   base Rp 4.000 (air) + espresso Rp 2.000/10ml + susu Rp 500/10ml + gula Rp 100/ml
--   batas bar: espresso 100 (step 10), susu 200 (step 20), gula 40 (step 4), air 200 (step 20)
--   total semua bahan <= 200 ml
-- Kalau tarif/menu di app diubah, ubah fungsi ini juga (transaksi lama tidak terpengaruh).
-- ---------------------------------------------------------------------------
create or replace function public.validate_transaction()
returns trigger
language plpgsql
as $$
declare
  e int; s int; g int; a int;
  expected int;
begin
  begin
    e := (new.levels->>'espresso')::int;
    s := (new.levels->>'susu')::int;
    g := (new.levels->>'gula')::int;
    a := (new.levels->>'air')::int;
  exception when others then
    raise exception 'levels tidak valid (harus integer: espresso, susu, gula, air)'
      using errcode = '23514';
  end;

  if e is null or s is null or g is null or a is null then
    raise exception 'levels harus berisi espresso, susu, gula, air' using errcode = '23514';
  end if;
  if e < 0 or e > 100 or e % 10 <> 0 then
    raise exception 'espresso di luar batas/langkah' using errcode = '23514';
  end if;
  if s < 0 or s > 200 or s % 20 <> 0 then
    raise exception 'susu di luar batas/langkah' using errcode = '23514';
  end if;
  if g < 0 or g > 40 or g % 4 <> 0 then
    raise exception 'gula di luar batas/langkah' using errcode = '23514';
  end if;
  if a < 0 or a > 200 or a % 20 <> 0 then
    raise exception 'air di luar batas/langkah' using errcode = '23514';
  end if;
  if e + s + g + a > 200 then
    raise exception 'total melebihi 200 ml' using errcode = '23514';
  end if;

  expected := 4000 + (e / 10) * 2000 + (s / 10) * 500 + g * 100;
  if new.total <> expected then
    raise exception 'total % tidak sesuai hitungan server %', new.total, expected
      using errcode = '23514';
  end if;

  new.received_at := now(); -- selalu jam server
  return new;
end;
$$;

drop trigger if exists transactions_validate on public.transactions;
create trigger transactions_validate
  before insert on public.transactions
  for each row execute function public.validate_transaction();

-- ---------------------------------------------------------------------------
-- Keamanan: key `anon` ada di dalam app/APK (publik by design), jadi perangkat
-- hanya boleh MENAMBAH baris. Tidak ada SELECT/UPDATE/DELETE dari app.
-- Laporan dibaca lewat Dashboard atau service_role (jangan taruh di app).
-- ---------------------------------------------------------------------------
alter table public.transactions enable row level security;

revoke all on public.transactions from anon, authenticated;
grant insert on public.transactions to anon, authenticated;

drop policy if exists "perangkat boleh menambah transaksi" on public.transactions;
create policy "perangkat boleh menambah transaksi"
  on public.transactions
  for insert
  to anon, authenticated
  with check (true);

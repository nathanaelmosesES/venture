-- Yu Ngopi: biaya dasar Rp 4.000 dikembalikan (2026-11-21). Jalankan di Supabase
-- SQL Editor SETELAH 20261121000000_update_pricing.sql.
--
--   total = 4000 + air*10 + (espresso/10)*2000 + susu*60 + gula*100
-- Biaya dasar SELALU dikenakan, jadi pesanan kosong pun bernilai 4000.
-- Batas bahan tidak berubah: espresso 100 (step 10), susu 200 (step 20),
-- gula 40 (step 4), air 200 (step 20), total semua bahan <= 200 ml.
--
-- HARUS disamakan dengan src/utils/coffee.js (web) dan mobile/src/utils/coffee.js.
-- Transaksi yang SUDAH tersimpan di tabel tidak diubah. Transaksi yang masih antre
-- di perangkat dengan tarif lama (tanpa biaya dasar) akan ditolak server ('rejected').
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

  expected := 4000 + a * 10 + (e / 10) * 2000 + s * 60 + g * 100;
  if new.total <> expected then
    raise exception 'total % tidak sesuai hitungan server %', new.total, expected
      using errcode = '23514';
  end if;

  new.received_at := now(); -- selalu jam server
  return new;
end;
$$;

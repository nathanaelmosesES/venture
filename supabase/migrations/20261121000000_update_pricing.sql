-- Yu Ngopi: tarif baru (2026-11-21). Jalankan di Supabase SQL Editor SETELAH
-- migrasi 20261120000000_transactions.sql.
--
-- Perubahan: biaya dasar Rp 4.000 DIHAPUS; air Rp 10/ml; susu Rp 60/ml.
--   total = air*10 + (espresso/10)*2000 + susu*60 + gula*100
-- Batas bahan tidak berubah: espresso 100 (step 10), susu 200 (step 20),
-- gula 40 (step 4), air 200 (step 20), total semua bahan <= 200 ml.
--
-- HARUS disamakan dengan src/utils/coffee.js (web) dan mobile/src/utils/coffee.js.
-- Transaksi yang SUDAH tersimpan di tabel tidak diubah (harga lama tetap utuh).
-- Catatan: transaksi lama yang masih antre di perangkat (dibuat dengan tarif lama)
-- akan ditolak server dengan status 'rejected'.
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

  expected := a * 10 + (e / 10) * 2000 + s * 60 + g * 100;
  if new.total <> expected then
    raise exception 'total % tidak sesuai hitungan server %', new.total, expected
      using errcode = '23514';
  end if;

  new.received_at := now(); -- selalu jam server
  return new;
end;
$$;

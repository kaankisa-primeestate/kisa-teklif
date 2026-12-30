import { Pool } from "pg";

const adres = () => process.env.DATABASE_URL || process.env.POSTGRES_URL;
export const veritabaniVar = () => !!adres();

let havuz: Pool | undefined;
let hazir: Promise<unknown> | undefined;

export async function sorgu<T extends object>(metin: string, d: unknown[] = []): Promise<T[]> {
  havuz ??= new Pool({ connectionString: adres(), max: 3, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 10_000 });
  // Tablo ilk kullanımda kurulur; kullanıcının elle bir şey çalıştırması gerekmez
  hazir ??= havuz
    .query("create table if not exists kisa_kayit (tur text not null, id text not null, veri jsonb not null, surum integer not null default 1, guncel timestamptz not null default now(), primary key (tur, id))")
    .catch((e) => {
      hazir = undefined;
      throw e;
    });
  await hazir;
  return (await havuz.query(metin, d)).rows as T[];
}

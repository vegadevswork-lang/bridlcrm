/**
 * Seeds the 4 real Bridl360 website projects and removes old mock projects.
 * Safe to run repeatedly.
 */
import { loadEnv } from '../src/config/env.js';
import { createDb } from '../src/db/db.js';
import { migrate } from '../src/db/migrate.js';
import type { PropertyType } from '../src/db/schema.js';

const env = loadEnv();
await migrate(env.DATABASE_URL, () => undefined);
const db = createDb(env.DATABASE_URL, 2);

const LEGACY_CODES = [
  'VERANDA-KOKAPET',
  'CREST-GACHIBOWLI',
  'CANOPY-KONDAPUR',
  'AURELIA-TELLAPUR',
  'TERRACES-JUBILEE-HILLS',
  'HORIZON-FINANCIAL-DISTRICT',
  'SOVEREIGN-BANJARA-VILLAS',
  'ATRIUM-MADHAPUR',
  'PAVILION-NARSINGI',
  'NEXUS-GACHIBOWLI-COMM',
];

const properties: {
  code: string;
  title: string;
  location: string;
  type: PropertyType;
  bhk: string | null;
  price: number;
  status: 'available' | 'upcoming' | 'sold_out';
}[] = [
  {
    code: 'BRIGADE-BARCELONA',
    title: 'Brigade Barcelona',
    location: 'Kokapet',
    type: 'apartment',
    bhk: '3 & 4 BHK',
    price: 0,
    status: 'available',
  },
  {
    code: 'PRESTIGE-GOLDEN-GROVE',
    title: 'Prestige Golden Grove',
    location: 'Tellapur',
    type: 'apartment',
    bhk: '2, 3 & 4 BHK',
    price: 0,
    status: 'available',
  },
  {
    code: 'GODREJ-EPOQUE-NEOPOLIS',
    title: 'Godrej Epoque, Neopolis',
    location: 'Kokapet',
    type: 'apartment',
    bhk: '3 & 4 BHK',
    price: 0,
    status: 'available',
  },
  {
    code: 'SILPAS-RV-VIBHUMAN',
    title: "Silpa's RV Vibhuman",
    location: 'Kondapur',
    type: 'apartment',
    bhk: '2 & 3 BHK',
    price: 0,
    status: 'available',
  },
];

await db.deleteFrom('properties').where('code', 'in', LEGACY_CODES).execute();

await db
  .insertInto('properties')
  .values(properties)
  .onConflict((oc) =>
    oc.column('code').doUpdateSet((eb) => ({
      title: eb.ref('excluded.title'),
      location: eb.ref('excluded.location'),
      type: eb.ref('excluded.type'),
      bhk: eb.ref('excluded.bhk'),
      price: eb.ref('excluded.price'),
      status: eb.ref('excluded.status'),
      updated_at: new Date(),
    })),
  )
  .execute();

console.log(`Seeded properties: ${properties.map((p) => p.code).join(', ')}`);
await db.destroy();

import bcrypt from 'bcryptjs';
import { exec, one, pool } from '../db';

/** Demo data. Demo passwords below are for LOCAL DEVELOPMENT ONLY. */
const DEMO = { admin: 'Admin@12345', seller: 'Seller@12345', customer: 'Customer@12345' };

type P = [string, string, number, string?, string?];   // bn, en, price, origin, type
const fishRiver: P[] = [['রুই', 'Rohu', 480, 'ময়মনসিংহ'], ['কাতলা', 'Catla', 520, 'ময়মনসিংহ'], ['মৃগেল', 'Mrigal', 420, 'যশোর'], ['বোয়াল', 'Boal', 950, 'পদ্মা'], ['আইড়', 'Aair', 1250, 'মেঘনা'],
  ['চিতল', 'Chital', 1100, 'পদ্মা'], ['পাবদা', 'Pabda', 780, 'যশোর'], ['টেংরা', 'Tengra', 880, 'মেঘনা'], ['শিং', 'Shing', 820, 'যশোর'], ['মাগুর', 'Magur', 760, 'যশোর'], ['কৈ', 'Koi', 520, 'বগুড়া'],
  ['শোল', 'Shol', 880, 'হাওর'], ['গজার', 'Gajar', 760, 'হাওর'], ['পাঙ্গাস', 'Pangas', 320, 'ময়মনসিংহ'], ['বাটা', 'Bata', 640, 'পদ্মা'], ['সরপুঁটি', 'Sarputi', 540, 'যমুনা']];
const fishSea: P[] = [['রূপচাঁদা', 'Pomfret', 1450, 'বঙ্গোপসাগর'], ['কোরাল', 'Coral / Barramundi', 980, 'কক্সবাজার'], ['লইট্টা', 'Bombay duck', 420, 'কক্সবাজার'], ['টুনা', 'Tuna', 780, 'বঙ্গোপসাগর'],
  ['সুরমা', 'Kingfish / Seer', 1150, 'কক্সবাজার'], ['সামুদ্রিক পোয়া', 'Sea Poa', 520, 'পটুয়াখালী'], ['ভেটকি', 'Bhetki', 780, 'খুলনা'], ['সামুদ্রিক চিংড়ি', 'Sea prawn', 1250, 'কক্সবাজার'],
  ['কাঁকড়া', 'Crab', 1100, 'সুন্দরবন'], ['লবস্টার', 'Lobster', 3200, 'সেন্ট মার্টিন'], ['স্কুইড', 'Squid', 850, 'কক্সবাজার']];
const fishFarm: P[] = [['তেলাপিয়া', 'Tilapia', 260, 'ময়মনসিংহ', 'চাষের'], ['সিলভার কার্প', 'Silver carp', 240, 'ময়মনসিংহ', 'চাষের'], ['গ্রাস কার্প', 'Grass carp', 330, 'যশোর', 'চাষের'], ['বিগহেড কার্প', 'Bighead carp', 300, 'ময়মনসিংহ', 'চাষের'],
  ['চাষের কই', 'Farmed Koi', 420, 'বগুড়া', 'চাষের'], ['চাষের শিং', 'Farmed Shing', 620, 'যশোর', 'চাষের'], ['চাষের মাগুর', 'Farmed Magur', 540, 'যশোর', 'চাষের']];
const shrimp: P[] = [['বাগদা চিংড়ি', 'Bagda shrimp', 1350, 'খুলনা'], ['গলদা চিংড়ি', 'Golda prawn', 1650, 'বাগেরহাট'], ['দেশি চিংড়ি', 'Deshi shrimp', 980, 'সাতক্ষীরা']];
const chicken: P[] = [['দেশি মুরগি', 'Deshi chicken', 720, 'গ্রামীণ খামার', 'দেশি'], ['সোনালি মুরগি', 'Sonali chicken', 380, 'গাজীপুর', 'ক্রস ব্রিড'], ['ব্রয়লার মুরগি', 'Broiler chicken', 240, 'সাভার', 'ব্রয়লার'],
  ['কক মুরগি', 'Cock chicken', 340, 'গাজীপুর', 'কক'], ['লেয়ার মুরগি', 'Layer chicken', 300, 'ময়মনসিংহ', 'লেয়ার'], ['পাকিস্তানি মুরগি', 'Pakistani chicken', 360, 'গাজীপুর', 'কক'], ['কালো মুরগি', 'Black chicken', 880, 'গ্রামীণ খামার', 'দেশি']];
const duck: P[] = [['দেশি হাঁস', 'Deshi duck', 780, 'কিশোরগঞ্জ', 'দেশি'], ['চাইনিজ হাঁস', 'Chinese duck', 640, 'সাভার', 'বিদেশি ব্রিড'], ['খাকি ক্যাম্পবেল', 'Khaki Campbell', 580, 'ময়মনসিংহ', 'বিদেশি ব্রিড'],
  ['ইন্ডিয়ান রানার', 'Indian Runner', 560, 'কিশোরগঞ্জ', 'বিদেশি ব্রিড'], ['পেকিন হাঁস', 'Pekin duck', 690, 'সাভার', 'বিদেশি ব্রিড'], ['মাসকোভি হাঁস', 'Muscovy duck', 820, 'গাজীপুর', 'বিদেশি ব্রিড']];

(async () => {
  if (await one('SELECT 1 FROM categories LIMIT 1')) { console.log('Database already seeded — skipping (drop the database to reseed).'); return pool.end(); }
  const user = async (role: string, name: string, email: string, phone: string, pw: string) =>
    (await exec('INSERT INTO users(role,name,email,phone,password_hash) VALUES(?,?,?,?,?)', [role, name, email, phone, await bcrypt.hash(pw, 12)])).insertId;

  await user('admin', 'জোগান অ্যাডমিন', 'admin@jogan.test', '01700000001', DEMO.admin);
  const s1 = await user('seller', 'রহিম মৎস্য খামার', 'seller1@jogan.test', '01700000002', DEMO.seller);
  const s2 = await user('seller', 'করিম পোল্ট্রি', 'seller2@jogan.test', '01700000003', DEMO.seller);
  await exec('INSERT INTO seller_profiles(user_id,shop_name,description) VALUES(?,?,?),(?,?,?)', [s1, 'রহিম মৎস্য খামার', 'নদী ও চাষের মাছ', s2, 'করিম পোল্ট্রি', 'দেশি ও খামারের মুরগি-হাঁস']);
  for (const [n, e] of [['আনাম গ্রাহক', 'customer1@jogan.test'], ['সাবিহা আহমেদ', 'customer2@jogan.test']]) {
    const id = await user('customer', n, e, '01800000000', DEMO.customer);
    await exec('INSERT INTO customer_profiles(user_id) VALUES(?)', [id]); await exec('INSERT INTO carts(user_id) VALUES(?)', [id]);
  }

  for (const z of [['ঢাকা — গুলশান/বনানী/ধানমন্ডি', 80, 2500, 3], ['ঢাকা — অন্যান্য এলাকা', 100, 3000, 4], ['গাজীপুর/নারায়ণগঞ্জ/সাভার', 150, null, 6], ['ঢাকার বাইরে (কুরিয়ার)', 250, null, 24]] as any[])
    await exec('INSERT INTO delivery_zones(name,fee,free_over,est_hours) VALUES(?,?,?,?)', z);
  await exec("INSERT INTO coupons(code,type,value,max_discount,min_order,max_uses) VALUES('WELCOME10','percent',10,300,1000,1000),('FRESH100','fixed',100,NULL,1500,500)");
  await exec("INSERT INTO settings(`key`,value) VALUES('booking_min_advance_days','3'),('booking_min_bulk_kg','20')");

  const cat = async (bn: string, en: string, slug: string, o: number) => (await exec('INSERT INTO categories(name_bn,name_en,slug,sort_order) VALUES(?,?,?,?)', [bn, en, slug, o])).insertId;
  const sub = async (c: number, bn: string, en: string, slug: string, o: number) => (await exec('INSERT INTO subcategories(category_id,name_bn,name_en,slug,sort_order) VALUES(?,?,?,?,?)', [c, bn, en, slug, o])).insertId;
  const fish = await cat('মাছ', 'Fish', 'fish', 1); const chk = await cat('মুরগি', 'Chicken', 'chicken', 2); const dck = await cat('হাঁস', 'Duck', 'duck', 3);

  let n = 0;
  const add = async (list: P[], catId: number, subId: number, sellerId: number, unit: 'kg' | 'piece', opts: { type: string; fee: [string, number][] }) => {
    for (const [bn, en, price, origin, type] of list) {
      const r = await exec(`INSERT INTO products(sku,seller_id,category_id,subcategory_id,name_bn,name_en,description,price,price_unit,origin,weight_info,product_type,status)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'active')`, [`JG-S${String(++n).padStart(5, '0')}`, sellerId, catId, subId, bn, en,
        `${bn} (${en}) — প্রতিদিন সংগ্রহ করা সতেজ পণ্য, হাইজেনিক প্যাকেজিংয়ে পৌঁছে দেওয়া হয়।`, price, unit, origin ?? null,
        unit === 'kg' ? 'প্রতি কেজি; আনুমানিক ১–২ কেজি সাইজ' : 'আনুমানিক ১.২–২ কেজি প্রতি পিস', type ?? opts.type]);
      await exec('INSERT INTO inventory(product_id,quantity,low_stock_threshold) VALUES(?,?,?)', [r.insertId, 20 + (n * 7) % 60, 8]);
      for (const [vn, fee] of opts.fee) await exec('INSERT INTO product_variants(product_id,name_bn,extra_fee) VALUES(?,?,?)', [r.insertId, vn, fee]);
    }
  };
  const fishFee: [string, number][] = [['কাঁচা (আস্ত)', 0], ['পরিষ্কার ও কাটা', 30], ['স্টেক/ফিলে কাট', 50]];
  const meatFee: [string, number][] = [['ড্রেসড (আস্ত)', 0], ['কারি কাট', 20], ['বোনলেস', 90]];
  await add(fishRiver, fish, await sub(fish, 'নদীর মাছ', 'River fish', 'river', 1), s1, 'kg', { type: 'নদীর', fee: fishFee });
  await add(fishSea, fish, await sub(fish, 'সামুদ্রিক মাছ', 'Sea fish', 'sea', 2), s1, 'kg', { type: 'সামুদ্রিক', fee: fishFee });
  await add(fishFarm, fish, await sub(fish, 'চাষের মাছ', 'Farmed fish', 'farmed', 3), s1, 'kg', { type: 'চাষের', fee: fishFee });
  await add(shrimp, fish, await sub(fish, 'চিংড়ি ও অন্যান্য সামুদ্রিক খাবার', 'Shrimp & seafood', 'shrimp-seafood', 4), s1, 'kg', { type: 'চিংড়ি', fee: [['আস্ত', 0], ['খোসা ছাড়ানো', 120]] });
  // each poultry breed is its own subcategory (as specified) holding the matching product
  let o = 0;
  for (const p of chicken) await add([p], chk, await sub(chk, p[0], p[1], `c-${++o}`, o), s2, 'kg', { type: 'মুরগি', fee: meatFee });
  o = 0;
  for (const p of duck) await add([p], dck, await sub(dck, p[0], p[1], `d-${++o}`, o), s2, 'kg', { type: 'হাঁস', fee: meatFee });

  console.log(`Seeded ${n} products. Demo logins:\n  admin@jogan.test / ${DEMO.admin}\n  seller1@jogan.test / ${DEMO.seller}\n  customer1@jogan.test / ${DEMO.customer}`);
  await pool.end();
})().catch((e) => { console.error(e); process.exit(1); });

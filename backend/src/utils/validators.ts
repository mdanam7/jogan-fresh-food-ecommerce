import { z } from 'zod';

export const phoneRe = /^(?:\+?88)?01[3-9]\d{8}$/;
export const phone = z.string().trim().regex(phoneRe, 'সঠিক মোবাইল নম্বর দিন (যেমন 01712345678)');
export const password = z.string().min(8, 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে').max(72)
  .regex(/[A-Za-z]/, 'পাসওয়ার্ডে অন্তত একটি ইংরেজি অক্ষর থাকতে হবে').regex(/\d/, 'পাসওয়ার্ডে অন্তত একটি সংখ্যা থাকতে হবে');
export const email = z.string().trim().toLowerCase().email('সঠিক ইমেইল দিন').max(150);
export const id = z.coerce.number().int().positive();
export const page = z.coerce.number().int().min(1).default(1);
export const limit = (max = 48, def = 12) => z.coerce.number().int().min(1).max(max).default(def);

import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from './logger';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'ERROR') {
    super(message);
  }
}
export const bad = (m: string) => new HttpError(400, m, 'BAD_REQUEST');
export const notFound = (m = 'পাওয়া যায়নি') => new HttpError(404, m, 'NOT_FOUND');
export const forbidden = (m = 'এই কাজের অনুমতি নেই') => new HttpError(403, m, 'FORBIDDEN');
export const conflict = (m: string) => new HttpError(409, m, 'CONFLICT');

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { fn(req, res, next).catch(next); };

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'VALIDATION', message: 'ইনপুট সঠিক নয়, আবার চেষ্টা করুন', fields: err.flatten().fieldErrors });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'BAD_JSON', message: 'অনুরোধের ফরম্যাট সঠিক নয়' });
  if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'DUPLICATE', message: 'এই তথ্য ইতিমধ্যে আছে' });
  if (err?.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'IN_USE', message: 'এটি অন্য তথ্যের সাথে যুক্ত, তাই মোছা যাবে না' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'FILE_TOO_LARGE', message: 'ছবির আকার সর্বোচ্চ ৩ MB' });
  logger.error(`${req.method} ${req.originalUrl} -> ${err?.stack ?? err}`);
  res.status(500).json({ error: 'INTERNAL', message: 'সার্ভারে সমস্যা হয়েছে, কিছুক্ষণ পর আবার চেষ্টা করুন' });
}

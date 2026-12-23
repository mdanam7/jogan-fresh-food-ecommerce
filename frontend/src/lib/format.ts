export const bn = (n: number | string) => Number(n).toLocaleString('bn-BD', { maximumFractionDigits: 2 });
export const bdt = (n: number | string) => `৳ ${Number(n).toLocaleString('bn-BD', { maximumFractionDigits: 2 })}`;
export const UNIT: Record<string, string> = { kg: 'কেজি', piece: 'পিস', dozen: 'ডজন' };
export const date = (d: string) => new Date(d).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' });
export const dateTime = (d: string) => new Date(d).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const time = (d: string) => new Date(d).toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' });
export const STATUS_BN: Record<string, string> = {
  pending_payment: 'পেমেন্টের অপেক্ষায়', placed: 'অর্ডার গৃহীত', confirmed: 'অর্ডার নিশ্চিত', processing: 'প্রসেসিং',
  preparing: 'প্রস্তুত করা হচ্ছে', out_for_delivery: 'ডেলিভারির পথে', delivered: 'ডেলিভারি সম্পন্ন', cancelled: 'বাতিল',
};
export const PAY_STATUS_BN: Record<string, string> = { pending: 'বাকি', paid: 'পরিশোধিত', failed: 'ব্যর্থ', refund_pending: 'রিফান্ড প্রক্রিয়াধীন', refunded: 'রিফান্ড হয়েছে' };
export const METHOD_BN: Record<string, string> = { cod: 'ক্যাশ অন ডেলিভারি', bkash: 'bKash', nagad: 'Nagad', card: 'অনলাইন কার্ড/গেটওয়ে' };

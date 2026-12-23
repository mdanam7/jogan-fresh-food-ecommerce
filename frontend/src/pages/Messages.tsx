import { ArrowLeft, Check, CheckCheck, LifeBuoy, Send } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Empty, ErrorBox, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { api, errMsg } from '../lib/api';
import { dateTime, time } from '../lib/format';

const ROLE_BN: Record<string, string> = { seller: 'বিক্রেতা', admin: 'সহায়তা দল', customer: 'গ্রাহক' };

export default function Messages() {
  const { user } = useAuth(); const { socket, refreshUnread, online, setOnlineBulk } = useRealtime(); const [sp, setSp] = useSearchParams();
  const [convs, setConvs] = useState<any[] | null>(null); const [err, setErr] = useState(''); const active = Number(sp.get('c')) || null;
  const [msgs, setMsgs] = useState<any[]>([]); const [reads, setReads] = useState<Record<number, number>>({}); const [text, setText] = useState(''); const [typing, setTyping] = useState<string>('');
  const bottom = useRef<HTMLDivElement>(null); const lastTyping = useRef(0); const activeRef = useRef(active); activeRef.current = active;

  const loadList = useCallback(() => api.get('/conversations').then((r) => {
    setConvs(r.data.conversations);
    const m: Record<number, boolean> = {}; r.data.conversations.forEach((c: any) => c.participants.forEach((p: any) => { m[p.id] = p.online; })); setOnlineBulk(m);
  }).catch((e) => setErr(errMsg(e))), [setOnlineBulk]);
  useEffect(() => { loadList(); }, [loadList]);

  const open = useCallback(async (id: number) => {
    const r = await api.get(`/conversations/${id}/messages`); setMsgs(r.data.messages); setReads(Object.fromEntries(r.data.reads.map((x: any) => [x.user_id, x.last_read_message_id])));
    socket?.emit('message:read', { conversationId: id }); setTimeout(() => { refreshUnread(); loadList(); }, 300);
  }, [socket, refreshUnread, loadList]);
  useEffect(() => { if (active) open(active).catch((e) => setErr(errMsg(e))); else setMsgs([]); }, [active, open]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [msgs, typing]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (m: any) => { if (m.conversation_id === activeRef.current) { setMsgs((x) => x.some((y) => y.id === m.id) ? x : [...x, m]); if (m.sender_id !== user!.id) socket.emit('message:read', { conversationId: m.conversation_id }); } loadList(); };
    const onRead = (r: any) => { if (r.conversationId === activeRef.current) setReads((x) => ({ ...x, [r.userId]: r.lastReadMessageId })); };
    const onTyping = (t: any) => { if (t.conversationId === activeRef.current) { setTyping(t.typing ? `${t.name} লিখছেন…` : ''); } };
    socket.on('message:new', onNew); socket.on('message:read', onRead); socket.on('typing', onTyping);
    return () => { socket.off('message:new', onNew); socket.off('message:read', onRead); socket.off('typing', onTyping); };
  }, [socket, user, loadList]);

  const send = async (e: FormEvent) => {
    e.preventDefault(); const body = text.trim(); if (!body || !active) return; setText('');
    const ack: any = await new Promise((res) => { if (socket?.connected) socket.timeout(5000).emit('message:send', { conversationId: active, body }, (er: any, r: any) => res(er ? { ok: false, error: 'সময় শেষ' } : r)); else res({ ok: false }); });
    if (!ack.ok) { try { await api.post(`/conversations/${active}/messages`, { body }); } catch (er) { setErr(errMsg(er)); setText(body); } }   // REST fallback
    socket?.emit('typing', { conversationId: active, typing: false });
  };
  const onType = (v: string) => { setText(v); const n = Date.now(); if (active && n - lastTyping.current > 2000) { lastTyping.current = n; socket?.emit('typing', { conversationId: active, typing: true }); setTimeout(() => socket?.emit('typing', { conversationId: active, typing: false }), 2500); } };
  const support = async () => { try { const r = await api.post('/conversations', { kind: 'support' }); await loadList(); setSp({ c: String(r.data.id) }); } catch (e) { setErr(errMsg(e)); } };

  const cur = convs?.find((c) => c.id === active); const others = cur?.participants ?? [];
  const seenBy = (id: number) => others.some((p: any) => (reads[p.id] ?? 0) >= id);
  let lastDay = '';
  return (
    <div className="mx-auto max-w-6xl px-0 py-0 md:px-4 md:py-6">
      <div className="grid h-[calc(100vh-9rem)] min-h-[480px] overflow-hidden bg-white md:rounded-2xl md:border md:border-forest/10 md:shadow-card lg:h-[calc(100vh-8rem)] md:grid-cols-[320px_1fr]">
        <aside className={`${active ? 'hidden md:flex' : 'flex'} flex-col border-r border-forest/10`}>
          <div className="flex items-center justify-between border-b border-forest/10 p-4"><h1 className="text-xl">মেসেজ</h1>{user!.role === 'customer' && <button className="btn-ghost !min-h-[40px] !px-3" onClick={support}><LifeBuoy size={16} /> সহায়তা</button>}</div>
          <div className="flex-1 overflow-y-auto">
            {!convs ? <Spinner /> : !convs.length ? <Empty title="কোনো কথোপকথন নেই" hint="পণ্যের পাতা বা অর্ডার থেকে বিক্রেতার সাথে কথা বলুন, অথবা “সহায়তা” চাপুন।" /> :
              <ul>{convs.map((c) => { const p = c.participants[0]; return <li key={c.id}><button onClick={() => setSp({ c: String(c.id) })} className={`flex w-full items-start gap-3 border-b border-forest/5 p-4 text-left hover:bg-forest-mist ${c.id === active ? 'bg-forest-mist' : ''}`}>
                <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-forest text-white">{(p?.name ?? '?')[0]}<span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${online[p?.id] ? 'bg-green-500' : 'bg-charcoal/30'}`} aria-label={online[p?.id] ? 'অনলাইন' : 'অফলাইন'} /></span>
                <span className="min-w-0 flex-1"><span className="flex justify-between gap-2"><b className="truncate">{c.participants.map((x: any) => x.name).join(', ') || 'গ্রাহক'}</b><span className="shrink-0 text-xs text-charcoal-soft">{time(c.last_message_at)}</span></span><span className="block truncate text-sm text-gold-dark">{c.subject}</span><span className="flex justify-between gap-2"><span className="truncate text-sm text-charcoal-soft">{c.last_body ?? 'নতুন কথোপকথন'}</span>{c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-xs font-bold text-white">{c.unread.toLocaleString('bn-BD')}</span>}</span></span></button></li>; })}</ul>}
          </div>
        </aside>
        <section className={`${active ? 'flex' : 'hidden md:flex'} min-h-0 flex-col bg-ivory`}>
          {!active ? <div className="m-auto text-charcoal-soft">একটি কথোপকথন নির্বাচন করুন</div> : (<>
            <header className="flex items-center gap-3 border-b border-forest/10 bg-white p-3"><button className="md:hidden" aria-label="ফিরে যান" onClick={() => setSp({})}><ArrowLeft /></button>
              <div className="min-w-0"><p className="truncate font-semibold">{others.map((p: any) => `${p.name} (${ROLE_BN[p.role]})`).join(', ') || cur?.subject}</p><p className="truncate text-sm text-charcoal-soft">{cur?.subject}{others[0] ? (online[others[0].id] ? ' · অনলাইন' : ' · অফলাইন') : ''}</p></div></header>
            {err && <div className="p-3"><ErrorBox message={err} /></div>}
            <div className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
              {msgs.map((m) => { const mine = m.sender_id === user!.id; const day = new Date(m.created_at).toDateString(); const show = day !== lastDay; lastDay = day; return (
                <div key={m.id}>{show && <p className="my-3 text-center text-xs text-charcoal-soft">{dateTime(m.created_at).split(',')[0]}</p>}
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[80%] rounded-2xl px-4 py-2 ${mine ? 'rounded-br-sm bg-forest text-white' : 'rounded-bl-sm bg-white shadow-card'}`}>
                    {!mine && <p className="text-xs font-semibold text-gold-dark">{m.sender_name}</p>}<p className="whitespace-pre-wrap break-words">{m.body}</p>
                    <p className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${mine ? 'text-white/70' : 'text-charcoal-soft'}`}>{time(m.created_at)}{mine && (seenBy(m.id) ? <CheckCheck size={14} aria-label="দেখা হয়েছে" className="text-gold-soft" /> : <Check size={14} aria-label="পাঠানো হয়েছে" />)}</p></div></div></div>); })}
              {typing && <p className="text-sm italic text-charcoal-soft">{typing}</p>}<div ref={bottom} />
            </div>
            <form onSubmit={send} className="flex gap-2 border-t border-forest/10 bg-white p-3"><input className="input" value={text} onChange={(e) => onType(e.target.value)} maxLength={2000} placeholder="বার্তা লিখুন…" aria-label="বার্তা" /><button className="btn-primary" aria-label="পাঠান" disabled={!text.trim()}><Send size={18} /></button></form></>)}
        </section>
      </div>
    </div>
  );
}

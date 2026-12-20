import { ArrowLeft, Info, MessageSquarePlus, Search, SendHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { normalizePhone } from '@hp/shared';
import { useSettings } from '@/api/admin';
import { useChatConversations, useChatThread, useSimulateInbound } from '@/api/service';
import { DeliveryStatus } from '@/components/DeliveryStatus';
import { Badge, Button, Card, EmptyState, Input, PageHeader, PageSpinner } from '@/components/ui';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDate, formatPhone, formatTime, timeAgo } from '@/lib/format';

const QUICK_REPLIES = ['Hi', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'STOP'];

/**
 * Both sides of every WhatsApp conversation, as the patient sees it. In
 * SIMULATOR mode you can also type as the patient — the assistant (menu,
 * booking, token status, ratings…) answers exactly as it would on a real phone.
 */
export function DemoPhonePage() {
  const { data: settings } = useSettings();
  const conversations = useChatConversations();
  const [phone, setPhone] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const simulator = settings?.messagingProvider === 'SIMULATOR';

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = conversations.data ?? [];
    return q ? all.filter((c) => c.recipientName?.toLowerCase().includes(q) || c.phone.includes(q.replace(/\D/g, '') || '§')) : all;
  }, [conversations.data, search]);

  useEffect(() => {
    if (!phone && list[0] && window.matchMedia('(min-width: 1024px)').matches) setPhone(list[0].phone);
  }, [list, phone]);

  const selected = conversations.data?.find((c) => c.phone === phone);
  const startNew = () => {
    const n = normalizePhone(search);
    if (!n) return toast.error('Type a valid mobile number in the search box first, e.g. 0300-1234567');
    setPhone(n);
    setSearch('');
  };

  return (
    <>
      <PageHeader
        title="Demo phone"
        description="Every WhatsApp conversation — messages the hospital sends and what patients reply."
        actions={
          settings && (
            <Badge tone={simulator ? 'info' : 'success'} icon={<Info className="size-3" />}>
              {simulator ? 'Simulator — nothing is sent to real phones' : 'Live WhatsApp Cloud API'}
            </Badge>
          )
        }
      />
      <Card className="grid h-[calc(100dvh-14rem)] min-h-[32rem] overflow-hidden lg:grid-cols-[22rem_1fr]">
        <div className={cn('flex min-h-0 flex-col border-r border-border', phone && 'hidden lg:flex')}>
          <div className="flex gap-2 border-b border-border p-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or number" className="pl-9" aria-label="Search conversations" />
            </div>
            {simulator && (
              <Button variant="secondary" aria-label="Message the hospital from a new number" title="Message the hospital from this number" onClick={startNew}>
                <MessageSquarePlus className="size-4" />
              </Button>
            )}
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {conversations.isPending && <PageSpinner />}
            {list.map((c) => (
              <li key={c.phone}>
                <button
                  onClick={() => setPhone(c.phone)}
                  className={cn('flex w-full gap-3 border-b border-border px-4 py-3 text-left hover:bg-surface-muted', phone === c.phone && 'bg-primary-soft/60')}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#dfe5e7] font-semibold text-ink-muted">
                    {(c.recipientName ?? '#').slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">{c.recipientName ?? formatPhone(c.phone)}</span>
                      <span className="shrink-0 text-xs text-ink-subtle">{timeAgo(c.lastAt)}</span>
                    </span>
                    <span className="line-clamp-1 text-sm text-ink-muted">{c.lastMessage}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className={cn('min-h-0 flex-col', phone ? 'flex' : 'hidden lg:flex')}>
          {phone ? (
            <Conversation
              phone={phone}
              name={selected?.recipientName ?? null}
              hospital={settings?.hospitalName ?? 'Hospital'}
              canReply={simulator}
              onBack={() => setPhone(null)}
            />
          ) : (
            <EmptyState title="Select a conversation" description={simulator ? 'Or type a number in the search box and press + to message the hospital as a new patient.' : undefined} className="m-auto" />
          )}
        </div>
      </Card>
    </>
  );
}

interface ConversationProps {
  phone: string;
  name: string | null;
  hospital: string;
  canReply: boolean;
  onBack: () => void;
}

function Conversation({ phone, name, hospital, canReply, onBack }: ConversationProps) {
  const thread = useChatThread(phone);
  const simulate = useSimulateInbound();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [thread.data?.length]);

  const send = (body: string) => {
    const t = body.trim();
    if (!t) return;
    simulate.mutate({ phone, text: t }, { onSuccess: () => setText(''), onError: (e) => toast.error(errorMessage(e)) });
  };

  let lastDay = '';
  return (
    <>
      <div className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-white">
        <button className="lg:hidden" onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft className="size-5" />
        </button>
        <span className="flex size-9 items-center justify-center rounded-full bg-white/20 text-lg font-bold">+</span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{hospital}</p>
          <p className="truncate text-xs text-white/75">
            {name ?? 'Patient'} · {formatPhone(phone)}
          </p>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-4 py-4 sm:px-10">
        {thread.isPending && <PageSpinner />}
        {thread.data?.length === 0 && <p className="mx-auto w-fit rounded-lg bg-white/80 px-3 py-1 text-xs text-ink-muted">No messages yet — say “Hi” to see the menu.</p>}
        {thread.data?.map((m) => {
          const day = formatDate(m.at);
          const showDay = day !== lastDay;
          lastDay = day;
          const mine = m.direction === 'IN';
          return (
            <div key={m.id}>
              {showDay && <p className="mx-auto my-3 w-fit rounded-lg bg-white/80 px-3 py-1 text-xs text-ink-muted shadow-sm">{day}</p>}
              <div
                className={cn(
                  'max-w-[min(32rem,85%)] rounded-lg px-3 py-2 shadow-sm',
                  mine ? 'ml-auto rounded-tr-none bg-[#d9fdd3]' : 'rounded-tl-none bg-white',
                )}
              >
                <p className="whitespace-pre-wrap text-[0.95rem] leading-snug text-[#111b21]">{m.body}</p>
                <div className="mt-1 flex items-center justify-end gap-2 text-[11px] text-ink-subtle">
                  {m.template && <span className="font-mono">{m.template.toLowerCase()}</span>}
                  <span>{formatTime(m.at)}</span>
                  {m.status && <DeliveryStatus status={m.status} className="text-[11px]" />}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {canReply && (
        <div className="space-y-2 border-t border-border bg-[#f0f2f5] p-3">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REPLIES.map((q) => (
              <button
                key={q}
                type="button"
                disabled={simulate.isPending}
                onClick={() => send(q)}
                className="rounded-full border border-border bg-white px-3 py-1 text-xs text-[#111b21] hover:bg-surface-muted disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply as the patient…" aria-label="Reply as the patient" className="bg-white" />
            <Button type="submit" loading={simulate.isPending} disabled={!text.trim()} aria-label="Send" className="bg-[#00a884] hover:bg-[#008f72]">
              {!simulate.isPending && <SendHorizontal className="size-4" />}
            </Button>
          </form>
        </div>
      )}
    </>
  );
}

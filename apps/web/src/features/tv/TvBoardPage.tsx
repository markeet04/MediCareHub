import { useQueryClient } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { io } from 'socket.io-client';
import { SOCKET_NAMESPACE, SocketEvent, type TvBoard } from '@hp/shared';
import { keys } from '@/api/keys';
import { LogoMark } from '@/components/brand/Logo';
import { useTvBoard } from '@/api/opd';
import { cn } from '@/lib/cn';
import { formatMinutes } from '@/lib/format';

/**
 * Waiting-room TV. Open full-screen on the TV's browser:
 *   /tv/<departmentId>?key=<display key from Admin → Departments>
 * Shows token numbers only — never patient names.
 */
export function TvBoardPage() {
  const departmentId = Number(useParams().departmentId);
  const key = useSearchParams()[0].get('key') ?? '';
  const board = useTvBoard(departmentId, key);
  useTvSocket(departmentId, key);

  if (!key || (board.error as { status?: number } | null)?.status === 403) {
    return <Screen><p className="text-3xl text-white/70">This display link is not valid. Ask the administrator for the TV link.</p></Screen>;
  }
  if (!board.data) return <Screen><p className="text-3xl text-white/50">Loading…</p></Screen>;
  return <Board board={board.data} />;
}

function useTvSocket(departmentId: number, displayKey: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!displayKey) return;
    const socket = io(SOCKET_NAMESPACE, { auth: { departmentId, displayKey }, transports: ['websocket'] });
    const refresh = () => void qc.invalidateQueries({ queryKey: keys.tv(departmentId) });
    socket.on(SocketEvent.QUEUE_UPDATED, refresh);
    socket.on(SocketEvent.SESSION_UPDATED, refresh);
    socket.on('connect', refresh);
    return () => void socket.disconnect();
  }, [departmentId, displayKey, qc]);
}

function Board({ board }: { board: TvBoard }) {
  const cols = board.sessions.length >= 3 ? 'lg:grid-cols-3' : board.sessions.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-1';
  return (
    <Screen>
      <header className="flex items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div>
          <p className="text-xl text-teal-300">{board.hospitalName}</p>
          <h1 className="text-5xl font-bold tracking-tight">{board.department.name}</h1>
          <p className="mt-1 text-xl text-white/60">{board.department.locationText}</p>
        </div>
        <Clock />
      </header>

      {board.sessions.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-4xl text-white/50">No clinics running right now.</div>
      ) : (
        <div className={cn('grid flex-1 gap-6 py-8', cols)}>
          {board.sessions.map((s) => (
            <DoctorPanel key={s.id} session={s} />
          ))}
        </div>
      )}

      <footer className="flex items-center gap-3 border-t border-white/10 pt-5 text-2xl text-white/70">
        <MessageCircle className="size-8 shrink-0 text-green-400" />
        <span className="flex-1">Get your token and live wait time on WhatsApp — wait in comfort and come in when you are 3 numbers away.</span>
        <span className="flex shrink-0 items-center gap-2 text-lg text-white/50">
          <LogoMark size={26} className="text-[#4cc2ff]" /> MediCare-Hub
        </span>
      </footer>
    </Screen>
  );
}

function DoctorPanel({ session: s }: { session: TvBoard['sessions'][number] }) {
  const flash = useFlashOnChange(s.nowServing);
  const status =
    s.status === 'ACTIVE'
      ? { text: 'In clinic', cls: 'bg-green-500/20 text-green-300' }
      : s.isLate
        ? { text: `Doctor delayed · ${formatMinutes(s.delayMinutes)}`, cls: 'bg-amber-500/20 text-amber-300' }
        : { text: 'Not started yet', cls: 'bg-white/10 text-white/70' };

  return (
    <section className="flex flex-col rounded-3xl bg-white/5 p-8 ring-1 ring-white/10">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-4xl font-semibold">{s.doctorName}</h2>
          {s.room && <p className="text-2xl text-white/60">{s.room}</p>}
        </div>
        <span className={cn('rounded-full px-4 py-1.5 text-xl font-medium', status.cls)}>{status.text}</span>
      </div>

      <div className={cn('my-8 rounded-2xl py-6 text-center transition-colors duration-700', flash ? 'bg-teal-400 text-slate-950' : 'bg-teal-500/10')}>
        <p className={cn('text-2xl font-medium uppercase tracking-widest', flash ? 'text-slate-900' : 'text-teal-300')}>Now serving</p>
        <p className="text-[9rem] font-bold leading-none tabular-nums">{s.nowServing ?? '—'}</p>
      </div>

      <div className="mt-auto">
        <p className="mb-3 text-xl uppercase tracking-widest text-white/50">Next</p>
        <div className="flex flex-wrap gap-3">
          {s.upNext.length ? (
            s.upNext.map((n) => (
              <span key={n} className="rounded-xl bg-white/10 px-5 py-2 text-4xl font-semibold tabular-nums">
                {n}
              </span>
            ))
          ) : (
            <span className="text-2xl text-white/40">—</span>
          )}
        </div>
        <p className="mt-5 text-xl text-white/50">
          {s.waiting} waiting · about {formatMinutes(s.avgConsultMinutes)} per patient
        </p>
      </div>
    </section>
  );
}

/** True for a few seconds after the value changes (and plays a soft chime). */
function useFlashOnChange(value: number | null) {
  const prev = useRef(value);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (prev.current !== null && value !== null && value !== prev.current) {
      setFlash(true);
      chime();
      const t = setTimeout(() => setFlash(false), 4000);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);
  return flash;
}

function chime() {
  try {
    const ctx = new AudioContext();
    [880, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.35 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.35 + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.35);
      osc.stop(ctx.currentTime + i * 0.35 + 0.65);
    });
  } catch {
    // Autoplay may be blocked until someone interacts with the TV; the visual flash still works.
  }
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <p className="text-6xl font-semibold tabular-nums text-white/90">
      {new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: 'numeric', minute: '2-digit', hour12: true }).format(now)}
    </p>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col bg-slate-950 p-10 text-white">{children}</div>;
}

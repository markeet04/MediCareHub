import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { cn } from '@/lib/cn';
import { useNav } from './useNav';

/** "Search pages…" quick-jump from the original MediCare-Hub top bar. Press "/" to focus. */
export function PageSearch({ className }: { className?: string }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const nav = useNav();
  const items = useMemo(() => nav.flatMap((s) => s.items), [nav]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.label.toLowerCase().includes(q)) : items;
  }, [items, query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const go = (to: string) => {
    navigate(to);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className={cn('relative w-72', className)}>
      <input
        ref={inputRef}
        type="search"
        value={query}
        placeholder="Search pages..."
        aria-label="Search pages"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
          else if (e.key === 'Enter' && results[active]) go(results[active].to);
          else if (e.key === 'Escape') inputRef.current?.blur();
        }}
        className="form-control rounded-full border-0 bg-[#f8f9fa] pe-10"
      />
      <i className="bi bi-search pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink-muted" />
      {open && results.length > 0 && (
        <ul className="absolute left-0 top-full z-[1050] mt-1 w-full overflow-hidden rounded-xl border bg-white p-2 shadow-lg">
          {results.map((r, i) => (
            <li key={r.to}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(r.to)}
                className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm', i === active ? 'bg-primary text-white' : 'hover:bg-[#f8f9fa]')}
              >
                <i className={cn('bi', r.icon)} />
                {r.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

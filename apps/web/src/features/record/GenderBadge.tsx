import { GENDER_LABELS, type Gender } from '@hp/shared';
import { Badge } from '@/components/ui';

export function GenderBadge({ gender }: { gender: Gender | null }) {
  if (!gender) return <span className="text-ink-muted">—</span>;
  return (
    <Badge tone={gender === 'MALE' ? 'info' : gender === 'FEMALE' ? 'danger' : 'neutral'} className={gender === 'FEMALE' ? 'bg-[#d63384]' : undefined}>
      {GENDER_LABELS[gender]}
    </Badge>
  );
}

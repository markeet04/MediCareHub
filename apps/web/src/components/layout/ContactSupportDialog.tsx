import { Dialog } from '@/components/ui';

const CONTACTS = [
  { name: 'Qasim Maajid', role: 'Senior IT Administrator', email: 'qasimmaajid04@medicare-hub.com', tone: 'bg-[var(--portal)]' },
  { name: 'Bilal Adnan', role: 'IT Support Specialist', email: 'bilal.adnan@medicare-hub.com', tone: 'bg-[#198754]' },
];

/** The "IT Support Contacts" modal from the Blazor layouts. */
export function ContactSupportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={<><i className="bi bi-headset me-2" />IT Support Contacts</>} tone="primary">
      <p className="mb-4 text-ink-muted">Get in touch with our IT support team for technical assistance.</p>
      <div className="space-y-3">
        {CONTACTS.map((c) => (
          <div key={c.email} className="card border-0 bg-[#f8f9fa]">
            <div className="card-body flex items-center p-3">
              <div className={`me-3 flex size-9 items-center justify-center rounded-full ${c.tone}`}>
                <i className="bi bi-person-fill text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h6 className="mb-1">{c.name}</h6>
                <p className="mb-1 text-sm text-ink-muted">{c.role}</p>
                <a href={`mailto:${c.email}`} className="text-[var(--portal)]">
                  <i className="bi bi-envelope me-1" />
                  {c.email}
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

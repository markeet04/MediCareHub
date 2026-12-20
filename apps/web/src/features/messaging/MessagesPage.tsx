import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { MESSAGE_STATUS_LABELS, type MessageStatus } from '@hp/shared';
import { useMessages, useRetryMessage, useTemplates } from '@/api/admin';
import { useUser } from '@/auth/AuthProvider';
import { Button, Card, CardBody, CardHeader, EmptyState, ErrorState, PageHeader, PageSpinner, Segmented, Select, Table, Td, Th, Tr, Pagination } from '@/components/ui';
import { DeliveryStatus } from '@/components/DeliveryStatus';
import { errorMessage } from '@/lib/api-client';
import { formatDateTime, formatPhone } from '@/lib/format';

export function MessagesPage() {
  const [tab, setTab] = useState<'log' | 'templates'>('log');
  return (
    <>
      <PageHeader
        title="Messaging"
        description="Outbound WhatsApp log, and the templates that must be approved by Meta before going live."
        actions={
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'log', label: 'Message log' },
              { value: 'templates', label: 'Templates' },
            ]}
          />
        }
      />
      {tab === 'log' ? <MessageLog /> : <Templates />}
    </>
  );
}

function MessageLog() {
  const user = useUser();
  const [status, setStatus] = useState<MessageStatus | ''>('');
  const [page, setPage] = useState(1);
  const messages = useMessages({ status: status || undefined, page, pageSize: 25 });
  const retry = useRetryMessage();

  if (messages.isError) return <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <Select
          aria-label="Status"
          className="w-auto min-w-44"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as MessageStatus | '');
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {Object.entries(MESSAGE_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        {messages.data && <span className="text-sm text-ink-muted">{messages.data.total.toLocaleString()} messages</span>}
      </div>
      {messages.isPending ? (
        <PageSpinner />
      ) : messages.data.items.length === 0 ? (
        <EmptyState title="No messages" />
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Sent</Th>
                <Th>Recipient</Th>
                <Th>Template</Th>
                <Th>Message</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {messages.data.items.map((m) => (
                <Tr key={m.id}>
                  <Td className="whitespace-nowrap text-xs text-ink-muted">{formatDateTime(m.createdAt)}</Td>
                  <Td className="whitespace-nowrap">
                    <p>{m.recipientName ?? '—'}</p>
                    <p className="text-xs text-ink-muted">{formatPhone(m.toPhone)}</p>
                  </Td>
                  <Td className="whitespace-nowrap font-mono text-xs">{m.template.toLowerCase()}</Td>
                  <Td className="max-w-md">
                    <p className="line-clamp-2 text-ink-muted">{m.body}</p>
                    {m.error && m.status !== 'SKIPPED' && <p className="mt-1 text-xs text-danger">{m.error}</p>}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <DeliveryStatus status={m.status} />
                      {m.status === 'FAILED' && user.role === 'ADMIN' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<RotateCcw className="size-3.5" />}
                          onClick={() => retry.mutate(m.id, { onSuccess: () => toast.success('Queued for retry'), onError: (e) => toast.error(errorMessage(e)) })}
                        >
                          Retry
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} pageSize={messages.data.pageSize} total={messages.data.total} onChange={setPage} />
        </>
      )}
    </Card>
  );
}

function Templates() {
  const templates = useTemplates();
  if (templates.isPending) return <PageSpinner />;
  if (templates.isError) return <ErrorState error={templates.error} />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {templates.data.map((t) => (
        <Card key={t.key}>
          <CardHeader title={<span className="font-mono text-base">{t.metaName}</span>} description={`Category: Utility · Language: ${t.language}`} />
          <CardBody className="space-y-3">
            <p className="rounded-lg bg-[#efeae2] p-3 text-sm leading-relaxed text-[#111b21]">
              {t.body.split(/(\{\{\w+\}\})/).map((part, i) =>
                /^\{\{\w+\}\}$/.test(part) ? (
                  <span key={i} className="rounded bg-primary-soft px-1 font-mono text-xs text-primary-ink">
                    {`{{${t.params.indexOf(part.slice(2, -2)) + 1}}}`}
                  </span>
                ) : (
                  <span key={i}>{part}</span>
                ),
              )}
            </p>
            <p className="text-xs text-ink-muted">
              Variables: {t.params.map((p, i) => `{{${i + 1}}} ${p}`).join(' · ')}
            </p>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}

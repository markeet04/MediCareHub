import { Injectable, Logger } from '@nestjs/common';
import { MessageProvider, type Message } from '@prisma/client';
import { MESSAGE_TEMPLATES, type MessageTemplateKey } from '@hp/shared';
import { AppConfigService } from '../../config/app-config.service';
import { PermanentSendError, type MessagingProviderPort, type SendResult } from './messaging-provider';

interface GraphError {
  error?: { message?: string; code?: number; error_subcode?: number };
}

/**
 * Meta WhatsApp Cloud API. Business-initiated messages must use templates that
 * are approved in WhatsApp Manager under the `metaName` from MESSAGE_TEMPLATES.
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api/reference/messages
 */
@Injectable()
export class WhatsAppCloudProvider implements MessagingProviderPort {
  readonly name = MessageProvider.WHATSAPP;
  private readonly logger = new Logger(WhatsAppCloudProvider.name);

  constructor(private readonly config: AppConfigService) {}

  async send(message: Message): Promise<SendResult> {
    const def = MESSAGE_TEMPLATES[message.template as MessageTemplateKey];
    if (!def) throw new PermanentSendError(`Unknown template ${message.template}`);
    const vars = (message.variables ?? {}) as Record<string, string>;

    const url = `https://graph.facebook.com/${this.config.get('WHATSAPP_API_VERSION')}/${this.config.get('WHATSAPP_PHONE_NUMBER_ID')}/messages`;
    const to = message.toPhone.replace(/^\+/, '');
    // Free-form text is only accepted inside the 24-hour window opened by the patient's own message.
    const body = def.freeForm
      ? { messaging_product: 'whatsapp', to, type: 'text', text: { body: message.body.slice(0, 4096), preview_url: true } }
      : {
          messaging_product: 'whatsapp',
          to,
          type: 'template',
          template: {
            name: def.metaName,
            language: { code: def.language },
            components: [
              {
                type: 'body',
                parameters: def.params.map((p) => ({ type: 'text', text: (vars[p] ?? '-').slice(0, 1024) })),
              },
            ],
          },
        };

    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.config.get('WHATSAPP_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });

    const json = (await res.json().catch(() => ({}))) as GraphError & { messages?: Array<{ id: string }> };
    if (!res.ok) {
      const detail = json.error?.message ?? `HTTP ${res.status}`;
      // 429 and 5xx are transient; other 4xx (bad number, unapproved template, auth) will not fix themselves.
      if (res.status === 429 || res.status >= 500) throw new Error(`WhatsApp API: ${detail}`);
      throw new PermanentSendError(`WhatsApp API: ${detail}`);
    }

    const id = json.messages?.[0]?.id;
    if (!id) throw new Error('WhatsApp API returned no message id');
    this.logger.debug(`Sent ${message.template} to ${message.toPhone} (${id})`);
    return { providerMessageId: id };
  }
}

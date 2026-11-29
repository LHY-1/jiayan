import { Logger } from '@nestjs/common';
import { Automation, BindTrigger } from '@lark-apaas/fullstack-nestjs-core';

interface TaskHandlerArgs {
  attributes: {
    trigger: string;
    triggerID?: string;
    triggerType: 'record_change' | 'cron' | 'webhook';
    instanceID: string;
    startAt?: number;
  };
  content: {
    input: string;
  };
}

interface WebhookEvent {
  method?: string;
  body?: string;
}

interface FeishuChallengeBody {
  type?: string;
  challenge?: string;
  token?: string;
}

/**
 * 飞书事件订阅 webhook 接收器（最小验证版）。
 * 当前仅处理飞书 URL 验证握手（url_verification），原样回 challenge。
 * 确认握手通过后，再扩展为处理 im.message.receive_v1 消息事件。
 */
@Automation()
export class FeishuEventAutomation {
  private readonly logger = new Logger(FeishuEventAutomation.name);

  @BindTrigger('feishu-event-test')
  async handleFeishuEvent(event: TaskHandlerArgs) {
    this.logger.log('feishu webhook received');
    let webhookEvent: WebhookEvent;
    try {
      webhookEvent = JSON.parse(event.content.input) as WebhookEvent;
    } catch (err) {
      this.logger.error(`input parse failed: ${JSON.stringify(err)}`);
      return { ok: false };
    }
    const bodyStr = webhookEvent.body ?? '';
    let bodyObj: FeishuChallengeBody = {};
    try {
      bodyObj = JSON.parse(bodyStr) as FeishuChallengeBody;
    } catch {
      // 非 JSON body，忽略
    }
    if (bodyObj.type === 'url_verification' && bodyObj.challenge) {
      this.logger.log(`challenge handshake: ${bodyObj.challenge}`);
      return { challenge: bodyObj.challenge };
    }
    return { ok: true };
  }
}

import { Module } from '@nestjs/common';
import { FeishuEventAutomation } from './feishu-event.automation';

@Module({
  providers: [FeishuEventAutomation],
})
export class FeishuEventModule {}

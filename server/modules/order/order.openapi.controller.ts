import { Controller, Post, Body, Req } from '@nestjs/common';
import type { Request } from 'express';
import { OrderService } from './order.service';
import type { Order, CreateOrderOpenApiDto } from '@shared/api.interface';

/**
 * 订单对外开放接口（API Key 鉴权，供飞书智能体作为工具调用）。
 * 下单复用 OrderService.create —— 内部会用 customerFeishuId 给点单人发飞书"下单成功"通知。
 */
@Controller('openapi/orders')
export class OpenApiOrdersController {
  constructor(private readonly orderService: OrderService) {}

  private getBaseUrl(req: Request): string {
    const host = req.get('x-forwarded-host') || req.get('host') || '';
    const proto = (req.get('x-forwarded-proto') || 'https').split(',')[0].trim();
    const basePath = (process.env.CLIENT_BASE_PATH || '').replace(/\/+$/, '');
    return `${proto}://${host}${basePath}`;
  }

  @Post()
  async create(
    @Body() dto: CreateOrderOpenApiDto,
    @Req() req: Request,
  ): Promise<Order> {
    const baseUrl = this.getBaseUrl(req);
    return this.orderService.create(
      { items: dto.items },
      dto.customerFeishuId,
      dto.customerName ?? '',
      baseUrl,
    );
  }
}

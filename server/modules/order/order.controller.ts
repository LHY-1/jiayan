import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import type { Request } from 'express';
import { OrderService } from './order.service';
import { ChefService } from '../chef/chef.service';
import type {
  Order,
  OrderListResponse,
  OrderStatus,
  CreateOrderDto,
  UpdateOrderStatusDto,
} from '@shared/api.interface';

@Controller('api/orders')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly chefService: ChefService,
  ) {}

  private getBaseUrl(req: Request): string {
    const host = req.get('x-forwarded-host') || req.get('host') || '';
    const proto = (req.get('x-forwarded-proto') || 'https').split(',')[0].trim();
    const basePath = (process.env.CLIENT_BASE_PATH || '').replace(/\/+$/, '');
    return `${proto}://${host}${basePath}`;
  }

  private async checkChef(req: Request): Promise<{ userId: string; isChef: boolean }> {
    const userId = req.userContext?.userId ?? '';
    const chef = userId ? await this.chefService.findByUserId(userId) : null;
    return { userId, isChef: chef?.enabled === true };
  }

  @Post()
  async create(@Body() dto: CreateOrderDto, @Req() req: Request): Promise<Order> {
    const userId = req.userContext?.userId ?? '';
    const userName = req.userContext?.userName ?? '';
    const baseUrl = this.getBaseUrl(req);
    return this.orderService.create(dto, userId, userName, baseUrl);
  }

  @Get()
  async list(@Query('status') status: string, @Req() req: Request): Promise<OrderListResponse> {
    const { userId, isChef } = await this.checkChef(req);
    const items: Order[] = await this.orderService.findAll(
      status as OrderStatus | undefined,
      userId,
      isChef,
    );
    return { items };
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Req() req: Request): Promise<Order> {
    const { userId, isChef } = await this.checkChef(req);
    return this.orderService.findOne(id, userId, isChef);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @Req() req: Request,
  ): Promise<Order> {
    const { userId, isChef } = await this.checkChef(req);
    if (!isChef) throw new ForbiddenException('只有厨师才能操作订单状态');
    const baseUrl = this.getBaseUrl(req);
    return this.orderService.updateStatus(id, dto.status, baseUrl);
  }

  @Patch(':id/items/:dishId/done')
  async markDishDone(
    @Param('id') id: string,
    @Param('dishId') dishId: string,
    @Req() req: Request,
  ): Promise<Order> {
    const { userId, isChef } = await this.checkChef(req);
    if (!isChef) throw new ForbiddenException('只有厨师才能操作订单状态');
    const baseUrl = this.getBaseUrl(req);
    return this.orderService.markDishDone(id, dishId, baseUrl);
  }

  @Delete()
  async deleteAll(@Req() req: Request): Promise<{ ok: boolean; deleted: number }> {
    const { isChef } = await this.checkChef(req);
    if (!isChef) throw new ForbiddenException('只有厨师才能清空订单');
    const deleted = await this.orderService.deleteAll();
    return { ok: true, deleted };
  }
}

import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { eq, desc, and } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { foodOrder, dish } from '@server/database/schema';
import { ChefService } from '../chef/chef.service';
import type {
  Order,
  OrderItem,
  OrderStatus,
  CreateOrderDto,
} from '@shared/api.interface';
import { NotificationService } from './notification.service';

@Injectable()
export class OrderService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly notificationService: NotificationService,
    private readonly chefService: ChefService,
  ) {}

  async create(dto: CreateOrderDto, customerUserId: string, customerName: string, baseUrl: string): Promise<Order> {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('订单菜品不能为空');
    }

    const dishIds = dto.items.map((item) => item.dishId);
    const dishRows = await this.db.select().from(dish);
    const dishMap = new Map(dishRows.map((d) => [d.id, d]));

    const items: OrderItem[] = dto.items.map((item) => {
      const d = dishMap.get(item.dishId);
      if (!d) throw new BadRequestException(`菜品不存在: ${item.dishId}`);
      return {
        dishId: d.id,
        name: d.name,
        price: Number(d.price),
        qty: item.qty,
        status: 'pending' as const,
      };
    });

    const totalAmount = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    const totalQuantity = items.reduce((sum, it) => sum + it.qty, 0);

    const inserted = await this.db
      .insert(foodOrder)
      .values({
        customerName: customerName || '匿名用户',
        customerFeishuId: customerUserId,
        chefFeishuId: '',
        totalAmount: String(totalAmount),
        totalQuantity,
        status: 'pending',
        items: items as unknown as typeof foodOrder.$inferInsert['items'],
      })
      .returning();

    const order = this.toDto(inserted[0]);

    // 查询所有启用的厨师，用于通知
    const chefs = await this.chefService.findEnabled();
    const chefIds = chefs.map((c) => c.userId).filter(Boolean);

    this.notificationService.notifyOrderCreated(order, chefIds, baseUrl).catch(() => {
      // 通知失败不阻塞订单流程
    });

    return order;
  }

  async findAll(status: OrderStatus | undefined, userId: string, isChef: boolean): Promise<Order[]> {
    const conditions = [];
    if (status) conditions.push(eq(foodOrder.status, status));
    // 非厨师只能看到自己的订单
    if (!isChef && userId) conditions.push(eq(foodOrder.customerFeishuId, userId));

    const rows = conditions.length > 0
      ? await this.db
          .select()
          .from(foodOrder)
          .where(and(...conditions))
          .orderBy(desc(foodOrder.createdAt))
      : await this.db
          .select()
          .from(foodOrder)
          .orderBy(desc(foodOrder.createdAt));
    return rows.map((row) => this.toDto(row));
  }

  async findOne(id: string, userId?: string, isChef?: boolean): Promise<Order> {
    const rows = await this.db.select().from(foodOrder).where(eq(foodOrder.id, id)).limit(1);
    if (rows.length === 0) throw new NotFoundException('订单不存在');
    const order = this.toDto(rows[0]);
    // 非厨师只能查看自己的订单
    if (!isChef && userId && order.customerUserId !== userId) {
      throw new NotFoundException('订单不存在');
    }
    return order;
  }

  async deleteAll(): Promise<number> {
    const deleted = await this.db.delete(foodOrder).returning();
    return deleted.length;
  }

  async updateStatus(id: string, status: OrderStatus, baseUrl: string): Promise<Order> {
    const order = await this.findOne(id);

    if (status === 'cooking' && order.status !== 'pending') {
      throw new BadRequestException('只有待制作的订单才能开始制作');
    }
    if (status === 'done' && order.status !== 'cooking') {
      throw new BadRequestException('只有制作中的订单才能标记完成');
    }

    const patch: Partial<typeof foodOrder.$inferInsert> = { status };
    if (status === 'cooking') patch.startedAt = new Date();
    if (status === 'done') patch.doneAt = new Date();

    const updated = await this.db
      .update(foodOrder)
      .set(patch)
      .where(eq(foodOrder.id, id))
      .returning();

    if (updated.length === 0) throw new NotFoundException('订单不存在');

    const result = this.toDto(updated[0]);

    if (status === 'cooking') {
      this.notificationService.notifyOrderCooking(result, baseUrl).catch(() => {});
    } else if (status === 'done') {
      this.notificationService.notifyOrderDone(result, baseUrl).catch(() => {});
    }

    return result;
  }

  async markDishDone(id: string, dishId: string, baseUrl: string): Promise<Order> {
    const order = await this.findOne(id);

    if (order.status !== 'cooking') {
      throw new BadRequestException('只有制作中的订单才能标记菜品完成');
    }

    const targetItem = order.items.find((item) => item.dishId === dishId);
    if (!targetItem) {
      throw new BadRequestException('菜品不存在于该订单中');
    }
    if (targetItem.status === 'done') {
      throw new BadRequestException('该菜品已标记完成');
    }

    const items = order.items.map((item) => {
      if (item.dishId === dishId && item.status !== 'done') {
        return { ...item, status: 'done' as const };
      }
      return item;
    });

    const allDone = items.every((item) => item.status === 'done');

    const patch: Partial<typeof foodOrder.$inferInsert> = {
      items: items as unknown as typeof foodOrder.$inferInsert['items'],
    };
    if (allDone) {
      patch.status = 'done';
      patch.doneAt = new Date();
    }

    const updated = await this.db
      .update(foodOrder)
      .set(patch)
      .where(eq(foodOrder.id, id))
      .returning();

    const result = this.toDto(updated[0]);

    // 分开通知：非最后一道菜完成时通知点单人
    if (!allDone) {
      this.notificationService.notifyDishDone(result, targetItem, baseUrl).catch(() => {});
    }

    // 全部完成再通知（替代最后一道菜的单独通知）
    if (allDone) {
      this.notificationService.notifyOrderDone(result, baseUrl).catch(() => {});
    }

    return result;
  }

  private toDto(row: typeof foodOrder.$inferSelect): Order {
    const items = (row.items as unknown as OrderItem[]) ?? [];
    return {
      id: row.id,
      customerName: row.customerName,
      customerUserId: row.customerFeishuId ?? '',
      totalAmount: Number(row.totalAmount),
      totalQuantity: row.totalQuantity,
      status: row.status as OrderStatus,
      items,
      createdAt: row.createdAt.toISOString(),
      startedAt: row.startedAt ? row.startedAt.toISOString() : undefined,
      doneAt: row.doneAt ? row.doneAt.toISOString() : undefined,
    };
  }
}

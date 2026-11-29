import { Injectable, Logger } from '@nestjs/common';
import { CapabilityService } from '@lark-apaas/fullstack-nestjs-core';
import type { Order, OrderItem } from '@shared/api.interface';

const PLUGIN_INSTANCE_ID = 'feishu-order-notify';
const ACTION_KEY = 'send_feishu_message';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(private readonly capabilityService: CapabilityService) {}

  async notifyOrderCreated(order: Order, chefIds: string[], baseUrl: string): Promise<void> {
    const itemSummary = order.items
      .map((item) => `${item.name} ×${item.qty}`)
      .join('、');

    const orderUrl = `${baseUrl}/order/${order.id}`;
    const kitchenUrl = `${baseUrl}/kitchen`;

    // 1. 通知点单人（自己）—— 下单成功
    const userMsg = `【下单成功】订单号 #${order.id.slice(-6)}
您的订单已提交，正在等待厨师接单
菜品：${itemSummary}
共 ${order.totalQuantity} 件商品，合计 ¥${order.totalAmount}

👉 查看订单：${orderUrl}`;

    try {
      if (order.customerUserId) {
        await this.send([order.customerUserId], '✅ 下单成功', userMsg);
      }
    } catch (error) {
      this.logger.error(`通知用户失败: ${JSON.stringify(error)}`);
    }

    // 2. 通知厨师 —— 新订单
    const chefMsg = `【新订单提醒】订单号 #${order.id.slice(-6)}
顾客：${order.customerName}
菜品：${itemSummary}
金额：¥${order.totalAmount}
请及时处理

👉 进入厨师台：${kitchenUrl}`;

    try {
      if (chefIds.length > 0) {
        await this.send(chefIds, '🍳 新订单提醒', chefMsg);
      }
    } catch (error) {
      this.logger.error(`通知厨师失败: ${JSON.stringify(error)}`);
    }
  }

  async notifyOrderCooking(order: Order, baseUrl: string): Promise<void> {
    const orderUrl = `${baseUrl}/order/${order.id}`;
    const msg = `【制作中】订单号 #${order.id.slice(-6)}
厨师已开始为您制作，请耐心等待

👉 查看订单：${orderUrl}`;

    try {
      if (order.customerUserId) {
        await this.send([order.customerUserId], '👨‍🍳 订单制作中', msg);
      }
    } catch (error) {
      this.logger.error(`通知用户制作中失败: ${JSON.stringify(error)}`);
    }
  }

  async notifyDishDone(order: Order, dish: OrderItem, baseUrl: string): Promise<void> {
    const orderUrl = `${baseUrl}/order/${order.id}`;
    const msg = `【菜品已出餐】订单号 #${order.id.slice(-6)}
${dish.name} ×${dish.qty} 已制作完成

👉 查看订单：${orderUrl}`;

    try {
      if (order.customerUserId) {
        await this.send([order.customerUserId], '🍽️ 菜品已出餐', msg);
      }
    } catch (error) {
      this.logger.error(`通知用户菜品完成失败: ${JSON.stringify(error)}`);
    }
  }

  async notifyOrderDone(order: Order, baseUrl: string): Promise<void> {
    const orderUrl = `${baseUrl}/order/${order.id}`;
    const msg = `【订单全部完成】订单号 #${order.id.slice(-6)}
您的订单已全部制作完成，请前往取餐台取餐
取餐号：${order.id.slice(-4)}

👉 查看订单：${orderUrl}`;

    try {
      if (order.customerUserId) {
        await this.send([order.customerUserId], '🎉 订单全部完成', msg);
      }
    } catch (error) {
      this.logger.error(`通知用户全部完成失败: ${JSON.stringify(error)}`);
    }
  }

  private async send(receiverIds: string[], title: string, content: string): Promise<boolean> {
    const result = (await this.capabilityService
      .load(PLUGIN_INSTANCE_ID)
      .call(ACTION_KEY, { receiverIds, title, content })) as { success: boolean };
    return result.success;
  }
}

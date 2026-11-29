import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  Order,
  OrderListResponse,
  CreateOrderDto,
  UpdateOrderStatusDto,
  OrderStatus,
} from '@shared/api.interface';

export async function createOrder(dto: CreateOrderDto): Promise<Order> {
  const { data } = await axiosForBackend.post<Order>('/api/orders', dto);
  return data;
}

export async function getOrders(status?: OrderStatus): Promise<Order[]> {
  const url = status ? `/api/orders?status=${status}` : '/api/orders';
  const { data } = await axiosForBackend.get<OrderListResponse>(url);
  return data.items;
}

export async function getOrder(id: string): Promise<Order> {
  const { data } = await axiosForBackend.get<Order>(`/api/orders/${id}`);
  return data;
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  const dto: UpdateOrderStatusDto = { status };
  const { data } = await axiosForBackend.patch<Order>(`/api/orders/${id}/status`, dto);
  return data;
}

export async function markDishDone(orderId: string, dishId: string): Promise<Order> {
  const { data } = await axiosForBackend.patch<Order>(`/api/orders/${orderId}/items/${dishId}/done`);
  return data;
}

export async function deleteAllOrders(): Promise<{ ok: boolean; deleted: number }> {
  const { data } = await axiosForBackend.delete('/api/orders');
  return data;
}

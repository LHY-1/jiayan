export interface Dish {
  id: string;
  name: string;
  category: string;
  price: number;
  tag: string;
  emoji: string;
  description: string;
  imageUrl?: string;
}

export type ItemStatus = 'pending' | 'done';

export interface OrderItem {
  dishId: string;
  name: string;
  price: number;
  qty: number;
  status: ItemStatus;
}

export type OrderStatus = 'pending' | 'cooking' | 'done';

export interface Order {
  id: string;
  customerName: string;
  customerUserId: string;
  totalAmount: number;
  totalQuantity: number;
  status: OrderStatus;
  items: OrderItem[];
  createdAt: string;
  startedAt?: string;
  doneAt?: string;
}

export interface CreateOrderDto {
  items: { dishId: string; qty: number }[];
}

/** /openapi 下单接口入参：带点单人飞书 ID（用于下单成功通知） */
export interface CreateOrderOpenApiDto {
  items: { dishId: string; qty: number }[];
  customerFeishuId: string;
  customerName?: string;
}

/** /openapi 菜单接口返回的精简菜品（去掉会过期的签名图 URL） */
export interface OpenApiDish {
  id: string;
  name: string;
  category: string;
  price: number;
  tag: string;
  emoji: string;
  description: string;
}

export interface OpenApiDishListResponse {
  items: OpenApiDish[];
}

export interface UpdateOrderStatusDto {
  status: OrderStatus;
}

export interface OrderListResponse {
  items: Order[];
}

export interface DishListResponse {
  items: Dish[];
}

export interface CreateDishDto {
  name: string;
  category: string;
  price: number;
  tag?: string;
  emoji?: string;
  description?: string;
}

export interface UpdateDishDto {
  name?: string;
  category?: string;
  price?: number;
  tag?: string;
  emoji?: string;
  description?: string;
}

export interface Chef {
  id: string;
  userId: string;
  name: string;
  enabled: boolean;
}

export interface ChefListResponse {
  items: Chef[];
}

export interface CreateChefDto {
  userId: string;
  name: string;
}

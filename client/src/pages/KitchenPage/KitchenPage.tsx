import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders, updateOrderStatus, markDishDone } from '@/api/order';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import type { Order, OrderStatus, OrderItem } from '@shared/api.interface';

const COLUMNS: { status: OrderStatus; label: string; color: string }[] = [
  { status: 'pending', label: '待制作', color: 'bg-amber-500' },
  { status: 'cooking', label: '制作中', color: 'bg-blue-500' },
  { status: 'done', label: '已完成', color: 'bg-green-500' },
];

function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function KitchenPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await getOrders();
      setOrders(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  useAutoRefresh(loadOrders, 10000);

  const handleStartCooking = async (id: string) => {
    try {
      const updated = await updateOrderStatus(id, 'cooking');
      setOrders(prev => prev.map(o => (o.id === id ? updated : o)));
      toast.success('已开始制作');
    } catch {
      toast.error('操作失败，请重试');
    }
  };

  const handleDishDone = async (orderId: string, dish: OrderItem, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const updated = await markDishDone(orderId, dish.dishId);
      setOrders(prev => prev.map(o => (o.id === orderId ? updated : o)));
      if (updated.status === 'done') {
        toast.success('订单全部出餐');
      } else {
        toast.success(`${dish.name} 已出餐`);
      }
    } catch (err: any) {
      toast.error(err?.message || '操作失败');
    }
  };

  const getOrdersByStatus = (status: OrderStatus) =>
    orders.filter(o => o.status === status);

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <h1 className="text-lg font-bold">厨师工作台</h1>
        <Button variant="ghost" size="sm" onClick={loadOrders}>
          刷新
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center flex-1 text-muted-foreground">
          加载中...
        </div>
      ) : (
        <div className="flex-1 overflow-x-auto">
          <div className="flex gap-3 px-4 py-3 min-w-full md:min-w-0 md:grid md:grid-cols-3">
            {COLUMNS.map(col => (
              <div key={col.status} className="flex-shrink-0 w-72 md:w-auto">
                <div className="flex items-center gap-2 mb-3">
                  <div className={`w-3 h-3 rounded-full ${col.color}`} />
                  <span className="font-semibold">{col.label}</span>
                  <Badge variant="secondary" className="text-xs">
                    {getOrdersByStatus(col.status).length}
                  </Badge>
                </div>
                <div className="space-y-3">
                  {getOrdersByStatus(col.status).length === 0 && (
                    <div className="text-center py-8 text-muted-foreground text-sm border-2 border-dashed border-border rounded-lg">
                      暂无订单
                    </div>
                  )}
                  {getOrdersByStatus(col.status).map(order => {
                    const doneCount = order.items.filter(i => i.status === 'done').length;
                    return (
                      <Card
                        key={order.id}
                        className="p-3 cursor-pointer hover:shadow-md transition-shadow"
                        onClick={() => navigate(`/order/${order.id}`)}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-bold">
                            #{order.id.slice(-6)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {formatTime(order.createdAt)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground mb-2">
                          {order.customerName}
                        </div>
                        <div className="space-y-1 mb-3">
                          {order.items.map(item => (
                            <div
                              key={item.dishId}
                              className={`flex items-center justify-between text-sm rounded px-2 py-1 ${
                                item.status === 'done'
                                  ? 'bg-green-50 text-muted-foreground'
                                  : 'bg-amber-50'
                              }`}
                            >
                              <span className="truncate flex-1">{item.name}</span>
                              <span className="text-muted-foreground ml-2">×{item.qty}</span>
                              {col.status === 'cooking' && item.status !== 'done' && (
                                <Button
                                  size="sm"
                                  className="h-6 ml-2 px-2 text-xs"
                                  onClick={(e) => handleDishDone(order.id, item, e)}
                                >
                                  完成
                                </Button>
                              )}
                              {item.status === 'done' && (
                                <span className="text-xs text-green-600 ml-2">✓</span>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-sm pt-2 border-t">
                          <span className="font-bold">¥{order.totalAmount}</span>
                          {col.status === 'cooking' && (
                            <span className="text-xs text-muted-foreground">
                              {doneCount}/{order.items.length} 已出餐
                            </span>
                          )}
                          {col.status === 'pending' && (
                            <Button
                              size="sm"
                              onClick={e => {
                                e.stopPropagation();
                                handleStartCooking(order.id);
                              }}
                            >
                              开始制作
                            </Button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

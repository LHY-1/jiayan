import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders } from '@/api/order';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Order, OrderStatus } from '@shared/api.interface';

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: '待制作',
  cooking: '制作中',
  done: '已完成',
};

const STATUS_VARIANT: Record<OrderStatus, 'default' | 'secondary' | 'outline'> = {
  pending: 'secondary',
  cooking: 'default',
  done: 'outline',
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function OrdersPage() {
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

  useAutoRefresh(loadOrders, 15000);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen text-muted-foreground">
        加载中...
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <div className="text-6xl">📋</div>
        <p className="text-muted-foreground">暂无订单记录</p>
        <Button onClick={() => navigate('/')}>去点单</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <h1 className="text-lg font-bold">订单记录</h1>
        <Button variant="ghost" size="sm" onClick={loadOrders}>
          刷新
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {orders.map(order => (
          <Card
            key={order.id}
            className="p-4 cursor-pointer hover:shadow-md transition-shadow"
            onClick={() => navigate(`/order/${order.id}`)}
          >
            <div className="flex items-center justify-between mb-2">
              <div>
                <span className="text-sm font-medium">{order.customerName}</span>
                <span className="text-xs text-muted-foreground ml-2">
                  {formatTime(order.createdAt)}
                </span>
              </div>
              <Badge variant={STATUS_VARIANT[order.status]}>
                {STATUS_LABEL[order.status]}
              </Badge>
            </div>
            <div className="space-y-1">
              {order.items.slice(0, 3).map(item => (
                <div key={item.dishId} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate">{item.name}</span>
                  <span className="text-muted-foreground">×{item.qty}</span>
                  <span>¥{item.price * item.qty}</span>
                </div>
              ))}
              {order.items.length > 3 && (
                <div className="text-xs text-muted-foreground">
                  还有 {order.items.length - 3} 道...
                </div>
              )}
            </div>
            <div className="flex items-center justify-between mt-3 pt-2 border-t">
              <span className="text-sm font-bold">
                共 {order.totalQuantity} 道 · ¥{order.totalAmount}
              </span>
              <span className="text-xs text-muted-foreground">
                订单号 #{order.id.slice(-6)}
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

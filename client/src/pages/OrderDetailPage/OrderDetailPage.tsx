import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getOrder } from '@/api/order';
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

function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const data = await getOrder(id);
      setOrder(data);
    } catch {
      // 错误处理
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useAutoRefresh(load, 10000);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen text-muted-foreground">
        加载中...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <p className="text-muted-foreground">订单不存在</p>
        <Button onClick={() => navigate('/orders')}>返回订单列表</Button>
      </div>
    );
  }

  const timeline: { status: OrderStatus; label: string; time: string | null }[] = [
    { status: 'pending', label: '订单提交', time: order.createdAt },
    { status: 'cooking', label: '开始制作', time: order.startedAt || null },
    { status: 'done', label: '制作完成', time: order.doneAt || null },
  ];

  const currentIndex = timeline.findIndex(t => t.status === order.status);
  const doneCount = order.items.filter(i => i.status === 'done').length;

  return (
    <div className="flex flex-col h-screen">
      <div className="px-4 py-3 border-b flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          ←
        </Button>
        <h1 className="text-lg font-bold">订单详情</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-sm text-muted-foreground">订单号</div>
              <div className="font-mono font-bold text-lg">#{order.id.slice(-8)}</div>
            </div>
            <Badge
              variant={
                order.status === 'done'
                  ? 'default'
                  : order.status === 'cooking'
                    ? 'secondary'
                    : 'outline'
              }
            >
              {STATUS_LABEL[order.status]}
            </Badge>
          </div>
          <div className="text-sm text-muted-foreground">
            下单时间：{formatTime(order.createdAt)}
          </div>
          <div className="text-sm text-muted-foreground">下单人：{order.customerName}</div>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold mb-3">状态时间线</h3>
          <div className="space-y-3">
            {timeline.map((item, idx) => {
              const completed =
                idx <= currentIndex ||
                (idx <= 1 && order.status === 'cooking') ||
                (idx <= 2 && order.status === 'done');
              const active = item.status === order.status;
              return (
                <div key={item.status} className="flex items-start gap-3">
                  <div
                    className={`w-3 h-3 rounded-full mt-1.5 flex-shrink-0 ${
                      active
                        ? 'bg-primary ring-4 ring-primary/20'
                        : completed
                          ? 'bg-green-500'
                          : 'bg-muted-foreground/30'
                    }`}
                  />
                  <div className="flex-1">
                    <div className={`font-medium ${active ? 'text-primary' : ''}`}>
                      {item.label}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.time ? formatTime(item.time) : '待处理'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">菜品明细</h3>
            {order.status === 'cooking' && (
              <span className="text-xs text-muted-foreground">
                {doneCount}/{order.items.length} 已出餐
              </span>
            )}
          </div>
          <div className="space-y-2">
            {order.items.map(item => (
              <div
                key={item.dishId}
                className={`flex items-center justify-between py-1 px-2 rounded ${
                  item.status === 'done' ? 'bg-green-50' : ''
                }`}
              >
                <div className="flex-1">
                  <div className={`text-sm ${item.status === 'done' ? 'text-muted-foreground' : ''}`}>
                    {item.name}
                  </div>
                  <div className="text-xs text-muted-foreground">¥{item.price}/份</div>
                </div>
                <div className="flex items-center gap-2">
                  {item.status === 'done' && (
                    <span className="text-xs text-green-600">✓ 已出餐</span>
                  )}
                  <div className="text-right">
                    <div className="text-sm">×{item.qty}</div>
                    <div className="text-sm font-medium">¥{item.price * item.qty}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-3 mt-3 border-t font-bold">
            <span>合计（{order.totalQuantity} 道）</span>
            <span className="text-red-600 text-lg">¥{order.totalAmount}</span>
          </div>
        </Card>
      </div>
    </div>
  );
}

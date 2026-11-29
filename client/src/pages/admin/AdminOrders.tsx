import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getOrders, updateOrderStatus, deleteAllOrders } from '@/api/order';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import type { Order, OrderStatus } from '@shared/api.interface';

const STATUS_TABS: { key: OrderStatus | 'all'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待制作' },
  { key: 'cooking', label: '制作中' },
  { key: 'done', label: '已完成' },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: '待制作',
  cooking: '制作中',
  done: '已完成',
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminOrders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<OrderStatus | 'all'>('all');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const status = activeTab === 'all' ? undefined : activeTab;
      const data = await getOrders(status);
      setOrders(data);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useAutoRefresh(loadOrders, 10000);

  const handleStatusChange = async (id: string, status: OrderStatus) => {
    try {
      const updated = await updateOrderStatus(id, status);
      setOrders(prev => prev.map(o => (o.id === id ? updated : o)));
      toast.success(`已${status === 'cooking' ? '开始制作' : '标记完成'}`);
    } catch {
      toast.error('操作失败');
    }
  };

  const handleClearAll = async () => {
    try {
      const result = await deleteAllOrders();
      setOrders([]);
      toast.success(`已清空 ${result.deleted} 条订单`);
    } catch {
      toast.error('清空失败');
    }
  };

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">订单管理</h2>
        {orders.length > 0 && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" className="text-red-600 border-red-200 hover:bg-red-50">
                清空全部
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>确认清空全部订单？</AlertDialogTitle>
                <AlertDialogDescription>
                  将删除全部 {orders.length} 条订单记录，此操作不可撤销。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 hover:bg-red-700"
                  onClick={handleClearAll}
                >
                  确认清空
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {STATUS_TABS.map(tab => (
          <Button
            key={tab.key}
            variant={activeTab === tab.key ? 'default' : 'outline'}
            size="sm"
            className="shrink-0"
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground text-center py-8">加载中...</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">暂无订单</p>
      ) : (
        <div className="space-y-3">
          {orders.map(order => {
            const doneCount = order.items.filter(i => i.status === 'done').length;
            return (
              <Card
                key={order.id}
                className="p-3 cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => navigate(`/order/${order.id}`)}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold">#{order.id.slice(-6)}</span>
                  <Badge variant={order.status === 'done' ? 'default' : order.status === 'cooking' ? 'secondary' : 'outline'}>
                    {STATUS_LABEL[order.status]}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mb-2">
                  {order.customerName} · {formatTime(order.createdAt)}
                </div>
                <div className="space-y-0.5 mb-2">
                  {order.items.map(item => (
                    <div key={item.dishId} className="flex items-center justify-between text-sm">
                      <span className={item.status === 'done' ? 'text-muted-foreground' : ''}>
                        {item.name}
                      </span>
                      <span className="text-muted-foreground">×{item.qty}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2 border-t">
                  <span className="font-bold text-sm">¥{order.totalAmount}</span>
                  <div className="flex gap-2">
                    {order.status === 'pending' && (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusChange(order.id, 'cooking');
                        }}
                      >
                        开始制作
                      </Button>
                    )}
                    {order.status === 'cooking' && (
                      <span className="text-xs text-muted-foreground">
                        {doneCount}/{order.items.length} 已出餐
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

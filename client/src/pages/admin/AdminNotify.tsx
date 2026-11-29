import { useState, useEffect } from 'react';
import { getOrders } from '@/api/order';
import { getDishes } from '@/api/menu';
import { getChefs } from '@/api/chef';
import { Card } from '@/components/ui/card';
import type { Order, Dish, Chef } from '@shared/api.interface';

export default function AdminNotify() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [chefs, setChefs] = useState<Chef[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getOrders(), getDishes(), getChefs()])
      .then(([o, d, c]) => {
        setOrders(o);
        setDishes(d);
        setChefs(c);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="p-4">
        <p className="text-sm text-muted-foreground text-center py-8">加载中...</p>
      </div>
    );
  }

  const pending = orders.filter(o => o.status === 'pending');
  const cooking = orders.filter(o => o.status === 'cooking');
  const done = orders.filter(o => o.status === 'done');
  const totalRevenue = done.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalQuantity = orders.reduce((sum, o) => sum + o.totalQuantity, 0);

  // 菜品热度统计
  const dishCount = new Map<string, { name: string; qty: number }>();
  for (const order of orders) {
    for (const item of order.items) {
      const existing = dishCount.get(item.dishId);
      if (existing) {
        existing.qty += item.qty;
      } else {
        dishCount.set(item.dishId, { name: item.name, qty: item.qty });
      }
    }
  }
  const topDishes = Array.from(dishCount.values()).sort((a, b) => b.qty - a.qty).slice(0, 5);

  const stats = [
    { label: '总订单', value: orders.length, icon: '📋', color: 'text-blue-600' },
    { label: '待制作', value: pending.length, icon: '⏳', color: 'text-amber-600' },
    { label: '制作中', value: cooking.length, icon: '👨‍🍳', color: 'text-purple-600' },
    { label: '已完成', value: done.length, icon: '✅', color: 'text-green-600' },
  ];

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-lg font-bold">数据概览</h2>

      <div className="grid grid-cols-2 gap-3">
        {stats.map(s => (
          <Card key={s.label} className="p-4 flex items-center gap-3">
            <span className="text-2xl">{s.icon}</span>
            <div>
              <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.label}</div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm text-muted-foreground">已完成订单总收入</div>
            <div className="text-2xl font-bold text-red-600">¥{totalRevenue.toFixed(0)}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-muted-foreground">总份数</div>
            <div className="text-2xl font-bold">{totalQuantity}</div>
          </div>
        </div>
      </Card>

      <Card className="p-4 space-y-2">
        <h3 className="font-semibold text-sm">菜品热度 TOP 5</h3>
        {topDishes.length === 0 ? (
          <p className="text-xs text-muted-foreground">暂无数据</p>
        ) : (
          <div className="space-y-1.5">
            {topDishes.map((dish, i) => (
              <div key={dish.name} className="flex items-center gap-2 text-sm">
                <span className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold">
                  {i + 1}
                </span>
                <span className="flex-1 truncate">{dish.name}</span>
                <span className="text-muted-foreground">×{dish.qty}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4 space-y-2">
        <h3 className="font-semibold text-sm">基础信息</h3>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">菜品总数</span>
          <span className="font-medium">{dishes.length} 道</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">厨师人数</span>
          <span className="font-medium">{chefs.filter(c => c.enabled).length} / {chefs.length} 人</span>
        </div>
      </Card>
    </div>
  );
}

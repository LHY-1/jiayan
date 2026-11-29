import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '@/store/useCart';
import { clearCart } from '@/store/storage';
import { createOrder } from '@/api/order';
import { useCurrentUserProfile } from '@lark-apaas/client-toolkit/hooks/useCurrentUserProfile';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { logger } from '@lark-apaas/client-toolkit/logger';

export default function CartPage() {
  const { cart, updateQty, remove, total, totalQty } = useCart();
  const navigate = useNavigate();
  const userInfo = useCurrentUserProfile();
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const customerName = userInfo?.name || '';

  const handleSubmit = async () => {
    if (cart.length === 0) return;

    setSubmitting(true);
    try {
      const order = await createOrder({
        items: cart.map(item => ({ dishId: item.dishId, qty: item.qty })),
      });
      clearCart();
      setSubmitted(order.id);
      toast.success('下单成功，飞书通知已发送');
    } catch (err) {
      toast.error('下单失败，请重试');
      logger.error(String(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex flex-col items-center justify-center min-h-full gap-4 p-4">
        <div className="text-6xl">✅</div>
        <h2 className="text-xl font-bold">下单成功</h2>
        <p className="text-muted-foreground text-center">
          共 {totalQty} 道菜，合计 ¥{total}
          <br />
          飞书通知已发送至厨师和您
        </p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate('/orders')}>
            查看订单
          </Button>
          <Button onClick={() => navigate('/')}>继续点单</Button>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-full gap-4 p-4">
        <div className="text-6xl">🛒</div>
        <p className="text-muted-foreground">购物车是空的</p>
        <Button onClick={() => navigate('/')}>去点单</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b">
        <h1 className="text-lg font-bold">确认订单</h1>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2">
        {cart.map(item => (
          <Card key={item.dishId} className="flex items-center gap-3 p-3">
            <div className="text-3xl w-10 h-10 flex items-center justify-center">
              {item.emoji}
            </div>
            <div className="flex-1">
              <div className="font-medium text-sm">{item.name}</div>
              <div className="text-xs text-muted-foreground">¥{item.price}/份</div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-7 p-0"
                onClick={() => updateQty(item.dishId, item.qty - 1)}
              >
                −
              </Button>
              <span className="w-6 text-center text-sm">{item.qty}</span>
              <Button
                size="sm"
                variant="outline"
                className="h-7 w-7 p-0"
                onClick={() => updateQty(item.dishId, item.qty + 1)}
              >
                +
              </Button>
            </div>
            <div className="text-right w-16">
              <div className="text-sm font-bold text-red-600">¥{item.price * item.qty}</div>
              <button
                className="text-xs text-muted-foreground hover:text-red-500"
                onClick={() => remove(item.dishId)}
              >
                删除
              </button>
            </div>
          </Card>
        ))}
      </div>

      <div className="px-4 py-3 space-y-3 border-t">
        <div>
          <label className="text-sm font-medium">下单人</label>
          <div className="mt-1 h-10 flex items-center px-3 rounded-md border bg-muted/50 text-sm">
            {customerName || '加载中...'}
          </div>
        </div>
        <div>
          <label className="text-sm font-medium">备注</label>
          <Textarea
            placeholder="有什么特殊要求？"
            value={note}
            onChange={e => setNote(e.target.value)}
            className="mt-1"
            rows={2}
          />
        </div>
      </div>

      <div className="border-t px-4 py-3 flex items-center justify-between">
        <div>
          <span className="text-sm text-muted-foreground">共 {totalQty} 道</span>
          <span className="ml-3 text-xl font-bold text-red-600">¥{total}</span>
        </div>
        <Button onClick={handleSubmit} disabled={submitting} className="px-8">
          {submitting ? '提交中...' : '提交订单'}
        </Button>
      </div>
    </div>
  );
}

import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '@/store/useCart';
import { getDishes } from '@/api/menu';
import { categories } from '@/data/menu';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Dish } from '@shared/api.interface';

export default function MenuPage() {
  const { add, totalQty, total } = useCart();
  const navigate = useNavigate();
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const load = async () => {
      try {
        const data = await getDishes(activeCat === 'all' ? undefined : activeCat);
        if (!cancelled) setDishes(data);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [activeCat]);

  const filtered = useMemo(() => {
    if (!search) return dishes;
    return dishes.filter(
      d => d.name.includes(search) || d.description.includes(search),
    );
  }, [dishes, search]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-2">
        <Input
          placeholder="搜索菜品"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="h-10"
        />
      </div>

      <div className="flex gap-2 px-4 pb-3 overflow-x-auto">
        {categories.map(cat => (
          <Button
            key={cat.key}
            variant={activeCat === cat.key ? 'default' : 'outline'}
            size="sm"
            className="shrink-0"
            onClick={() => setActiveCat(cat.key)}
          >
            {cat.name}
          </Button>
        ))}
      </div>

      <ScrollArea className="flex-1 min-h-0 px-4">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            加载中...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-24">
            {filtered.map(dish => (
              <Card
                key={dish.id}
                className="flex items-center gap-3 p-3 hover:shadow-md transition-shadow"
              >
                <div className="flex-shrink-0 w-14 h-14 flex items-center justify-center bg-muted rounded-xl overflow-hidden">
                  {dish.imageUrl ? (
                    <img src={dish.imageUrl} alt={dish.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-4xl">{dish.emoji}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-sm truncate min-w-0 flex-1">{dish.name}</span>
                    <Badge variant="secondary" className="text-xs shrink-0">
                      {dish.tag}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {dish.description}
                  </p>
                  <div className="flex items-center justify-between mt-1.5">
                    <span className="text-red-600 font-bold">¥{dish.price}</span>
                    <Button size="sm" className="h-7 px-2" onClick={() => add(dish)}>
                      加入
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
            {filtered.length === 0 && !loading && (
              <div className="col-span-full text-center py-12 text-muted-foreground">
                没有找到匹配的菜品
              </div>
            )}
          </div>
        )}
      </ScrollArea>

      {totalQty > 0 && (
        <div className="border-t bg-white px-4 py-3 flex items-center justify-between sticky bottom-0">
          <div>
            <span className="text-sm text-muted-foreground">共 {totalQty} 道</span>
            <span className="ml-3 text-xl font-bold text-red-600">¥{total}</span>
          </div>
          <Button onClick={() => navigate('/cart')}>去结算</Button>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { getMyChefStatus } from '@/api/chef';

const baseNavItems = [
  { path: '/', label: '菜单', icon: '🍽️' },
  { path: '/cart', label: '购物车', icon: '🛒' },
  { path: '/orders', label: '订单', icon: '📋' },
];

const chefExtraNav = [
  { path: '/kitchen', label: '厨师台', icon: '👨‍🍳' },
  { path: '/admin', label: '管理', icon: '⚙️' },
];

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isChef, setIsChef] = useState(false);

  useEffect(() => {
    getMyChefStatus()
      .then((res) => setIsChef(res.isChef))
      .catch(() => setIsChef(false));
  }, []);

  const showNav = !location.pathname.startsWith('/order/');
  const navItems = isChef ? [...baseNavItems, ...chefExtraNav] : baseNavItems;

  return (
    <div className="flex flex-col h-screen max-w-md mx-auto bg-background">
      <div className="flex-1 overflow-hidden">
        <Outlet />
      </div>
      {showNav && (
        <nav className="border-t flex justify-around items-center h-14 bg-white">
          {navItems.map(item => {
            const active = location.pathname === item.path;
            return (
              <Button
                key={item.path}
                variant="ghost"
                className={`flex-col h-full rounded-none flex-1 ${active ? 'text-red-600' : 'text-muted-foreground'}`}
                onClick={() => navigate(item.path)}
              >
                <span className="text-xl">{item.icon}</span>
                <span className="text-xs">{item.label}</span>
              </Button>
            );
          })}
        </nav>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getMyChefStatus } from '@/api/chef';

const adminNavItems = [
  { path: '/admin', label: '订单管理', icon: '📋', end: true },
  { path: '/admin/dishes', label: '菜品管理', icon: '🍽️' },
  { path: '/admin/chef', label: '厨师设置', icon: '👨‍🍳' },
  { path: '/admin/notify', label: '数据概览', icon: '📊' },
];

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [isChef, setIsChef] = useState(false);

  useEffect(() => {
    getMyChefStatus()
      .then((res) => {
        setIsChef(res.isChef);
        if (!res.isChef) navigate('/', { replace: true });
      })
      .catch(() => navigate('/', { replace: true }))
      .finally(() => setChecking(false));
  }, [navigate]);

  if (checking || !isChef) {
    return (
      <div className="flex items-center justify-center h-screen text-muted-foreground text-sm">
        验证权限中...
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[100dvh] max-w-md mx-auto bg-background overflow-hidden">
      {/* 顶部标题栏 */}
      <div className="border-b px-4 py-3 flex items-center justify-between bg-white shrink-0">
        <div className="flex items-center gap-2">
          <button
            className="text-muted-foreground text-sm"
            onClick={() => navigate('/')}
          >
            ‹ 返回
          </button>
          <span className="font-bold text-base ml-2">管理后台</span>
        </div>
      </div>

      {/* 侧栏导航（横向） */}
      <div className="border-b bg-white shrink-0">
        <div className="flex overflow-x-auto">
          {adminNavItems.map(item => {
            const active = item.end
              ? location.pathname === item.path
              : location.pathname.startsWith(item.path);
            return (
              <button
                key={item.path}
                className={`flex items-center gap-1 px-4 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-red-600 text-red-600 font-medium'
                    : 'border-transparent text-muted-foreground'
                }`}
                onClick={() => navigate(item.path)}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 内容区 */}
      <div className="flex-1 overflow-y-auto">
        <Outlet />
      </div>
    </div>
  );
}

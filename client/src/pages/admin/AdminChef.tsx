import { useEffect, useState, useCallback } from 'react';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { UserSelect } from '@lark-apaas/client-toolkit/components/User';
import type { IUserProfile } from '@lark-apaas/client-toolkit';
import { getChefs, createChef, updateChefEnabled, deleteChef } from '@/api/chef';
import type { Chef } from '@shared/api.interface';

export default function AdminChef() {
  const [chefs, setChefs] = useState<Chef[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUsers, setSelectedUsers] = useState<IUserProfile[] | undefined>(undefined);

  const loadChefs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getChefs();
      setChefs(data);
    } catch {
      toast.error('加载厨师列表失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChefs();
  }, [loadChefs]);

  const handleAddChefs = async (users: IUserProfile | IUserProfile[] | undefined) => {
    const userArray = Array.isArray(users) ? users : users ? [users] : [];
    if (userArray.length === 0) return;

    let success = 0;
    let fail = 0;
    for (const user of userArray) {
      try {
        await createChef({ userId: user.user_id, name: user.name });
        success++;
      } catch {
        fail++;
      }
    }

    if (success > 0) {
      toast.success(`已添加 ${success} 位厨师${fail > 0 ? `，${fail} 位添加失败` : ''}`);
    } else {
      toast.error('添加失败，可能已存在');
    }
    setSelectedUsers(undefined);
    loadChefs();
  };

  const handleToggle = async (chef: Chef, enabled: boolean) => {
    try {
      await updateChefEnabled(chef.id, enabled);
      setChefs(prev => prev.map(c => (c.id === chef.id ? { ...c, enabled } : c)));
    } catch {
      toast.error('更新失败');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteChef(id);
      setChefs(prev => prev.filter(c => c.id !== id));
      toast.success('已删除');
    } catch {
      toast.error('删除失败');
    }
  };

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-lg font-bold">厨师设置</h2>

      <Card className="p-4 space-y-3">
        <div>
          <label className="text-sm font-medium">添加厨师</label>
          <p className="text-xs text-muted-foreground mb-2">
            输入 @ 搜索并选择用户，支持添加多位厨师
          </p>
          <UserSelect
            mode="multiple"
            value={selectedUsers}
            onChange={(value) => handleAddChefs(value)}
            placeholder="输入 @ 搜索厨师"
          />
        </div>
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-semibold">厨师列表</h3>
        {loading ? (
          <p className="text-sm text-muted-foreground">加载中...</p>
        ) : chefs.length === 0 ? (
          <p className="text-sm text-muted-foreground">暂无厨师，请添加</p>
        ) : (
          <div className="space-y-2">
            {chefs.map(chef => (
              <div
                key={chef.id}
                className="flex items-center justify-between py-2 px-3 rounded-md border"
              >
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold">
                    {chef.name?.[0] || '?'}
                  </span>
                  <div>
                    <div className="text-sm font-medium">{chef.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {chef.enabled ? '已启用' : '已停用'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    checked={chef.enabled}
                    onCheckedChange={v => handleToggle(chef, v)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-red-500"
                    onClick={() => handleDelete(chef.id)}
                  >
                    删除
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

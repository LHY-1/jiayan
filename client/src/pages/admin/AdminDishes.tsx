import { useState, useEffect, useCallback, useRef } from 'react';
import { getDishes, createDish, updateDish, deleteDish, uploadDishImage } from '@/api/menu';
import { categories } from '@/data/menu';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import type { Dish } from '@shared/api.interface';

const EMOJI_OPTIONS = ['🥩', '🍗', '🐟', '🌶️', '🥦', '🥒', '🥚', '🍅', '🍚', '🥤', '🍜', '🥟', '🍰', '🧄'];

export default function AdminDishes() {
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Dish | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: '',
    category: '热菜',
    price: '',
    tag: '',
    emoji: '🍽️',
    description: '',
  });

  const loadDishes = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getDishes();
      setDishes(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDishes();
  }, [loadDishes]);

  const resetForm = () => {
    setForm({ name: '', category: '热菜', price: '', tag: '', emoji: '🍽️', description: '' });
    setEditing(null);
    setImageFile(null);
    setImagePreview(null);
    setShowForm(false);
  };

  const handleEdit = (dish: Dish) => {
    setEditing(dish);
    setForm({
      name: dish.name,
      category: dish.category,
      price: String(dish.price),
      tag: dish.tag,
      emoji: dish.emoji,
      description: dish.description,
    });
    setImageFile(null);
    setImagePreview(dish.imageUrl || null);
    setShowForm(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('请上传图片文件');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.price) {
      toast.error('请填写菜品名称和价格');
      return;
    }

    const dto = {
      name: form.name.trim(),
      category: form.category,
      price: Number(form.price),
      tag: form.tag.trim(),
      emoji: form.emoji,
      description: form.description.trim(),
    };

    try {
      let savedDish: Dish;
      if (editing) {
        savedDish = await updateDish(editing.id, dto);
        toast.success('已更新');
      } else {
        savedDish = await createDish(dto);
        toast.success('已添加');
      }

      // 上传图片（如果有）
      if (imageFile) {
        try {
          await uploadDishImage(savedDish.id, imageFile);
          toast.success('图片已上传');
        } catch {
          toast.error('图片上传失败，菜品已保存');
        }
      }

      resetForm();
      loadDishes();
    } catch {
      toast.error('操作失败');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDish(id);
      setDishes(prev => prev.filter(d => d.id !== id));
      toast.success('已删除');
    } catch {
      toast.error('删除失败');
    }
  };

  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">菜品管理</h2>
        <Button size="sm" onClick={() => { setEditing(null); setForm({ name: '', category: '热菜', price: '', tag: '', emoji: '🍽️', description: '' }); setImageFile(null); setImagePreview(null); setShowForm(true); }}>
          添加菜品
        </Button>
      </div>

      {showForm && (
        <Card className="p-4 space-y-3">
          <h3 className="font-semibold">{editing ? '编辑菜品' : '新增菜品'}</h3>

          {/* 图片上传 */}
          <div>
            <Label>菜品照片</Label>
            <div className="mt-1 flex items-center gap-3">
              <div
                className="w-20 h-20 rounded-lg border-2 border-dashed border-border flex items-center justify-center overflow-hidden bg-muted cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                {imagePreview ? (
                  <img src={imagePreview} alt="预览" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-2xl text-muted-foreground">{form.emoji}</span>
                )}
              </div>
              <div className="flex-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()}>
                  {imagePreview ? '更换照片' : '上传照片'}
                </Button>
                {imagePreview && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-2 text-muted-foreground"
                    onClick={() => { setImageFile(null); setImagePreview(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                  >
                    移除
                  </Button>
                )}
                <p className="text-xs text-muted-foreground mt-1">可选，最大 5MB</p>
              </div>
            </div>
          </div>

          <div>
            <Label>菜品名称</Label>
            <Input
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              placeholder="如：红烧肉"
              className="mt-1 h-10"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <Label>分类</Label>
              <select
                value={form.category}
                onChange={e => setForm({ ...form, category: e.target.value })}
                className="mt-1 h-10 w-full rounded-md border px-3 text-sm"
              >
                {categories.filter(c => c.key !== 'all').map(c => (
                  <option key={c.key} value={c.key}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <Label>价格 ¥</Label>
              <Input
                type="number"
                value={form.price}
                onChange={e => setForm({ ...form, price: e.target.value })}
                placeholder="38"
                className="mt-1 h-10"
              />
            </div>
          </div>
          <div>
            <Label>标签</Label>
            <Input
              value={form.tag}
              onChange={e => setForm({ ...form, tag: e.target.value })}
              placeholder="如：经典、微辣"
              className="mt-1 h-10"
            />
          </div>
          <div>
            <Label>图标（无照片时显示）</Label>
            <div className="flex gap-1 flex-wrap mt-1">
              {EMOJI_OPTIONS.map(emoji => (
                <button
                  key={emoji}
                  className={`w-9 h-9 rounded-md border text-lg flex items-center justify-center ${
                    form.emoji === emoji ? 'border-primary bg-primary/10' : 'border-border'
                  }`}
                  onClick={() => setForm({ ...form, emoji })}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>描述</Label>
            <Textarea
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="简短描述"
              rows={2}
              className="mt-1"
            />
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={handleSubmit}>{editing ? '保存' : '添加'}</Button>
            <Button size="sm" variant="outline" onClick={resetForm}>取消</Button>
          </div>
        </Card>
      )}

      {loading ? (
        <p className="text-sm text-muted-foreground text-center py-8">加载中...</p>
      ) : dishes.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">暂无菜品</p>
      ) : (
        <div className="space-y-2">
          {dishes.map(dish => (
            <Card key={dish.id} className="flex items-center gap-3 p-3">
              <div className="w-12 h-12 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                {dish.imageUrl ? (
                  <img src={dish.imageUrl} alt={dish.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-2xl">{dish.emoji}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm truncate">{dish.name}</span>
                  <span className="text-xs text-muted-foreground">{dish.category}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  ¥{dish.price} · {dish.tag}
                </div>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => handleEdit(dish)}>
                  编辑
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-red-500"
                  onClick={() => handleDelete(dish.id)}
                >
                  删除
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

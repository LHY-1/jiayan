import { Routes, Route } from 'react-router-dom';
import { ThemeProvider } from 'next-themes';
import { Layout } from '@/components/Layout';
import { AdminLayout } from '@/components/AdminLayout';
import { Toaster } from '@/components/ui/sonner';
import MenuPage from '@/pages/MenuPage/MenuPage';
import CartPage from '@/pages/CartPage/CartPage';
import OrdersPage from '@/pages/OrdersPage/OrdersPage';
import KitchenPage from '@/pages/KitchenPage/KitchenPage';
import OrderDetailPage from '@/pages/OrderDetailPage/OrderDetailPage';
import AdminOrders from '@/pages/admin/AdminOrders';
import AdminDishes from '@/pages/admin/AdminDishes';
import AdminChef from '@/pages/admin/AdminChef';
import AdminNotify from '@/pages/admin/AdminNotify';
import NotFoundPage from '@/pages/NotFoundPage/NotFoundPage';

export default function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<MenuPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="kitchen" element={<KitchenPage />} />
          <Route path="order/:id" element={<OrderDetailPage />} />
        </Route>
        <Route path="admin" element={<AdminLayout />}>
          <Route index element={<AdminOrders />} />
          <Route path="dishes" element={<AdminDishes />} />
          <Route path="chef" element={<AdminChef />} />
          <Route path="notify" element={<AdminNotify />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Toaster />
    </ThemeProvider>
  );
}
// fix
// deploy v2

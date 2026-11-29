import { useReducer, useCallback, useEffect } from 'react';
import type { Dish } from '@shared/api.interface';
import { getCart, saveCart } from '@/store/storage';

export interface CartItem {
  dishId: string;
  name: string;
  price: number;
  emoji: string;
  qty: number;
}

type CartAction =
  | { type: 'add'; dish: Dish }
  | { type: 'remove'; dishId: string }
  | { type: 'updateQty'; dishId: string; qty: number }
  | { type: 'clear' }
  | { type: 'init'; cart: CartItem[] };

function reducer(state: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case 'init':
      return action.cart;
    case 'add': {
      const existing = state.find(i => i.dishId === action.dish.id);
      if (existing) {
        return state.map(i =>
          i.dishId === action.dish.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [
        ...state,
        {
          dishId: action.dish.id,
          name: action.dish.name,
          price: action.dish.price,
          emoji: action.dish.emoji,
          qty: 1,
        },
      ];
    }
    case 'remove':
      return state.filter(i => i.dishId !== action.dishId);
    case 'updateQty':
      if (action.qty <= 0) return state.filter(i => i.dishId !== action.dishId);
      return state.map(i =>
        i.dishId === action.dishId ? { ...i, qty: action.qty } : i
      );
    case 'clear':
      return [];
    default:
      return state;
  }
}

export function useCart() {
  const [cart, dispatch] = useReducer(reducer, [], () => getCart());

  const add = useCallback((dish: Dish) => {
    dispatch({ type: 'add', dish });
    const current = getCart();
    const existing = current.find(i => i.dishId === dish.id);
    if (existing) {
      saveCart(current.map(i => (i.dishId === dish.id ? { ...i, qty: i.qty + 1 } : i)));
    } else {
      saveCart([
        ...current,
        { dishId: dish.id, name: dish.name, price: dish.price, emoji: dish.emoji, qty: 1 },
      ]);
    }
  }, []);

  const remove = useCallback((dishId: string) => {
    dispatch({ type: 'remove', dishId });
    saveCart(getCart().filter(i => i.dishId !== dishId));
  }, []);

  const updateQty = useCallback((dishId: string, qty: number) => {
    dispatch({ type: 'updateQty', dishId, qty });
    const current = getCart();
    if (qty <= 0) {
      saveCart(current.filter(i => i.dishId !== dishId));
    } else {
      saveCart(current.map(i => (i.dishId === dishId ? { ...i, qty } : i)));
    }
  }, []);

  const clear = useCallback(() => {
    dispatch({ type: 'clear' });
    saveCart([]);
  }, []);

  const total = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const totalQty = cart.reduce((sum, i) => sum + i.qty, 0);

  return { cart, add, remove, updateQty, clear, total, totalQty };
}

import { useEffect, useRef } from 'react';

/**
 * 自动轮询：页面可见时定时刷新，切到后台时暂停，切回时立即刷新一次。
 * @param callback 刷新回调
 * @param intervalMs 轮询间隔（毫秒），默认 15 秒
 */
export function useAutoRefresh(callback: () => void, intervalMs: number = 15000) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer) return;
      timer = setInterval(() => callbackRef.current(), intervalMs);
    };

    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        callbackRef.current();
        start();
      }
    };

    start();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intervalMs]);
}

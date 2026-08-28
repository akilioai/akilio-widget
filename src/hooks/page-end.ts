import { useEffect, useState } from 'react';

export function useNearPageEnd(enabled: boolean, threshold: number): boolean {
  const [nearPageEnd, setNearPageEnd] = useState(false);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setNearPageEnd(false);
      return;
    }

    const distance = Math.min(2000, Math.max(0, Number(threshold) || 0));
    const marker = document.createElement('span');
    marker.setAttribute('data-akilio-page-end-marker', '');
    marker.setAttribute('aria-hidden', 'true');
    marker.style.cssText =
      'display:block;width:1px;height:1px;pointer-events:none;visibility:hidden;';
    document.body.appendChild(marker);

    const Observer = (
      window as unknown as {
        IntersectionObserver?: typeof IntersectionObserver;
      }
    ).IntersectionObserver;
    if (Observer) {
      const observer = new Observer(
        ([entry]) => setNearPageEnd(Boolean(entry?.isIntersecting)),
        { rootMargin: `0px 0px ${distance}px 0px` }
      );
      observer.observe(marker);
      return () => {
        observer.disconnect();
        marker.remove();
      };
    }

    const check = () => {
      const documentHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      );
      setNearPageEnd(
        window.scrollY + window.innerHeight >= documentHeight - distance
      );
    };
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    check();
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      marker.remove();
    };
  }, [enabled, threshold]);

  return nearPageEnd;
}

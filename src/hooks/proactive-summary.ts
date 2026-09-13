import { useEffect, useState } from 'react';

export function useProactiveSummaryScore(enabled: boolean): number {
  const [score, setScore] = useState(0);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setScore(0);
      return;
    }
    const text = document.body.innerText || document.body.textContent || '';

    const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
    const headingCount = document.querySelectorAll('h1, h2, h3').length;
    const url = window.location.pathname.toLowerCase();
    const summaryFriendly =
      /article|blog|guide|docs?|help|support|policy|terms/.test(url);
    const excluded = /checkout|cart|pricing|contact|login|account/.test(url);
    if (excluded || wordCount < 900) return;

    let maxDepth = 0;
    let reread = false;
    let elapsed = false;
    const update = () => {
      const height = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      );
      const depth = Math.min(
        1,
        Math.max(0, (window.scrollY + window.innerHeight) / Math.max(height, 1))
      );
      if (depth < maxDepth - 0.15 && maxDepth >= 0.5) reread = true;
      maxDepth = Math.max(maxDepth, depth);
      setScore(
        2 +
          (headingCount >= 4 ? 1 : 0) +
          (summaryFriendly ? 1 : 0) +
          (maxDepth >= 0.6 ? 2 : 0) +
          (elapsed ? 1 : 0) +
          (reread ? 1 : 0)
      );
    };
    const timer = window.setTimeout(() => {
      elapsed = true;
      update();
    }, 45_000);
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [enabled]);

  return score;
}

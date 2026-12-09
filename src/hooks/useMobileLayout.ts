import { useEffect, useState } from 'react';

export interface MobileLayoutInfo {
  isMobile: boolean;
  isPortraitMobile: boolean;
  isLandscapeMobile: boolean;
}

/**
 * Pure viewport classifier so phone portrait AND phone landscape (e.g. 667x375, 844x390)
 * receive dedicated compact layouts without affecting desktop (>=1024px or height > 540px)
 * or tablet portrait (768x1024).
 */
export function classifyMobileLayout(width: number, height: number): MobileLayoutInfo {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const isLandscapeMobile = safeH <= 540 && safeW < 1024 && safeW > safeH;
  const isPortraitMobile = !isLandscapeMobile && safeW < 640;
  return {
    isMobile: isPortraitMobile || isLandscapeMobile,
    isPortraitMobile,
    isLandscapeMobile,
  };
}

export function getViewportMobileLayout(): MobileLayoutInfo {
  if (typeof window === 'undefined') {
    return { isMobile: false, isPortraitMobile: false, isLandscapeMobile: false };
  }
  return classifyMobileLayout(window.innerWidth, window.innerHeight);
}

export function useMobileLayout(): MobileLayoutInfo {
  const [layout, setLayout] = useState<MobileLayoutInfo>(() => getViewportMobileLayout());

  useEffect(() => {
    const update = () => {
      const next = getViewportMobileLayout();
      setLayout((prev) =>
        prev.isMobile === next.isMobile &&
        prev.isPortraitMobile === next.isPortraitMobile &&
        prev.isLandscapeMobile === next.isLandscapeMobile
          ? prev
          : next,
      );
    };

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return layout;
}

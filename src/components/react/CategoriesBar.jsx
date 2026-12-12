import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { resolveCategoryIcon } from '../../utils/categoryIcons.js';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

export default function CategoriesBar({ mode = 'all', selectedCategoryIds = [], initialCategories = [] } = {}) {
  // Filter initial categories if provided
  const getFilteredCategories = (items) => {
    if (!Array.isArray(items) || items.length === 0) return [];
    if (mode === 'custom' && Array.isArray(selectedCategoryIds) && selectedCategoryIds.length > 0) {
      // Follow the admin's drag-and-drop order (selectedCategoryIds may hold ids, names or slugs)
      const filtered = selectedCategoryIds
        .map((selectedId) => {
          const sel = String(selectedId).toLowerCase();
          return items.find(
            (cat) =>
              String(cat.id || '') === selectedId ||
              String(cat.name || '').toLowerCase() === sel ||
              String(cat.slug || '').toLowerCase() === sel
          );
        })
        .filter((cat, idx, arr) => cat && arr.indexOf(cat) === idx);
      return filtered.length > 0 ? filtered : items;
    }
    return items;
  };

  const [categories, setCategories] = useState(() => getFilteredCategories(initialCategories));
  const [loading, setLoading] = useState(() => !Array.isArray(initialCategories) || initialCategories.length === 0);

  useEffect(() => {
    let isMounted = true;

    async function loadCategories() {
      try {
        const res = await fetch(`${API_URL}/api/all-categories`);
        if (res.ok) {
          const json = await res.json();
          const fetched = json?.data || json || [];
          if (Array.isArray(fetched) && fetched.length > 0 && isMounted) {
            setCategories(getFilteredCategories(fetched));
          }
        }
      } catch (err) {
        console.warn('CategoriesBar live fetch error:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    // Only fetch if categories are empty and initialCategories were not provided via SSR
    if (!categories.length && (!initialCategories || initialCategories.length === 0)) {
      loadCategories();
    } else {
      setLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [mode, JSON.stringify(selectedCategoryIds)]);

  // Horizontal scroll arrows
  const scrollerRef = useRef(null);
  const [canScroll, setCanScroll] = useState({ overflow: false, left: false, right: false });

  const updateScrollState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScroll({
      overflow: maxScroll > 1,
      left: el.scrollLeft > 1,
      right: el.scrollLeft < maxScroll - 1,
    });
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollState();
    el.addEventListener('scroll', updateScrollState, { passive: true });
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null;
    resizeObserver?.observe(el);
    return () => {
      el.removeEventListener('scroll', updateScrollState);
      resizeObserver?.disconnect();
    };
  }, [categories, loading, updateScrollState]);

  const scrollByPage = (direction) => {
    const el = scrollerRef.current;
    if (!el) return;
    // ~80% of the visible width so the next chip is partly visible before and after
    el.scrollBy({ left: direction * Math.max(160, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  return (
    <section className="w-full">
      {/* Categories Bar / Shimmer Loading Placeholder */}
      {loading && categories.length === 0 ? (
        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
          <div className="h-9 w-32 rounded-2xl bg-slate-100 border border-slate-200/60 animate-pulse shrink-0" />
          <div className="h-9 w-36 rounded-2xl bg-slate-100 border border-slate-200/60 animate-pulse shrink-0" />
          <div className="h-9 w-28 rounded-2xl bg-slate-100 border border-slate-200/60 animate-pulse shrink-0" />
          <div className="h-9 w-32 rounded-2xl bg-slate-100 border border-slate-200/60 animate-pulse shrink-0" />
          <div className="h-9 w-24 rounded-2xl bg-slate-100 border border-slate-200/60 animate-pulse shrink-0" />
          <div className="h-9 w-30 rounded-2xl bg-slate-100 border border-slate-200/60 animate-pulse shrink-0" />
        </div>
      ) : (
        <div className="flex items-center gap-1 sm:gap-2">
          {/* Scroll arrows: on every screen size; only rendered when the strip overflows */}
          {canScroll.overflow && (
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              aria-label="Scroll categories left"
              tabIndex={canScroll.left ? 0 : -1}
              className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 -mt-2 rounded-full flex items-center justify-center text-white bg-blue-600 hover:text-brand-600 hover:bg-white active:scale-90 transition-all ${canScroll.left ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <div ref={scrollerRef} className="flex-1 min-w-0 flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none snap-x scroll-smooth">
            {categories.map((cat) => {
              const IconComp = resolveCategoryIcon(cat.icon, cat.name);
              const href = `/shop?category=${encodeURIComponent(cat.name)}`;
              return (
                <a
                  key={cat.id || cat.name}
                  href={href}
                  className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200/90 hover:border-brand-400 text-slate-700 hover:text-brand-600 font-semibold text-xs shadow-2xs hover:shadow-sm hover:scale-105 active:scale-95 transition-all shrink-0 snap-start group"
                >
                  <div className="w-6 h-6 rounded-lg bg-slate-100 group-hover:bg-brand-50 flex items-center justify-center text-slate-500 group-hover:text-brand-600 transition-colors">
                    <IconComp className="w-3.5 h-3.5" />
                  </div>
                  <span className="whitespace-nowrap">{cat.name}</span>
                </a>
              );
            })}
          </div>
          {canScroll.overflow && (
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              aria-label="Scroll categories right"
              tabIndex={canScroll.right ? 0 : -1}
              className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 -mt-2 rounded-full flex items-center justify-center text-white bg-blue-600  hover:text-brand-600 hover:bg-white active:scale-90 transition-all ${canScroll.right ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

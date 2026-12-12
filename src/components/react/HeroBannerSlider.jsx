import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Truck,
  Percent,
  Zap,
} from 'lucide-react';
import Image from './common/Image.jsx';

const API_URL = import.meta.env.PUBLIC_API_URL || (typeof window !== 'undefined' && window.__PUBLIC_API_URL__) || 'http://localhost:6543';

const resolveMediaUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('/uploads/')) {
    return `${API_URL}${url}`;
  }
  return url;
};

const THEME_GRADIENTS = {
  indigo: 'from-slate-950 via-slate-900 to-indigo-950',
  brand: 'from-slate-950 via-brand-950 to-slate-900',
  cyan: 'from-slate-950 via-cyan-950 to-slate-900',
  purple: 'from-slate-950 via-purple-950 to-slate-900',
  emerald: 'from-slate-950 via-emerald-950 to-slate-900',
  rose: 'from-slate-950 via-rose-950 to-slate-900',
};

export default function HeroBannerSlider({ slides = [] }) {
  if (!Array.isArray(slides) || slides.length === 0) {
    return null;
  }
  const activeSlides = slides;
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const autoPlayRef = useRef(null);

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % activeSlides.length);
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + activeSlides.length) % activeSlides.length);
  };

  useEffect(() => {
    if (!isPaused && activeSlides.length > 1) {
      autoPlayRef.current = setInterval(nextSlide, 5000);
    }
    return () => {
      if (autoPlayRef.current) clearInterval(autoPlayRef.current);
    };
  }, [isPaused, activeSlides.length]);

  return (
    <div
      className="relative w-full overflow-hidden rounded-none shadow-none border-0 mt-[10px] group bg-transparent"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Slides Container */}
      <div className="relative w-full">
        {activeSlides.map((slide, idx) => {
          const isActive = idx === currentSlide;
          const isImageOnly = (slide.slideType || 'image_only') !== 'image_text';
          const slideLink = slide.ctaLink || slide.link || '#';
          const desktopImg = slide.desktopImage || slide.image;
          const mobileImg = slide.mobileImage;

          if (isImageOnly) {
            return (
              <div
                key={slide.id || idx}
                className={`w-full transition-opacity duration-700 ease-in-out ${
                  isActive
                    ? 'relative z-10 opacity-100 pointer-events-auto'
                    : 'absolute inset-0 z-0 opacity-0 pointer-events-none'
                }`}
              >
                <a
                  href={slideLink}
                  className="block w-full overflow-hidden cursor-pointer"
                  title={slide.title || 'Promotional Banner'}
                >
                  {desktopImg || mobileImg ? (
                    <>
                      {/* Desktop Image */}
                      {desktopImg && (
                        <Image
                          src={desktopImg}
                          alt={slide.title || 'Hero Banner'}
                          priority={idx === 0}
                          className={`w-full h-auto block object-contain ${
                            mobileImg ? 'hidden sm:block' : 'block'
                          }`}
                        />
                      )}

                      {/* Mobile Image */}
                      {mobileImg && (
                        <Image
                          src={mobileImg}
                          alt={slide.title || 'Hero Banner'}
                          priority={idx === 0}
                          className={`w-full h-auto block object-contain ${
                            desktopImg ? 'block sm:hidden' : 'block'
                          }`}
                        />
                      )}
                    </>
                  ) : (
                    <div className="w-full min-h-[300px] flex flex-col items-center justify-center bg-slate-900 text-slate-400 p-8 text-center">
                      <span className="material-symbols-outlined text-4xl mb-2 text-slate-600">image</span>
                      <p className="text-sm font-semibold text-slate-300">Banner Image Not Selected</p>
                      <p className="text-xs text-slate-500">Configure desktop and mobile banner images in Admin Page Editor</p>
                    </div>
                  )}
                </a>
              </div>
            );
          }

          const gradientClass = slide.bgGradient || THEME_GRADIENTS[slide.theme] || THEME_GRADIENTS.indigo;
          return (
            <div
              key={slide.id || idx}
              className={`w-full min-h-[460px] sm:min-h-[480px] lg:min-h-[520px] transition-opacity duration-700 ease-in-out flex flex-col lg:flex-row ${
                isActive
                  ? 'relative z-10 opacity-100 pointer-events-auto'
                  : 'absolute inset-0 z-0 opacity-0 pointer-events-none'
              }`}
            >
              {/* Left Content Side */}
              <div
                className={`flex-1 p-8 sm:p-12 lg:p-14 flex flex-col justify-center bg-gradient-to-br ${gradientClass} text-white relative z-10`}
              >
                <div className="space-y-4 max-w-xl">
                  {/* Badge */}
                  {slide.badge && (
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-bold uppercase tracking-wider backdrop-blur-md">
                      <Sparkles className="w-3.5 h-3.5 text-brand-400" />
                      <span>{slide.badge}</span>
                    </div>
                  )}

                  {/* Title */}
                  {slide.title && (
                    <h2 className="font-display font-black text-2xl sm:text-4xl lg:text-5xl tracking-tight leading-tight text-white">
                      {slide.title}
                    </h2>
                  )}

                  {/* Subtitle */}
                  {slide.subtitle && (
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                      {slide.subtitle}
                    </p>
                  )}

                  {/* Pill Tag & Price */}
                  {(slide.tagPill || slide.priceText) && (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      {slide.tagPill && (
                        <span className="px-3 py-1 rounded-xl bg-white/15 border border-white/20 text-[11px] font-semibold text-slate-200">
                          {slide.tagPill}
                        </span>
                      )}
                      {slide.priceText && (
                        <span className="font-display font-extrabold text-sm sm:text-base text-white">
                          {slide.priceText}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-3 pt-3">
                    {slide.ctaText && (
                      <a
                        href={slide.ctaLink}
                        className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-display font-bold text-xs shadow-lg shadow-brand-500/25 transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
                      >
                        <span>{slide.ctaText}</span>
                        <ArrowRight className="w-4 h-4" />
                      </a>
                    )}

                    <a
                      href="/shop"
                      className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-display font-semibold text-xs backdrop-blur-md transition-all hover:scale-105 active:scale-95"
                    >
                      Explore All Gear
                    </a>
                  </div>
                </div>
              </div>

              {/* Right Image Side */}
              <a
                href={slide.ctaLink}
                className="flex-1 relative min-h-[220px] sm:min-h-[280px] lg:min-h-full overflow-hidden block cursor-pointer group/img"
              >
                <Image
                  src={slide.image}
                  alt={slide.title}
                  priority={idx === 0}
                  className="w-full h-full object-cover object-center group-hover/img:scale-105 transition-transform duration-700"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:to-slate-950/90" />
              </a>
            </div>
          );
        })}
      </div>

      {/* Navigation Arrows */}
      {activeSlides.length > 1 && (
        <>
          <button
            type="button"
            onClick={prevSlide}
            className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-brand-600 text-white flex items-center justify-center border border-white/20 shadow-lg backdrop-blur-md transition-all z-20 hover:scale-110 active:scale-95 cursor-pointer opacity-80 group-hover:opacity-100"
            title="Previous Slide"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={nextSlide}
            className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/80 hover:bg-brand-600 text-white flex items-center justify-center border border-white/20 shadow-lg backdrop-blur-md transition-all z-20 hover:scale-110 active:scale-95 cursor-pointer opacity-80 group-hover:opacity-100"
            title="Next Slide"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Slide Dots Indicator */}
      {activeSlides.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 z-20 bg-slate-900/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15">
          {activeSlides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCurrentSlide(i)}
              className={`transition-all rounded-full cursor-pointer ${
                i === currentSlide
                  ? 'w-6 h-2 bg-brand-500'
                  : 'w-2 h-2 bg-white/50 hover:bg-white'
              }`}
              title={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

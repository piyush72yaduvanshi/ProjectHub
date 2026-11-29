import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Menu, X, Box, ArrowRight, Sparkles, Layers, Cpu } from 'lucide-react';

export default function Navbar({ siteConfig }) {
  const brandName = siteConfig?.brandName || 'ProjectHub';
  const logoUrl = siteConfig?.logoUrl || '';
  const extraLinks = Array.isArray(siteConfig?.sitemapLinks)
    ? siteConfig.sitemapLinks.filter((l) => l.enabled !== false)
    : [];
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [productsDropdownOpen, setProductsDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const productItems = [
    {
      title: 'Core Engine',
      desc: 'High-throughput runtime for distributed builds',
      to: '/products/core-engine',
      icon: Cpu,
      color: 'text-indigo-600 bg-indigo-50/80',
    },
    {
      title: 'Planning Hub',
      desc: 'Milestones, dependencies, and task workflows',
      to: '/products/planning-hub',
      icon: Layers,
      color: 'text-sky-600 bg-sky-50/80',
    },
    {
      title: 'Docs Generator',
      desc: 'Living markdown & auto-updating API schemas',
      to: '/products/docs-generator',
      icon: Sparkles,
      color: 'text-violet-600 bg-violet-50/80',
    },
  ];

  return (
    <header 
      className={`sticky top-0 z-50 transition-all duration-200 ${
        isScrolled 
          ? 'bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs' 
          : 'bg-white/80 backdrop-blur-xs border-b border-slate-200/50'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between">
          {/* Left Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            {logoUrl ? (
              <img src={logoUrl} alt={brandName} className="w-8 h-8 rounded-lg object-cover" />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-blue-700 flex items-center justify-center text-white shadow-xs group-hover:from-indigo-500 group-hover:to-blue-600 transition-all">
                <Box className="w-4.5 h-4.5" />
              </div>
            )}
            <span className="font-extrabold text-xl tracking-tight text-slate-900 font-mono">
              {brandName}
            </span>
          </Link>

          {/* Center Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-2 text-sm font-medium text-slate-600">
            {/* Products Dropdown */}
            <div 
              className="relative"
              onMouseEnter={() => setProductsDropdownOpen(true)}
              onMouseLeave={() => setProductsDropdownOpen(false)}
            >
              <button 
                type="button"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg hover:text-indigo-900 hover:bg-slate-100/60 transition-colors cursor-pointer"
                aria-expanded={productsDropdownOpen}
                aria-haspopup="true"
              >
                <span>Products</span>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${productsDropdownOpen ? 'rotate-180 text-indigo-600' : ''}`} />
              </button>

              {/* Dropdown Menu */}
              {productsDropdownOpen && (
                <div className="absolute top-full left-0 w-72 pt-2 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="bg-white rounded-xl p-2 shadow-xl border border-slate-200/80">
                    {productItems.map((item, idx) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={idx}
                          to={item.to}
                          onClick={() => setProductsDropdownOpen(false)}
                          className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors group"
                        >
                          <div className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5 border border-slate-100 ${item.color}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                              {item.title}
                            </div>
                            <div className="text-xs text-slate-500 line-clamp-1">
                              {item.desc}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <a
              href="#pricing"
              className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100/60 transition-colors"
            >
              Plans &amp; Pricing
            </a>

            <Link
              to="/docs"
              className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100/60 transition-colors"
            >
              Documentation
            </Link>
            {extraLinks
              .filter((l) => !['Products', 'Planning', 'Documentation'].includes(l.label))
              .map((l) =>
                l.href.startsWith('/') ? (
                  <Link
                    key={l.id}
                    to={l.href}
                    className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100/60 transition-colors"
                  >
                    {l.label}
                  </Link>
                ) : (
                  <a
                    key={l.id}
                    href={l.href}
                    className="px-3 py-2 rounded-lg hover:text-slate-900 hover:bg-slate-100/60 transition-colors"
                  >
                    {l.label}
                  </a>
                )
              )}
          </nav>

          {/* Right Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-950 rounded-lg hover:bg-slate-100/60 transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/signup"
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs hover:shadow-indigo-500/20 hover:shadow-sm transition-all duration-150 active:scale-98 flex items-center gap-1.5"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Mobile Hamburger Toggle */}
          <div className="flex md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-slate-600 hover:text-slate-950 rounded-lg hover:bg-slate-100 transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-slate-200 animate-in slide-in-from-top-2 duration-150">
            <div className="flex flex-col gap-1 pb-4">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-base font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-50 rounded-lg"
              >
                Products
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-base font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-50 rounded-lg"
              >
                Plans &amp; Pricing
              </a>
              <Link
                to="/docs"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 text-base font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-50 rounded-lg"
              >
                Documentation
              </Link>
            </div>
            <div className="pt-3 border-t border-slate-200 flex flex-col gap-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full text-center px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors flex items-center justify-center gap-2"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

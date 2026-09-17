import React from 'react';
import { Box, Globe, MessageSquare, Share2, Code2 } from 'lucide-react';

// Crisp developer brand icons
const GithubIcon = (props) => (
  <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
    <path d="M9 18c-4.51 2-5-2-7-2" />
  </svg>
);

const XIcon = (props) => (
  <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M4 4l11.733 16h4.267l-11.733 -16z" />
    <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
  </svg>
);

const LinkedinIcon = (props) => (
  <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect x="2" y="9" width="4" height="12" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);

const DiscordIcon = (props) => (
  <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M18 6a14.5 14.5 0 0 0-3.5-1.1 11.2 11.2 0 0 0-.5 1.1 13.8 13.8 0 0 0-4 0 11.2 11.2 0 0 0-.5-1.1A14.5 14.5 0 0 0 6 6C3.5 9.7 2.8 13.3 3.1 16.9a14.6 14.6 0 0 0 4.4 2.2c.4-.5.7-1.1 1-1.7-1.5-.6-2-1.4-2-1.4.1.1.2.2.4.3 3.6 1.7 7.6 1.7 11.2 0 .1-.1.3-.2.4-.3 0 0-.5.8-2 1.4.3.6.6 1.2 1 1.7a14.6 14.6 0 0 0 4.4-2.2c.4-4.2-.6-7.8-2.9-10.9zM9.5 14c-.8 0-1.5-.7-1.5-1.5S8.7 11 9.5 11s1.5.7 1.5 1.5S10.3 14 9.5 14zm5 0c-.8 0-1.5-.7-1.5-1.5s.7-1.5 1.5-1.5 1.5.7 1.5 1.5-.7 1.5-1.5 1.5z" />
  </svg>
);

export default function Footer() {
  const footerLinks = {
    product: [
      { name: 'Features', href: '#features' },
      { name: 'Planning', href: '#workflow' },
      { name: 'Documentation', href: '#documentation' },
      { name: 'Integrations', href: '#' },
      { name: 'Changelog', href: '#' },
    ],
    resources: [
      { name: 'Documentation', href: '#documentation' },
      { name: 'Guides', href: '#' },
      { name: 'API Reference', href: '#documentation' },
      { name: 'Tutorials', href: '#' },
      { name: 'Community', href: '#' },
    ],
    company: [
      { name: 'About', href: '#' },
      { name: 'Blog', href: '#' },
      { name: 'Careers', href: '#' },
      { name: 'Contact', href: '#' },
    ],
    social: [
      { name: 'GitHub', href: 'https://github.com', icon: GithubIcon },
      { name: 'X', href: 'https://twitter.com', icon: XIcon },
      { name: 'LinkedIn', href: 'https://linkedin.com', icon: LinkedinIcon },
      { name: 'Discord', href: 'https://discord.com', icon: DiscordIcon },
    ]
  };

  return (
    <footer className="bg-slate-50 border-t border-slate-200/80 text-sm text-slate-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12">
        {/* Main 5-Column Grid */}
        <div className="grid grid-cols-2 md:grid-cols-12 gap-8 lg:gap-12 pb-12 border-b border-slate-200/80">
          
          {/* Column 1: Brand & Description */}
          <div className="col-span-2 md:col-span-4 space-y-4">
            <a href="#" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-2xs group-hover:bg-blue-700 transition-colors">
                <Box className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-xl tracking-tight text-slate-950 font-mono">
                YOURDOMAIN
              </span>
            </a>

            <p className="text-sm text-slate-600 leading-relaxed max-w-sm">
              A modern platform for planning, building, documenting, and launching products.
            </p>

            <div className="text-xs text-slate-500 pt-1">
              Designed with precision for engineering teams worldwide.
            </div>
          </div>

          {/* Column 2: Product */}
          <div className="col-span-1 md:col-span-2 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-900 font-bold">
              Product
            </div>
            <ul className="space-y-2">
              {footerLinks.product.map((item, idx) => (
                <li key={idx}>
                  <a href={item.href} className="text-slate-600 hover:text-blue-600 transition-colors">
                    {item.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div className="col-span-1 md:col-span-2 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-900 font-bold">
              Resources
            </div>
            <ul className="space-y-2">
              {footerLinks.resources.map((item, idx) => (
                <li key={idx}>
                  <a href={item.href} className="text-slate-600 hover:text-blue-600 transition-colors">
                    {item.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Company */}
          <div className="col-span-1 md:col-span-2 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-900 font-bold">
              Company
            </div>
            <ul className="space-y-2">
              {footerLinks.company.map((item, idx) => (
                <li key={idx}>
                  <a href={item.href} className="text-slate-600 hover:text-blue-600 transition-colors">
                    {item.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 5: Social */}
          <div className="col-span-1 md:col-span-2 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-900 font-bold">
              Social
            </div>
            <ul className="space-y-2">
              {footerLinks.social.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li key={idx}>
                    <a 
                      href={item.href} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-slate-600 hover:text-blue-600 transition-colors"
                    >
                      <Icon className="w-4 h-4 text-slate-500" />
                      <span>{item.name}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

        </div>

        {/* Bottom Bar: Copyright & Legal */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            &copy; {new Date().getFullYear()} YOURDOMAIN. All rights reserved.
          </div>

          <div className="flex items-center gap-6">
            <a href="#" className="hover:text-slate-800 transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-slate-800 transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-slate-800 transition-colors">Security</a>
            <div className="flex items-center gap-1.5 text-emerald-600">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>All Systems Operational</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

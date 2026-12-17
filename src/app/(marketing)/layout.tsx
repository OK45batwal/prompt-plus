import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { MarketingNav } from "@/components/marketing/marketing-nav";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "Prompt+",
    "operatingSystem": "Web, Chrome OS, Windows, macOS, Linux",
    "applicationCategory": "ProductivityApplication",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
    },
    "description": "Turn rough prompts into clear, structured instructions with our built-in engine, Chrome on-device AI, or your own API keys."
  };

  return (
    <div className="min-h-[100svh] relative overflow-x-hidden bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <div className="relative z-10">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <MarketingNav />

        <main id="main-content" tabIndex={-1} className="outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {children}
        </main>

      <footer className="py-12 sm:py-16 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto rounded-3xl border border-border bg-card p-8 sm:p-12 space-y-10 shadow-xs">
          {/* Tier 1: Brand & Tagline */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-border/50">
            <div className="space-y-2">
              <Link href="/" className="inline-block hover:opacity-90 transition-opacity">
                <Logo size={24} />
              </Link>
              <p className="text-xs font-mono text-muted-foreground tracking-wider uppercase">
                {"// Free AI Prompt Architect & Extension Platform"}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <a
                href="https://github.com/OK45batwal/prompt-plus"
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap px-3.5 py-1.5 rounded-full border border-border/60 bg-accent/40 hover:bg-accent hover:border-primary/40 transition-all text-muted-foreground hover:text-foreground font-medium"
              >
                GitHub Repository
              </a>
              <a
                href="mailto:promptplus2@gmail.com"
                className="whitespace-nowrap px-3.5 py-1.5 rounded-full border border-border/60 bg-accent/40 hover:bg-accent hover:border-primary/40 transition-all text-muted-foreground hover:text-foreground font-medium"
              >
                Support Email
              </a>
            </div>
          </div>

          {/* Tier 2: Links Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-xs">
            <div className="space-y-3">
              <h4 className="font-bold text-foreground uppercase tracking-wider text-[11px]">Product</h4>
              <ul className="space-y-2.5 text-muted-foreground">
                <li><Link href="/features" className="hover:text-foreground transition-colors">Features</Link></li>
                <li><Link href="/extension" className="hover:text-foreground transition-colors">Chrome Extension</Link></li>
                <li><Link href="/dashboard/new" className="hover:text-foreground transition-colors">AI Sandbox</Link></li>
                <li><Link href="/docs" className="hover:text-foreground transition-colors">Documentation</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-foreground uppercase tracking-wider text-[11px]">Resources</h4>
              <ul className="space-y-2.5 text-muted-foreground">
                <li><Link href="/prompt-templates" className="hover:text-foreground transition-colors">Prompt Templates</Link></li>
                <li><Link href="/prompt-engineering-guide" className="hover:text-foreground transition-colors">Engineering Guide</Link></li>
                <li><Link href="/prompt-cost-calculator" className="hover:text-foreground transition-colors">Token Cost Calculator</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-foreground uppercase tracking-wider text-[11px]">Model Optimizers</h4>
              <ul className="space-y-2.5 text-muted-foreground">
                <li><Link href="/enhance-prompt-for-chatgpt" className="hover:text-foreground transition-colors">Enhance for ChatGPT</Link></li>
                <li><Link href="/enhance-prompt-for-claude" className="hover:text-foreground transition-colors">Enhance for Claude</Link></li>
                <li><Link href="/enhance-prompt-for-gemini" className="hover:text-foreground transition-colors">Enhance for Gemini</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-foreground uppercase tracking-wider text-[11px]">Legal & Privacy</h4>
              <ul className="space-y-2.5 text-muted-foreground">
                <li><Link href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-foreground transition-colors">Terms of Service</Link></li>
                <li><Link href="/contact" className="hover:text-foreground transition-colors">Contact Us</Link></li>
              </ul>
            </div>
          </div>

          {/* Tier 3: Bottom Bar */}
          <div className="pt-6 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <p>© {new Date().getFullYear()} Prompt+ Architect AI. Your prompts stay yours.</p>
            <p className="font-mono text-[11px]">100% Free • On-Device AI Available</p>
          </div>
        </div>
      </footer>
      </div>
    </div>
  );
}

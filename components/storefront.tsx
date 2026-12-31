"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatUsd, packs, type WallpaperPack } from "@/lib/products";

type Filter = "All packs" | "Warm" | "Cool" | "Nature" | "Minimal";

function ProductCard({ pack, onAdd }: { pack: WallpaperPack; onAdd: (name: string) => void }) {
  return (
    <article className="product-card">
      <Link className={`card-art art-frame ${pack.theme}`} href={`/products/${pack.slug}`}>
        <Image src={pack.art} alt={`${pack.name} preview artwork`} width={960} height={720} />
        <span className="preview-stamp">Preview</span>
        <span className="card-open" aria-hidden="true">↗</span>
      </Link>
      <div className="card-meta">
        <div>
          <p className="eyebrow">{pack.eyebrow}</p>
          <h3><Link href={`/products/${pack.slug}`}>{pack.name}</Link></h3>
        </div>
        <p className="card-price">{formatUsd(pack.priceUsd)}</p>
      </div>
      <div className="card-bottom">
        <span>Phone + desktop</span>
        <button type="button" className="add-small" onClick={() => onAdd(pack.name)} aria-label={`Add ${pack.name} to demo bag`}>Add +</button>
      </div>
    </article>
  );
}

export function Storefront() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("All packs");
  const [bag, setBag] = useState<string[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [message, setMessage] = useState("");

  const visiblePacks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return packs.filter((pack) => {
      const matchesFilter = filter === "All packs" || pack.category === filter;
      const matchesQuery = !normalized || `${pack.name} ${pack.description} ${pack.eyebrow}`.toLowerCase().includes(normalized);
      return matchesFilter && matchesQuery;
    });
  }, [filter, query]);

  function addToBag(name: string) {
    setBag((items) => [...items, name]);
    setMessage(`${name} added to your demo bag.`);
    window.setTimeout(() => setMessage(""), 2600);
  }

  return (
    <main>
      <div className="demo-banner">Prototype catalog · artwork and prices are samples</div>
      <header className="site-header page-wrap">
        <Link className="wordmark" href="/" aria-label="Wallpaper Studio home">
          <span className="brand-mark">w.</span>
          <span>wallpaper studio</span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#collections">Collections</a>
          <a href="#about">Our approach</a>
        </nav>
        <button className="bag-button" type="button" onClick={() => setBagOpen((open) => !open)} aria-expanded={bagOpen} aria-controls="bag-panel">
          Bag <span className="bag-count">{bag.length}</span>
        </button>
      </header>

      {bagOpen && (
        <aside className="bag-panel" id="bag-panel" aria-label="Demo bag">
          <div className="bag-head"><h2>Your bag</h2><button type="button" className="close-button" onClick={() => setBagOpen(false)} aria-label="Close bag">×</button></div>
          {bag.length === 0 ? <p className="bag-empty">Your bag is waiting for a little color.</p> : (
            <>
              <ul className="bag-list">{bag.map((name, index) => <li key={`${name}-${index}`}><span>{name}</span><span>Demo</span></li>)}</ul>
              <button className="button button-dark checkout-button" type="button" disabled>Checkout is not connected yet</button>
              <p className="bag-note">No payment will be taken in this prototype.</p>
            </>
          )}
        </aside>
      )}

      <section className="hero page-wrap">
        <div className="hero-copy">
          <p className="eyebrow">A little art for the everyday</p>
          <h1>Make your screen<br /><em>feel like yours.</em></h1>
          <p className="hero-summary">Original wallpaper packs, designed to move between your phone and desktop without losing the mood.</p>
          <div className="hero-actions">
            <a className="button button-dark" href="#collections">Explore the packs <span aria-hidden="true">↘</span></a>
            <span className="hero-microcopy">Phone + desktop in every pack</span>
          </div>
          <div className="hero-note"><span className="note-dot" /> Six sample collections <span className="note-separator">·</span> Demo prices in USD</div>
        </div>
        <div className="hero-art" aria-label="Sample wallpaper pack artwork">
          <div className="hero-orbit orbit-one"><Image src="/art/blue-hour.svg" alt="Blue Hour sample wallpaper artwork" width={800} height={1000} priority /></div>
          <div className="hero-orbit orbit-two"><Image src="/art/sunroom.svg" alt="Sunroom sample wallpaper artwork" width={800} height={1000} priority /></div>
          <div className="hero-caption"><span>COLLECTION 01—06</span><span>DESIGNED FOR BOTH</span></div>
        </div>
        <div className="hero-index">01 / 06</div>
      </section>

      <section className="collection-section page-wrap" id="collections">
        <div className="section-heading">
          <div><p className="eyebrow">The first drop</p><h2>Find your screen’s <em>new mood.</em></h2></div>
          <p className="section-description">A compact set of visual worlds, each built for small screens and wide ones.</p>
        </div>
        <div className="catalog-tools">
          <div className="filter-tabs" aria-label="Filter packs by mood">
            {(["All packs", "Warm", "Cool", "Nature", "Minimal"] as Filter[]).map((item) => (
              <button key={item} className={filter === item ? "filter-tab active" : "filter-tab"} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>
            ))}
          </div>
          <label className="search-box"><span className="search-icon" aria-hidden="true">⌕</span><span className="sr-only">Search wallpaper packs</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the collection" /></label>
        </div>
        <div className="product-grid">
          {visiblePacks.map((pack) => <ProductCard key={pack.slug} pack={pack} onAdd={addToBag} />)}
        </div>
        {visiblePacks.length === 0 && <p className="empty-results">No packs match that search. Try a color or mood.</p>}
        <p className="catalog-footnote">Prices are sample USD list prices. Local currency display and checkout will be added after payment-provider eligibility is confirmed.</p>
      </section>

      <section className="manifesto" id="about">
        <div className="page-wrap manifesto-inner">
          <p className="eyebrow">The small details matter</p>
          <h2>Good art should fit<br />the <em>way you live.</em></h2>
          <div className="manifesto-bottom">
            <p>One pack, two screens. Carefully sized files, clear licensing, and artwork made to sit comfortably behind the things you use every day.</p>
            <div className="manifesto-badge"><span>MADE FOR</span><strong>Phone<br />Desktop</strong><span>THE WHOLE SET</span></div>
          </div>
        </div>
      </section>

      <footer className="site-footer page-wrap">
        <Link className="wordmark" href="/" aria-label="Wallpaper Studio home"><span className="brand-mark">w.</span><span>wallpaper studio</span></Link>
        <p>Prototype build · sample artwork and pricing · 2026</p>
        <a href="#top" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Back to top ↑</a>
      </footer>
      <div className="toast" role="status" aria-live="polite">{message}</div>
    </main>
  );
}

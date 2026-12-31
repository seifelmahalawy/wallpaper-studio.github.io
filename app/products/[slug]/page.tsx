import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToBagButton } from "@/components/add-to-bag-button";
import { formatUsd, getPack, packs } from "@/lib/products";

export function generateStaticParams() {
  return packs.map((pack) => ({ slug: pack.slug }));
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const pack = getPack(slug);
  if (!pack) notFound();

  return (
    <main className="product-page page-wrap">
      <header className="site-header">
        <Link className="wordmark" href="/" aria-label="Wallpaper Studio home">
          <span className="brand-mark">w.</span>
          <span>wallpaper studio</span>
        </Link>
        <Link className="header-link" href="/#collections">All collections <span aria-hidden="true">↗</span></Link>
      </header>

      <div className="product-detail">
        <div className={`detail-art art-frame ${pack.theme}`}>
          <Image src={pack.art} alt={`Preview artwork for ${pack.name}`} width={1200} height={900} priority />
          <span className="preview-stamp">Sample artwork</span>
        </div>
        <div className="detail-copy">
          <p className="eyebrow">{pack.eyebrow}</p>
          <h1>{pack.name}</h1>
          <p className="detail-description">{pack.description}</p>
          <div className="detail-price">{formatUsd(pack.priceUsd)} <span>USD · prototype price</span></div>
          <AddToBagButton productName={pack.name} />
          <p className="prototype-notice">Prototype only. Checkout is not connected, and this sample art is not a live product.</p>
          <div className="included-list">
            <h2>Pack includes</h2>
            <ul>{pack.included.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div className="device-row"><span>Made for</span>{pack.devices.map((device) => <span className="device-pill" key={device}>{device}</span>)}</div>
          <Link className="back-link" href="/#collections">← Back to all packs</Link>
        </div>
      </div>
    </main>
  );
}

import Link from "next/link";

export default function NotFound() {
  return (
    <main className="not-found page-wrap">
      <p className="eyebrow">404 / Lost in the gallery</p>
      <h1>That pack isn’t here.</h1>
      <p>Let’s take you back to the collection.</p>
      <Link className="button button-dark" href="/">Back to the store</Link>
    </main>
  );
}

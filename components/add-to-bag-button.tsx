"use client";

import { useState } from "react";

export function AddToBagButton({ productName }: { productName: string }) {
  const [added, setAdded] = useState(false);

  return (
    <div>
      <button className="button button-dark add-button" type="button" onClick={() => setAdded(true)}>
        {added ? "Added to demo bag ✓" : "Add pack to bag"}
      </button>
      {added && <p className="inline-status" role="status">{productName} is in the local demo bag.</p>}
    </div>
  );
}

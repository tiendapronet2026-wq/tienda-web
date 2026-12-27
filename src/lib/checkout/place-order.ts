export type CartLine = {
  id: string;
  quantity: number;
  products: {
    id: string;
    name: string;
    sku: string | null;
    price: number;
    stock: number;
    track_stock: boolean;
    is_active: boolean;
    fulfillment_type?: string;
  } | null;
};

export function cartRequiresShipping(lines: CartLine[]): boolean {
  return lines.some((line) => {
    const t = line.products?.fulfillment_type ?? "physical";
    return t !== "digital";
  });
}

export function cartFulfillmentMode(lines: CartLine[]): "digital" | "physical" | "mixed" {
  const types = new Set(
    lines.map((line) => line.products?.fulfillment_type ?? "physical"),
  );
  if (types.size > 1) return "mixed";
  return types.has("digital") ? "digital" : "physical";
}

export type ShippingInput = {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  notes?: string;
};

export function computeOrderTotals(lines: CartLine[]) {
  let subtotal = 0;
  for (const line of lines) {
    const product = line.products;
    if (!product?.is_active) {
      throw new Error(`Producto no disponible: ${product?.name ?? line.id}`);
    }
    if (product.track_stock && product.stock < line.quantity) {
      throw new Error(`Stock insuficiente para ${product.name}.`);
    }
    const unit = Number(product.price);
    if (!Number.isFinite(unit) || unit < 0) {
      throw new Error(`Precio inválido para ${product.name}.`);
    }
    subtotal += unit * line.quantity;
  }
  const shippingCost = 0;
  const total = subtotal + shippingCost;
  return { subtotal, shippingCost, total };
}

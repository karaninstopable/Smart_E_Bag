// Low-priced everyday items, handy for demos (small amounts fit a small wallet balance).
// Used by seed.js and by scripts/addExtraProducts.js (which adds them without deleting anything).
const item = (name, tag, price, cost, category, brand, stock = 100) => ({
  name,
  description: `${name} - everyday supermarket item.`,
  category,
  brand,
  price,
  costPrice: cost,
  images: [],
  stock,
  isPublished: true,
  rfidTags: [tag]
});

export const extraProducts = [
  item('Ball Pen (Blue)', 'TAG-PEN-013', 10, 6, 'Stationery', 'Reynolds'),
  item('Instant Noodles', 'TAG-NOODLE-010', 15, 10, 'Groceries', 'Maggi'),
  item('Potato Chips', 'TAG-CHIPS-007', 20, 13, 'Snacks', 'Lays'),
  item('Mineral Water 1L', 'TAG-WATER-011', 20, 12, 'Beverages', 'Bisleri'),
  item('Biscuit Pack', 'TAG-BISC-009', 25, 17, 'Snacks', 'Parle'),
  item('Soap Bar', 'TAG-SOAP-014', 35, 24, 'Personal Care', 'Dove'),
  item('Chocolate Bar', 'TAG-CHOC-008', 40, 28, 'Snacks', 'Cadbury'),
  item('Fruit Juice 200ml', 'TAG-JUICE-016', 45, 30, 'Beverages', 'Real'),
  item('Notebook', 'TAG-NOTE-012', 60, 40, 'Stationery', 'Classmate'),
  item('Toothpaste', 'TAG-PASTE-015', 90, 62, 'Personal Care', 'Colgate'),
];

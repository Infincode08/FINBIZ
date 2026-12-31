// The people, products and monthly costs of the sample data. All invented. Money in rupees here.

export const SUPPLIERS = [
  { name: 'Jaipur Wholesale Mart (sample)', address: 'Johri Bazar, Jaipur' },
  { name: 'Shree Balaji Traders (sample)', address: 'Sitapura, Jaipur' },
  { name: 'Marwar Distributors (sample)', address: 'Station Road, Jodhpur' },
]

/** `cost` is without GST. `sells`: how often it is picked (0 = never, for dead stock). `fill`: stock kept on the shelf. `from`: supplier. */
type Product = {
  name: string
  cat: string
  cost: number
  price: number
  mrp?: number
  gst: number
  hsn: string
  fill: number
  low: number
  from: number
  sells: number
}
export const PRODUCTS: Product[] = [
  { name: 'Basmati Rice 5 kg', cat: 'Grains', cost: 395, price: 519, mrp: 550, gst: 5, hsn: '1006', fill: 120, low: 8, from: 0, sells: 6 },
  { name: 'Wheat Atta 10 kg', cat: 'Grains', cost: 345, price: 435, mrp: 450, gst: 5, hsn: '1101', fill: 120, low: 8, from: 0, sells: 7 },
  { name: 'Toor Dal 1 kg', cat: 'Grains', cost: 124, price: 168, mrp: 175, gst: 5, hsn: '0713', fill: 180, low: 12, from: 0, sells: 8 },
  {
    name: 'Sunflower Oil 1 L',
    cat: 'Oil and ghee',
    cost: 128,
    price: 162,
    mrp: 170,
    gst: 5,
    hsn: '1512',
    fill: 180,
    low: 12,
    from: 1,
    sells: 8,
  },
  {
    name: 'Desi Ghee 500 ml',
    cat: 'Oil and ghee',
    cost: 255,
    price: 325,
    mrp: 340,
    gst: 5,
    hsn: '0405',
    fill: 72,
    low: 6,
    from: 1,
    sells: 3,
  },
  { name: 'Iodised Salt 1 kg', cat: 'Spices', cost: 19, price: 28, gst: 0, hsn: '2501', fill: 240, low: 15, from: 0, sells: 6 },
  { name: 'Turmeric Powder 200 g', cat: 'Spices', cost: 42, price: 62, mrp: 68, gst: 5, hsn: '0910', fill: 120, low: 8, from: 0, sells: 4 },
  { name: 'Assam Tea 500 g', cat: 'Drinks', cost: 172, price: 230, mrp: 245, gst: 5, hsn: '0902', fill: 108, low: 8, from: 1, sells: 5 },
  { name: 'Cola 750 ml', cat: 'Drinks', cost: 32, price: 40, gst: 40, hsn: '2202', fill: 216, low: 12, from: 2, sells: 3 }, // below cost once its GST is taken out
  { name: 'Glucose Biscuits', cat: 'Snacks', cost: 7.5, price: 10, gst: 5, hsn: '1905', fill: 450, low: 30, from: 2, sells: 9 },
  { name: 'Instant Noodles', cat: 'Snacks', cost: 10.5, price: 14, gst: 5, hsn: '1902', fill: 360, low: 24, from: 2, sells: 8 },
  { name: 'Detergent 1 kg', cat: 'Household', cost: 88, price: 125, mrp: 135, gst: 18, hsn: '3402', fill: 120, low: 8, from: 2, sells: 5 },
  {
    name: 'Bath Soap (pack of 4)',
    cat: 'Household',
    cost: 104,
    price: 140,
    mrp: 150,
    gst: 5,
    hsn: '3401',
    fill: 120,
    low: 8,
    from: 2,
    sells: 5,
  },
  {
    name: 'Steel Water Bottle',
    cat: 'Household',
    cost: 210,
    price: 349,
    mrp: 399,
    gst: 5,
    hsn: '7323',
    fill: 12,
    low: 2,
    from: 1,
    sells: 0.25,
  }, // slow
  { name: 'Folding Umbrella', cat: 'Household', cost: 180, price: 299, mrp: 350, gst: 5, hsn: '6601', fill: 15, low: 2, from: 1, sells: 0 }, // dead stock
  { name: 'Gift Wrap Sheet', cat: 'Stationery', cost: 0, price: 15, gst: 18, hsn: '4811', fill: 180, low: 10, from: 2, sells: 1 }, // cost price not known
]

export const CUSTOMERS = [
  { name: 'Sunita Devi (sample)', address: 'Gandhi Nagar' },
  { name: 'Amit Verma (sample)', address: 'Malviya Nagar' },
  { name: 'Gupta Tea Stall (sample)', address: 'Bus Stand Road' },
  { name: 'Farhan Khan (sample)', address: 'Station Road' },
  { name: 'Priya Nair (sample)', address: 'Civil Lines' },
  { name: 'Harpreet Singh (sample)', address: 'Model Town' },
  { name: 'Meena Kumari (sample)', address: 'Gandhi Nagar' },
  { name: 'Hotel Rajwada (sample)', address: 'Ring Road' },
]

export const STAFF = [
  { name: 'Rohit Kumar (sample)', role: 'cashier', salary: 6500 },
  { name: 'Kavita Sharma (sample)', role: 'manager', salary: 8000 },
  { name: 'Imran Ali (sample)', role: 'salesperson', salary: 5500 },
  { name: 'Deepak Yadav (sample)', role: 'helper', salary: 5000 }, // left the shop
]

export const BRANCH = { name: 'Station Road (sample)', address: '4 Station Road' }

export const MONTHLY: { on: number; title: string; head: string; amount: number; mode: string }[] = [
  { on: 1, title: 'Shop rent', head: 'Rent', amount: 8000, mode: 'bank' },
  { on: 4, title: 'Electricity bill', head: 'Electricity', amount: 3200, mode: 'upi' },
  { on: 8, title: 'Carry bags and tape', head: 'Packaging', amount: 1400, mode: 'cash' },
  { on: 12, title: 'Tempo for goods', head: 'Transportation', amount: 1800, mode: 'cash' },
  { on: 16, title: 'Interest on shop loan', head: 'Loan interest', amount: 1250, mode: 'bank' },
  { on: 18, title: 'Pamphlets and banner', head: 'Marketing', amount: 1100, mode: 'upi' },
  { on: 24, title: 'Tea and snacks', head: 'Tea and snacks', amount: 750, mode: 'cash' },
]

/** The plan for a month in Accounts, and spending limits per expense head. */
export const PLAN = { revenue: 210000, cos: 168000, other: 0, opex: 38000, da: 600, interest: 1250, tax: 0 }
export const LIMITS = { Rent: 8000, Electricity: 3500, Transportation: 1500, Marketing: 2000 }

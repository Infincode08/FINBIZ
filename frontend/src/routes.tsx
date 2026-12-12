import Dashboard from './screens/Dashboard'
import Billing from './screens/Billing'
import BillPreview from './screens/BillPreview'
import BillsHistory from './screens/BillsHistory'
import Inventory from './screens/Inventory'
import ItemForm from './screens/ItemForm'
import ImportCsv from './screens/ImportCsv'
import Customers from './screens/Customers'
import CustomerDetail from './screens/CustomerDetail'
import Reports from './screens/Reports'
import Automation from './screens/Automation'
import More from './screens/More'
import Onboarding1 from './screens/Onboarding1'
import Onboarding2 from './screens/Onboarding2'
import Onboarding3 from './screens/Onboarding3'
import Login from './screens/Login'
import ShopSetup from './screens/ShopSetup'
import Tokens from './screens/Tokens'
import TokenTv from './screens/TokenTv'
import Purchases from './screens/Purchases'
import Expenses from './screens/Expenses'
import Staff from './screens/Staff'
import StaffDetail from './screens/StaffDetail'
import Permissions from './screens/Permissions'
import Offers from './screens/Offers'
import CreateOffer from './screens/CreateOffer'
import Plans from './screens/Plans'

// The app in the order a shop owner meets it. `open` screens work before login; the rest need the first-run flow done.
export const routes = [
  { group: 'Getting started', path: '/welcome/1', title: 'Welcome 1: Billing in 10 seconds', element: <Onboarding1 />, open: true },
  { group: 'Getting started', path: '/welcome/2', title: 'Welcome 2: Know your real profit', element: <Onboarding2 />, open: true },
  { group: 'Getting started', path: '/welcome/3', title: 'Welcome 3: Shop on autopilot', element: <Onboarding3 />, open: true },
  { group: 'Getting started', path: '/login', title: 'Login with OTP', element: <Login />, open: true },
  { group: 'Getting started', path: '/setup', title: 'Shop setup', element: <ShopSetup />, open: true },
  { group: 'Home', path: '/', title: 'Home dashboard', element: <Dashboard /> },
  { group: 'Billing', path: '/billing', title: 'New bill (POS)', element: <Billing /> },
  { group: 'Billing', path: '/bills/:id', title: 'Bill preview & share', element: <BillPreview /> },
  { group: 'Billing', path: '/bills', title: 'Bills history', element: <BillsHistory /> },
  { group: 'Billing', path: '/tokens', title: 'Tokens / queue', element: <Tokens /> },
  { group: 'Billing', path: '/tokens/tv', title: 'Token TV display', element: <TokenTv /> },
  { group: 'Stock', path: '/stock', title: 'Inventory', element: <Inventory /> },
  { group: 'Stock', path: '/stock/new', title: 'Add item', element: <ItemForm /> },
  { group: 'Stock', path: '/stock/import', title: 'Import CSV', element: <ImportCsv /> },
  { group: 'Stock', path: '/stock/:id', title: 'Edit item', element: <ItemForm /> },
  { group: 'Stock', path: '/purchases', title: 'Purchases & suppliers', element: <Purchases /> },
  { group: 'Customers', path: '/customers', title: 'Customers & udhaar', element: <Customers /> },
  { group: 'Customers', path: '/customers/:id', title: 'Customer khata', element: <CustomerDetail /> },
  { group: 'Customers', path: '/offers', title: 'Offers & coupons', element: <Offers /> },
  { group: 'Customers', path: '/offers/new', title: 'Create offer', element: <CreateOffer /> },
  { group: 'Money', path: '/expenses', title: 'Expenses', element: <Expenses /> },
  { group: 'Money', path: '/reports', title: 'Reports & P&L', element: <Reports /> },
  { group: 'More', path: '/more', title: 'More & settings', element: <More /> },
  { group: 'More', path: '/staff', title: 'Staff', element: <Staff /> },
  { group: 'More', path: '/staff/permissions', title: 'Permissions', element: <Permissions /> },
  { group: 'More', path: '/staff/:id', title: 'Staff detail', element: <StaffDetail /> },
  { group: 'More', path: '/automation', title: 'Automation centre', element: <Automation /> },
  { group: 'More', path: '/plans', title: 'Plans', element: <Plans /> },
]

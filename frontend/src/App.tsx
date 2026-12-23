import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Protected from './components/Protected';
import { Spinner } from './components/ui';

const Home = lazy(() => import('./pages/Home'));
const Products = lazy(() => import('./pages/Products'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const SandboxPay = lazy(() => import('./pages/SandboxPay'));
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetail = lazy(() => import('./pages/OrderDetail'));
const Invoice = lazy(() => import('./pages/Invoice'));
const Login = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Login })));
const Register = lazy(() => import('./pages/Auth').then((m) => ({ default: m.Register })));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const Messages = lazy(() => import('./pages/Messages'));
const Manage = lazy(() => import('./pages/Manage'));

const NotFound = () => <div className="mx-auto max-w-xl px-4 py-24 text-center"><h1 className="text-3xl">পাতাটি পাওয়া যায়নি</h1><p className="mt-2 text-charcoal-soft">লিংকটি ভুল হতে পারে অথবা পাতাটি সরানো হয়েছে।</p></div>;

export default function App() {
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/orders/:id/invoice" element={<Protected><Invoice /></Protected>} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="products" element={<Products />} />
          <Route path="search" element={<Products search />} />
          <Route path="fish" element={<Products category="fish" />} />
          <Route path="chicken" element={<Products category="chicken" />} />
          <Route path="duck" element={<Products category="duck" />} />
          <Route path="products/:id" element={<ProductDetail />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="cart" element={<Protected roles={['customer']}><Cart /></Protected>} />
          <Route path="checkout" element={<Protected roles={['customer']}><Checkout /></Protected>} />
          <Route path="pay/sandbox/:ref" element={<Protected roles={['customer']}><SandboxPay /></Protected>} />
          <Route path="orders" element={<Protected><Orders /></Protected>} />
          <Route path="orders/:id" element={<Protected><OrderDetail /></Protected>} />
          <Route path="orders/:id/confirmation" element={<Protected roles={['customer']}><OrderConfirmation /></Protected>} />
          <Route path="dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="wishlist" element={<Protected roles={['customer']}><Wishlist /></Protected>} />
          <Route path="messages" element={<Protected><Messages /></Protected>} />
          <Route path="manage" element={<Protected roles={['seller', 'admin']}><Manage /></Protected>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
